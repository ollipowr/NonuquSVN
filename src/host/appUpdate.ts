export type AppUpdateState =
  | { status: 'idle' }
  | { status: 'downloading'; version: string; progress: number }
  | { status: 'ready'; version: string };

export interface AppUpdateInfo {
  version: string;
  asset: { name: string; url: string; sha256: string };
}

export interface GithubRelease {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: {
    name: string;
    browser_download_url: string;
    digest?: string | null;
  }[];
}

const parseVersion = (version: string) =>
  version
    .replace(/^v/, '')
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);

export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

export function isTrustedDownloadUrl(url: string): boolean {
  const { protocol, hostname } = new URL(url);
  return (
    protocol === 'https:' &&
    (hostname === 'github.com' || hostname.endsWith('.githubusercontent.com'))
  );
}

/** Returns null unless a newer, published installer with a sha256 digest exists. */
export function pickInstaller(
  release: GithubRelease,
  currentVersion: string,
): AppUpdateInfo | null {
  if (release.draft || release.prerelease) return null;
  const version = release.tag_name.replace(/^v/, '');
  if (!isNewerVersion(version, currentVersion)) return null;
  const name = `NonuquSVN-Setup-${version}.exe`;
  const asset = release.assets.find((a) => a.name === name);
  if (!asset?.digest?.startsWith('sha256:')) return null;
  return {
    version,
    asset: {
      name,
      url: asset.browser_download_url,
      sha256: asset.digest.slice('sha256:'.length),
    },
  };
}
