import { describe, expect, it } from 'vitest';
import { findMatches, replaceAllMatches, replaceSingleMatch } from '../search-replace';

describe('search-replace', () => {
  it('encontra ocorrências literais respeitando maiúsculas/minúsculas', () => {
    const text = 'Prompt prompt PROMPT';
    expect(findMatches(text, 'prompt', { caseSensitive: false, regex: false }).matches).toHaveLength(3);
    expect(findMatches(text, 'prompt', { caseSensitive: true, regex: false }).matches).toEqual([
      { start: 7, end: 13, text: 'prompt' },
    ]);
  });

  it('suporta regex com grupos de captura na substituição', () => {
    const text = 'v1.2 e v2.5';
    const found = findMatches(text, 'v(\\d+)\\.(\\d+)', { caseSensitive: false, regex: true });
    expect(found.error).toBeNull();
    expect(found.matches.map((m) => m.text)).toEqual(['v1.2', 'v2.5']);

    const single = replaceSingleMatch(
      text,
      found.matches[0],
      'v(\\d+)\\.(\\d+)',
      'versão $1-$2',
      { caseSensitive: false, regex: true },
    );
    expect(single).toBe('versão 1-2 e v2.5');

    const all = replaceAllMatches(text, 'v(\\d+)\\.(\\d+)', '[$1.$2]', {
      caseSensitive: false,
      regex: true,
    });
    expect(all).toEqual({ content: '[1.2] e [2.5]', count: 2, error: null });
  });

  it('trata substituição literal sem interpretar $& ou $1', () => {
    const res = replaceAllMatches('valor: X', 'X', '$100 ($&)', {
      caseSensitive: true,
      regex: false,
    });
    expect(res).toEqual({ content: 'valor: $100 ($&)', count: 1, error: null });
  });

  it('retorna erro amigável em regex inválida e evita loop em match vazio', () => {
    expect(findMatches('abc', '[unclosed', { caseSensitive: false, regex: true }).error).toBeTruthy();
    const zeroWidth = findMatches('ab', '^', { caseSensitive: false, regex: true });
    expect(zeroWidth.error).toBeNull();
    expect(zeroWidth.matches.length).toBe(1);
  });
});
