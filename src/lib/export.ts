import katexCss from 'katex/dist/katex.min.css?raw';
import { dump as dumpYaml, load as loadYaml } from 'js-yaml';
import { parse as parseJsonc } from 'jsonc-parser';
import Papa from 'papaparse';
import { fileKindInfo, stripFileExtension, type FileKind } from './formats';
import { renderMarkdown } from './markdown';
import { saveTextAs } from './native';

export type ExportFormatId = 'original' | 'html' | 'pdf' | 'txt' | 'json' | 'yaml';

export interface ExportOption {
  id: ExportFormatId;
  label: string;
  extension: string;
  description: string;
  iconKind: FileKind | 'html' | 'pdf';
}

interface HtmlExportOptions {
  title: string;
  bodyHtml: string;
  source: string;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char,
  );
}

/** Formatos de exportação oferecidos conforme o tipo do arquivo atual. */
export function exportOptionsForKind(kind: FileKind): ExportOption[] {
  const info = fileKindInfo(kind);
  const original: ExportOption = {
    id: 'original',
    label: info.label,
    extension: info.extension,
    description: `Salva o arquivo original em .${info.extension}.`,
    iconKind: kind,
  };

  if (kind === 'md') {
    return [
      original,
      {
        id: 'html',
        label: 'HTML',
        extension: 'html',
        description: 'Página web autônoma com formatação e estilos embutidos.',
        iconKind: 'html',
      },
      {
        id: 'pdf',
        label: 'PDF',
        extension: 'pdf',
        description: 'Abre o diálogo de impressão para salvar como PDF.',
        iconKind: 'pdf',
      },
      {
        id: 'txt',
        label: 'Texto simples',
        extension: 'txt',
        description: 'Exporta o conteúdo como arquivo .txt.',
        iconKind: 'txt',
      },
    ];
  }

  if (kind === 'csv') {
    return [
      original,
      {
        id: 'json',
        label: 'JSON',
        extension: 'json',
        description: 'Converte as linhas da tabela em um array JSON formatado.',
        iconKind: 'json',
      },
      {
        id: 'html',
        label: 'HTML',
        extension: 'html',
        description: 'Tabela estilizada em um arquivo .html autônomo.',
        iconKind: 'html',
      },
      {
        id: 'pdf',
        label: 'PDF',
        extension: 'pdf',
        description: 'Imprime ou salva a tabela em formato PDF.',
        iconKind: 'pdf',
      },
    ];
  }

  if (kind === 'json') {
    return [
      original,
      {
        id: 'yaml',
        label: 'YAML',
        extension: 'yaml',
        description: 'Converte a estrutura JSON para YAML legível.',
        iconKind: 'yaml',
      },
      {
        id: 'html',
        label: 'HTML',
        extension: 'html',
        description: 'Código formatado em página .html pronta para leitura.',
        iconKind: 'html',
      },
      {
        id: 'pdf',
        label: 'PDF',
        extension: 'pdf',
        description: 'Imprime ou salva o documento em formato PDF.',
        iconKind: 'pdf',
      },
    ];
  }

  if (kind === 'yaml') {
    return [
      original,
      {
        id: 'json',
        label: 'JSON',
        extension: 'json',
        description: 'Converte a estrutura YAML para JSON formatado.',
        iconKind: 'json',
      },
      {
        id: 'html',
        label: 'HTML',
        extension: 'html',
        description: 'Código formatado em página .html pronta para leitura.',
        iconKind: 'html',
      },
      {
        id: 'pdf',
        label: 'PDF',
        extension: 'pdf',
        description: 'Imprime ou salva o documento em formato PDF.',
        iconKind: 'pdf',
      },
    ];
  }

  // txt e xml
  return [
    original,
    {
      id: 'html',
      label: 'HTML',
      extension: 'html',
      description: 'Documento .html autônomo pronto para compartilhar.',
      iconKind: 'html',
    },
    {
      id: 'pdf',
      label: 'PDF',
      extension: 'pdf',
      description: 'Abre o diálogo de impressão para salvar como PDF.',
      iconKind: 'pdf',
    },
  ];
}

function buildCsvTableHtml(content: string): string {
  const parsed = Papa.parse<string[]>(content, { skipEmptyLines: 'greedy' });
  const rows = parsed.data;
  if (!rows.length) return `<pre>${escapeHtml(content)}</pre>`;
  const [header, ...body] = rows;
  const th = header.map((cell) => `<th>${escapeHtml(cell ?? '')}</th>`).join('');
  const trs = body
    .map((row) => `<tr>${header.map((_, i) => `<td>${escapeHtml(row[i] ?? '')}</td>`).join('')}</tr>`)
    .join('\n');
  return `<table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>`;
}

