import {
  BRUSH_STYLE,
  SKETCH_FONT,
  SKETCH_LINE_HEIGHT,
  resolveArrowEndpoints,
  sketchBounds,
} from './sketch';
import type { SketchItem, SketchPoint } from './types';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(value: number): string {
  return Number(value.toFixed(2)).toString();
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((part) => part + part)
          .join('')
      : clean.slice(0, 6);
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value) || full.length !== 6) return `rgba(31, 100, 73, ${alpha})`;
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function strokePointsOf(item: SketchItem): SketchPoint[] {
  const points = item.points ?? [];
  const out: SketchPoint[] = [];
  for (let index = 0; index + 1 < points.length; index += 2) {
    out.push({ x: item.x + points[index] * item.w, y: item.y + points[index + 1] * item.h });
  }
  return out;
}

function isDotPath(points: SketchPoint[]): boolean {
  if (points.length <= 1) return true;
  const first = points[0];
  return points.every(
    (point) => Math.abs(point.x - first.x) < 0.001 && Math.abs(point.y - first.y) < 0.001,
  );
}

/** Quebra aproximada para SVG sem depender de Canvas (compatível com Node/testes). */
function wrapTextForSvg(text: string, maxWidth: number, fontSize: number): string[] {
  const avgCharWidth = Math.max(4, fontSize * 0.56);
  const maxChars = Math.max(1, Math.floor(maxWidth / avgCharWidth));
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n/g, '\n').split('\n')) {
    if (!paragraph) {
      lines.push('');
      continue;
    }
    const words = paragraph.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && candidate.length > maxChars) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function renderTextSvg(item: SketchItem, centerVertically = false): string {
  const text = item.text ?? '';
  if (!text) return '';
  const size = item.fontSize ?? 16;
  const weight = item.fontWeight ?? 400;
  const lineHeight = size * SKETCH_LINE_HEIGHT;
  const lines = wrapTextForSvg(text, Math.max(8, item.w), size);
  const totalHeight = lines.length * lineHeight;
  const startY = centerVertically
    ? item.y + Math.max(0, (item.h - totalHeight) / 2)
    : item.y;
  const align = item.align ?? (centerVertically ? 'center' : 'left');
  const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
  const x = align === 'center' ? item.x + item.w / 2 : align === 'right' ? item.x + item.w : item.x;
  const tspans = lines
    .map((line, index) => {
      const y = startY + index * lineHeight + size * 0.85;
      return `<text x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" fill="${escapeXml(item.color)}" font-family="${escapeXml(SKETCH_FONT)}" font-size="${fmt(size)}" font-weight="${weight}">${escapeXml(line)}</text>`;
    })
    .join('\n');
  return tspans;
}

