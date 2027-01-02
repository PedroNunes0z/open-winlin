import type {
  SketchBoard,
  SketchBrush,
  SketchItem,
  SketchItemType,
  SketchPoint,
  SketchTextAlign,
  SketchView,
} from './types';
import { uid } from './utils';

export type SketchHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface SketchStyle {
  color: string;
  width: number;
  fill: boolean;
  fillColor?: string;
  opacity?: number;
}

export const SKETCH_FONT = "'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif";
export const SKETCH_LINE_HEIGHT = 1.35;
export const GRID_BASE = 24;

const ITEM_TYPES: SketchItemType[] = [
  'stroke',
  'line',
  'arrow',
  'rect',
  'ellipse',
  'triangle',
  'diamond',
  'image',
  'text',
  'diagram',
];

const BRUSHES: SketchBrush[] = ['pencil', 'pen', 'marker', 'highlighter'];
const ALIGNS: SketchTextAlign[] = ['left', 'center', 'right'];

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
export const MAX_SKETCH_HISTORY = 50;
export const MAX_STROKE_POINTS = 180;

export const BRUSH_STYLE: Record<SketchBrush, { widthMul: number; opacity: number }> = {
  pencil: { widthMul: 0.8, opacity: 0.9 },
  pen: { widthMul: 1, opacity: 1 },
  marker: { widthMul: 2, opacity: 0.65 },
  highlighter: { widthMul: 3, opacity: 0.32 },
};

export function emptySketchView(): SketchView {
  return { x: 0, y: 0, zoom: 1, grid: false, snap: true };
}

export function emptySketchBoard(): SketchBoard {
  return { items: [], view: emptySketchView() };
}

export function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

const finite = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Aceita o quadro novo e completa backups antigos sem o campo. */
export function normalizeSketch(raw: unknown): SketchBoard {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawView = input.view && typeof input.view === 'object' ? (input.view as Record<string, unknown>) : {};
  const view: SketchView = {
    x: finite(rawView.x),
    y: finite(rawView.y),
    zoom: clampZoom(finite(rawView.zoom, 1) || 1),
    grid: Boolean(rawView.grid),
    snap: rawView.snap === undefined ? true : Boolean(rawView.snap),
  };

  const items: SketchItem[] = [];
  if (!Array.isArray(input.items)) return { items, view };

  for (const candidate of input.items) {
    if (!candidate || typeof candidate !== 'object') continue;
    const rawItem = candidate as Record<string, unknown>;
    const type = rawItem.type as SketchItemType;
    if (!ITEM_TYPES.includes(type)) continue;

    const color = typeof rawItem.color === 'string' && rawItem.color.trim()
      ? rawItem.color.trim()
      : '#1f2933';
    const fillColor = typeof rawItem.fillColor === 'string' && rawItem.fillColor.trim()
      ? rawItem.fillColor.trim()
      : undefined;
    const width = clamp(finite(rawItem.width, 4) || 4, 0, 64);
    const opacity = clamp(finite(rawItem.opacity, 1), 0, 1);
    const brush = BRUSHES.includes(rawItem.brush as SketchBrush)
      ? (rawItem.brush as SketchBrush)
      : undefined;
    const points = Array.isArray(rawItem.points)
      ? rawItem.points.filter((point): point is number => typeof point === 'number' && Number.isFinite(point))
      : undefined;
    const src = typeof rawItem.src === 'string' ? rawItem.src : '';
    const text = typeof rawItem.text === 'string' ? rawItem.text : undefined;
    const align = ALIGNS.includes(rawItem.align as SketchTextAlign)
      ? (rawItem.align as SketchTextAlign)
      : undefined;
    const fromId = typeof rawItem.fromId === 'string' && rawItem.fromId ? rawItem.fromId : undefined;
    const toId = typeof rawItem.toId === 'string' && rawItem.toId ? rawItem.toId : undefined;

    if (type === 'stroke') {
      if (!points || points.length < 2 || points.length % 2 !== 0) continue;
    } else if (type === 'line' || type === 'arrow') {
      if (!points || points.length < 4) continue;
    } else if (type === 'image') {
      if (!src) continue;
    }

    items.push({
      id: typeof rawItem.id === 'string' && rawItem.id ? rawItem.id : uid('sk'),
      type,
      x: finite(rawItem.x),
      y: finite(rawItem.y),
      w: Math.max(0, finite(rawItem.w)),
      h: Math.max(0, finite(rawItem.h)),
      color,
      ...(fillColor ? { fillColor } : {}),
      width,
      opacity,
      fill: Boolean(rawItem.fill),
      ...(brush ? { brush } : {}),
      ...(points && points.length ? { points } : {}),
      ...(src ? { src } : {}),
      ...(text !== undefined ? { text } : {}),
      ...(type === 'text' || type === 'diagram'
        ? {
            fontSize: clamp(finite(rawItem.fontSize, type === 'text' ? 16 : 14) || 16, 6, 400),
            fontWeight: clamp(Math.round(finite(rawItem.fontWeight, type === 'text' ? 400 : 500)), 100, 900),
            align: align ?? (type === 'diagram' ? 'center' : 'left'),
          }
        : {}),
      ...(fromId ? { fromId } : {}),
      ...(toId ? { toId } : {}),
    });
  }

  return { items, view };
}

