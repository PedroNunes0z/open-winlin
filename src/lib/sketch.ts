import type {
  SketchBoard,
  SketchBrush,
  SketchItem,
  SketchItemType,
  SketchPoint,
  SketchView,
} from './types';
import { uid } from './utils';

export type SketchHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface SketchStyle {
  color: string;
  width: number;
  fill: boolean;
  opacity?: number;
}

const ITEM_TYPES: SketchItemType[] = [
  'stroke',
  'line',
  'arrow',
  'rect',
  'ellipse',
  'triangle',
  'diamond',
  'image',
];

const BRUSHES: SketchBrush[] = ['pencil', 'pen', 'marker', 'highlighter'];

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

export const BRUSH_STYLE: Record<SketchBrush, { widthMul: number; opacity: number }> = {
  pencil: { widthMul: 0.8, opacity: 0.9 },
  pen: { widthMul: 1, opacity: 1 },
  marker: { widthMul: 2, opacity: 0.65 },
  highlighter: { widthMul: 3, opacity: 0.32 },
};

export function emptySketchView(): SketchView {
  return { x: 0, y: 0, zoom: 1 };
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
    const width = clamp(finite(rawItem.width, 4) || 4, 1, 64);
    const opacity = clamp(finite(rawItem.opacity, 1), 0, 1);
    const brush = BRUSHES.includes(rawItem.brush as SketchBrush)
      ? (rawItem.brush as SketchBrush)
      : undefined;
    const points = Array.isArray(rawItem.points)
      ? rawItem.points.filter((point): point is number => typeof point === 'number' && Number.isFinite(point))
      : undefined;
    const src = typeof rawItem.src === 'string' ? rawItem.src : '';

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
      width,
      opacity,
      fill: Boolean(rawItem.fill),
      ...(brush ? { brush } : {}),
      ...(points && points.length ? { points } : {}),
      ...(src ? { src } : {}),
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

export function createShapeItem(
  type: Exclude<SketchItemType, 'stroke' | 'image'>,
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
    width: style.width,
    opacity: style.opacity ?? 1,
    fill: style.fill,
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

export function duplicateSketchItem(item: SketchItem, offset = 18): SketchItem {
  return {
    ...item,
    id: uid('sk'),
    x: item.x + offset,
    y: item.y + offset,
    ...(item.points ? { points: [...item.points] } : {}),
  };
}

export function resizeSketchItem(
  original: SketchItem,
  handle: SketchHandle,
  dx: number,
  dy: number,
  minSize = 0.5,
): SketchItem {
  let left = original.x;
  let top = original.y;
  let right = original.x + original.w;
  let bottom = original.y + original.h;

  if (handle.includes('w')) left = Math.min(left + dx, right - minSize);
  if (handle.includes('e')) right = Math.max(right + dx, left + minSize);
  if (handle.includes('n')) top = Math.min(top + dy, bottom - minSize);
  if (handle.includes('s')) bottom = Math.max(bottom + dy, top + minSize);

  return { ...original, x: left, y: top, w: right - left, h: bottom - top };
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

function allPointsEqual(points: SketchPoint[]): boolean {
  if (points.length < 2) return true;
  const first = points[0];
  return points.every((point) => Math.abs(point.x - first.x) < 0.001 && Math.abs(point.y - first.y) < 0.001);
}

export function hitSketchItem(item: SketchItem, point: SketchPoint, zoom: number): boolean {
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
    const points = strokePoints(item);
    if (points.length < 2) return false;
    const radius = Math.max(tolerance, item.width / 2 + 3 / zoom);
    return distanceToSegment(point, points[0], points[1]) <= radius;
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
    if (hitSketchItem(items[index], point, zoom)) return items[index];
  }
  return null;
}

export function sketchBounds(items: SketchItem[]): { x: number; y: number; w: number; h: number } | null {
  if (items.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of items) {
    minX = Math.min(minX, item.x);
    minY = Math.min(minY, item.y);
    maxX = Math.max(maxX, item.x + item.w);
    maxY = Math.max(maxY, item.y + item.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
