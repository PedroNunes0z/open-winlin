/**
 * Pré-formatação do Markdown no próprio editor.
 *
 * O texto continua sendo o do textarea (com todos os marcadores), mas cada
 * trecho ganha uma classificação para a camada de estilo por trás dele. A
 * classificação é sempre contígua: os tokens cobrem o documento inteiro, sem
 * perder caractere nenhum, para o espelho ficar alinhado ao textarea.
 *
 * Só valem estilos que não mudam a largura do texto (cor, peso de fonte
 * monoespaçada, itálico, sublinhado e fundo). Assim o cursor e a seleção do
 * textarea continuam caindo exatamente sobre o que está escrito.
 */

export type MarkdownEditKind =
  | 'plain'
  | 'syntax'
  | 'heading'
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'code-block'
  | 'quote'
  | 'link'
  | 'url'
  | 'list'
  | 'task'
  | 'rule';

export interface MarkdownEditToken {
  start: number;
  end: number;
  text: string;
  kind: MarkdownEditKind;
}

const FENCE = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const HEADING = /^( {0,3})(#{1,6})([ \t]+)(.*)$/;
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/;
const QUOTE = /^( {0,3})(>)([ \t]?)/;
const LIST = /^( {0,3})([-*+]|\d{1,9}[.)])([ \t]+)/;
const TASK = /^\[([ xX])\]([ \t]?)/;
const RULE = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const ALNUM = /[\p{L}\p{N}]/u;
const IMAGE = /^!\[([^\]\n]*)\]\(([^)\n]*)\)/;
const LINK = /^\[([^\]\n]*)\]\(([^)\n]*)\)/;

