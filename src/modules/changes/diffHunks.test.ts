import { describe, expect, it } from 'vitest';
import { computeHunks } from './diffHunks';

describe('computeHunks word spans', () => {
  it('marks only the changed word of a paired line, far into the line', () => {
    const a = ['const x = 1;', 'const total = price * qty + tax;'];
    const b = ['const x = 1;', 'const total = price * quantity + tax;'];
    const [h] = computeHunks(a, b);
    expect(h).toMatchObject({ o: 1, del: 1, n: 1, add: 1 });
    const [wa, wb] = [h.words[0]!.a, h.words[0]!.b];
    expect(a[1].slice(...wa)).toBe('qty');
    expect(b[1].slice(...wb)).toBe('quantity');
  });

  it('has no span for pure insertions', () => {
    const [h] = computeHunks(['a'], ['a', 'b']);
    expect(h.words).toEqual([]);
  });
});
