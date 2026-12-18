import { describe, expect, it, vi } from 'vitest';
import { confirmSnapshotSize, snapshotBytes } from './snapshotLimit';

const file = (content: string | null) => ({
  path: 'a.bin',
  statusBefore: 'M',
  content,
});

describe('snapshotLimit', () => {
  it('counts decoded base64 bytes', () => {
    expect(
      snapshotBytes([file(Buffer.from('abc').toString('base64')), file(null)]),
    ).toBe(3);
  });

  it('runs the operation directly below the limit', () => {
    const show = vi.fn();
    const proceed = vi.fn();
    confirmSnapshotSize([file('AAAA')], show, proceed, 100);
    expect(proceed).toHaveBeenCalledOnce();
    expect(show).not.toHaveBeenCalled();
  });

  it('asks before running the operation above the limit and runs it on confirm', () => {
    const show = vi.fn();
    const proceed = vi.fn();
    confirmSnapshotSize([file('AAAAAAAA')], show, proceed, 2);
    expect(proceed).not.toHaveBeenCalled();
    expect(show).toHaveBeenCalledOnce();
    show.mock.calls[0][0].onConfirm();
    expect(proceed).toHaveBeenCalledOnce();
  });
});