function itemToSvg(item: SketchItem, allItems: SketchItem[]): string {
  const opacityAttr = item.opacity < 1 ? ` opacity="${fmt(item.opacity)}"` : '';

  if (item.type === 'stroke') {
    const points = strokePointsOf(item);
    if (points.length === 0) return '';
    const brush = BRUSH_STYLE[item.brush ?? 'pen'];
    const lineWidth = Math.max(0.6, item.width * brush.widthMul);
    if (isDotPath(points)) {
      return `<circle cx="${fmt(points[0].x)}" cy="${fmt(points[0].y)}" r="${fmt(lineWidth / 2)}" fill="${escapeXml(item.color)}"${opacityAttr} />`;
    }
    let d = `M ${fmt(points[0].x)} ${fmt(points[0].y)}`;
    for (let index = 1; index < points.length - 1; index += 1) {
      const current = points[index];
      const next = points[index + 1];
      const midX = (current.x + next.x) / 2;
      const midY = (current.y + next.y) / 2;
      d += ` Q ${fmt(current.x)} ${fmt(current.y)} ${fmt(midX)} ${fmt(midY)}`;
    }
    const last = points[points.length - 1];
    d += ` L ${fmt(last.x)} ${fmt(last.y)}`;
    return `<path d="${d}" fill="none" stroke="${escapeXml(item.color)}" stroke-width="${fmt(lineWidth)}" stroke-linecap="round" stroke-linejoin="round"${opacityAttr} />`;
  }

  if (item.type === 'image' && item.src) {
    return `<image href="${escapeXml(item.src)}" x="${fmt(item.x)}" y="${fmt(item.y)}" width="${fmt(item.w)}" height="${fmt(item.h)}" preserveAspectRatio="none"${opacityAttr} />`;
  }

  if (item.type === 'text') {
    const content = renderTextSvg(item, false);
    return content ? `<g${opacityAttr}>${content}</g>` : '';
  }

  if (item.type === 'line' || item.type === 'arrow') {
    const endpoints = resolveArrowEndpoints(item, allItems);
    if (!endpoints) return '';
    const [from, to] = endpoints;
    const strokeW = Math.max(0.6, item.width);
    const parts = [
      `<line x1="${fmt(from.x)}" y1="${fmt(from.y)}" x2="${fmt(to.x)}" y2="${fmt(to.y)}" stroke="${escapeXml(item.color)}" stroke-width="${fmt(strokeW)}" stroke-linecap="round" />`,
    ];
    if (item.type === 'arrow') {
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const head = Math.max(10, item.width * 4);
      const spread = Math.PI / 7;
      const ax = to.x - Math.cos(angle - spread) * head;
      const ay = to.y - Math.sin(angle - spread) * head;
      const bx = to.x - Math.cos(angle + spread) * head;
      const by = to.y - Math.sin(angle + spread) * head;
      parts.push(
        `<path d="M ${fmt(ax)} ${fmt(ay)} L ${fmt(to.x)} ${fmt(to.y)} L ${fmt(bx)} ${fmt(by)}" fill="none" stroke="${escapeXml(item.color)}" stroke-width="${fmt(strokeW)}" stroke-linecap="round" stroke-linejoin="round" />`,
      );
    }
    return `<g${opacityAttr}>${parts.join('')}</g>`;
  }

  const isNode = item.type === 'diagram';
  const fillVal =
    item.fill || isNode
      ? item.fillColor ?? hexWithAlpha(item.color, isNode ? 0.12 : 0.16)
      : 'none';
  const strokeW = Math.max(0.6, item.width);
  const styleAttrs = `fill="${escapeXml(fillVal)}" stroke="${escapeXml(item.color)}" stroke-width="${fmt(strokeW)}" stroke-linejoin="round" stroke-linecap="round"`;

  let shape = '';
  switch (item.type) {
    case 'rect':
      shape = `<rect x="${fmt(item.x)}" y="${fmt(item.y)}" width="${fmt(item.w)}" height="${fmt(item.h)}" ${styleAttrs} />`;
      break;
    case 'diagram': {
      const r = Math.min(12, item.h / 4, item.w / 6);
      shape = `<rect x="${fmt(item.x)}" y="${fmt(item.y)}" width="${fmt(item.w)}" height="${fmt(item.h)}" rx="${fmt(r)}" ry="${fmt(r)}" ${styleAttrs} />`;
      break;
    }
    case 'ellipse':
      shape = `<ellipse cx="${fmt(item.x + item.w / 2)}" cy="${fmt(item.y + item.h / 2)}" rx="${fmt(Math.abs(item.w) / 2)}" ry="${fmt(Math.abs(item.h) / 2)}" ${styleAttrs} />`;
      break;
    case 'triangle': {
      const pts = `${fmt(item.x + item.w / 2)},${fmt(item.y)} ${fmt(item.x + item.w)},${fmt(item.y + item.h)} ${fmt(item.x)},${fmt(item.y + item.h)}`;
      shape = `<polygon points="${pts}" ${styleAttrs} />`;
      break;
    }
    case 'diamond': {
      const pts = `${fmt(item.x + item.w / 2)},${fmt(item.y)} ${fmt(item.x + item.w)},${fmt(item.y + item.h / 2)} ${fmt(item.x + item.w / 2)},${fmt(item.y + item.h)} ${fmt(item.x)},${fmt(item.y + item.h / 2)}`;
      shape = `<polygon points="${pts}" ${styleAttrs} />`;
      break;
    }
  }

  if (!shape) return '';
  if (isNode) {
    const label = renderTextSvg(item, true);
    return `<g${opacityAttr}>${shape}${label}</g>`;
  }
  return opacityAttr ? `<g${opacityAttr}>${shape}</g>` : shape;
}

/** Gera um documento SVG autônomo com todos os itens do quadro livre. */
export function buildSketchSvg(
  items: SketchItem[],
  options: { background?: string; padding?: number } = {},
): string | null {
  const bounds = sketchBounds(items);
  if (!bounds) return null;
  const padding = options.padding ?? 32;
  const vx = bounds.x - padding;
  const vy = bounds.y - padding;
  const width = Math.max(1, Math.ceil(bounds.w + padding * 2));
  const height = Math.max(1, Math.ceil(bounds.h + padding * 2));
  const bg = options.background
    ? `<rect x="${fmt(vx)}" y="${fmt(vy)}" width="${width}" height="${height}" fill="${escapeXml(options.background)}" />\n`
    : '';
  const body = items.map((item) => itemToSvg(item, items)).filter(Boolean).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${fmt(vx)} ${fmt(vy)} ${width} ${height}">
${bg}${body}
</svg>
`;
}
