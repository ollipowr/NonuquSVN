import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  listSnapshots,
  maskCommand,
  pruneSnapshots,
  readSnapshotFile,
  restoreSnapshot,
  saveSnapshot,
} from '../../electron/snapshotStore';

const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');

describe('snapshotStore', () => {
  let tmp: string;
  let root: string;
  let workingCopy: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reflog-'));
    root = path.join(tmp, 'reflog');
    workingCopy = path.join(tmp, 'wc');
    fs.mkdirSync(workingCopy);
  });

  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('masks passwords in commands', () => {
    expect(maskCommand('svn up --password secret --username bob')).toBe(
      'svn up --password *** --username bob',
    );
    expect(maskCommand('svn up --password="a b"')).toBe(
      'svn up --password=***',
    );
  });

  it('saves, lists and deduplicates blobs by hash', () => {
    const record = saveSnapshot(
      root,
      { command: 'svn revert a.txt --password x', workingCopy },
      [
        { path: 'a.txt', statusBefore: 'M', content: b64('same') },
        { path: 'b.txt', statusBefore: 'M', content: b64('same') },
        { path: 'new.txt', statusBefore: 'A', content: null },
      ],
    );

    expect(record.command).toBe('svn revert a.txt --password ***');
    expect(record.files[2].hash).toBeNull();
    expect(record.files[0].hash).toBe(record.files[1].hash);
    expect(listSnapshots(root, workingCopy)).toEqual([record]);
    expect(
      fs.readdirSync(path.join(root, fs.readdirSync(root)[0], 'blobs')),
    ).toHaveLength(1);
  });

  it('reads stored file content and returns null for files without a backup', () => {
    const record = saveSnapshot(root, { command: 'svn revert', workingCopy }, [
      { path: 'a.txt', statusBefore: 'M', content: b64('kept') },
      { path: 'new.txt', statusBefore: 'A', content: null },
    ]);

    expect(readSnapshotFile(root, record.id, 'a.txt')).toBe(b64('kept'));
    expect(readSnapshotFile(root, record.id, 'new.txt')).toBeNull();
    expect(readSnapshotFile(root, record.id, 'missing.txt')).toBeNull();
  });

  it('restores files in overwrite and missing-only modes', () => {
    const record = saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'a.txt', statusBefore: 'M', content: b64('old') },
      { path: 'b.txt', statusBefore: 'M', content: b64('old b') },
      { path: 'gone.txt', statusBefore: 'D', content: b64('gone') },
    ]);
    fs.writeFileSync(path.join(workingCopy, 'a.txt'), 'changed');

    const missingOnly = restoreSnapshot(
      root,
      record.id,
      ['a.txt', 'b.txt'],
      'missing-only',
    );
    expect(missingOnly).toEqual({
      restored: ['b.txt'],
      conflicts: [],
      skipped: ['a.txt'],
      failed: [],
    });
    expect(fs.readFileSync(path.join(workingCopy, 'a.txt'), 'utf8')).toBe(
      'changed',
    );

    const overwrite = restoreSnapshot(
      root,
      record.id,
      ['a.txt', 'gone.txt'],
      'overwrite',
    );
    expect(overwrite).toEqual({
      restored: ['a.txt', 'gone.txt'],
      conflicts: [],
      skipped: [],
      failed: [],
    });
    expect(fs.readFileSync(path.join(workingCopy, 'a.txt'), 'utf8')).toBe(
      'old',
    );
    expect(fs.readFileSync(path.join(workingCopy, 'gone.txt'), 'utf8')).toBe(
      'gone',
    );
  });

  it('skips paths outside the working copy and unknown files', () => {
    const record = saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: '../escape.txt', statusBefore: 'M', content: b64('x') },
    ]);

    const result = restoreSnapshot(
      root,
      record.id,
      ['../escape.txt', 'unknown.txt'],
      'overwrite',
    );
    expect(result).toEqual({
      restored: [],
      conflicts: [],
      skipped: ['../escape.txt', 'unknown.txt'],
      failed: [],
    });
    expect(fs.existsSync(path.join(tmp, 'escape.txt'))).toBe(false);
  });

  it('throws for an unknown snapshot id', () => {
    expect(() => restoreSnapshot(root, 'missing', [], 'overwrite')).toThrow(
      'Snapshot not found',
    );
  });

  it('restores byte-identical text, binary and nested files', () => {
    const binary = Buffer.from([0, 1, 2, 0xff, 0xfe, 0, 127]);
    const record = saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'text.txt', statusBefore: 'M', content: b64('hallo ärger') },
      {
        path: 'bin/data.bin',
        statusBefore: 'M',
        content: binary.toString('base64'),
      },
      { path: 'deep/er/x.txt', statusBefore: 'M', content: b64('nested') },
    ]);

    const result = restoreSnapshot(
      root,
      record.id,
      ['text.txt', 'bin/data.bin', 'deep/er/x.txt'],
      'overwrite',
    );
    expect(result.skipped).toEqual([]);
    expect(fs.readFileSync(path.join(workingCopy, 'text.txt'), 'utf8')).toBe(
      'hallo ärger',
    );
    expect(
      fs.readFileSync(path.join(workingCopy, 'bin', 'data.bin')).equals(binary),
    ).toBe(true);
    expect(
      fs.readFileSync(path.join(workingCopy, 'deep', 'er', 'x.txt'), 'utf8'),
    ).toBe('nested');
  });

  it('skips a missing file (status !) that has no stored content', () => {
    const record = saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'missing.txt', statusBefore: '!', content: null },
    ]);
    expect(record.files[0].hash).toBeNull();

    const result = restoreSnapshot(
      root,
      record.id,
      ['missing.txt'],
      'overwrite',
    );
    expect(result).toEqual({
      restored: [],
      conflicts: [],
      skipped: ['missing.txt'],
      failed: [],
    });
    expect(fs.existsSync(path.join(workingCopy, 'missing.txt'))).toBe(false);
  });

  it('reports differing files as conflicts in check mode without writing', () => {
    const record = saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'a.txt', statusBefore: 'M', content: b64('old') },
      { path: 'b.txt', statusBefore: 'M', content: b64('same') },
      { path: 'c.txt', statusBefore: 'D', content: b64('gone') },
    ]);
    fs.writeFileSync(path.join(workingCopy, 'a.txt'), 'changed');
    fs.writeFileSync(path.join(workingCopy, 'b.txt'), 'same');

    const result = restoreSnapshot(
      root,
      record.id,
      ['a.txt', 'b.txt', 'c.txt'],
      'check',
    );

    expect(result).toEqual({
      restored: [],
      conflicts: ['a.txt'],
      skipped: ['b.txt', 'c.txt'],
      failed: [],
    });
    expect(fs.readFileSync(path.join(workingCopy, 'a.txt'), 'utf8')).toBe(
      'changed',
    );
  });

  it('writes differing files beside the original in copy mode', () => {
    const record = saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'docs/a.txt', statusBefore: 'M', content: b64('old') },
    ]);
    fs.mkdirSync(path.join(workingCopy, 'docs'));
    fs.writeFileSync(path.join(workingCopy, 'docs', 'a.txt'), 'changed');

    const first = restoreSnapshot(root, record.id, ['docs/a.txt'], 'copy');
    const second = restoreSnapshot(root, record.id, ['docs/a.txt'], 'copy');

    expect(first.restored).toEqual(['docs/a.txt']);
    expect(second.restored).toEqual(['docs/a.txt']);
    expect(
      fs.readFileSync(path.join(workingCopy, 'docs', 'a.txt'), 'utf8'),
    ).toBe('changed');
    expect(
      fs.readFileSync(
        path.join(workingCopy, 'docs', 'a (restored).txt'),
        'utf8',
      ),
    ).toBe('old');
    expect(
      fs.readFileSync(
        path.join(workingCopy, 'docs', 'a (restored 2).txt'),
        'utf8',
      ),
    ).toBe('old');
  });

  it('keeps restoring other files when one file fails', () => {
    const record = saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'blocked.txt', statusBefore: 'M', content: b64('x') },
      { path: 'ok.txt', statusBefore: 'M', content: b64('y') },
    ]);
    fs.mkdirSync(path.join(workingCopy, 'blocked.txt'));

    const result = restoreSnapshot(
      root,
      record.id,
      ['blocked.txt', 'ok.txt'],
      'overwrite',
    );

    expect(result.failed).toEqual(['blocked.txt']);
    expect(result.restored).toEqual(['ok.txt']);
    expect(fs.readFileSync(path.join(workingCopy, 'ok.txt'), 'utf8')).toBe('y');
  });

  it('stores identical content once across snapshots', () => {
    saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'a.txt', statusBefore: 'M', content: b64('same') },
    ]);
    saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'b.txt', statusBefore: 'M', content: b64('same') },
    ]);

    expect(
      fs.readdirSync(path.join(root, fs.readdirSync(root)[0], 'blobs')),
    ).toHaveLength(1);
  });

  it('prunes snapshots older than the day limit and their orphaned blobs', () => {
    saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'old.txt', statusBefore: 'M', content: b64('old') },
    ]);
    saveSnapshot(root, { command: 'svn up', workingCopy }, [
      { path: 'new.txt', statusBefore: 'M', content: b64('new') },
    ]);
    const dir = path.join(root, fs.readdirSync(root)[0]);
    const index = JSON.parse(
      fs.readFileSync(path.join(dir, 'index.json'), 'utf8'),
    );
    index[1].time = new Date(
      Date.now() - 40 * 24 * 60 * 60 * 1000,
    ).toISOString();
    fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index));

    pruneSnapshots(root, workingCopy, { maxDays: 30, maxMB: 500 });

    expect(listSnapshots(root, workingCopy)).toEqual([index[0]]);
    expect(fs.readdirSync(path.join(dir, 'blobs'))).toEqual([
      index[0].files[0].hash,
    ]);
  });

  it('prunes oldest snapshots until the workspace fits the size limit', () => {
    const mb = (byte: number) =>
      Buffer.alloc(1024 * 1024, byte).toString('base64');
    const records = [1, 2, 3].map((byte) =>
      saveSnapshot(root, { command: 'svn up', workingCopy }, [
        { path: `f${byte}.bin`, statusBefore: 'M', content: mb(byte) },
      ]),
    );

    pruneSnapshots(root, workingCopy, { maxDays: 30, maxMB: 2.5 });

    expect(listSnapshots(root, workingCopy)).toEqual(
      records.slice(1).reverse(),
    );
    const dir = path.join(root, fs.readdirSync(root)[0]);
    expect(fs.readdirSync(path.join(dir, 'blobs'))).toHaveLength(2);
  });
});
