import { describe, expect, it } from 'vitest';
import { parseSvnStatus } from './svn';

describe('parseSvnStatus', () => {
  it('keeps a folder whose only change is a property (mergeinfo)', () => {
    const changes = parseSvnStatus(' M       server/dynamic/xsl\n');
    expect(changes).toEqual([
      {
        path: 'server/dynamic/xsl',
        status: 'modified',
        code: 'M',
        committable: true,
        propsOnly: true,
      },
    ]);
  });

  it('still reads item status in column 1', () => {
    const changes = parseSvnStatus('M       server/dynamic/widgets.xsl\n');
    expect(changes[0]).toMatchObject({ status: 'modified', code: 'M' });
  });
});
