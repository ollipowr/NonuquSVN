import { describe, expect, it } from 'vitest';
import { propertyDiffHunks } from './useWorkingCopyDiff';

describe('propertyDiffHunks', () => {
  it('rewrites svn property hunk headers into @@ hunks', () => {
    const svn = 'Property changes on: .\n## -0,0 +1 ##\n+graft\n';
    expect(propertyDiffHunks(svn)).toBe(
      'Property changes on: .\n@@ -0,0 +1 @@\n+graft\n',
    );
  });
});
