import type { FileKind } from './formats';

export interface SmartEditResult {
  value: string;
  start: number;
  end: number;
}

const INDENT = '  ';

const PAIR_MAP: Record<FileKind, Record<string, string>> = {
  md: { '(': ')', '[': ']', '{': '}', '"': '"', '`': '`' },
  txt: { '(': ')', '[': ']', '{': '}', '"': '"', '`': '`' },
  json: { '{': '}', '[': ']', '"': '"' },
  xml: { '"': '"', "'": "'", '(': ')', '[': ']', '{': '}' },
  yaml: { '{': '}', '[': ']', '"': '"', "'": "'" },
  csv: { '"': '"' },
};

const WRAP_ONLY_MD: Record<string, string> = {
  '*': '*',
  '_': '_',
  '~': '~',
};

const CLOSERS = new Set([')', ']', '}', '"', "'", '`']);
const AFTER_OPEN_OK = /^[\s)\]}.,;:<>]?$/;
const WORD_CHAR = /[\p{L}\p{N}_]/u;

function lineBounds(value: string, pos: number): { lineStart: number; lineEnd: number; line: string } {
  const lineStart = value.lastIndexOf('\n', pos - 1) + 1;
  const nl = value.indexOf('\n', pos);
  const lineEnd = nl === -1 ? value.length : nl;
  return { lineStart, lineEnd, line: value.slice(lineStart, lineEnd) };
}

function leadingIndent(line: string): string {
  const match = line.match(/^[\t ]*/);
  return match ? match[0] : '';
}

