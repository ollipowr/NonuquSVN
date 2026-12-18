import { app } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import { pipeline } from 'node:stream/promises';
import {
  type AppUpdateInfo,
  type AppUpdateState,
  type GithubRelease,
  isTrustedDownloadUrl,
  pickInstaller,
} from '../src/host/appUpdate';

const RELEASE_API = 'https://api.github.com/repos/ollipowr/NonuquSVN/releases/latest';
const DOWNLOAD_TIMEOUT_MS = 15 * 60_000;

let state: AppUpdateState = { status: 'idle' };
let installerPath: string | null = null;

export function getAppUpdateState(): AppUpdateState {
  return state;
}

/** Checks once, then downloads in the background. Dev builds have no installer to offer. */
const simulatedVersion = app.isPackaged ? undefined : process.env.NONU_UPDATE_SIMULATE;

export async function startAppUpdate(publish: (next: AppUpdateState) => void): Promise<void> {
  const set = (next: AppUpdateState) => {
    state = next;
    publish(next);
  };
  if (simulatedVersion) {
    for (let step = 1; step <= 10; step++) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      set(step < 10
        ? { status: 'downloading', version: simulatedVersion, progress: step / 10 }
        : { status: 'ready', version: simulatedVersion });
    }
    return;
  }
  if (!app.isPackaged) return;
  try {
    const info = await fetchUpdate();
    if (!info) return;
    set({ status: 'downloading', version: info.version, progress: 0 });
    installerPath = await download(info, (progress) =>
      set({ status: 'downloading', version: info.version, progress }),
    );
    set({ status: 'ready', version: info.version });
  } catch (error) {
    console.error('[update] failed', error);
    installerPath = null;
    set({ status: 'idle' });
  }
}

export function installAppUpdate(): void {
  if (simulatedVersion) {
    console.log('[update] simulated install: quitting without starting an installer');
    app.quit();
    return;
  }
  if (!installerPath) return;
  const child = spawn(installerPath, [], { detached: true, stdio: 'ignore' });
  child.once('spawn', () => {
    child.unref();
    app.quit();
  });
  child.once('error', (error) => console.error('[update] installer failed to start', error));
}

async function fetchUpdate(): Promise<AppUpdateInfo | null> {
  const res = await fetch(RELEASE_API, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NonuquSVN' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return null;
  return pickInstaller((await res.json()) as GithubRelease, app.getVersion());
}

async function download(
  info: AppUpdateInfo,
  onProgress: (progress: number) => void,
): Promise<string> {
  const res = await fetch(info.asset.url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok || !res.body) throw new Error(`download failed: HTTP ${res.status}`);
  if (!isTrustedDownloadUrl(res.url)) throw new Error(`untrusted download host: ${res.url}`);

  const dir = path.join(app.getPath('temp'), 'nonuqu-update');
  await fs.promises.mkdir(dir, { recursive: true });
  const file = path.join(dir, info.asset.name);
  const total = Number(res.headers.get('content-length') ?? 0);
  const hash = createHash('sha256');
  let received = 0;
  let lastPercent = -1;

  await pipeline(
    Readable.fromWeb(res.body as unknown as ReadableStream<Uint8Array>),
    async function* (source) {
      for await (const chunk of source) {
        hash.update(chunk);
        received += chunk.byteLength;
        const percent = total ? Math.floor((received / total) * 100) : 0;
        if (percent !== lastPercent) {
          lastPercent = percent;
          onProgress(percent / 100);
        }
        yield chunk;
      }
    },
    fs.createWriteStream(file),
  );

  if (hash.digest('hex') !== info.asset.sha256) {
    await fs.promises.rm(file, { force: true });
    throw new Error('installer checksum mismatch');
  }
  return file;
}
