<script lang="ts">
  import type { Component } from 'svelte';
  import {
    ArrowUpRight,
    BringToFront,
    Brush,
    Circle,
    ClipboardPaste,
    Copy,
    Diamond,
    Eraser,
    Hand,
    Highlighter,
    ImagePlus,
    Maximize,
    Minus,
    MousePointer2,
    Pen,
    Pencil,
    Redo2,
    SendToBack,
    Square,
    Trash2,
    Triangle,
    Undo2,
    ZoomIn,
    ZoomOut,
  } from '@lucide/svelte';
  import {
    BRUSH_STYLE,
    clampZoom,
    cloneSketchItems,
    createImageItem,
    createShapeItem,
    createStrokeItem,
    duplicateSketchItem,
    hitSketchItem,
    hitTopItem,
    resizeSketchItem,
    sketchBounds,
    type SketchHandle,
  } from '$lib/sketch';
  import type { SketchBrush, SketchItem, SketchItemType, SketchPoint } from '$lib/types';
  import { store } from '$lib/workspace.svelte';
  import Button from './ui/Button.svelte';
  import ContextMenu, { type ContextMenuItem } from './ui/ContextMenu.svelte';

  type Tool =
    | 'select'
    | 'hand'
    | 'pencil'
    | 'pen'
    | 'marker'
    | 'highlighter'
    | 'eraser'
    | 'line'
    | 'arrow'
    | 'rect'
    | 'ellipse'
    | 'triangle'
    | 'diamond';

  type ShapeTool = 'line' | 'arrow' | 'rect' | 'ellipse' | 'triangle' | 'diamond';

  interface ToolInfo {
    label: string;
    shortcut: string;
    icon: Component;
    brush?: SketchBrush;
  }

  const toolInfo: Record<Tool, ToolInfo> = {
    select: { label: 'Selecionar e mover', shortcut: 'V', icon: MousePointer2 },
    hand: { label: 'Mover a tela', shortcut: 'H', icon: Hand },
    pencil: { label: 'Lápis', shortcut: 'P', icon: Pencil, brush: 'pencil' },
    pen: { label: 'Caneta', shortcut: 'C', icon: Pen, brush: 'pen' },
    marker: { label: 'Marcador', shortcut: 'M', icon: Brush, brush: 'marker' },
    highlighter: { label: 'Marca-texto', shortcut: 'K', icon: Highlighter, brush: 'highlighter' },
    eraser: { label: 'Borracha', shortcut: 'E', icon: Eraser },
    line: { label: 'Linha', shortcut: 'L', icon: Minus },
    arrow: { label: 'Seta', shortcut: 'A', icon: ArrowUpRight },
    rect: { label: 'Retângulo', shortcut: 'R', icon: Square },
    ellipse: { label: 'Elipse', shortcut: 'O', icon: Circle },
    triangle: { label: 'Triângulo', shortcut: 'T', icon: Triangle },
    diamond: { label: 'Losango', shortcut: 'D', icon: Diamond },
  };

  const toolGroups: Tool[][] = [
    ['select', 'hand'],
    ['pencil', 'pen', 'marker', 'highlighter', 'eraser'],
    ['line', 'arrow', 'rect', 'ellipse', 'triangle', 'diamond'],
  ];

  const toolByKey = new Map<string, Tool>(
    (Object.entries(toolInfo) as [Tool, ToolInfo][]).map(([id, info]) => [
      info.shortcut.toLowerCase(),
      id,
    ]),
  );

  const palette = [
    { value: '#191d19', label: 'Tinta escura' },
    { value: '#f6f6f0', label: 'Branco' },
    { value: '#a13a2e', label: 'Vermelho' },
    { value: '#c27c1c', label: 'Âmbar' },
    { value: '#2f7d4f', label: 'Verde' },
    { value: '#2a5a8f', label: 'Azul' },
    { value: '#6b4aa0', label: 'Roxo' },
    { value: '#c2557a', label: 'Rosa' },
  ];

  const shapeTypes = new Set<SketchItemType>(['rect', 'ellipse', 'triangle', 'diamond']);
  const brushTools = new Set<Tool>(['pencil', 'pen', 'marker', 'highlighter']);
  const shapeTools = new Set<Tool>(['line', 'arrow', 'rect', 'ellipse', 'triangle', 'diamond']);

  const project = $derived(store.project);
  const items = $derived(project.sketch.items);
  const view = $derived(project.sketch.view);

  let stageEl = $state<HTMLDivElement | null>(null);
  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);

  let tool = $state<Tool>('select');
  let color = $state('#1f2933');
  let strokeWidth = $state(4);
  let fill = $state(false);
  let colorTouched = false;

  let selectedId = $state<string | null>(null);
  let menu = $state<{ x: number; y: number; itemId: string | null } | null>(null);
  let stageSize = $state({ w: 0, h: 0 });
  let dragOver = $state(false);

  let undoStack = $state<SketchItem[][]>([]);
  let redoStack = $state<SketchItem[][]>([]);

  const selectedItem = $derived(items.find((item) => item.id === selectedId) ?? null);
  const showsFill = $derived(
    shapeTypes.has(tool as SketchItemType) ||
      Boolean(selectedItem && shapeTypes.has(selectedItem.type)),
  );
  const zoomPercent = $derived(Math.round(view.zoom * 100));
  const menuItems = $derived<ContextMenuItem[]>(menu ? buildMenu(menu.itemId) : []);

  type DraftStroke = {
    kind: 'stroke';
    brush: SketchBrush;
    points: SketchPoint[];
    color: string;
    width: number;
    opacity: number;
  };
  type DraftShape = {
    kind: 'shape';
    type: ShapeTool;
    start: SketchPoint;
    end: SketchPoint;
    color: string;
    width: number;
    fill: boolean;
    constrain: boolean;
  };
  type Draft = DraftStroke | DraftShape;

  type PanGesture = {
    startX: number;
    startY: number;
    viewX: number;
    viewY: number;
    pointerId: number;
  };
  type Manipulation = {
    kind: 'move' | 'resize';
    itemId: string;
    handle?: SketchHandle;
    start: SketchPoint;
    initial: SketchItem;
    pointerId: number;
    historyPushed: boolean;
  };
  type EraseGesture = { pointerId: number; historyPushed: boolean };

  let frame = 0;
  let panGesture: PanGesture | null = null;
  let manipulation: Manipulation | null = null;
  let erasing: EraseGesture | null = null;
  let draft: Draft | null = null;
  let activePointer: number | null = null;
  let spaceDown = false;
  let dragDepth = 0;

  let colors = {
    foreground: '#191d19',
    accent: '#1f6449',
    border: '#c2c6b5',
    surface: '#fbfbf6',
  };
  const images = new Map<string, HTMLImageElement>();
  const failedImages = new Set<string>();

  /* ---------------- tema ---------------- */

  function refreshThemeColors(): void {
    const styles = getComputedStyle(document.documentElement);
    colors = {
      foreground: styles.getPropertyValue('--foreground').trim() || colors.foreground,
      accent: styles.getPropertyValue('--accent').trim() || colors.accent,
      border: styles.getPropertyValue('--border-strong').trim() || colors.border,
      surface: styles.getPropertyValue('--surface').trim() || colors.surface,
    };
  }

  $effect(() => {
    store.data.theme;
    store.data.accent;
    queueMicrotask(() => {
      refreshThemeColors();
      if (!colorTouched) color = colors.foreground;
      scheduleDraw();
    });
  });

  /* ---------------- medidas e desenho ---------------- */

  function scheduleDraw(): void {
    if (frame) return;
    frame = requestAnimationFrame(draw);
  }

  $effect(() => {
    const stage = stageEl;
    if (!stage) return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box) return;
      stageSize = { w: box.width, h: box.height };
      scheduleDraw();
    });
    observer.observe(stage);
    return () => observer.disconnect();
  });

  $effect(() => {
    store.data.theme;
    store.data.accent;
    project.id;
    project.sketch.items.length;
    view.x;
    view.y;
    view.zoom;
    selectedId;
    tool;
    strokeWidth;
    color;
    fill;
    scheduleDraw();
  });

  $effect(() => {
    project.id;
    selectedId = null;
    undoStack = [];
    redoStack = [];
    images.clear();
    failedImages.clear();
    draft = null;
    panGesture = null;
    manipulation = null;
    erasing = null;
    activePointer = null;
    scheduleDraw();
  });

  function draw(): void {
    frame = 0;
    const canvas = canvasEl;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const w = stageSize.w;
    const h = stageSize.h;
    if (w <= 0 || h <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(w * dpr);
    const pixelHeight = Math.round(h * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, w, h);
    drawGrid(context, w, h);

    context.save();
    context.translate(view.x, view.y);
    context.scale(view.zoom, view.zoom);
    for (const item of items) drawItem(context, item);
    if (draft) drawDraft(context, draft);
    context.restore();

    if (selectedItem && tool === 'select') drawSelection(context, selectedItem);
  }

  function drawGrid(context: CanvasRenderingContext2D, w: number, h: number): void {
    const zoom = view.zoom;
    let step = 24;
    while (step * zoom < 16) step *= 2;
    while (step * zoom > 72) step /= 2;
    const spacing = step * zoom;
    if (!Number.isFinite(spacing) || spacing <= 0) return;
    const startX = ((view.x % spacing) + spacing) % spacing;
    const startY = ((view.y % spacing) + spacing) % spacing;
    context.fillStyle = colors.border;
    context.globalAlpha = 0.55;
    for (let x = startX; x < w; x += spacing) {
      for (let y = startY; y < h; y += spacing) {
        context.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }
    context.globalAlpha = 1;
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

  function strokePoints(item: SketchItem): SketchPoint[] {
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

  function drawPolyline(
    context: CanvasRenderingContext2D,
    points: SketchPoint[],
    brush: SketchBrush,
    colorValue: string,
    width: number,
    opacity: number,
  ): void {
    if (points.length === 0) return;
    const brushStyle = BRUSH_STYLE[brush];
    const lineWidth = Math.max(0.6, width * brushStyle.widthMul);
    context.save();
    context.globalAlpha = opacity;
    context.strokeStyle = colorValue;
    context.fillStyle = colorValue;
    context.lineWidth = lineWidth;
    context.lineCap = 'round';
    context.lineJoin = 'round';

    if (isDotPath(points)) {
      context.beginPath();
      context.arc(points[0].x, points[0].y, lineWidth / 2, 0, Math.PI * 2);
      context.fill();
      context.restore();
      return;
    }

    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length - 1; index += 1) {
      const current = points[index];
      const next = points[index + 1];
      const midX = (current.x + next.x) / 2;
      const midY = (current.y + next.y) / 2;
      context.quadraticCurveTo(current.x, current.y, midX, midY);
    }
    const last = points[points.length - 1];
    context.lineTo(last.x, last.y);
    context.stroke();
    context.restore();
  }

  function imageElement(src: string): HTMLImageElement | null {
    const cached = images.get(src);
    if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
    if (failedImages.has(src)) return null;
    const image = new Image();
    image.onload = () => scheduleDraw();
    image.onerror = () => {
      failedImages.add(src);
      scheduleDraw();
    };
    image.src = src;
    images.set(src, image);
    return null;
  }

  function drawItem(context: CanvasRenderingContext2D, item: SketchItem): void {
    context.save();
    context.globalAlpha = item.opacity;

    if (item.type === 'stroke') {
      const points = strokePoints(item);
      drawPolyline(
        context,
        points,
        item.brush ?? 'pen',
        item.color,
        item.width,
        item.opacity,
      );
      context.restore();
      return;
    }

    if (item.type === 'image') {
      const image = item.src ? imageElement(item.src) : null;
      if (image) {
        context.drawImage(image, item.x, item.y, item.w, item.h);
      } else {
        context.globalAlpha = 0.5;
        context.strokeStyle = colors.border;
        context.lineWidth = 1 / view.zoom;
        context.setLineDash([6 / view.zoom, 4 / view.zoom]);
        context.strokeRect(item.x, item.y, item.w, item.h);
      }
      context.restore();
      return;
    }

    if (item.type === 'line' || item.type === 'arrow') {
      const points = strokePoints(item);
      if (points.length >= 2) {
        const from = points[0];
        const to = points[1];
        context.strokeStyle = item.color;
        context.fillStyle = item.color;
        context.lineWidth = Math.max(0.6, item.width);
        context.lineCap = 'round';
        context.lineJoin = 'round';
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.stroke();
        if (item.type === 'arrow') {
          const angle = Math.atan2(to.y - from.y, to.x - from.x);
          const head = Math.max(10, item.width * 4);
          const spread = Math.PI / 7;
          context.beginPath();
          context.moveTo(to.x, to.y);
          context.lineTo(
            to.x - Math.cos(angle - spread) * head,
            to.y - Math.sin(angle - spread) * head,
          );
          context.moveTo(to.x, to.y);
          context.lineTo(
            to.x - Math.cos(angle + spread) * head,
            to.y - Math.sin(angle + spread) * head,
          );
          context.stroke();
        }
      }
      context.restore();
      return;
    }

    context.beginPath();
    switch (item.type) {
      case 'rect':
        context.rect(item.x, item.y, item.w, item.h);
        break;
      case 'ellipse':
        context.ellipse(
          item.x + item.w / 2,
          item.y + item.h / 2,
          Math.abs(item.w) / 2,
          Math.abs(item.h) / 2,
          0,
          0,
          Math.PI * 2,
        );
        break;
      case 'triangle':
        context.moveTo(item.x + item.w / 2, item.y);
        context.lineTo(item.x + item.w, item.y + item.h);
        context.lineTo(item.x, item.y + item.h);
        context.closePath();
        break;
      case 'diamond':
        context.moveTo(item.x + item.w / 2, item.y);
        context.lineTo(item.x + item.w, item.y + item.h / 2);
        context.lineTo(item.x + item.w / 2, item.y + item.h);
        context.lineTo(item.x, item.y + item.h / 2);
        context.closePath();
        break;
    }
    if (item.fill) {
      context.fillStyle = hexWithAlpha(item.color, 0.16);
      context.fill();
    }
    context.strokeStyle = item.color;
    context.lineWidth = Math.max(0.6, item.width);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.stroke();
    context.restore();
  }

  function drawDraft(context: CanvasRenderingContext2D, active: Draft): void {
    if (active.kind === 'stroke') {
      drawPolyline(
        context,
        active.points,
        active.brush,
        active.color,
        active.width,
        active.opacity,
      );
      return;
    }
    const preview = createShapeItem(
      active.type,
      active.start,
      active.end,
      { color: active.color, width: active.width, fill: active.fill },
      active.constrain,
    );
    if (preview) drawItem(context, preview);
  }

  function handlePositions(
    item: SketchItem,
  ): { handle: SketchHandle; sx: number; sy: number }[] {
    const sx = item.x * view.zoom + view.x;
    const sy = item.y * view.zoom + view.y;
    const sw = item.w * view.zoom;
    const sh = item.h * view.zoom;
    const mx = sx + sw / 2;
    const my = sy + sh / 2;
    return [
      { handle: 'nw', sx, sy },
      { handle: 'n', sx: mx, sy },
      { handle: 'ne', sx: sx + sw, sy },
      { handle: 'e', sx: sx + sw, sy: my },
      { handle: 'se', sx: sx + sw, sy: sy + sh },
      { handle: 's', sx: mx, sy: sy + sh },
      { handle: 'sw', sx, sy: sy + sh },
      { handle: 'w', sx, sy: my },
    ];
  }

  function drawSelection(context: CanvasRenderingContext2D, item: SketchItem): void {
    const sx = item.x * view.zoom + view.x;
    const sy = item.y * view.zoom + view.y;
    const sw = item.w * view.zoom;
    const sh = item.h * view.zoom;
    context.save();
    context.strokeStyle = colors.accent;
    context.lineWidth = 1.25;
    context.setLineDash([5, 4]);
    context.strokeRect(sx - 0.5, sy - 0.5, sw + 1, sh + 1);
    context.setLineDash([]);
    context.fillStyle = colors.surface;
    for (const point of handlePositions(item)) {
      context.beginPath();
      context.rect(point.sx - 4, point.sy - 4, 8, 8);
      context.fill();
      context.stroke();
    }
    context.restore();
  }

  /* ---------------- coordenadas e seleção ---------------- */

  function toWorld(clientX: number, clientY: number): SketchPoint {
    const rect = canvasEl?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - view.x) / view.zoom,
      y: (clientY - rect.top - view.y) / view.zoom,
    };
  }

  function handleAt(item: SketchItem, clientX: number, clientY: number): SketchHandle | null {
    const rect = canvasEl?.getBoundingClientRect();
    if (!rect) return null;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let picked: SketchHandle | null = null;
    let best = 10;
    for (const point of handlePositions(item)) {
      const distance = Math.hypot(px - point.sx, py - point.sy);
      if (distance <= best) {
        best = distance;
        picked = point.handle;
      }
    }
    return picked;
  }

  function handleCursor(handle: SketchHandle): string {
    if (handle === 'nw' || handle === 'se') return 'nwse-resize';
    if (handle === 'ne' || handle === 'sw') return 'nesw-resize';
    if (handle === 'n' || handle === 's') return 'ns-resize';
    return 'ew-resize';
  }

  function updateCursor(overItem = false, overHandle: SketchHandle | null = null): void {
    const canvas = canvasEl;
    if (!canvas) return;
    if (panGesture) {
      canvas.style.cursor = 'grabbing';
      return;
    }
    if (spaceDown || tool === 'hand') {
      canvas.style.cursor = 'grab';
      return;
    }
    if (manipulation) {
      canvas.style.cursor = manipulation.kind === 'resize' && manipulation.handle
        ? handleCursor(manipulation.handle)
        : 'grabbing';
      return;
    }
    if (tool === 'select') {
      canvas.style.cursor = overHandle ? handleCursor(overHandle) : overItem ? 'move' : 'default';
      return;
    }
    if (tool === 'eraser') {
      canvas.style.cursor = 'cell';
      return;
    }
    canvas.style.cursor = 'crosshair';
  }

  /* ---------------- histórico ---------------- */

  function snapshot(): SketchItem[] {
    return cloneSketchItems(project.sketch.items);
  }

  function pushUndo(): void {
    undoStack = [...undoStack.slice(-49), snapshot()];
    redoStack = [];
  }

  function undo(): void {
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return;
    redoStack = [...redoStack, snapshot()];
    undoStack = undoStack.slice(0, -1);
    store.updateSketch((sketch) => {
      sketch.items = cloneSketchItems(previous);
    });
    selectedId = null;
    scheduleDraw();
  }

  function redo(): void {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    undoStack = [...undoStack, snapshot()];
    redoStack = redoStack.slice(0, -1);
    store.updateSketch((sketch) => {
      sketch.items = cloneSketchItems(next);
    });
    selectedId = null;
    scheduleDraw();
  }

  /* ---------------- ferramentas e estilo ---------------- */

  function setTool(next: Tool): void {
    tool = next;
    menu = null;
    scheduleDraw();
    updateCursor();
  }

  function applyToSelected(patch: Partial<SketchItem>): void {
    const current = selectedItem;
    if (!current || tool !== 'select') return;
    pushUndo();
    const target = project.sketch.items.find((item) => item.id === current.id);
    if (!target) return;
    Object.assign(target, patch);
    store.save();
    scheduleDraw();
  }

  function pickColor(value: string): void {
    colorTouched = true;
    color = value;
    applyToSelected({ color: value });
  }

  function setWidth(value: number): void {
    const safe = Math.min(20, Math.max(1, Math.round(value) || 4));
    strokeWidth = safe;
    applyToSelected({ width: safe });
  }

  function toggleFill(): void {
    fill = !fill;
    if (selectedItem && shapeTypes.has(selectedItem.type)) applyToSelected({ fill });
  }

  /* ---------------- ações de itens ---------------- */

  function deleteItem(id: string): void {
    if (!project.sketch.items.some((item) => item.id === id)) return;
    pushUndo();
    store.updateSketch((sketch) => {
      sketch.items = sketch.items.filter((item) => item.id !== id);
    });
    if (selectedId === id) selectedId = null;
    scheduleDraw();
  }

  function deleteSelected(): void {
    if (selectedId) deleteItem(selectedId);
  }

  function duplicateItem(id: string): void {
    const source = project.sketch.items.find((item) => item.id === id);
    if (!source) return;
    const copy = duplicateSketchItem(source);
    pushUndo();
    store.updateSketch((sketch) => {
      sketch.items = [...sketch.items, copy];
    });
    selectedId = copy.id;
    scheduleDraw();
  }

  function duplicateSelected(): void {
    if (selectedId) duplicateItem(selectedId);
  }

  function reorderItem(id: string, toFront: boolean): void {
    const current = project.sketch.items;
    const index = current.findIndex((item) => item.id === id);
    if (index < 0) return;
    if (toFront && index === current.length - 1) return;
    if (!toFront && index === 0) return;
    pushUndo();
    const next = [...current];
    const [item] = next.splice(index, 1);
    if (toFront) next.push(item);
    else next.unshift(item);
    store.updateSketch((sketch) => {
      sketch.items = next;
    });
    scheduleDraw();
  }

  function clearBoard(): void {
    if (project.sketch.items.length === 0) return;
    pushUndo();
    store.updateSketch((sketch) => {
      sketch.items = [];
    });
    selectedId = null;
    scheduleDraw();
  }

  /* ---------------- zoom e visualização ---------------- */

  function zoomAt(factor: number, screenX: number, screenY: number): void {
    const current = project.sketch.view;
    const nextZoom = clampZoom(current.zoom * factor);
    if (nextZoom === current.zoom) return;
    const worldX = (screenX - current.x) / current.zoom;
    const worldY = (screenY - current.y) / current.zoom;
    current.zoom = nextZoom;
    current.x = screenX - worldX * nextZoom;
    current.y = screenY - worldY * nextZoom;
    scheduleDraw();
    store.save();
  }

  function zoomByButton(factor: number): void {
    zoomAt(factor, stageSize.w / 2, stageSize.h / 2);
  }

  function resetZoom(): void {
    const current = project.sketch.view;
    if (current.zoom === 1) return;
    zoomAt(1 / current.zoom, stageSize.w / 2, stageSize.h / 2);
  }

  function fitView(): void {
    const bounds = sketchBounds(project.sketch.items);
    const current = project.sketch.view;
    if (!bounds) {
      current.x = 0;
      current.y = 0;
      current.zoom = 1;
      scheduleDraw();
      store.save();
      return;
    }
    const w = Math.max(stageSize.w, 1);
    const h = Math.max(stageSize.h, 1);
    const padding = 90;
    const nextZoom = clampZoom(
      Math.min(
        (w - padding * 2) / Math.max(bounds.w, 1),
        (h - padding * 2) / Math.max(bounds.h, 1),
        1.5,
      ),
    );
    current.zoom = nextZoom;
    current.x = w / 2 - (bounds.x + bounds.w / 2) * nextZoom;
    current.y = h / 2 - (bounds.y + bounds.h / 2) * nextZoom;
    scheduleDraw();
    store.save();
  }

  /* ---------------- imagens ---------------- */

  function openImagePicker(): void {
    fileInput?.click();
  }

  async function readImageFile(file: File): Promise<string | null> {
    if (!file.type.startsWith('image/')) {
      store.notify(`"${file.name}" não é uma imagem.`, 'error');
      return null;
    }
    if (file.size > 12 * 1024 * 1024) {
      store.notify(`"${file.name}" passa de 12 MB e ficou de fora.`, 'error');
      return null;
    }
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  function measureImage(src: string): Promise<{ w: number; h: number }> {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve({ w: image.naturalWidth, h: image.naturalHeight });
      image.onerror = () => resolve({ w: 420, h: 280 });
      image.src = src;
    });
  }

  async function insertImageFile(file: File, at?: SketchPoint, offset = 0): Promise<void> {
    const src = await readImageFile(file);
    if (!src) return;
    const dimensions = await measureImage(src);
    const current = project.sketch.view;
    const center = at
      ? { x: at.x + offset, y: at.y + offset }
      : {
          x: (stageSize.w / 2 - current.x) / current.zoom + offset,
          y: (stageSize.h / 2 - current.y) / current.zoom + offset,
        };
    const item = createImageItem(src, dimensions.w, dimensions.h, center);
    pushUndo();
    store.updateSketch((sketch) => {
      sketch.items = [...sketch.items, item];
    });
    selectedId = item.id;
    tool = 'select';
    scheduleDraw();
  }

  async function onFilePicked(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    for (let index = 0; index < files.length; index += 1) {
      await insertImageFile(files[index], undefined, index * 26);
    }
  }

  async function pasteFromClipboard(): Promise<void> {
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const entry of clipboardItems) {
        const imageType = entry.types.find((type) => type.startsWith('image/'));
        if (!imageType) continue;
        const blob = await entry.getType(imageType);
        const file = new File([blob], 'imagem.png', { type: imageType });
        await insertImageFile(file);
        return;
      }
      store.notify('Nenhuma imagem na área de transferência.', 'error');
    } catch {
      store.notify('Não foi possível ler a área de transferência.', 'error');
    }
  }

  function onDragEnter(event: DragEvent): void {
    event.preventDefault();
    dragDepth += 1;
    dragOver = true;
  }

  function onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  }

  function onDragLeave(): void {
    dragDepth = Math.max(0, dragDepth - 1);
    dragOver = dragDepth > 0;
  }

  async function onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    dragDepth = 0;
    dragOver = false;
    const files = Array.from(event.dataTransfer?.files ?? []).filter((file) =>
      file.type.startsWith('image/'),
    );
    if (files.length === 0) {
      store.notify('Solte apenas arquivos de imagem no quadro.', 'error');
      return;
    }
    const at = toWorld(event.clientX, event.clientY);
    for (let index = 0; index < files.length; index += 1) {
      await insertImageFile(files[index], at, index * 26);
    }
  }

  /* ---------------- interação com o canvas ---------------- */

  function capture(pointerId: number): void {
    try {
      canvasEl?.setPointerCapture(pointerId);
    } catch {
      /* Ignora quando o ponteiro já saiu. */
    }
  }

  function eraseAt(world: SketchPoint): void {
    const zoom = project.sketch.view.zoom;
    const doomed = new Set<string>();
    for (const item of project.sketch.items) {
      if (hitSketchItem(item, world, zoom)) doomed.add(item.id);
    }
    if (doomed.size === 0) return;
    if (erasing && !erasing.historyPushed) {
      pushUndo();
      erasing.historyPushed = true;
    } else if (!erasing) {
      pushUndo();
    }
    store.updateSketch((sketch) => {
      sketch.items = sketch.items.filter((item) => !doomed.has(item.id));
    });
    if (selectedId && doomed.has(selectedId)) selectedId = null;
    scheduleDraw();
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button === 2) return;
    menu = null;
    const canvas = canvasEl;
    if (!canvas) return;

    if (event.button === 1 || tool === 'hand' || spaceDown) {
      event.preventDefault();
      panGesture = {
        startX: event.clientX,
        startY: event.clientY,
        viewX: project.sketch.view.x,
        viewY: project.sketch.view.y,
        pointerId: event.pointerId,
      };
      capture(event.pointerId);
      updateCursor();
      return;
    }

    const world = toWorld(event.clientX, event.clientY);

    if (tool === 'select') {
      const current = selectedItem;
      if (current) {
        const handle = handleAt(current, event.clientX, event.clientY);
        if (handle) {
          manipulation = {
            kind: 'resize',
            itemId: current.id,
            handle,
            start: world,
            initial: { ...current, ...(current.points ? { points: [...current.points] } : {}) },
            pointerId: event.pointerId,
            historyPushed: false,
          };
          capture(event.pointerId);
          updateCursor(false, handle);
          return;
        }
      }
      const hit = hitTopItem(project.sketch.items, world, project.sketch.view.zoom);
      if (hit) {
        selectedId = hit.id;
        manipulation = {
          kind: 'move',
          itemId: hit.id,
          start: world,
          initial: { ...hit, ...(hit.points ? { points: [...hit.points] } : {}) },
          pointerId: event.pointerId,
          historyPushed: false,
        };
        capture(event.pointerId);
        updateCursor(true, null);
        scheduleDraw();
        return;
      }
      selectedId = null;
      scheduleDraw();
      updateCursor();
      return;
    }

    if (tool === 'eraser') {
      erasing = { pointerId: event.pointerId, historyPushed: false };
      capture(event.pointerId);
      eraseAt(world);
      return;
    }

    if (brushTools.has(tool)) {
      const brush = tool as SketchBrush;
      const brushStyle = BRUSH_STYLE[brush];
      draft = {
        kind: 'stroke',
        brush,
        points: [world],
        color,
        width: strokeWidth,
        opacity: brushStyle.opacity,
      };
      activePointer = event.pointerId;
      capture(event.pointerId);
      scheduleDraw();
      updateCursor();
      return;
    }

    if (shapeTools.has(tool)) {
      draft = {
        kind: 'shape',
        type: tool as ShapeTool,
        start: world,
        end: world,
        color,
        width: strokeWidth,
        fill,
        constrain: event.shiftKey,
      };
      activePointer = event.pointerId;
      capture(event.pointerId);
      scheduleDraw();
      updateCursor();
    }
  }

  function onPointerMove(event: PointerEvent): void {
    if (panGesture && event.pointerId === panGesture.pointerId) {
      project.sketch.view.x = panGesture.viewX + (event.clientX - panGesture.startX);
      project.sketch.view.y = panGesture.viewY + (event.clientY - panGesture.startY);
      scheduleDraw();
      return;
    }

    if (manipulation && event.pointerId === manipulation.pointerId) {
      const world = toWorld(event.clientX, event.clientY);
      const zoom = project.sketch.view.zoom;
      const deltaWorldX = world.x - manipulation.start.x;
      const deltaWorldY = world.y - manipulation.start.y;
      if (!manipulation.historyPushed) {
        const screenDistance = Math.hypot(deltaWorldX, deltaWorldY) * zoom;
        if (manipulation.kind === 'move' && screenDistance < 2) return;
        if (manipulation.kind === 'resize' && screenDistance < 0.5) return;
        pushUndo();
        manipulation.historyPushed = true;
      }
      const target = project.sketch.items.find((item) => item.id === manipulation!.itemId);
      if (!target) return;
      if (manipulation.kind === 'move') {
        target.x = manipulation.initial.x + deltaWorldX;
        target.y = manipulation.initial.y + deltaWorldY;
      } else if (manipulation.handle) {
        const resized = resizeSketchItem(
          manipulation.initial,
          manipulation.handle,
          deltaWorldX,
          deltaWorldY,
          0.5 / zoom,
        );
        target.x = resized.x;
        target.y = resized.y;
        target.w = resized.w;
        target.h = resized.h;
      }
      scheduleDraw();
      return;
    }

    if (erasing && event.pointerId === erasing.pointerId) {
      eraseAt(toWorld(event.clientX, event.clientY));
      return;
    }

    if (draft && activePointer === event.pointerId) {
      const world = toWorld(event.clientX, event.clientY);
      if (draft.kind === 'stroke') {
        const last = draft.points[draft.points.length - 1];
        const step = 1.4 / project.sketch.view.zoom;
        if (Math.hypot(world.x - last.x, world.y - last.y) >= step) {
          draft.points.push(world);
          scheduleDraw();
        }
      } else {
        draft.end = world;
        draft.constrain = event.shiftKey;
        scheduleDraw();
      }
      return;
    }

    const world = toWorld(event.clientX, event.clientY);
    const zoom = project.sketch.view.zoom;
    const hit = hitTopItem(project.sketch.items, world, zoom);
    const handle = selectedItem && tool === 'select'
      ? handleAt(selectedItem, event.clientX, event.clientY)
      : null;
    updateCursor(Boolean(hit), handle);
  }

  function commitNewItem(item: SketchItem): void {
    pushUndo();
    store.updateSketch((sketch) => {
      sketch.items = [...sketch.items, item];
    });
    scheduleDraw();
  }

  function onPointerUp(event: PointerEvent): void {
    try {
      canvasEl?.releasePointerCapture(event.pointerId);
    } catch {
      /* Ignora se a captura já terminou. */
    }

    if (panGesture && event.pointerId === panGesture.pointerId) {
      panGesture = null;
      store.save();
      updateCursor();
      return;
    }

    if (manipulation && event.pointerId === manipulation.pointerId) {
      if (manipulation.historyPushed) store.save();
      manipulation = null;
      updateCursor();
      scheduleDraw();
      return;
    }

    if (erasing && event.pointerId === erasing.pointerId) {
      erasing = null;
      updateCursor();
      return;
    }

    if (draft && activePointer === event.pointerId) {
      const finished = draft;
      draft = null;
      activePointer = null;
      if (finished.kind === 'stroke') {
        const item = createStrokeItem(finished.points, finished.brush, {
          color: finished.color,
          width: finished.width,
          fill: false,
          opacity: finished.opacity,
        });
        if (item) commitNewItem(item);
      } else {
        const item = createShapeItem(
          finished.type,
          finished.start,
          finished.end,
          { color: finished.color, width: finished.width, fill: finished.fill },
          finished.constrain,
        );
        if (item) commitNewItem(item);
      }
      scheduleDraw();
      updateCursor();
    }
  }

  function onPointerCancel(): void {
    panGesture = null;
    manipulation = null;
    erasing = null;
    draft = null;
    activePointer = null;
    scheduleDraw();
    updateCursor();
  }

  function onContextMenu(event: MouseEvent): void {
    event.preventDefault();
    const world = toWorld(event.clientX, event.clientY);
    const hit = hitTopItem(project.sketch.items, world, project.sketch.view.zoom);
    if (hit) selectedId = hit.id;
    else selectedId = null;
    menu = { x: event.clientX, y: event.clientY, itemId: hit?.id ?? null };
    scheduleDraw();
  }

  function buildMenu(itemId: string | null): ContextMenuItem[] {
    if (itemId) {
      return [
        { id: 'duplicate', label: 'Duplicar', icon: Copy, hint: 'Ctrl+D' },
        { id: 'front', label: 'Trazer para frente', icon: BringToFront },
        { id: 'back', label: 'Enviar para trás', icon: SendToBack },
        { id: 'delete', label: 'Excluir', icon: Trash2, hint: 'Del', danger: true, separated: true },
      ];
    }
    return [
      { id: 'image', label: 'Inserir imagem', icon: ImagePlus },
      { id: 'paste', label: 'Colar imagem', icon: ClipboardPaste, hint: 'Ctrl+V' },
      { id: 'fit', label: 'Ajustar à tela', icon: Maximize, separated: true },
      {
        id: 'clear',
        label: 'Limpar quadro',
        icon: Trash2,
        danger: true,
        separated: true,
        disabled: project.sketch.items.length === 0,
      },
    ];
  }

  function onMenuPick(id: string): void {
    const current = menu;
    menu = null;
    if (!current) return;
    const itemId = current.itemId;
    if (id === 'duplicate' && itemId) duplicateItem(itemId);
    else if (id === 'front' && itemId) reorderItem(itemId, true);
    else if (id === 'back' && itemId) reorderItem(itemId, false);
    else if (id === 'delete' && itemId) deleteItem(itemId);
    else if (id === 'image') openImagePicker();
    else if (id === 'paste') void pasteFromClipboard();
    else if (id === 'fit') fitView();
    else if (id === 'clear') clearBoard();
  }

  /* ---------------- rolagem, atalhos e colagem ---------------- */

  $effect(() => {
    const canvas = canvasEl;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const current = project.sketch.view;
      if (event.ctrlKey || event.metaKey) {
        const rect = canvas.getBoundingClientRect();
        const factor = Math.exp(-event.deltaY * 0.0015);
        zoomAt(factor, event.clientX - rect.left, event.clientY - rect.top);
        return;
      }
      current.x -= event.deltaX;
      current.y -= event.deltaY;
      scheduleDraw();
      store.save();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  });

  $effect(() => {
    const editable = (target: EventTarget | null): boolean => {
      const element = target as HTMLElement | null;
      if (!element) return false;
      return (
        element.tagName === 'INPUT' ||
        element.tagName === 'TEXTAREA' ||
        element.tagName === 'SELECT' ||
        element.isContentEditable
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (editable(event.target)) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (mod && key === 'd') {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if (mod || event.altKey) return;

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedId) {
          event.preventDefault();
          deleteSelected();
        }
        return;
      }
      if (event.key === 'Escape') {
        menu = null;
        selectedId = null;
        draft = null;
        activePointer = null;
        scheduleDraw();
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        if (!spaceDown) {
          spaceDown = true;
          updateCursor();
        }
        return;
      }

      const matched = toolByKey.get(key);
      if (matched) {
        event.preventDefault();
        setTool(matched);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        spaceDown = false;
        updateCursor();
      }
    };

    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.items ?? [])
        .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
        .map((item) => item.getAsFile())
        .filter((file): file is File => Boolean(file));
      if (files.length === 0) return;
      event.preventDefault();
      void (async () => {
        for (let index = 0; index < files.length; index += 1) {
          await insertImageFile(files[index], undefined, index * 26);
        }
      })();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('paste', onPaste);
    };
  });