function handleEnter(value: string, start: number, end: number, kind: FileKind): SmartEditResult | null {
  if (start !== end) return null;

  const { lineStart, line } = lineBounds(value, start);
  const before = value.slice(lineStart, start);
  const afterChar = value[start] ?? '';
  const prevChar = value[start - 1] ?? '';
  const indent = leadingIndent(line);

  /* Expande `{|}` ou `[|]` em bloco indentado (JSON, YAML, MD, TXT). */
  if (
    kind !== 'csv' &&
    ((prevChar === '{' && afterChar === '}') || (prevChar === '[' && afterChar === ']'))
  ) {
    const insert = `\n${indent}${INDENT}\n${indent}`;
    const next = value.slice(0, start) + insert + value.slice(end);
    const caret = start + 1 + indent.length + INDENT.length;
    return { value: next, start: caret, end: caret };
  }

  /* XML: expande `<tag>|</tag>` em bloco indentado. */
  if (kind === 'xml' && prevChar === '>' && value.slice(start, start + 2) === '</') {
    const insert = `\n${indent}${INDENT}\n${indent}`;
    const next = value.slice(0, start) + insert + value.slice(end);
    const caret = start + 1 + indent.length + INDENT.length;
    return { value: next, start: caret, end: caret };
  }

  /* Markdown / TXT: listas de tarefas, bullets, numeradas e citações. */
  if (kind === 'md' || kind === 'txt') {
    const taskMatch = before.match(/^(\s*)([-*+])\s+\[([ xX])\](\s+)(.*)$/);
    if (taskMatch) {
      const [, ws, bullet, , , rest] = taskMatch;
      if (!rest.trim() && value.slice(start, lineBounds(value, start).lineEnd).trim() === '') {
        const next = value.slice(0, lineStart) + value.slice(start);
        return { value: next, start: lineStart, end: lineStart };
      }
      const insert = `\n${ws}${bullet} [ ] `;
      const next = value.slice(0, start) + insert + value.slice(end);
      const caret = start + insert.length;
      return { value: next, start: caret, end: caret };
    }

    const bulletMatch = before.match(/^(\s*)([-*+])(\s+)(.*)$/);
    if (bulletMatch) {
      const [, ws, bullet, , rest] = bulletMatch;
      if (!rest.trim() && value.slice(start, lineBounds(value, start).lineEnd).trim() === '') {
        const next = value.slice(0, lineStart) + value.slice(start);
        return { value: next, start: lineStart, end: lineStart };
      }
      const insert = `\n${ws}${bullet} `;
      const next = value.slice(0, start) + insert + value.slice(end);
      const caret = start + insert.length;
      return { value: next, start: caret, end: caret };
    }

    const orderedMatch = before.match(/^(\s*)(\d+)([.)])(\s+)(.*)$/);
    if (orderedMatch) {
      const [, ws, numStr, punct, , rest] = orderedMatch;
      if (!rest.trim() && value.slice(start, lineBounds(value, start).lineEnd).trim() === '') {
        const next = value.slice(0, lineStart) + value.slice(start);
        return { value: next, start: lineStart, end: lineStart };
      }
      const nextNum = Number(numStr) + 1;
      const insert = `\n${ws}${nextNum}${punct} `;
      const next = value.slice(0, start) + insert + value.slice(end);
      const caret = start + insert.length;
      return { value: next, start: caret, end: caret };
    }

    const quoteMatch = before.match(/^(\s*(?:>\s*)+)(.*)$/);
    if (quoteMatch) {
      const [, prefix, rest] = quoteMatch;
      if (!rest.trim() && value.slice(start, lineBounds(value, start).lineEnd).trim() === '') {
        const next = value.slice(0, lineStart) + value.slice(start);
        return { value: next, start: lineStart, end: lineStart };
      }
      const cleanPrefix = prefix.replace(/\s*$/, ' ');
      const insert = `\n${cleanPrefix}`;
      const next = value.slice(0, start) + insert + value.slice(end);
      const caret = start + insert.length;
      return { value: next, start: caret, end: caret };
    }

    if (indent.length > 0) {
      const insert = `\n${indent}`;
      const next = value.slice(0, start) + insert + value.slice(end);
      const caret = start + insert.length;
      return { value: next, start: caret, end: caret };
    }
    return null;
  }

  /* JSON: mantém indentação e aprofunda após `{` ou `[`. */
  if (kind === 'json') {
    const trimmed = before.trimEnd();
    const extra = trimmed.endsWith('{') || trimmed.endsWith('[') ? INDENT : '';
    const insert = `\n${indent}${extra}`;
    if (insert === '\n') return null;
    const next = value.slice(0, start) + insert + value.slice(end);
    const caret = start + insert.length;
    return { value: next, start: caret, end: caret };
  }

  /* YAML: continua listas `- ` e aprofunda após `:`, `|` ou `>`. */
  if (kind === 'yaml') {
    const trimmed = before.trimEnd();
    const yamlListEmpty = before.match(/^(\s*)-\s*$/);
    if (yamlListEmpty && value.slice(start, lineBounds(value, start).lineEnd).trim() === '') {
      const next = value.slice(0, lineStart) + value.slice(start);
      return { value: next, start: lineStart, end: lineStart };
    }
    if (trimmed.endsWith(':') || trimmed.endsWith('|') || trimmed.endsWith('>')) {
      const insert = `\n${indent}${INDENT}`;
      const next = value.slice(0, start) + insert + value.slice(end);
      const caret = start + insert.length;
      return { value: next, start: caret, end: caret };
    }
    const yamlList = before.match(/^(\s*)-\s+\S/);
    if (yamlList) {
      const insert = `\n${yamlList[1]}- `;
      const next = value.slice(0, start) + insert + value.slice(end);
      const caret = start + insert.length;
      return { value: next, start: caret, end: caret };
    }
    if (indent.length > 0) {
      const insert = `\n${indent}`;
      const next = value.slice(0, start) + insert + value.slice(end);
      const caret = start + insert.length;
      return { value: next, start: caret, end: caret };
    }
    return null;
  }

  /* XML: aprofunda indentação após tag de abertura `<tag ...>` (não autofechada). */
  if (kind === 'xml') {
    const trimmed = before.trimEnd();
    const opensTag =
      /<([A-Za-z_][\w:.-]*)(?:\s+[^<>]*)?>$/.test(trimmed) &&
      !trimmed.endsWith('/>') &&
      !/<\/[^>]+>$/.test(trimmed) &&
      !trimmed.endsWith('-->') &&
      !trimmed.endsWith('?>');
    const extra = opensTag ? INDENT : '';
    const insert = `\n${indent}${extra}`;
    if (insert === '\n') return null;
    const next = value.slice(0, start) + insert + value.slice(end);
    const caret = start + insert.length;
    return { value: next, start: caret, end: caret };
  }

  return null;
}

function handleXmlAutoCloseTag(value: string, start: number, end: number): SmartEditResult | null {
  if (start !== end) return null;
  const { lineStart } = lineBounds(value, start);
  const before = value.slice(lineStart, start);
  /* Ignora tags de fechamento `</...`, autofechadas `.../`, comentários e declarações `<?` / `<!`. */
  if (before.endsWith('/')) return null;
  const match = before.match(/<([A-Za-z_][\w:.-]*)(?:\s+[^<>]*)?$/);
  if (!match) return null;
  const tag = match[1];
  const closing = `</${tag}>`;
  if (value.slice(start, start + closing.length) === closing) return null;
  const next = value.slice(0, start) + `>${closing}` + value.slice(end);
  const caret = start + 1;
  return { value: next, start: caret, end: caret };
}