function buildBodyHtml(kind: FileKind, content: string, title: string, refs: string[]): string {
  if (kind === 'md') return renderMarkdown(content, refs);
  if (kind === 'csv') return `<h1>${escapeHtml(title)}</h1>\n${buildCsvTableHtml(content)}`;
  if (kind === 'txt') {
    const paragraphs = content
      .split(/\n{2,}/)
      .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
      .join('\n');
    return `<h1>${escapeHtml(title)}</h1>\n${paragraphs}`;
  }
  return `<h1>${escapeHtml(title)}</h1>\n<pre><code>${escapeHtml(content)}</code></pre>`;
}

/** Executa a exportação de um arquivo no formato escolhido. */
export async function exportPromptFile(options: {
  name: string;
  kind: FileKind;
  content: string;
  format: ExportFormatId;
  refs?: string[];
}): Promise<void> {
  const { name, kind, content, format, refs = [] } = options;
  const info = fileKindInfo(kind);
  const baseName = stripFileExtension(name) || name || 'documento';

  if (format === 'original') {
    const fileName = name.includes('.') ? name : `${baseName}.${info.extension}`;
    await saveTextAs(content, fileName);
    return;
  }

  if (format === 'txt') {
    await saveTextAs(content, `${baseName}.txt`);
    return;
  }

  if (format === 'json') {
    if (kind === 'csv') {
      const parsed = Papa.parse<Record<string, string>>(content, { header: true, skipEmptyLines: 'greedy' });
      await saveTextAs(`${JSON.stringify(parsed.data, null, 2)}\n`, `${baseName}.json`);
      return;
    }
    if (kind === 'yaml') {
      const data = loadYaml(content);
      await saveTextAs(`${JSON.stringify(data ?? null, null, 2)}\n`, `${baseName}.json`);
      return;
    }
    await saveTextAs(content, `${baseName}.json`);
    return;
  }

  if (format === 'yaml') {
    const errors: { error: number; offset: number; length: number }[] = [];
    const data = parseJsonc(content, errors, { allowTrailingComma: true });
    if (errors.length > 0) throw new Error('JSON inválido para converter em YAML.');
    await saveTextAs(dumpYaml(data, { indent: 2, lineWidth: 100 }), `${baseName}.yaml`);
    return;
  }

  const bodyHtml = buildBodyHtml(kind, content, baseName, refs);

  if (format === 'html') {
    const doc = buildMarkdownHtml({ title: baseName, bodyHtml, source: content });
    await saveTextAs(doc, `${baseName}.html`);
    return;
  }

  if (format === 'pdf') {
    await printMarkdownPdf(baseName, bodyHtml);
  }
}