</script>

<div class="view">
  <header class="view-head">
    <div>
      <h2>Quadro</h2>
      <p>
        {project.sketch.items.length}
        {project.sketch.items.length === 1 ? ' item' : ' itens'} · tela infinita · zoom {zoomPercent}%
      </p>
    </div>
    <div class="head-actions">
      <Button variant="ghost" size="sm" onclick={fitView} title="Ajustar o conteúdo à tela">
        <Maximize size={13} strokeWidth={1.8} /> Ajustar
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onclick={clearBoard}
        disabled={project.sketch.items.length === 0}
        title="Limpar o quadro (pode desfazer com Ctrl+Z)"
      >
        <Trash2 size={13} strokeWidth={1.8} /> Limpar
      </Button>
    </div>
  </header>

  <div
    class="stage"
    class:stage--drop={dragOver}
    role="application"
    aria-label="Área do quadro livre"
    bind:this={stageEl}
    ondragenter={onDragEnter}
    ondragover={onDragOver}
    ondragleave={onDragLeave}
    ondrop={onDrop}
  >
    <canvas
      class="canvas"
      bind:this={canvasEl}
      aria-label="Quadro de rascunhos em tela infinita"
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={onPointerCancel}
      onpointerleave={() => {
        if (!panGesture && !manipulation && !draft) updateCursor();
      }}
      oncontextmenu={onContextMenu}
    ></canvas>

    <div class="toolbar" role="toolbar" aria-label="Ferramentas do quadro">
      {#each toolGroups as group, groupIndex}
        {#if groupIndex > 0}
          <span class="tool-sep" aria-hidden="true"></span>
        {/if}
        {#each group as id}
          {@const info = toolInfo[id]}
          {@const Icon = info.icon}
          <button
            type="button"
            class="tool-btn"
            data-active={tool === id}
            aria-pressed={tool === id}
            aria-label={info.label}
            title={`${info.label} (${info.shortcut})`}
            onclick={() => setTool(id)}
          >
            <Icon size={15} strokeWidth={1.8} />
          </button>
        {/each}
      {/each}
      <span class="tool-sep" aria-hidden="true"></span>
      <button
        type="button"
        class="tool-btn"
        aria-label="Inserir imagem"
        title="Inserir imagem (ou arraste e solte no quadro)"
        onclick={openImagePicker}
      >
        <ImagePlus size={15} strokeWidth={1.8} />
      </button>
      <button
        type="button"
        class="tool-btn"
        aria-label="Desfazer"
        title="Desfazer (Ctrl+Z)"
        disabled={undoStack.length === 0}
        onclick={undo}
      >
        <Undo2 size={15} strokeWidth={1.8} />
      </button>
      <button
        type="button"
        class="tool-btn"
        aria-label="Refazer"
        title="Refazer (Ctrl+Shift+Z)"
        disabled={redoStack.length === 0}
        onclick={redo}
      >
        <Redo2 size={15} strokeWidth={1.8} />
      </button>
    </div>

    <div class="options" aria-label="Cores e espessura">
      <div class="swatches" role="group" aria-label="Cor do traço">
        {#each palette as swatch}
          <button
            type="button"
            class="swatch"
            data-active={color.toLowerCase() === swatch.value.toLowerCase()}
            style:--swatch={swatch.value}
            aria-label={swatch.label}
            aria-pressed={color.toLowerCase() === swatch.value.toLowerCase()}
            title={swatch.label}
            onclick={() => pickColor(swatch.value)}
          ></button>
        {/each}
        <label class="custom-color" title="Cor personalizada">
          <input
            type="color"
            value={color}
            aria-label="Cor personalizada"
            oninput={(event) => pickColor((event.currentTarget as HTMLInputElement).value)}
          />
        </label>
      </div>
      <span class="opt-sep" aria-hidden="true"></span>
      <label class="width-control" title="Espessura do traço">
        <span class="width-label">Traço</span>
        <input
          type="range"
          min="1"
          max="20"
          step="1"
          value={strokeWidth}
          aria-label="Espessura do traço"
          oninput={(event) => setWidth(Number((event.currentTarget as HTMLInputElement).value))}
        />
        <span class="width-value">{strokeWidth}</span>
      </label>
      {#if showsFill}
        <span class="opt-sep" aria-hidden="true"></span>
        <button
          type="button"
          class="fill-toggle"
          data-active={fill}
          aria-pressed={fill}
          title="Preencher formas com uma versão clara da cor"
          onclick={toggleFill}
        >
          Preenchido
        </button>
      {/if}
    </div>

    <div class="zoombar" role="group" aria-label="Zoom">
      <button type="button" class="zoom-btn" aria-label="Diminuir zoom" title="Diminuir zoom" onclick={() => zoomByButton(1 / 1.2)}>
        <ZoomOut size={14} strokeWidth={1.8} />
      </button>
      <button type="button" class="zoom-value" title="Voltar ao zoom 100%" onclick={resetZoom}>
        {zoomPercent}%
      </button>
      <button type="button" class="zoom-btn" aria-label="Aumentar zoom" title="Aumentar zoom" onclick={() => zoomByButton(1.2)}>
        <ZoomIn size={14} strokeWidth={1.8} />
      </button>
      <button type="button" class="zoom-btn" aria-label="Ajustar à tela" title="Ajustar à tela" onclick={fitView}>
        <Maximize size={13} strokeWidth={1.8} />
      </button>
    </div>

    {#if project.sketch.items.length === 0}
      <div class="empty-hint" aria-hidden="true">
        <strong>Rascunhe à vontade</strong>
        <span>Desenhe, crie formas ou solte uma imagem aqui.</span>
        <span class="empty-keys">
          <kbd>V</kbd> selecionar · <kbd>H</kbd> mover tela · <kbd>Ctrl</kbd>+roda para zoom
        </span>
      </div>
    {/if}

    {#if dragOver}
      <div class="drop-hint" aria-hidden="true">Solte a imagem para inserir no quadro</div>
    {/if}
  </div>

  <input
    bind:this={fileInput}
    class="file-input"
    type="file"
    accept="image/*"
    multiple
    onchange={onFilePicked}
  />

  {#if menu}
    <ContextMenu
      x={menu.x}
      y={menu.y}
      label={menu.itemId ? 'Ações do objeto' : 'Ações do quadro'}
      items={menuItems}
      onpick={onMenuPick}
      onclose={() => (menu = null)}
    />
  {/if}
</div>

<style>
  .view {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    background: var(--surface);
  }

  .view-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    padding: 18px 24px 14px;
    border-bottom: 1px solid var(--border);
    flex: none;
  }

  .view-head h2 {
    margin: 0;
    font-family: var(--font-serif);
    font-size: 21px;
    font-weight: 500;
    letter-spacing: -0.015em;
  }

  .view-head p {
    margin: 2px 0 0;
    font-size: 11.5px;
    color: var(--muted-foreground);
  }

  .head-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background: var(--surface);
  }

  .stage--drop {
    background: var(--surface-2);
  }

  .canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    outline: none;
    user-select: none;
  }

  .toolbar,
  .options,
  .zoombar {
    position: absolute;
    z-index: 10;
    display: flex;
    align-items: center;
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: 0 10px 28px -20px rgb(20 24 20 / 0.45);
  }

  .toolbar {
    top: 12px;
    left: 50%;
    transform: translateX(-50%);
    gap: 1px;
    padding: 4px;
    max-width: calc(100% - 24px);
    overflow-x: auto;
    border-radius: 10px;
  }

  .tool-btn {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    flex: none;
    border-radius: 6px;
    color: var(--muted-foreground);
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .tool-btn:hover:not(:disabled) {
    background: var(--muted);
    color: var(--foreground);
  }

  .tool-btn[data-active='true'] {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .tool-btn:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .tool-sep,
  .opt-sep {
    width: 1px;
    height: 18px;
    flex: none;
    background: var(--border);
    margin: 0 3px;
  }

  .opt-sep {
    height: 16px;
    margin: 0 1px;
  }

  .options {
    top: 54px;
    left: 50%;
    transform: translateX(-50%);
    gap: 7px;
    padding: 5px 9px;
    max-width: calc(100% - 24px);
    overflow-x: auto;
    border-radius: 9px;
  }

  .swatches {
    display: flex;
    align-items: center;
    gap: 5px;
    flex: none;
  }

  .swatch {
    width: 16px;
    height: 16px;
    flex: none;
    border-radius: 50%;
    background: var(--swatch);
    box-shadow: 0 0 0 1px var(--border);
    transition: transform 100ms ease;
  }

  .swatch:hover {
    transform: scale(1.12);
  }

  .swatch[data-active='true'] {
    box-shadow:
      0 0 0 2px var(--surface),
      0 0 0 3.5px var(--accent);
  }

  .custom-color {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    margin-left: 2px;
    border-radius: 50%;
    border: 1px dashed var(--border-strong);
    cursor: pointer;
    overflow: hidden;
  }

  .custom-color:hover {
    border-color: var(--accent);
  }

  .custom-color input {
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
  }

  .custom-color input::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  .custom-color input::-webkit-color-swatch {
    border: none;
    border-radius: 50%;
  }

  .custom-color input::-moz-color-swatch {
    border: none;
    border-radius: 50%;
  }

  .width-control {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex: none;
    font-size: 11px;
    color: var(--muted-foreground);
  }

  .width-control input[type='range'] {
    width: 88px;
    min-width: 60px;
    accent-color: var(--accent);
    cursor: pointer;
  }

  .width-label {
    font-size: 10.5px;
  }

  .width-value {
    font-family: var(--font-mono);
    font-size: 10px;
    min-width: 16px;
    text-align: right;
    color: var(--foreground);
  }

  .fill-toggle {
    height: 23px;
    padding: 0 8px;
    flex: none;
    border-radius: 5px;
    border: 1px solid var(--border);
    font-size: 10.5px;
    color: var(--muted-foreground);
    transition:
      background-color 120ms ease,
      color 120ms ease,
      border-color 120ms ease;
  }

  .fill-toggle:hover {
    color: var(--foreground);
    background: var(--muted);
  }

  .fill-toggle[data-active='true'] {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent);
  }

  .zoombar {
    right: 14px;
    bottom: 14px;
    gap: 1px;
    padding: 4px;
    border-radius: 9px;
  }

  .zoom-btn,
  .zoom-value {
    display: grid;
    place-items: center;
    height: 26px;
    border-radius: 5px;
    color: var(--muted-foreground);
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .zoom-btn {
    width: 26px;
  }

  .zoom-value {
    min-width: 44px;
    padding: 0 4px;
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--foreground);
  }

  .zoom-btn:hover,
  .zoom-value:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .empty-hint {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    max-width: min(420px, calc(100% - 48px));
    text-align: center;
    color: var(--muted-foreground);
    font-size: 12px;
    line-height: 1.55;
    pointer-events: none;
  }

  .empty-hint strong {
    font-family: var(--font-serif);
    font-size: 17px;
    font-weight: 500;
    color: var(--foreground);
  }

  .empty-keys {
    font-size: 10.5px;
    opacity: 0.85;
  }

  .empty-keys kbd {
    display: inline-block;
    padding: 0 4px;
    border-radius: 3px;
    border: 1px solid var(--border);
    background: var(--surface-2);
    font-family: var(--font-mono);
    font-size: 9.5px;
    color: var(--foreground);
  }

  .drop-hint {
    position: absolute;
    inset: 10px;
    z-index: 20;
    display: grid;
    place-items: center;
    border: 2px dashed var(--accent);
    border-radius: 12px;
    background: color-mix(in srgb, var(--accent-soft) 78%, transparent);
    color: var(--accent);
    font-size: 13px;
    font-weight: 500;
    pointer-events: none;
  }

  .file-input {
    position: fixed;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }

  @media (max-width: 760px) {
    .options {
      top: 52px;
    }

    .width-control input[type='range'] {
      width: 64px;
    }
  }
</style>