export function cloneSketchItems(items: SketchItem[]): SketchItem[] {
  return items.map((item) => ({
    ...item,
    ...(item.points ? { points: [...item.points] } : {}),
  }));
}

export function cloneSketchBoard(board: SketchBoard): SketchBoard {
  return { items: cloneSketchItems(board.items), view: { ...board.view } };
}

function normalizeStroke(
  type: 'stroke',
  rawPoints: SketchPoint[],
  brush: SketchBrush,
  style: SketchStyle,
): SketchItem | null {
  if (rawPoints.length === 0) return null;
  if (rawPoints.length === 1) {
    const point = rawPoints[0];
    return {
      id: uid('sk'),
      type,
      x: point.x - style.width / 2,
      y: point.y - style.width / 2,
      w: style.width,
      h: style.width,
      color: style.color,
      width: style.width,
      opacity: style.opacity ?? BRUSH_STYLE[brush].opacity,
      fill: false,
      brush,
      points: [0.5, 0.5, 0.5, 0.5],
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of rawPoints) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  const w = Math.max(maxX - minX, 0.01);
  const h = Math.max(maxY - minY, 0.01);
  const points: number[] = [];
  for (const point of rawPoints) {
    points.push((point.x - minX) / w, (point.y - minY) / h);
  }

  return {
    id: uid('sk'),
    type,
    x: minX,
    y: minY,
    w,
    h,
    color: style.color,
    width: style.width,
    opacity: style.opacity ?? BRUSH_STYLE[brush].opacity,
    fill: false,
    brush,
    points,
  };
}

export function createStrokeItem(
  rawPoints: SketchPoint[],
  brush: SketchBrush,
  style: SketchStyle,
): SketchItem | null {
  return normalizeStroke('stroke', rawPoints, brush, style);
}

/** Divide traços muito longos em segmentos menores com ponto de junção em comum. */
export function splitStrokePoints(
  rawPoints: SketchPoint[],
  maxPoints = MAX_STROKE_POINTS,
): SketchPoint[][] {
  if (rawPoints.length <= maxPoints || maxPoints < 2) return rawPoints.length ? [rawPoints] : [];
  const chunks: SketchPoint[][] = [];
  const step = maxPoints - 1;
  for (let start = 0; start < rawPoints.length; start += step) {
    const slice = rawPoints.slice(start, start + maxPoints);
    if (slice.length > 0) chunks.push(slice);
    if (start + maxPoints >= rawPoints.length) break;
  }
  return chunks;
}

export function createStrokeItems(
  rawPoints: SketchPoint[],
  brush: SketchBrush,
  style: SketchStyle,
  maxPoints = MAX_STROKE_POINTS,
): SketchItem[] {
  const items: SketchItem[] = [];
  for (const chunk of splitStrokePoints(rawPoints, maxPoints)) {
    const item = createStrokeItem(chunk, brush, style);
    if (item) items.push(item);
  }
  return items;
}

export function sketchItemIntersectsViewport(
  item: SketchItem,
  viewport: SketchRect,
  allItems: SketchItem[] = [],
): boolean {
  let bounds: SketchRect;
  if (item.type === 'arrow' && (item.fromId || item.toId)) {
    const endpoints = resolveArrowEndpoints(item, allItems);
    if (!endpoints) return false;
    const [from, to] = endpoints;
    bounds = rectFromPoints(from, to);
  } else {
    bounds = { x: item.x, y: item.y, w: item.w, h: item.h };
  }
  const brush = item.type === 'stroke' ? BRUSH_STYLE[item.brush ?? 'pen'] : null;
  const pad = Math.max(
    12,
    (brush ? item.width * brush.widthMul : item.width) + (item.type === 'arrow' ? Math.max(10, item.width * 4) : 0),
  );
  return (
    bounds.x - pad <= viewport.x + viewport.w &&
    bounds.x + bounds.w + pad >= viewport.x &&
    bounds.y - pad <= viewport.y + viewport.h &&
    bounds.y + bounds.h + pad >= viewport.y
  );
}

export function createShapeItem(
  type: Exclude<SketchItemType, 'stroke' | 'image' | 'text' | 'diagram'>,
  start: SketchPoint,
  end: SketchPoint,
  style: SketchStyle,
  constrain = false,
): SketchItem | null {
  let dx = end.x - start.x;
  let dy = end.y - start.y;

  if (type === 'line' || type === 'arrow') {
    if (constrain) {
      const length = Math.hypot(dx, dy);
      const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      dx = Math.cos(angle) * length;
      dy = Math.sin(angle) * length;
    }
    if (Math.hypot(dx, dy) < 0.5) return null;
    const x = Math.min(start.x, start.x + dx);
    const y = Math.min(start.y, start.y + dy);
    const w = Math.max(Math.abs(dx), 0.01);
    const h = Math.max(Math.abs(dy), 0.01);
    const points = [
      (start.x - x) / w,
      (start.y - y) / h,
      (start.x + dx - x) / w,
      (start.y + dy - y) / h,
    ];
    return {
      id: uid('sk'),
      type,
      x,
      y,
      w,
      h,
      color: style.color,
      width: style.width,
      opacity: style.opacity ?? 1,
      fill: false,
      points,
    };
  }

  if (constrain) {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx || 1) * size;
    dy = Math.sign(dy || 1) * size;
  }
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 1) return null;
  const x = Math.min(start.x, start.x + dx);
  const y = Math.min(start.y, start.y + dy);
  return {
    id: uid('sk'),
    type,
    x,
    y,
    w: Math.max(Math.abs(dx), 0.01),
    h: Math.max(Math.abs(dy), 0.01),
    color: style.color,
    ...(style.fillColor ? { fillColor: style.fillColor } : {}),
    width: style.width,
    opacity: style.opacity ?? 1,
    fill: style.fill,
  };
}

