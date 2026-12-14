export type DiffLineType = 'same' | 'add' | 'remove';

export interface DiffLine {
  type: DiffLineType;
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface DiffStats {
  added: number;
  removed: number;
}

function splitLines(text: string): string[] {
  if (!text) return [];
  return text.replace(/\r\n/g, '\n').split('\n');
}

/**
 * Calcula um diff linha a linha entre `before` e `after`.
 * Usa LCS para arquivos de tamanho normal e fallback rápido se o produto
 * de linhas for muito alto, garantindo que a interface nunca trave.
 */
export function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = splitLines(before);
  const b = splitLines(after);

  if (a.length === 0 && b.length === 0) return [];

  /* Corta prefixo e sufixo idênticos para reduzir o tamanho da matriz LCS. */
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const out: DiffLine[] = [];
  for (let i = 0; i < prefix; i += 1) {
    out.push({ type: 'same', text: a[i], oldLine: i + 1, newLine: i + 1 });
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);

  if (midA.length * midB.length > 400_000) {
    /* Fallback linear para arquivos muito grandes. */
    midA.forEach((line, i) => {
      out.push({ type: 'remove', text: line, oldLine: prefix + i + 1, newLine: null });
    });
    midB.forEach((line, j) => {
      out.push({ type: 'add', text: line, oldLine: null, newLine: prefix + j + 1 });
    });
  } else {
    const m = midA.length;
    const n = midB.length;
    const dp = new Uint32Array((m + 1) * (n + 1));
    const cols = n + 1;
    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        if (midA[i] === midB[j]) {
          dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
        } else {
          const down = dp[(i + 1) * cols + j];
          const right = dp[i * cols + (j + 1)];
          dp[i * cols + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        out.push({
          type: 'same',
          text: midA[i],
          oldLine: prefix + i + 1,
          newLine: prefix + j + 1,
        });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
        out.push({ type: 'remove', text: midA[i], oldLine: prefix + i + 1, newLine: null });
        i += 1;
      } else {
        out.push({ type: 'add', text: midB[j], oldLine: null, newLine: prefix + j + 1 });
        j += 1;
      }
    }
    while (i < m) {
      out.push({ type: 'remove', text: midA[i], oldLine: prefix + i + 1, newLine: null });
      i += 1;
    }
    while (j < n) {
      out.push({ type: 'add', text: midB[j], oldLine: null, newLine: prefix + j + 1 });
      j += 1;
    }
  }

  for (let s = 0; s < suffix; s += 1) {
    const ai = a.length - suffix + s;
    const bi = b.length - suffix + s;
    out.push({ type: 'same', text: a[ai], oldLine: ai + 1, newLine: bi + 1 });
  }

  return out;
}

export function diffStats(lines: DiffLine[]): DiffStats {
  let added = 0;
  let removed = 0;
  for (const line of lines) {
    if (line.type === 'add') added += 1;
    else if (line.type === 'remove') removed += 1;
  }
  return { added, removed };
}
