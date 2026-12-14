import { describe, expect, it } from 'vitest';
import { computeLineDiff, diffStats } from '../diff';

describe('diff', () => {
  it('identifica linhas iguais, removidas e adicionadas', () => {
    const before = 'linha 1\nlinha 2\nlinha 3';
    const after = 'linha 1\nlinha 2 editada\nlinha 3\nlinha 4';
    const diff = computeLineDiff(before, after);

    expect(diff.map((d) => `${d.type}:${d.text}`)).toEqual([
      'same:linha 1',
      'remove:linha 2',
      'add:linha 2 editada',
      'same:linha 3',
      'add:linha 4',
    ]);
    expect(diffStats(diff)).toEqual({ added: 2, removed: 1 });
  });

  it('retorna somente linhas iguais para textos idênticos', () => {
    const diff = computeLineDiff('a\nb', 'a\nb');
    expect(diffStats(diff)).toEqual({ added: 0, removed: 0 });
    expect(diff).toHaveLength(2);
  });
});