export function createTextItem(
  text: string,
  at: SketchPoint,
  style: { color: string; fontSize: number; fontWeight: number; align: SketchTextAlign },
  width = 220,
): SketchItem {
  const fontSize = clamp(style.fontSize, 6, 400);
  return {
    id: uid('sk'),
    type: 'text',
    x: at.x,
    y: at.y,
    w: width,
    h: fontSize * SKETCH_LINE_HEIGHT,
    color: style.color,
    width: 0,
    opacity: 1,
    fill: false,
    text,
    fontSize,
    fontWeight: clamp(Math.round(style.fontWeight), 100, 900),
    align: style.align,
  };
}

export function createDiagramItem(
  at: SketchPoint,
  w: number,
  h: number,
  style: SketchStyle,
  text = '',
): SketchItem {
  const width = Math.max(80, w);
  const height = Math.max(44, h);
  return {
    id: uid('sk'),
    type: 'diagram',
    x: at.x - width / 2,
    y: at.y - height / 2,
    w: width,
    h: height,
    color: style.color,
    ...(style.fillColor ? { fillColor: style.fillColor } : {}),
    width: clamp(style.width, 1, 12),
    opacity: style.opacity ?? 1,
    fill: true,
    text,
    fontSize: 14,
    fontWeight: 500,
    align: 'center',
  };
}

export function createImageItem(
  src: string,
  naturalWidth: number,
  naturalHeight: number,
  center: SketchPoint,
  maxWidth = 420,
  maxHeight = 360,
): SketchItem {
  const safeWidth = naturalWidth > 0 ? naturalWidth : maxWidth;
  const safeHeight = naturalHeight > 0 ? naturalHeight : maxHeight;
  const scale = Math.min(1, maxWidth / safeWidth, maxHeight / safeHeight);
  const w = Math.max(24, safeWidth * scale);
  const h = Math.max(24, safeHeight * scale);
  return {
    id: uid('sk'),
    type: 'image',
    x: center.x - w / 2,
    y: center.y - h / 2,
    w,
    h,
    color: '#000000',
    width: 0,
    opacity: 1,
    fill: false,
    src,
  };
}

