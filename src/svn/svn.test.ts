import type { SnapshotFileInput } from '@nonu/host/types';
import { setPanelHost } from '@nonu/stores';
import { describe, expect, it, vi } from 'vitest';
import { isLockedError, runSvn, SvnError, setSnapshotGate } from './svn';

const STATUS =
  'M       a.txt\n?       new.txt\n!       gone.txt\nC       c.txt\n';

function snapshotHost(status = STATUS) {
  const execSvnArgs = vi.fn(async (args: string[]) => ({
    stdout: args[0] === 'status' ? status : 'done\n',
    stderr: '',
    exitCode: 0,
  }));
  const snapshot = vi.fn(
    async (_entry: { command: string }, _files: SnapshotFileInput[]) => ({
      id: 'snap-1',
    }),
  );
  const host = {
    execSvnArgs,
    exec: vi.fn(async () => ({ stdout: '', stderr: '', exitCode: 0 })),
    readFileBase64: vi.fn(async (p: string) => `b64:${p}`),
    snapshot,
  };
  setPanelHost(host as never);
  return { execSvnArgs, snapshot, host };
}

describe('runSvn snapshots', () => {
  it('stores changed files before revert and returns the snapshot id', async () => {
    const { execSvnArgs, snapshot } = snapshotHost();

    const result = await runSvn(
      ['revert', '--depth', 'infinity', 'a.txt'],
      'C:\\work',
    );

    expect(result.snapshotId).toBe('snap-1');
    expect(execSvnArgs.mock.calls[0][0]).toEqual([
      'status',
      '--depth',
      'infinity',
      'a.txt',
      '--non-interactive',
    ]);
    expect(snapshot).toHaveBeenCalledWith(
      expect.objectContaining({ workingCopy: 'C:\\work' }),
      [
        { path: 'a.txt', statusBefore: 'M', content: 'b64:C:\\work/a.txt' },
        { path: 'new.txt', statusBefore: '?', content: 'b64:C:\\work/new.txt' },
        { path: 'gone.txt', statusBefore: '!', content: null },
        { path: 'c.txt', statusBefore: 'C', content: 'b64:C:\\work/c.txt' },
      ],
    );
    expect(execSvnArgs.mock.calls[1][0][0]).toBe('revert');
  });

  it('snapshots the whole working copy before update', async () => {
    const { execSvnArgs } = snapshotHost();

    await runSvn(['update'], 'C:\\work');

    expect(execSvnArgs.mock.calls[0][0]).toEqual([
      'status',
      '--depth',
      'infinity',
      '--non-interactive',
    ]);
  });

  it('does not snapshot commit or dry-run commands', async () => {
    const { snapshot } = snapshotHost();

    await runSvn(['commit', '-m', 'msg'], 'C:\\work');
    await runSvn(['revert', '--dry-run', 'a.txt'], 'C:\\work');

    expect(snapshot).not.toHaveBeenCalled();
  });

  it('skips a locked target when the user accepts, and keeps it out of the snapshot', async () => {
    const { execSvnArgs, snapshot, host } = snapshotHost();
    host.readFileBase64.mockImplementation(async (p: string) => {
      if (p.endsWith('a.txt')) throw new Error('locked');
      return `b64:${p}`;
    });
    const gate = vi.fn(async () => true);
    setSnapshotGate(gate);

    await runSvn(['delete', 'a.txt', 'new.txt'], 'C:\work');

    expect(gate).toHaveBeenCalledWith(['a.txt']);
    expect(snapshot.mock.calls[0][1].map((f) => f.path)).not.toContain('a.txt');
    const deleteCall = execSvnArgs.mock.calls.find(
      ([args]) => args[0] === 'delete',
    );
    expect(deleteCall?.[0]).toEqual(['delete', 'new.txt', '--non-interactive']);
  });

  it('does not run the command when the user declines the locked file gate', async () => {
    const { execSvnArgs, host } = snapshotHost();
    host.readFileBase64.mockRejectedValueOnce(new Error('locked'));
    setSnapshotGate(async () => false);

    await expect(
      runSvn(['delete', 'a.txt', 'new.txt'], 'C:\work'),
    ).rejects.toThrow();
    expect(execSvnArgs.mock.calls.some(([args]) => args[0] === 'delete')).toBe(
      false,
    );
  });

  it('aborts without asking when a locked file is not a named target', async () => {
    const { execSvnArgs, host } = snapshotHost();
    host.readFileBase64.mockRejectedValue(new Error('locked'));
    const gate = vi.fn(async () => true);
    setSnapshotGate(gate);

    await expect(
      runSvn(['revert', '--depth', 'infinity', 'docs'], 'C:\work'),
    ).rejects.toThrow();
    await expect(runSvn(['update'], 'C:\work')).rejects.toThrow();
    expect(gate).not.toHaveBeenCalled();
    expect(execSvnArgs.mock.calls.some(([args]) => args[0] === 'revert')).toBe(
      false,
    );
  });

  it('aborts without asking when every target is locked', async () => {
    const { execSvnArgs, host } = snapshotHost();
    host.readFileBase64.mockRejectedValueOnce(new Error('locked'));
    const gate = vi.fn(async () => true);
    setSnapshotGate(gate);

    await expect(runSvn(['delete', 'a.txt'], 'C:\work')).rejects.toThrow();
    expect(gate).not.toHaveBeenCalled();
    expect(execSvnArgs.mock.calls.some(([args]) => args[0] === 'delete')).toBe(
      false,
    );
  });

  it('stores the command with the password masked', async () => {
    const { snapshot } = snapshotHost();

    await runSvn(['delete', 'a.txt'], 'C:\\work', {
      username: 'olli',
      password: 'secret',
    });

    expect(snapshot.mock.calls[0][0].command).not.toContain('secret');
    expect(snapshot.mock.calls[0][0].command).toContain('--password ***');
  });

  it('does not run the command when the snapshot fails', async () => {
    const { execSvnArgs, snapshot } = snapshotHost();
    snapshot.mockRejectedValueOnce(new Error('disk full'));

    await expect(runSvn(['delete', 'a.txt'], 'C:\\work')).rejects.toThrow(
      'disk full',
    );
    expect(execSvnArgs.mock.calls.some(([args]) => args[0] === 'delete')).toBe(
      false,
    );
  });
});

describe('runSvn', () => {
  it('passes commit messages with ampersands through the argv host path', async () => {
    const execSvnArgs = vi.fn().mockResolvedValue({
      stdout: 'Committed revision 12.\n',
      stderr: '',
      exitCode: 0,
    });
    setPanelHost({ execSvnArgs } as never);

    await expect(
      runSvn(['commit', '-m', 'Fix parser & preserve message'], 'C:\\work'),
    ).resolves.toEqual({
      stdout: 'Committed revision 12.\n',
      stderr: '',
    });

    expect(execSvnArgs).toHaveBeenCalledWith(
      ['commit', '-m', 'Fix parser & preserve message', '--non-interactive'],
      { cwd: 'C:\\work', timeout: 60000 },
    );
  });
});

describe('isLockedError', () => {
  it.each([
    "svn: E155004: Working copy 'C:\\wc' locked.",
    "svn: E155037: Previous operation has not finished; run 'cleanup' if it was interrupted",
  ])('detects %s', (stderr) => {
    expect(isLockedError(new SvnError('x', stderr, 1))).toBe(true);
  });
});
