import { describe, expect, it } from 'vitest';
import {
  formatNoteForDisk,
  isNoteHtmlEmpty,
  legacyNoteTitle,
  legacyTextToNoteHtml,
  noteHtmlToMarkdown,
  noteTextToHtml,
  noteTitleLabel,
} from '../notes';

describe('notes', () => {
  it('extrai título de notas antigas sem marcação Markdown', () => {
    expect(legacyNoteTitle('## Reunião semanal\n\n- Pauta 1')).toBe('Reunião semanal');
    expect(legacyNoteTitle('- [ ] Comprar café\n- Pão')).toBe('Comprar café');
    expect(legacyNoteTitle('   \n  ')).toBe('');
    expect(noteTitleLabel('')).toBe('Sem título');
    expect(noteTitleLabel('  Ideias  ')).toBe('Ideias');
  });

  it('converte Markdown legado em HTML editável com checklist visual', () => {
    const html = legacyTextToNoteHtml(
      '## Lista\n\nTexto **forte** e *itálico*\n- [ ] Pendente\n- [x] Feito\n- Item',
    );
    expect(html).toContain('<h2>Lista</h2>');
    expect(html).toContain('<strong>forte</strong>');
    expect(html).toContain('<em>itálico</em>');
    expect(html).toContain('<ul class="note-checklist"><li data-checked="false">Pendente</li><li data-checked="true">Feito</li></ul>');
    expect(html).toContain('<ul><li>Item</li></ul>');
  });

  it('identifica nota vazia e preserva HTML na conversão', () => {
    expect(isNoteHtmlEmpty('')).toBe(true);
    expect(isNoteHtmlEmpty('<p><br></p>')).toBe(true);
    expect(isNoteHtmlEmpty('<p>Oi</p>')).toBe(false);
    expect(isNoteHtmlEmpty('<ul class="note-checklist"><li data-checked="false"></li></ul>')).toBe(false);
    expect(noteTextToHtml('<p>Olá <strong>mundo</strong></p>')).toBe('<p>Olá <strong>mundo</strong></p>');
  });

  it('formata nota visual como Markdown limpo para gravação no disco', () => {
    const md = noteHtmlToMarkdown(
      '<h2>Resumo</h2><p>Texto <strong>importante</strong> e <em>claro</em></p><ul class="note-checklist"><li data-checked="true">Feito</li><li data-checked="false">Pendente</li></ul>',
    );
    expect(md).toContain('## Resumo');
    expect(md).toContain('Texto **importante** e *claro*');
    expect(md).toContain('- [x] Feito');
    expect(md).toContain('- [ ] Pendente');
    expect(formatNoteForDisk({ title: 'Plano', text: '<p>Passo 1</p>' })).toBe('# Plano\n\nPasso 1\n');
  });
});