export function markdownEditTokens(source: string): MarkdownEditToken[] {
  const tokens: MarkdownEditToken[] = [];

  const push = (start: number, end: number, kind: MarkdownEditKind): void => {
    if (end <= start) return;
    const last = tokens[tokens.length - 1];
    if (last && last.end === start && last.kind === kind) {
      last.end = end;
      last.text += source.slice(start, end);
      return;
    }
    tokens.push({ start, end, text: source.slice(start, end), kind });
  };

  /** Ênfase, código e links dentro de uma linha. */
  const inline = (start: number, end: number, base: MarkdownEditKind): void => {
    let cursor = start;

    while (cursor < end) {
      const char = source[cursor];

      if (char === '`') {
        let run = 0;
        while (cursor + run < end && source[cursor + run] === '`') run += 1;
        const close = source.indexOf('`'.repeat(run), cursor + run);
        if (close !== -1 && close + run <= end) {
          push(cursor, cursor + run, 'syntax');
          push(cursor + run, close, 'code');
          push(close, close + run, 'syntax');
          cursor = close + run;
          continue;
        }
      }

      if (char === '*' || char === '_') {
        /* Sublinhado no meio de uma palavra (nome_do_arquivo) é texto. */
        const before = cursor > start ? source[cursor - 1] : '';
        if (!(char === '_' && ALNUM.test(before))) {
          let run = 0;
          while (cursor + run < end && source[cursor + run] === char && run < 3) run += 1;
          const marker = char.repeat(run);
          const close = source.indexOf(marker, cursor + run);
          const afterClose = close === -1 ? '' : source[close + run] ?? '';
          const valid =
            close > cursor + run &&
            close + run <= end &&
            !/\s/.test(source[cursor + run]) &&
            !/\s/.test(source[close - 1]) &&
            !(char === '_' && ALNUM.test(afterClose));
          if (valid) {
            push(cursor, cursor + run, 'syntax');
            push(cursor + run, close, run >= 2 ? 'bold' : 'italic');
            push(close, close + run, 'syntax');
            cursor = close + run;
            continue;
          }
        }
      }

      if (char === '~' && source.startsWith('~~', cursor)) {
        const close = source.indexOf('~~', cursor + 2);
        if (close > cursor + 2 && close + 2 <= end) {
          push(cursor, cursor + 2, 'syntax');
          push(cursor + 2, close, 'strike');
          push(close, close + 2, 'syntax');
          cursor = close + 2;
          continue;
        }
      }

      if (char === '!' && source[cursor + 1] === '[') {
        const match = IMAGE.exec(source.slice(cursor, end));
        if (match) {
          const textStart = cursor + 2;
          const textEnd = textStart + match[1].length;
          const urlStart = textEnd + 2;
          const urlEnd = urlStart + match[2].length;
          const finish = cursor + match[0].length;
          push(cursor, textStart, 'syntax');
          push(textStart, textEnd, 'link');
          push(textEnd, urlStart, 'syntax');
          push(urlStart, urlEnd, 'url');
          push(finish - 1, finish, 'syntax');
          cursor = finish;
          continue;
        }
      }

      if (char === '[') {
        const match = LINK.exec(source.slice(cursor, end));
        if (match) {
          const textStart = cursor + 1;
          const textEnd = textStart + match[1].length;
          const urlStart = textEnd + 2;
          const urlEnd = urlStart + match[2].length;
          const finish = cursor + match[0].length;
          push(cursor, textStart, 'syntax');
          push(textStart, textEnd, 'link');
          push(textEnd, urlStart, 'syntax');
          push(urlStart, urlEnd, 'url');
          push(finish - 1, finish, 'syntax');
          cursor = finish;
          continue;
        }
      }

      let next = cursor + 1;
      while (next < end) {
        const candidate = source[next];
        if (candidate === '`' || candidate === '*' || candidate === '_' || candidate === '~' || candidate === '[') {
          break;
        }
        if (candidate === '!' && source[next + 1] === '[') break;
        next += 1;
      }
      push(cursor, next, base);
      cursor = next;
    }
  };

  const lines = source.split('\n');
  let offset = 0;
  let fence: { char: string; size: number } | null = null;
  let setextUnderline = false;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const lineStart = offset;
    const lineEnd = offset + line.length;
    const hasNewline = index < lines.length - 1;
    offset = lineEnd + (hasNewline ? 1 : 0);

    const pushNewline = (): void => {
      if (hasNewline) push(lineEnd, lineEnd + 1, 'plain');
    };

    if (setextUnderline) {
      push(lineStart, lineEnd, 'syntax');
      setextUnderline = false;
      pushNewline();
      continue;
    }

    if (fence) {
      const close = FENCE.exec(line);
      if (close && close[2][0] === fence.char && close[2].length >= fence.size && !close[3].trim()) {
        push(lineStart, lineEnd, 'syntax');
        fence = null;
      } else {
        push(lineStart, lineEnd, 'code-block');
      }
      pushNewline();
      continue;
    }

    const open = FENCE.exec(line);
    if (open) {
      fence = { char: open[2][0], size: open[2].length };
      push(lineStart, lineEnd, 'syntax');
      pushNewline();
      continue;
    }

    if (!line.trim()) {
      push(lineStart, lineEnd, 'plain');
      pushNewline();
      continue;
    }

    if (RULE.test(line)) {
      push(lineStart, lineEnd, 'rule');
      pushNewline();
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const indent = heading[1].length;
      const hashes = heading[2].length;
      const space = heading[3].length;
      const contentStart = lineStart + indent + hashes + space;
      push(lineStart, lineStart + indent, 'plain');
      push(lineStart + indent, lineStart + indent + hashes, 'syntax');
      push(lineStart + indent + hashes, contentStart, 'plain');
      inline(contentStart, lineEnd, 'heading');
      pushNewline();
      continue;
    }

    let cursor = lineStart;
    let quoted = false;
    let quote = QUOTE.exec(source.slice(cursor, lineEnd));
    while (quote) {
      const indent = quote[1].length;
      const markerStart = cursor + indent;
      push(cursor, markerStart, 'plain');
      push(markerStart, markerStart + 1, 'syntax');
      push(markerStart + 1, markerStart + 1 + quote[3].length, 'plain');
      cursor = markerStart + 1 + quote[3].length;
      quoted = true;
      quote = QUOTE.exec(source.slice(cursor, lineEnd));
    }

    const list = LIST.exec(source.slice(cursor, lineEnd));
    if (list) {
      const indent = list[1].length;
      const markerStart = cursor + indent;
      const markerEnd = markerStart + list[2].length;
      push(cursor, markerStart, 'plain');
      push(markerStart, markerEnd, 'list');
      push(markerEnd, markerEnd + list[3].length, 'plain');

      let itemStart = markerEnd + list[3].length;
      const task = TASK.exec(source.slice(itemStart, lineEnd));
      if (task) {
        const boxEnd = itemStart + task[0].length - task[2].length;
        push(itemStart, boxEnd, 'task');
        push(boxEnd, boxEnd + task[2].length, 'plain');
        itemStart = boxEnd + task[2].length;
      }
      inline(itemStart, lineEnd, quoted ? 'quote' : 'plain');
    } else if (quoted) {
      inline(cursor, lineEnd, 'quote');
    } else {
      const nextLine = lines[index + 1];
      const underline = nextLine === undefined ? null : SETEXT.exec(nextLine);
      if (underline) {
        inline(cursor, lineEnd, 'heading');
        setextUnderline = true;
      } else {
        inline(cursor, lineEnd, 'plain');
      }
    }

    pushNewline();
  }

  return tokens;
}