function handleTab(value: string, start: number, end: number, shift: boolean, kind: FileKind): SmartEditResult | null {
  const firstLineStart = value.lastIndexOf('\n', start - 1) + 1;
  const endPos = end > start && value[end - 1] === '\n' ? end - 1 : end;
  const lastLineNl = value.indexOf('\n', endPos);
  const lastLineEnd = lastLineNl === -1 ? value.length : lastLineNl;
  const multiLine = value.slice(firstLineStart, lastLineEnd).includes('\n');

  /* Shift+Tab ou seleção em múltiplas linhas: indenta/desindenta bloco inteiro. */
  if (shift || multiLine) {
    const block = value.slice(firstLineStart, lastLineEnd);
    const lines = block.split('\n');
    let firstDelta = 0;
    let totalDelta = 0;
    const updated = lines.map((line, index) => {
      if (shift) {
        const match = line.match(/^(?: {1,2}|\t)/);
        if (!match) return line;
        const removed = match[0].length;
        if (index === 0) firstDelta = -removed;
        totalDelta -= removed;
        return line.slice(removed);
      }
      if (index === 0) firstDelta = INDENT.length;
      totalDelta += INDENT.length;
      return INDENT + line;
    });
    if (totalDelta === 0) return { value, start, end };
    const next = value.slice(0, firstLineStart) + updated.join('\n') + value.slice(lastLineEnd);
    const nextStart = Math.max(firstLineStart, start + firstDelta);
    const nextEnd = Math.max(nextStart, end + totalDelta);
    return { value: next, start: nextStart, end: nextEnd };
  }

  /* Em Markdown/TXT, Tab em item de lista aninha o item. */
  if (kind === 'md' || kind === 'txt') {
    const line = value.slice(firstLineStart, lastLineEnd);
    if (/^\s*(?:[-*+]|\d+[.)])\s/.test(line)) {
      const next = value.slice(0, firstLineStart) + INDENT + value.slice(firstLineStart);
      return { value: next, start: start + INDENT.length, end: end + INDENT.length };
    }
  }

  /* Insere 2 espaços na posição do cursor. */
  const next = value.slice(0, start) + INDENT + value.slice(end);
  const caret = start + INDENT.length;
  return { value: next, start: caret, end: caret };
}

function handleBackspace(value: string, start: number, end: number, kind: FileKind): SmartEditResult | null {
  if (start !== end || start === 0) return null;
  const pairs = PAIR_MAP[kind];
  const prev = value[start - 1];
  const nextChar = value[start];
  if (pairs[prev] && pairs[prev] === nextChar) {
    const next = value.slice(0, start - 1) + value.slice(start + 1);
    return { value: next, start: start - 1, end: start - 1 };
  }
  return null;
}

function handlePairKey(
  value: string,
  start: number,
  end: number,
  key: string,
  kind: FileKind,
): SmartEditResult | null {
  const pairs = PAIR_MAP[kind];
  const wrapClose = pairs[key] ?? (kind === 'md' ? WRAP_ONLY_MD[key] : undefined);

  /* Com seleção ativa, envolve o trecho selecionado. */
  if (start !== end && wrapClose) {
    const selected = value.slice(start, end);
    const next = value.slice(0, start) + key + selected + wrapClose + value.slice(end);
    return { value: next, start: start + 1, end: end + 1 };
  }

  if (start !== end) return null;

  const prev = value[start - 1] ?? '';
  const after = value[start] ?? '';

  /* Pula sobre o fechamento já existente se o usuário digitá-lo em seguida. */
  if (CLOSERS.has(key) && after === key && prev !== '\\') {
    const isSymmetric = key === '"' || key === "'" || key === '`';
    if (!isSymmetric || pairs[key] === key) {
      return { value, start: start + 1, end: start + 1 };
    }
  }

  /* Auto-fechamento de pares. */
  const close = pairs[key];
  if (!close || prev === '\\') return null;

  const isQuote = key === '"' || key === "'" || key === '`';
  if (isQuote) {
    if (WORD_CHAR.test(prev) || WORD_CHAR.test(after)) return null;
  } else if (!AFTER_OPEN_OK.test(after)) {
    return null;
  }

  const next = value.slice(0, start) + key + close + value.slice(end);
  return { value: next, start: start + 1, end: start + 1 };
}

/**
 * Calcula a assistência de escrita para um evento de teclado no editor.
 * Retorna `null` quando a tecla deve seguir o comportamento padrão do textarea.
 */
export function computeSmartEdit(
  event: KeyboardEvent,
  value: string,
  start: number,
  end: number,
  kind: FileKind,
): SmartEditResult | null {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return null;

  if (event.key === 'Enter' && !event.shiftKey) {
    return handleEnter(value, start, end, kind);
  }

  if (event.key === 'Tab') {
    return handleTab(value, start, end, event.shiftKey, kind);
  }

  if (event.key === 'Backspace' && !event.shiftKey) {
    return handleBackspace(value, start, end, kind);
  }

  if (event.key === '>' && kind === 'xml') {
    return handleXmlAutoCloseTag(value, start, end);
  }

  if (event.key.length === 1) {
    return handlePairKey(value, start, end, event.key, kind);
  }

  return null;
}
