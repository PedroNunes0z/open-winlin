import { describe, expect, it } from 'vitest';
import { buildMarkdownHtml, exportOptionsForKind } from '../export';
import { extractMarkdownHeadings, extractTaskLines } from '../markdown';
import { markdownEditTokens } from '../markdown-edit';

describe('markdown-edit', () => {
  it('tokeniza títulos, negrito, código inline e blocos de código sem perder caracteres', () => {
    const source = '# Título\n\nTexto com **negrito** e `code`.\n\n```js\nconst x = 1;\n```\n';
    const tokens = markdownEditTokens(source);

    expect(tokens.map((t) => t.text).join('')).toBe(source);
    expect(tokens.some((t) => t.kind === 'heading')).toBe(true);
    expect(tokens.some((t) => t.kind === 'bold' && t.text === 'negrito')).toBe(true);
    expect(tokens.some((t) => t.kind === 'code' && t.text === 'code')).toBe(true);
    expect(tokens.some((t) => t.kind === 'code-block')).toBe(true);
  });
});

describe('markdown helpers', () => {
  it('extrai cabeçalhos e linhas de tarefas ignorando blocos de código', () => {
    const md = [
      '# Guia',
      '- [ ] Tarefa 1',
      '```md',
      '## Ignorado',
      '- [x] Também ignorado',
      '```',
      '## Seção Final',
      '- [x] Concluída',
    ].join('\n');

    expect(extractMarkdownHeadings(md).map((h) => ({ level: h.level, text: h.text }))).toEqual([
      { level: 1, text: 'Guia' },
      { level: 2, text: 'Seção Final' },
    ]);
    expect(extractTaskLines(md)).toEqual([1, 7]);
  });
});

describe('export', () => {
  it('oferece formatos adequados por tipo de arquivo', () => {
    expect(exportOptionsForKind('md').map((o) => o.id)).toContain('html');
    expect(exportOptionsForKind('md').map((o) => o.id)).toContain('pdf');
    expect(exportOptionsForKind('json').map((o) => o.id)).toContain('yaml');
    expect(exportOptionsForKind('yaml').map((o) => o.id)).toContain('json');
    expect(exportOptionsForKind('csv').map((o) => o.id)).toContain('json');
  });

  it('gera documento HTML escapando o título', () => {
    const html = buildMarkdownHtml({
      title: 'Teste <script>',
      bodyHtml: '<p>Conteúdo</p>',
      source: 'Conteúdo',
    });
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('<p>Conteúdo</p>');
  });
});