export interface SketchRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function duplicateSketchItem(item: SketchItem, offset = 18): SketchItem {
  return {
    ...item,
    id: uid('sk'),
    x: item.x + offset,
    y: item.y + offset,
    ...(item.points ? { points: [...item.points] } : {}),
  };
}

/** Duplica um conjunto de itens preservando ligações de seta entre eles. */
export function duplicateSketchItems(items: SketchItem[], offset = 18): SketchItem[] {
  const idMap = new Map<string, string>();
  for (const item of items) idMap.set(item.id, uid('sk'));
  return items.map((item) => ({
    ...item,
    id: idMap.get(item.id)!,
    x: item.x + offset,
    y: item.y + offset,
    ...(item.points ? { points: [...item.points] } : {}),
    ...(item.fromId ? { fromId: idMap.get(item.fromId) ?? item.fromId } : {}),
    ...(item.toId ? { toId: idMap.get(item.toId) ?? item.toId } : {}),
  }));
}

export function resizeSketchItem(
  original: SketchItem,
  handle: SketchHandle,
  dx: number,
  dy: number,
  minSize = 0.5,
  keepAspect = false,
): SketchItem {
  let left = original.x;
  let top = original.y;
  let right = original.x + original.w;
  let bottom = original.y + original.h;

  if (handle.includes('w')) left = Math.min(left + dx, right - minSize);
  if (handle.includes('e')) right = Math.max(right + dx, left + minSize);
  if (handle.includes('n')) top = Math.min(top + dy, bottom - minSize);
  if (handle.includes('s')) bottom = Math.max(bottom + dy, top + minSize);

  if (keepAspect && original.w > 0.001 && original.h > 0.001) {
    const baseW = original.w;
    const baseH = original.h;
    const candidateW = Math.max(right - left, minSize);
    const candidateH = Math.max(bottom - top, minSize);
    const scaleX = candidateW / baseW;
    const scaleY = candidateH / baseH;
    const minScale = Math.max(minSize / baseW, minSize / baseH);
    let scale: number;
    if (handle === 'e' || handle === 'w') scale = scaleX;
    else if (handle === 'n' || handle === 's') scale = scaleY;
    else scale = Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY;
    scale = Math.max(scale, minScale);

    const width = baseW * scale;
    const height = baseH * scale;
    if (handle.includes('w')) left = original.x + baseW - width;
    else if (handle.includes('e')) left = original.x;
    else left = original.x + (baseW - width) / 2;

    if (handle.includes('n')) top = original.y + baseH - height;
    else if (handle.includes('s')) top = original.y;
    else top = original.y + (baseH - height) / 2;

    right = left + width;
    bottom = top + height;
  }

  return { ...original, x: left, y: top, w: right - left, h: bottom - top };
}

/** Aplica a escala de um redimensionamento de texto à fonte, mantendo o ajuste de caixa. */
export function resizeSketchItemKeepingFont(
  original: SketchItem,
  handle: SketchHandle,
  dx: number,
  dy: number,
  minSize = 0.5,
): SketchItem {
  const resized = resizeSketchItem(original, handle, dx, dy, minSize, true);
  if (original.type !== 'text') return resized;
  const baseH = Math.max(original.h, 0.001);
  const scale = resized.h / baseH;
  const fontSize = clamp((original.fontSize ?? 16) * scale, 6, 400);
  return { ...resized, fontSize: Math.round(fontSize * 10) / 10 };
}

export function distanceToSegment(
  point: SketchPoint,
  from: SketchPoint,
  to: SketchPoint,
): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - from.x, point.y - from.y);
  const t = clamp(
    ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared,
    0,
    1,
  );
  return Math.hypot(point.x - (from.x + t * dx), point.y - (from.y + t * dy));
}

function strokePoints(item: SketchItem): SketchPoint[] {
  const points = item.points ?? [];
  const out: SketchPoint[] = [];
  for (let index = 0; index + 1 < points.length; index += 2) {
    out.push({ x: item.x + points[index] * item.w, y: item.y + points[index + 1] * item.h });
  }
  return out;
}

