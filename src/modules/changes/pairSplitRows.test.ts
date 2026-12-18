import { describe, expect, it } from 'vitest';
import { pairSplitRows } from './DiffView';

const row = (cls: string) => ({ cls });

describe('pairSplitRows', () => {
  it('puts a deleted line and its replacement on the same display row', () => {
    const rows = [row(''), row('svn-diff-del'), row('svn-diff-add'), row('')];
    expect(pairSplitRows(rows)).toEqual([
      [0, 0],
      [1, 2],
      [3, 3],
    ]);
  });

  it('leaves the shorter side empty when the blocks differ in length', () => {
    const rows = [
      row('svn-diff-del'),
      row('svn-diff-del'),
      row('svn-diff-add'),
    ];
    expect(pairSplitRows(rows)).toEqual([
      [0, 2],
      [1, -1],
    ]);
  });
});
