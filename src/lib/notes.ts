import DOMPurify from 'dompurify';
import type { Note } from './types';

const ALLOWED_TAGS = [
  'p',
  'div',
  'br',
  'h1',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'blockquote',
  'span',
];

const ALLOWED_ATTR = ['class', 'data-checked'];

const HTML_TAG_RE = /<(?:p|div|br|h[1-6]|ul|ol|li|strong|b|em|i|u|s|del|blockquote)\b/i;

export function escapeNoteHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function looksLikeNoteHtml(text: string): boolean {
  return HTML_TAG_RE.test(text);
}

/** Remove tags/atributos fora da lista segura; mantém apenas checklist como classe. */
export function sanitizeNoteHtml(html: string): string {
  if (!html) return '';
  if (!DOMPurify.isSupported) return html;
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    KEEP_CONTENT: true,
  });
  if (typeof document === 'undefined') return clean;
  const wrapper = document.createElement('div');
  wrapper.innerHTML = clean;
  for (const el of wrapper.querySelectorAll('[class]')) {
    if (el.tagName === 'UL' && el.classList.contains('note-checklist')) {
      el.className = 'note-checklist';
    } else {
      el.removeAttribute('class');
    }
  }
  return wrapper.innerHTML;
}

/** Extrai o título de uma nota antiga em Markdown/texto puro (sem `title`). */
export function legacyNoteTitle(text: string): string {
  const first = text.split(/\r?\n/).find((line) => line.trim());
  if (!first) return '';
  return first
    .trim()
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[-*+]\s*(\[[ xX]\]\s*)?/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/\*\*|__|~~|`/g, '')
    .trim();
}

export function noteTitleLabel(title: string): string {
  return title.trim() || 'Sem título';
}

/** Texto simples sem tags HTML nem entidades, para busca na lista de notas. */
export function notePlainText(text: string): string {
  if (!text) return '';
  if (!looksLikeNoteHtml(text)) return text;
  return decodeEntities(
    text
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(?:p|div|li|h[1-6]|blockquote)>/gi, ' ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export function noteMatchesQuery(
  note: Pick<Note, 'title' | 'text'>,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  if (note.title.toLowerCase().includes(needle)) return true;
  return notePlainText(note.text).toLowerCase().includes(needle);
}

export const MAX_NOTE_HISTORY = 50;

export interface NoteSnapshot {
  title: string;
  text: string;
}

/** Mantém o histórico de desfazer/refazer de uma nota com limite fixo. */
export function pushNoteSnapshot(stack: NoteSnapshot[], snapshot: NoteSnapshot): NoteSnapshot[] {
  const last = stack[stack.length - 1];
  if (last && last.title === snapshot.title && last.text === snapshot.text) return stack;
  return [...stack.slice(-(MAX_NOTE_HISTORY - 1)), snapshot];
}

function inlineMarkdownToHtml(raw: string): string {
  let out = escapeNoteHtml(raw);
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  out = out.replace(/~~([^~]+)~~/g, '<s>$1</s>');
  out = out.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
  out = out.replace(/(?<!_)_([^_\n]+)_(?!_)/g, '<em>$1</em>');
  out = out.replace(/`([^`\n]+)`/g, '$1');
  return out;
}

/** Converte notas antigas em Markdown/texto puro para HTML editável no editor visual. */
export function legacyTextToNoteHtml(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let listMode: 'ul' | 'ol' | 'check' | null = null;

  const closeList = () => {
    if (!listMode) return;
    out.push(listMode === 'ol' ? '</ol>' : '</ul>');
    listMode = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      closeList();
      continue;
    }

    const checkMatch = /^[-*+]\s+\[([ xX])\]\s*(.*)$/.exec(trimmed);
    if (checkMatch) {
      if (listMode !== 'check') {
        closeList();
        out.push('<ul class="note-checklist">');
        listMode = 'check';
      }
      const checked = checkMatch[1].toLowerCase() === 'x';
      out.push(`<li data-checked="${checked}">${inlineMarkdownToHtml(checkMatch[2])}</li>`);
      continue;
    }

    const bulletMatch = /^[-*+]\s+(.*)$/.exec(trimmed);
    if (bulletMatch) {
      if (listMode !== 'ul') {
        closeList();
        out.push('<ul>');
        listMode = 'ul';
      }
      out.push(`<li>${inlineMarkdownToHtml(bulletMatch[1])}</li>`);
      continue;
    }

    const orderedMatch = /^\d+[.)]\s+(.*)$/.exec(trimmed);
    if (orderedMatch) {
      if (listMode !== 'ol') {
        closeList();
        out.push('<ol>');
        listMode = 'ol';
      }
      out.push(`<li>${inlineMarkdownToHtml(orderedMatch[1])}</li>`);
      continue;
    }

    closeList();

    const headingMatch = /^#{1,6}\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      out.push(`<h2>${inlineMarkdownToHtml(headingMatch[1])}</h2>`);
      continue;
    }

    const quoteMatch = /^>\s*(.*)$/.exec(trimmed);
    if (quoteMatch) {
      out.push(`<blockquote>${inlineMarkdownToHtml(quoteMatch[1])}</blockquote>`);
      continue;
    }

    out.push(`<p>${inlineMarkdownToHtml(rawLine)}</p>`);
  }

  closeList();
  return out.join('');
}

