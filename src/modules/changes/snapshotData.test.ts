import type { HostAdapter } from '@nonu/host/types';
import { describe, expect, it } from 'vitest';
import { loadSnapshotDiff } from './snapshotData.js';

const b64 = (bytes: Uint8Array | string) =>
  Buffer.from(bytes).toString('base64');

function hostWith(
  snapshot: Record<string, string>,
  workingCopy: Record<string, string>,
) {
  return {
    readSnapshotFile: async (_id: string, path: string) =>
      snapshot[path] ?? null,
    readFileBase64: async (absolutePath: string) => {
      const value = workingCopy[absolutePath.split('/').pop() ?? ''];
      if (value === undefined) throw new Error('ENOENT: no such file, read');
      return value;
    },
  } as unknown as HostAdapter;
}

describe('loadSnapshotDiff', () => {
  it('returns both text sides for text files', async () => {
    const host = hostWith({ 'a.txt': b64('old') }, { 'a.txt': b64('new') });

    const diff = await loadSnapshotDiff(host, 'id', 'C:/wc', 'a.txt');

    expect(diff).toEqual({ files: { base: 'old', work: 'new' } });
  });

  it('reports the binary size instead of text when either side has a NUL byte', async () => {
    const binary = new Uint8Array([1, 0, 2, 3]);
    const host = hostWith({ 'a.bin': b64(binary) }, { 'a.bin': b64('text') });

    const diff = await loadSnapshotDiff(host, 'id', 'C:/wc', 'a.bin');

    expect(diff.binarySize).toBe(4);
  });

  it('treats a missing working-copy file as empty', async () => {
    const host = hostWith({ 'gone.txt': b64('kept') }, {});

    const diff = await loadSnapshotDiff(host, 'id', 'C:/wc', 'gone.txt');

    expect(diff).toEqual({ files: { base: 'kept', work: '' } });
  });

  it('rejects instead of showing a false deletion when the working copy cannot be read', async () => {
    const host = {
      readSnapshotFile: async () => b64('kept'),
      readFileBase64: async () => {
        throw new Error('EISDIR: illegal operation on a directory, read');
      },
    } as unknown as HostAdapter;

    await expect(loadSnapshotDiff(host, 'id', 'C:/wc', 'dir')).rejects.toThrow(
      'EISDIR',
    );
  });
});