/** Ponto da borda de um bloco na direção de `toward` (usado nas setas ligadas). */
export function nodeAnchor(node: SketchItem, toward: SketchPoint): SketchPoint {
  const cx = node.x + node.w / 2;
  const cy = node.y + node.h / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (Math.abs(dx) < 0.0001 && Math.abs(dy) < 0.0001) return { x: cx, y: cy };
  const hw = Math.max(node.w / 2, 0.01);
  const hh = Math.max(node.h / 2, 0.01);
  const tx = Math.abs(dx) < 0.0001 ? Infinity : hw / Math.abs(dx);
  const ty = Math.abs(dy) < 0.0001 ? Infinity : hh / Math.abs(dy);
  const t = Math.min(tx, ty);
  return { x: cx + dx * t, y: cy + dy * t };
}

/** Extremidades de uma seta: ligada aos blocos do diagrama ou guardada no item. */
export function resolveArrowEndpoints(
  item: SketchItem,
  items: SketchItem[] = [],
): [SketchPoint, SketchPoint] | null {
  const stored = strokePoints(item);
  if (!item.fromId && !item.toId) {
    return stored.length >= 2 ? [stored[0], stored[stored.length - 1]] : null;
  }
  const fromNode = item.fromId
    ? items.find((candidate) => candidate.id === item.fromId && candidate.type === 'diagram')
    : undefined;
  const toNode = item.toId
    ? items.find((candidate) => candidate.id === item.toId && candidate.type === 'diagram')
    : undefined;

  let from = stored[0] ?? (fromNode ? { x: fromNode.x + fromNode.w / 2, y: fromNode.y + fromNode.h / 2 } : null);
  let to = stored[1] ?? (toNode ? { x: toNode.x + toNode.w / 2, y: toNode.y + toNode.h / 2 } : null);
  if (!from || !to) return null;

  if (fromNode && toNode) {
    if (fromNode.id === toNode.id) {
      const cx = fromNode.x + fromNode.w / 2;
      const cy = fromNode.y + fromNode.h / 2;
      return [
        { x: cx, y: fromNode.y },
        { x: fromNode.x + fromNode.w, y: cy },
      ];
    }
    const fc = { x: fromNode.x + fromNode.w / 2, y: fromNode.y + fromNode.h / 2 };
    const tc = { x: toNode.x + toNode.w / 2, y: toNode.y + toNode.h / 2 };
    from = nodeAnchor(fromNode, tc);
    to = nodeAnchor(toNode, fc);
  } else if (fromNode) {
    from = nodeAnchor(fromNode, to);
  } else if (toNode) {
    to = nodeAnchor(toNode, from);
  }
  return [from, to];
}

function allPointsEqual(points: SketchPoint[]): boolean {
  if (points.length < 2) return true;
  const first = points[0];
  return points.every((point) => Math.abs(point.x - first.x) < 0.001 && Math.abs(point.y - first.y) < 0.001);
}

export function hitSketchItem(
  item: SketchItem,
  point: SketchPoint,
  zoom: number,
  items: SketchItem[] = [],
): boolean {
  const tolerance = 8 / zoom;
  if (item.type === 'stroke') {
    const points = strokePoints(item);
    if (points.length === 0) return false;
    const brush = item.brush ? BRUSH_STYLE[item.brush] : BRUSH_STYLE.pen;
    const radius = Math.max(tolerance, (item.width * brush.widthMul) / 2 + 3 / zoom);
    if (allPointsEqual(points)) {
      return Math.hypot(point.x - points[0].x, point.y - points[0].y) <= radius;
    }
    for (let index = 0; index + 1 < points.length; index += 1) {
      if (distanceToSegment(point, points[index], points[index + 1]) <= radius) return true;
    }
    return false;
  }

  if (item.type === 'line' || item.type === 'arrow') {
    const endpoints = resolveArrowEndpoints(item, items) ?? strokePoints(item);
    if (endpoints.length < 2) return false;
    const from = endpoints[0];
    const to = endpoints[1];
    const radius = Math.max(tolerance, item.width / 2 + 3 / zoom);
    return distanceToSegment(point, from, to) <= radius;
  }

  const pad = Math.max(tolerance / 2, item.type === 'image' ? 0 : item.width / 2 + 2 / zoom);
  return (
    point.x >= item.x - pad &&
    point.x <= item.x + item.w + pad &&
    point.y >= item.y - pad &&
    point.y <= item.y + item.h + pad
  );
}

