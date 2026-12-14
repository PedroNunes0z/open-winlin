export interface SearchOptions {
  caseSensitive: boolean;
  regex: boolean;
}

export interface SearchMatch {
  start: number;
  end: number;
  text: string;
}

export interface SearchResult {
  matches: SearchMatch[];
  error: string | null;
}

export interface ReplaceAllResult {
  content: string;
  count: number;
  error: string | null;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function compileSearchRegex(
  query: string,
  options: SearchOptions,
): { regex: RegExp | null; error: string | null } {
  if (!query) return { regex: null, error: null };
  const source = options.regex ? query : escapeRegExp(query);
  const flags = options.caseSensitive ? 'g' : 'gi';
  try {
    return { regex: new RegExp(source, flags), error: null };
  } catch {
    return { regex: null, error: 'Expressão regular inválida.' };
  }
}

export function findMatches(
  content: string,
  query: string,
  options: SearchOptions,
  limit = 2000,
): SearchResult {
  if (!query) return { matches: [], error: null };
  const { regex, error } = compileSearchRegex(query, options);
  if (error || !regex) return { matches: [], error };

  const matches: SearchMatch[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const start = match.index;
    const text = match[0];
    const end = start + text.length;
    matches.push({ start, end, text });
    if (matches.length >= limit) break;
    if (text.length === 0) {
      regex.lastIndex += 1;
      if (regex.lastIndex > content.length) break;
    }
  }
  return { matches, error: null };
}

export function replaceSingleMatch(
  content: string,
  match: SearchMatch,
  query: string,
  replacement: string,
  options: SearchOptions,
): string {
  let replaced = replacement;
  if (options.regex) {
    const { regex } = compileSearchRegex(query, options);
    if (regex) {
      const single = new RegExp(regex.source, options.caseSensitive ? '' : 'i');
      replaced = match.text.replace(single, replacement);
    }
  }
  return content.slice(0, match.start) + replaced + content.slice(match.end);
}

export function replaceAllMatches(
  content: string,
  query: string,
  replacement: string,
  options: SearchOptions,
): ReplaceAllResult {
  if (!query) return { content, count: 0, error: null };
  const { regex, error } = compileSearchRegex(query, options);
  if (error || !regex) return { content, count: 0, error };

  let count = 0;
  const next = content.replace(regex, (...args) => {
    count += 1;
    if (!options.regex) return replacement;
    const full = args[0] as string;
    const single = new RegExp(regex.source, options.caseSensitive ? '' : 'i');
    return full.replace(single, replacement);
  });

  return { content: next, count, error: null };
}
