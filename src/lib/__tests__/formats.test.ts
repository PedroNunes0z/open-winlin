import { describe, expect, it } from 'vitest';
import {
  ensureFileName,
  fileKind,
  formatJsonText,
  formatMarkdownText,
  minifyJsonText,
  parseCsv,
  stripFileExtension,
  unparseCsv,
  validateFile,
} from '../formats';
import { computeSmartEdit } from '../smart-edit';

describe('formats', () => {
  it('identifica e ajusta extensões de arquivo', () => {
    expect(fileKind('notas.md')).toBe('md');
    expect(fileKind('dados.yml')).toBe('yaml');
    expect(fileKind('config.JSON')).toBe('json');
    expect(fileKind('sem-extensao')).toBe('txt');
    expect(stripFileExtension('prompt.md')).toBe('prompt');
    expect(ensureFileName('config', 'json')).toBe('config.json');
    expect(ensureFileName('config.json', 'json')).toBe('config.json');
  });

  it('valida JSON, YAML e XML corretamente', () => {
    expect(validateFile('json', '{"ok": true}').ok).toBe(true);
    expect(validateFile('json', '{"ok": }').ok).toBe(false);
    expect(validateFile('yaml', 'chave: valor\n').ok).toBe(true);
    expect(validateFile('xml', '<root><item>1</item></root>').ok).toBe(true);
    expect(validateFile('xml', '<root><item></root>').ok).toBe(false);
  });

  it('formata e minifica JSON e limpa Markdown', () => {
    expect(formatJsonText('{"a":1}')).toBe('{\n  "a": 1\n}\n');
    expect(minifyJsonText('{\n  "a": 1\n}')).toBe('{"a":1}');
    expect(formatMarkdownText('# Titulo\n\n\n\nTexto   \n')).toBe('# Titulo\n\nTexto\n');
  });

  it('faz parse e unparse de CSV preservando colunas', () => {
    const parsed = parseCsv('nome,nota\nAna,10\nJoão,9');
    expect(parsed.rows).toEqual([
      ['nome', 'nota'],
      ['Ana', '10'],
      ['João', '9'],
    ]);
    expect(unparseCsv(parsed.rows)).toContain('Ana,10');
  });
});

const keyEvent = (key: string) =>
  ({
    key,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
  }) as unknown as KeyboardEvent;

describe('smart-edit', () => {
  it('continua lista de tarefas ao pressionar Enter', () => {
    const text = '- [ ] Primeira tarefa';
    const result = computeSmartEdit(keyEvent('Enter'), text, text.length, text.length, 'md');
    expect(result?.value).toBe('- [ ] Primeira tarefa\n- [ ] ');
  });

  it('expande chaves em bloco indentado no JSON', () => {
    const text = '{}';
    const result = computeSmartEdit(keyEvent('Enter'), text, 1, 1, 'json');
    expect(result).toEqual({ value: '{\n  \n}', start: 4, end: 4 });
  });
});