export function hitTopItem(items: SketchItem[], point: SketchPoint, zoom: number): SketchItem | null {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (hitSketchItem(items[index], point, zoom, items)) return items[index];
  }
  return null;
}

export function hitDiagramNode(
  items: SketchItem[],
  point: SketchPoint,
  zoom: number,
  excludeId?: string,
): SketchItem | null {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item.type !== 'diagram' || item.id === excludeId) continue;
    const pad = 6 / zoom;
    if (
      point.x >= item.x - pad &&
      point.x <= item.x + item.w + pad &&
      point.y >= item.y - pad &&
      point.y <= item.y + item.h + pad
    ) {
      return item;
    }
  }
  return null;
}

export function rectFromPoints(a: SketchPoint, b: SketchPoint): SketchRect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  };
}

function pointInRect(point: SketchPoint, rect: SketchRect): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.w &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.h
  );
}

function segmentsIntersect(
  a: SketchPoint,
  b: SketchPoint,
  c: SketchPoint,
  d: SketchPoint,
): boolean {
  const cross = (p: SketchPoint, q: SketchPoint, r: SketchPoint) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p: SketchPoint, q: SketchPoint, r: SketchPoint) =>
    q.x >= Math.min(p.x, r.x) &&
    q.x <= Math.max(p.x, r.x) &&
    q.y >= Math.min(p.y, r.y) &&
    q.y <= Math.max(p.y, r.y);
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  if (d1 === 0 && onSegment(a, c, b)) return true;
  if (d2 === 0 && onSegment(a, d, b)) return true;
  if (d3 === 0 && onSegment(c, a, d)) return true;
  if (d4 === 0 && onSegment(c, b, d)) return true;
  return false;
}

function segmentIntersectsRect(from: SketchPoint, to: SketchPoint, rect: SketchRect): boolean {
  if (pointInRect(from, rect) || pointInRect(to, rect)) return true;
  const nw = { x: rect.x, y: rect.y };
  const ne = { x: rect.x + rect.w, y: rect.y };
  const se = { x: rect.x + rect.w, y: rect.y + rect.h };
  const sw = { x: rect.x, y: rect.y + rect.h };
  return (
    segmentsIntersect(from, to, nw, ne) ||
    segmentsIntersect(from, to, ne, se) ||
    segmentsIntersect(from, to, se, sw) ||
    segmentsIntersect(from, to, sw, nw)
  );
}

/** Indica se um item toca ou cruza o retângulo de seleção. */
export function itemIntersectsRect(
  item: SketchItem,
  rect: SketchRect,
  items: SketchItem[] = [],
): boolean {
  if (item.type === 'stroke') {
    const points = strokePoints(item);
    if (points.length === 0) return false;
    const brush = item.brush ? BRUSH_STYLE[item.brush] : BRUSH_STYLE.pen;
    const pad = (item.width * brush.widthMul) / 2;
    const expanded: SketchRect = {
      x: rect.x - pad,
      y: rect.y - pad,
      w: rect.w + pad * 2,
      h: rect.h + pad * 2,
    };
    if (allPointsEqual(points)) return pointInRect(points[0], expanded);
    for (let index = 0; index + 1 < points.length; index += 1) {
      if (segmentIntersectsRect(points[index], points[index + 1], expanded)) return true;
    }
    return false;
  }

  if (item.type === 'line' || item.type === 'arrow') {
    const endpoints = resolveArrowEndpoints(item, items) ?? strokePoints(item);
    if (endpoints.length < 2) return false;
    const pad = item.width / 2;
    const expanded: SketchRect = {
      x: rect.x - pad,
      y: rect.y - pad,
      w: rect.w + pad * 2,
      h: rect.h + pad * 2,
    };
    return segmentIntersectsRect(endpoints[0], endpoints[1], expanded);
  }

  const pad = item.type === 'image' ? 0 : item.width / 2;
  return (
    item.x <= rect.x + rect.w + pad &&
    item.x + item.w >= rect.x - pad &&
    item.y <= rect.y + rect.h + pad &&
    item.y + item.h >= rect.y - pad
  );
}

export function itemsInRect(items: SketchItem[], rect: SketchRect): SketchItem[] {
  return items.filter((item) => itemIntersectsRect(item, rect, items));
}