export function noteTextToHtml(text: string): string {
  if (!text.trim()) return '';
  if (looksLikeNoteHtml(text)) return sanitizeNoteHtml(text);
  return legacyTextToNoteHtml(text);
}

/** Verifica se o HTML do editor representa uma nota visualmente vazia. */
export function isNoteHtmlEmpty(html: string): boolean {
  const plain = html
    .replace(/<br\s*\/?>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return plain.length === 0 && !/<li\b/i.test(html);
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function inlineHtmlToMarkdown(html: string): string {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**')
      .replace(/<(?:em|i)\b[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*')
      .replace(/<(?:s|del)\b[^>]*>([\s\S]*?)<\/(?:s|del)>/gi, '~~$1~~')
      .replace(/<[^>]+>/g, ''),
  );
}

/** Serializa uma nota visual em Markdown limpo para gravação em `notas/*.md`. */
export function noteHtmlToMarkdown(text: string): string {
  if (!text.trim()) return '';
  if (!looksLikeNoteHtml(text)) return text;

  let out = text.replace(/\r?\n/g, '');
  out = out.replace(/<ul\b[^>]*class="[^"]*note-checklist[^"]*"[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner: string) => {
    const items: string[] = [];
    inner.replace(/<li\b([^>]*)>([\s\S]*?)<\/li>/gi, (_m, attrs: string, body: string) => {
      const checked = /data-checked="true"/i.test(attrs);
      items.push(`- [${checked ? 'x' : ' '}] ${inlineHtmlToMarkdown(body).trim()}`);
      return '';
    });
    return `${items.join('\n')}\n\n`;
  });
  out = out.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner: string) => {
    const items: string[] = [];
    inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, body: string) => {
      items.push(`- ${inlineHtmlToMarkdown(body).trim()}`);
      return '';
    });
    return `${items.join('\n')}\n\n`;
  });
  out = out.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner: string) => {
    const items: string[] = [];
    let index = 1;
    inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, body: string) => {
      items.push(`${index}. ${inlineHtmlToMarkdown(body).trim()}`);
      index += 1;
      return '';
    });
    return `${items.join('\n')}\n\n`;
  });
  out = out.replace(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level: string, body: string) => {
    return `${'#'.repeat(Number(level))} ${inlineHtmlToMarkdown(body).trim()}\n\n`;
  });
  out = out.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, body: string) => {
    const lines = inlineHtmlToMarkdown(body).split('\n').map((line) => `> ${line}`);
    return `${lines.join('\n')}\n\n`;
  });
  out = out.replace(/<(?:p|div)\b[^>]*>([\s\S]*?)<\/(?:p|div)>/gi, (_, body: string) => {
    const content = inlineHtmlToMarkdown(body);
    return content.trim() ? `${content}\n\n` : '\n';
  });
  return inlineHtmlToMarkdown(out).replace(/\n{3,}/g, '\n\n').trim();
}

export function formatNoteForDisk(note: Pick<Note, 'title' | 'text'>): string {
  const title = note.title.trim();
  const body = noteHtmlToMarkdown(note.text);
  if (title && body) return `# ${title}\n\n${body}\n`;
  if (title) return `# ${title}\n`;
  return body ? `${body}\n` : '';
}
