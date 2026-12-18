import { describe, expect, it } from 'vitest';
import { mergeinfoDiff } from './useWorkingCopyDiff';

describe('mergeinfoDiff', () => {
  it('marks only the source line whose revisions changed', () => {
    const before = '/vls/trunk:1-5\n/branches/x:9\n';
    const after = '/vls/trunk:1-7\n/branches/x:9\n';
    expect(mergeinfoDiff(before, after).split('\n')).toEqual([
      '@@ -1,2 +1,2 @@',
      ' /branches/x:9',
      '-/vls/trunk:1-5',
      '+/vls/trunk:1-7',
    ]);
  });

  it('returns nothing when the mergeinfo is unchanged', () => {
    expect(mergeinfoDiff('/vls/trunk:1\n', '/vls/trunk:1\n')).toBe('');
  });
});