export function sketchBounds(items: SketchItem[], allItems: SketchItem[] = items): SketchRect | null {
  if (items.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of items) {
    if (item.type === 'arrow' && (item.fromId || item.toId)) {
      const endpoints = resolveArrowEndpoints(item, allItems);
      if (!endpoints) continue;
      for (const endpoint of endpoints) {
        minX = Math.min(minX, endpoint.x);
        minY = Math.min(minY, endpoint.y);
        maxX = Math.max(maxX, endpoint.x);
        maxY = Math.max(maxY, endpoint.y);
      }
      continue;
    }
    minX = Math.min(minX, item.x);
    minY = Math.min(minY, item.y);
    maxX = Math.max(maxX, item.x + item.w);
    maxY = Math.max(maxY, item.y + item.h);
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Espaçamento do grid (e do ímã) que mantém as linhas legíveis em qualquer zoom. */
export function gridStepForZoom(zoom: number): number {
  let step = GRID_BASE;
  if (!Number.isFinite(zoom) || zoom <= 0) return step;
  let guard = 0;
  while (step * zoom < 12 && guard < 24) {
    step *= 2;
    guard += 1;
  }
  while (step * zoom > 64 && guard < 48) {
    step /= 2;
    guard += 1;
  }
  return step;
}

export interface SnapResult {
  dx: number;
  dy: number;
  guideX?: number;
  guideY?: number;
}

interface SnapCandidate {
  delta: number;
  guide?: number;
}

function bestCandidate(candidates: SnapCandidate[], threshold: number): SnapCandidate | null {
  let best: SnapCandidate | null = null;
  for (const candidate of candidates) {
    if (Math.abs(candidate.delta) > threshold) continue;
    if (!best || Math.abs(candidate.delta) < Math.abs(best.delta)) best = candidate;
  }
  return best;
}

/**
 * Ajusta o deslocamento de um item arrastado para alinhar bordas/centros com
 * outros itens e, quando o grid está ligado, com a grade.
 */
export function snapMove(
  original: { x: number; y: number; w: number; h: number },
  dx: number,
  dy: number,
  items: SketchItem[],
  exclude: string | ReadonlySet<string> | undefined,
  threshold: number,
  gridStep: number | null,
): SnapResult {
  const x = original.x + dx;
  const y = original.y + dy;
  const movingX = [x, x + original.w / 2, x + original.w];
  const movingY = [y, y + original.h / 2, y + original.h];

  const xCandidates: SnapCandidate[] = [];
  const yCandidates: SnapCandidate[] = [];

  for (const item of items) {
    if (typeof exclude === 'string' ? item.id === exclude : exclude?.has(item.id)) continue;
    if (item.type === 'stroke') continue;
    const targetsX = [item.x, item.x + item.w / 2, item.x + item.w];
    const targetsY = [item.y, item.y + item.h / 2, item.y + item.h];
    for (const moving of movingX) {
      for (const target of targetsX) {
        xCandidates.push({ delta: target - moving, guide: target });
      }
    }
    for (const moving of movingY) {
      for (const target of targetsY) {
        yCandidates.push({ delta: target - moving, guide: target });
      }
    }
  }

  if (gridStep && gridStep > 0) {
    for (const moving of [x, x + original.w]) {
      const target = Math.round(moving / gridStep) * gridStep;
      xCandidates.push({ delta: target - moving });
    }
    for (const moving of [y, y + original.h]) {
      const target = Math.round(moving / gridStep) * gridStep;
      yCandidates.push({ delta: target - moving });
    }
  }

  const bestX = bestCandidate(xCandidates, threshold);
  const bestY = bestCandidate(yCandidates, threshold);

  return {
    dx: dx + (bestX?.delta ?? 0),
    dy: dy + (bestY?.delta ?? 0),
    ...(bestX?.guide !== undefined ? { guideX: bestX.guide } : {}),
    ...(bestY?.guide !== undefined ? { guideY: bestY.guide } : {}),
  };
}

/** Ajusta um ponto à grade, quando o ímã e o grid estão ativos. */
export function snapPointToGrid(point: SketchPoint, gridStep: number | null): SketchPoint {
  if (!gridStep || gridStep <= 0) return point;
  return {
    x: Math.round(point.x / gridStep) * gridStep,
    y: Math.round(point.y / gridStep) * gridStep,
  };
}
