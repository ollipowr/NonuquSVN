import type { HostAdapter } from '@nonu/host/types';
import { describe, expect, it, vi } from 'vitest';
import { snapshotLocalDelete } from './snapshotLocalDelete';

function hostWith(listing: string, exitCode = 0) {
  const snapshot = vi.fn(async () => ({ id: 's1' }));
  const host = {
    exec: vi.fn(async () => ({ stdout: listing, stderr: 'denied', exitCode })),
    readFileBase64: vi.fn(async (p: string) => `b64:${p}`),
    snapshot,
  } as unknown as HostAdapter;
  return { host, snapshot };
}

describe('snapshotLocalDelete', () => {
  it('stores every file under a folder, relative to the working copy', async () => {
    const { host, snapshot } = hostWith(
      'C:\\wc\\dir\\a.txt\r\nC:\\wc\\dir\\sub\\b.txt\r\n',
    );

    await snapshotLocalDelete(host, 'C:\\wc', ['dir']);

    expect(snapshot).toHaveBeenCalledWith(
      { command: 'delete local dir', workingCopy: 'C:\\wc' },
      [
        {
          path: 'dir\\a.txt',
          statusBefore: '?',
          content: 'b64:C:\\wc\\dir\\a.txt',
        },
        {
          path: 'dir\\sub\\b.txt',
          statusBefore: '?',
          content: 'b64:C:\\wc\\dir\\sub\\b.txt',
        },
      ],
    );
  });

  it('throws without storing anything when the listing fails', async () => {
    const { host, snapshot } = hostWith('', 1);

    await expect(snapshotLocalDelete(host, 'C:\\wc', ['dir'])).rejects.toThrow(
      'denied',
    );
    expect(snapshot).not.toHaveBeenCalled();
  });

  it('throws when the host has no snapshot store', async () => {
    const host = {
      exec: vi.fn(async () => ({ stdout: '', stderr: '', exitCode: 0 })),
    } as unknown as HostAdapter;

    await expect(snapshotLocalDelete(host, 'C:\\wc', ['dir'])).rejects.toThrow(
      'Snapshot store unavailable',
    );
  });
});
