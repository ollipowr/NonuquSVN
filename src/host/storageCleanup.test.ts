import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  measureStorageCleanup,
  runStorageCleanup,
  wipeUserData,
} from '../../electron/storageCleanup';

let userData: string;

beforeEach(() => {
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cleanup-'));
});

afterEach(() => {
  fs.rmSync(userData, { recursive: true, force: true });
});

describe('storage cleanup', () => {
  it('sums target sizes and leaves settings untouched', () => {
    fs.mkdirSync(path.join(userData, 'Cache'));
    fs.writeFileSync(path.join(userData, 'Cache', 'a'), Buffer.alloc(100));
    fs.writeFileSync(
      path.join(userData, 'svn-client-storage.json'),
      'x'.repeat(50),
    );

    const items = measureStorageCleanup(userData);

    expect(items.find((i) => i.id === 'http-cache')?.bytes).toBe(100);
    expect(items.find((i) => i.id === 'reflog')?.bytes).toBe(0);
  });

  it('deletes file targets and reports errors through the session API', async () => {
    fs.mkdirSync(path.join(userData, 'reflog'));
    fs.writeFileSync(path.join(userData, 'svn-client-storage.json'), '{}');
    const session = {
      clearCache: vi.fn().mockRejectedValue(new Error('busy')),
    };

    const results = await runStorageCleanup(
      userData,
      ['reflog', 'http-cache', 'nope' as never],
      session as never,
    );

    expect(fs.existsSync(path.join(userData, 'reflog'))).toBe(false);
    expect(fs.existsSync(path.join(userData, 'svn-client-storage.json'))).toBe(
      true,
    );
    expect(results).toEqual([
      { id: 'reflog' },
      { id: 'http-cache', error: 'busy' },
    ]);
  });

  it('wipes every entry in userData, caches included', async () => {
    fs.mkdirSync(path.join(userData, 'Cache'));
    fs.writeFileSync(path.join(userData, 'svn-client-storage.json'), '{}');
    fs.writeFileSync(path.join(userData, 'Local State'), '{}');
    const session = {
      clearCache: vi.fn().mockResolvedValue(undefined),
      clearCodeCaches: vi.fn().mockResolvedValue(undefined),
      clearStorageData: vi.fn().mockResolvedValue(undefined),
    };

    await wipeUserData(userData, session as never);

    expect(fs.readdirSync(userData)).toEqual([]);
    expect(session.clearStorageData).toHaveBeenCalled();
  });
});
