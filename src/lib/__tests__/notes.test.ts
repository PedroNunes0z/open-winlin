import { describe, expect, it } from 'vitest';
import {
  MAX_NOTE_HISTORY,
  formatNoteForDisk,
  isNoteHtmlEmpty,
  legacyNoteTitle,
  legacyTextToNoteHtml,
  noteHtmlToMarkdown,
  noteMatchesQuery,
  notePlainText,
  noteTextToHtml,
  noteTitleLabel,
  pushNoteSnapshot,
  type NoteSnapshot,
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

  it('escapa HTML malicioso ao converter notas antigas e limpa tags na busca', () => {
    const html = legacyTextToNoteHtml('Texto com <script>alert(1)</script> seguro');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    const note = {
      title: 'Lista de compras',
      text: '<p>Comprar <strong>café especial</strong></p><ul class="note-checklist"><li data-checked="false">Filtro</li></ul>',
    };
    expect(notePlainText(note.text)).toBe('Comprar café especial Filtro');
    expect(noteMatchesQuery(note, 'café')).toBe(true);
    expect(noteMatchesQuery(note, 'strong')).toBe(false);
    expect(noteMatchesQuery(note, 'compras')).toBe(true);
    expect(noteMatchesQuery(note, '')).toBe(true);
  });

  it('deduplica e limita o histórico de desfazer das notas', () => {
    let stack: NoteSnapshot[] = [];
    stack = pushNoteSnapshot(stack, { title: 'A', text: '<p>1</p>' });
    stack = pushNoteSnapshot(stack, { title: 'A', text: '<p>1</p>' });
    expect(stack).toHaveLength(1);

    for (let i = 0; i < MAX_NOTE_HISTORY + 15; i += 1) {
      stack = pushNoteSnapshot(stack, { title: 'A', text: `<p>${i}</p>` });
    }
    expect(stack).toHaveLength(MAX_NOTE_HISTORY);
    expect(stack[stack.length - 1].text).toBe(`<p>${MAX_NOTE_HISTORY + 14}</p>`);
  });
});