/** Documento HTML autônomo: estilos essenciais embutidos, sem depender do app. */
export function buildMarkdownHtml({ title, bodyHtml, source }: HtmlExportOptions): string {
  const heading = escapeHtml(title || 'Documento');
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading}</title>
<style>
${katexCss}
:root { color-scheme: light; }
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 48px 24px 72px;
  background: #fbfbf6;
  color: #191d19;
  font-family: Georgia, 'Iowan Old Style', 'Times New Roman', serif;
  font-size: 16px;
  line-height: 1.7;
}
main { max-width: 72ch; margin: 0 auto; }
h1, h2, h3, h4, h5, h6 { line-height: 1.22; font-weight: 600; margin: 1.6em 0 0.6em; }
h1 { font-size: 2em; margin-top: 0; }
h2 { font-size: 1.5em; border-bottom: 1px solid #dcded2; padding-bottom: 0.25em; }
h3 { font-size: 1.22em; }
p, ul, ol, blockquote, pre, table { margin: 0 0 1em; }
a { color: #1f6449; }
blockquote { margin-left: 0; padding: 0.2em 1em; border-left: 3px solid #c9d6c6; color: #5d6558; }
pre {
  padding: 12px 14px;
  overflow-x: auto;
  border: 1px solid #dcded2;
  border-radius: 6px;
  background: #f4f5ee;
  font-family: 'Cascadia Code', Consolas, monospace;
  font-size: 13px;
  line-height: 1.55;
}
code { font-family: 'Cascadia Code', Consolas, monospace; font-size: 0.9em; }
:not(pre) > code { padding: 1px 4px; border-radius: 3px; background: #eceee3; }
img, svg { max-width: 100%; height: auto; }
table { border-collapse: collapse; width: 100%; font-size: 14px; }
th, td { border: 1px solid #dcded2; padding: 6px 10px; text-align: left; vertical-align: top; }
th { background: #f4f5ee; }
hr { border: 0; height: 1px; background: #dcded2; margin: 2em 0; }
li > input[type='checkbox'] { margin-right: 6px; }
.mermaid { margin: 0 0 1em; text-align: center; }
.doc > *:first-child { margin-top: 0; }
@media print {
  body { padding: 0; background: #fff; }
  pre { white-space: pre-wrap; }
}
</style>
</head>
<body>
<main class="doc">
${bodyHtml}
</main>
<script type="text/plain" id="source-markdown">${escapeHtml(source)}</script>
</body>
</html>
`;
}

/** PDF pela mesma página impressa do navegador: mantém texto selecionável. */
export async function printMarkdownPdf(title: string, bodyHtml: string): Promise<void> {
  await printHtmlDocument(buildMarkdownHtml({ title, bodyHtml, source: '' }));
}

async function printHtmlDocument(doc: string): Promise<void> {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;';
  document.body.append(frame);

  await new Promise<void>((resolve) => {
    frame.onload = () => resolve();
    frame.srcdoc = doc;
  });

  try {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
  } finally {
    // O diálogo de impressão pode segurar a janela; o quadro só sai depois dele.
    setTimeout(() => frame.remove(), 1500);
  }
}

const PAPER_PRINT_PALETTE: Record<string, { bg: string; ink: string; margin: string }> = {
  cream: { bg: '#f6f0dd', ink: '#2b2a20', margin: 'rgba(190, 70, 60, 0.34)' },
  rose: { bg: '#f5e3e4', ink: '#332527', margin: 'rgba(185, 68, 82, 0.3)' },
  mint: { bg: '#e3f0e5', ink: '#1f2f25', margin: 'rgba(180, 72, 64, 0.28)' },
  sky: { bg: '#e3edf5', ink: '#1e2c36', margin: 'rgba(185, 72, 66, 0.28)' },
  lilac: { bg: '#ebe5f3', ink: '#292434', margin: 'rgba(185, 70, 84, 0.28)' },
  sand: { bg: '#f0e4cf', ink: '#31291d', margin: 'rgba(188, 70, 58, 0.32)' },
};

/** Imprime/salva uma nota em PDF preservando a folha pautada e o título. */
export async function printNotePdf(options: {
  title: string;
  bodyHtml: string;
  paper: string;
  remindLabel?: string;
}): Promise<void> {
  const palette = PAPER_PRINT_PALETTE[options.paper] ?? PAPER_PRINT_PALETTE.cream;
  const heading = escapeHtml(options.title.trim() || 'Sem título');
  const remind = options.remindLabel
    ? `<p class="remind">${escapeHtml(options.remindLabel)}</p>`
    : '';
  const doc = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${heading}</title>
<style>
:root { color-scheme: light; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body {
  margin: 0;
  padding: 24px;
  background: #fff;
  color: ${palette.ink};
  font-family: Georgia, 'Iowan Old Style', 'Times New Roman', serif;
}
.sheet {
  display: flex;
  max-width: 720px;
  min-height: 820px;
  margin: 0 auto;
  border-radius: 5px;
  border: 1px solid rgba(40, 40, 30, 0.16);
  background: ${palette.bg};
  overflow: hidden;
}
.gutter {
  flex: none;
  width: 38px;
  background: linear-gradient(to right, transparent 31px, ${palette.margin} 31px, ${palette.margin} 32px, transparent 32px);
}
.content { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.head {
  padding: 18px 26px 10px 16px;
  border-bottom: 1.5px solid rgba(40, 40, 30, 0.24);
}
h1 { margin: 0; font-size: 22px; font-weight: 600; line-height: 1.25; }
.remind { margin: 4px 0 0; font-family: 'Cascadia Code', Consolas, monospace; font-size: 11px; opacity: 0.7; }
.body {
  flex: 1;
  padding: 0 26px 30px 16px;
  font-size: 16px;
  line-height: 30px;
  background-image: repeating-linear-gradient(to bottom, transparent 0 29px, rgba(40, 40, 30, 0.18) 29px 30px);
}
.body p, .body div, .body h2, .body h3, .body blockquote, .body ul, .body ol, .body li { margin: 0; line-height: 30px; }
.body h2, .body h3 { font-size: 19px; font-weight: 600; }
.body blockquote { padding-left: 12px; border-left: 2.5px solid ${palette.margin}; font-style: italic; }
.body ul, .body ol { padding-left: 22px; }
.body ul.note-checklist { list-style: none; padding-left: 0; }
.body ul.note-checklist > li { position: relative; padding-left: 24px; }
.body ul.note-checklist > li::before {
  content: '';
  position: absolute;
  left: 1px;
  top: 7.5px;
  width: 14px;
  height: 14px;
  border-radius: 3.5px;
  border: 1.5px solid rgba(40, 40, 30, 0.45);
}
.body ul.note-checklist > li[data-checked='true'] { text-decoration: line-through; opacity: 0.6; }
.body ul.note-checklist > li[data-checked='true']::before {
  border-color: #1f6449;
  background: #1f6449;
}
@media print { body { padding: 0; } .sheet { border: 0; max-width: none; } }
</style>
</head>
<body>
<article class="sheet">
  <div class="gutter"></div>
  <div class="content">
    <header class="head"><h1>${heading}</h1>${remind}</header>
    <div class="body">${options.bodyHtml}</div>
  </div>
</article>
</body>
</html>`;
  await printHtmlDocument(doc);
}
