<script lang="ts">
  import type { Component } from 'svelte';
  import { tick } from 'svelte';
  import {
    AlignCenter,
    AlignLeft,
    AlignRight,
    ArrowUpRight,
    Bold,
    BringToFront,
    Brush,
    Circle,
    ClipboardPaste,
    Copy,
    CopyPlus,
    Diamond,
    Download,
    Eraser,
    FileCode,
    Grid3x3,
    Hand,
    Highlighter,
    ImagePlus,
    Magnet,
    Maximize,
    Minus,
    MousePointer2,
    Pen,
    Pencil,
    Redo2,
    Scissors,
    SendToBack,
    Square,
    Trash2,
    Triangle,
    Type,
    Undo2,
    Workflow,
    X,
    ZoomIn,
    ZoomOut,
  } from '@lucide/svelte';
  import {
    BRUSH_STYLE,
    MAX_SKETCH_HISTORY,
    SKETCH_FONT,
    SKETCH_LINE_HEIGHT,
    clampZoom,
    cloneSketchItems,
    createDiagramItem,
    createImageItem,
    createShapeItem,
    createStrokeItems,
    createTextItem,
    duplicateSketchItems,
    gridStepForZoom,
    hitDiagramNode,
    hitSketchItem,
    hitTopItem,
    itemsInRect,
    rectFromPoints,
    resolveArrowEndpoints,
    resizeSketchItem,
    resizeSketchItemKeepingFont,
    sketchBounds,
    sketchItemIntersectsViewport,
    snapMove,
    snapPointToGrid,
    type SketchHandle,
  } from '$lib/sketch';
  import { buildSketchSvg } from '$lib/sketch-svg';
  import { isTauri, saveTextAs } from '$lib/native';
  import type {
    SketchBrush,
    SketchItem,
    SketchItemType,
    SketchPoint,
    SketchTextAlign,
  } from '$lib/types';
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
    | 'diamond'
    | 'text'
    | 'diagram';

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
    text: { label: 'Texto', shortcut: 'X', icon: Type },
    diagram: { label: 'Bloco de diagrama', shortcut: 'G', icon: Workflow },
  };

  const toolGroups: Tool[][] = [
    ['select', 'hand'],
    ['pencil', 'pen', 'marker', 'highlighter', 'eraser'],
    ['line', 'arrow', 'rect', 'ellipse', 'triangle', 'diamond'],
    ['text', 'diagram'],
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
  let fillColor = $state('#dbe9df');
  let colorTouched = false;
  let fillColorTouched = false;

  let fontSize = $state(18);
  let fontWeight = $state(400);
  let textAlign = $state<SketchTextAlign>('left');

  let selectedIds = $state<string[]>([]);
  let menu = $state<{ x: number; y: number; itemIds: string[] } | null>(null);
  let stageSize = $state({ w: 0, h: 0 });
  let dragOver = $state(false);

  let editing = $state<{ id: string; isNew: boolean } | null>(null);
  let editorValue = $state('');
  let editorEl = $state<HTMLTextAreaElement | null>(null);
  let editorSyncTick = $state(0);

  let undoStack = $state<SketchItem[][]>([]);
  let redoStack = $state<SketchItem[][]>([]);

  const selectedSet = $derived(new Set(selectedIds));
  const selectedItems = $derived(items.filter((item) => selectedSet.has(item.id)));
  const selectedItem = $derived(selectedItems.length === 1 ? selectedItems[0] : null);
  const editingItem = $derived(editing ? items.find((item) => item.id === editing!.id) ?? null : null);
  const showsFill = $derived(
    shapeTypes.has(tool as SketchItemType) ||
      tool === 'diagram' ||
      selectedItems.some((item) => shapeTypes.has(item.type) || item.type === 'diagram'),
  );
  const showsTextOptions = $derived(
    tool === 'text' ||
      tool === 'diagram' ||
      selectedItems.some((item) => item.type === 'text' || item.type === 'diagram'),
  );
  const showsWidth = $derived(
    (tool !== 'select' && tool !== 'hand' && tool !== 'text' && tool !== 'eraser') ||
      (tool === 'select' && selectedItems.some((item) => item.type !== 'text' && item.type !== 'image')),
  );
  const zoomPercent = $derived(Math.round(view.zoom * 100));
  const menuItems = $derived<ContextMenuItem[]>(menu ? buildMenu(menu.itemIds) : []);
  const editorStyle = $derived.by(() => {
    void editorSyncTick;
    const item = editingItem;
    if (!item) return '';
    const zoom = view.zoom;
    const left = item.x * zoom + view.x;
    const top = item.y * zoom + view.y;
    const padding = item.type === 'diagram' ? 8 : 0;
    return [
      `left:${left + padding}px`,
      `top:${top + padding}px`,
      `width:${Math.max(24, item.w - padding * 2) * zoom}px`,
      `height:${Math.max(16, item.h - padding * 2) * zoom}px`,
      `font-family:${SKETCH_FONT}`,
      `font-size:${(item.fontSize ?? 16) * zoom}px`,
      `font-weight:${item.fontWeight ?? 400}`,
      `line-height:${SKETCH_LINE_HEIGHT}`,
      `text-align:${item.align ?? 'left'}`,
      `color:${item.color}`,
    ].join(';');
  });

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
    fillColor?: string;
    width: number;
    fill: boolean;
    constrain: boolean;
  };
  type Draft = DraftStroke | DraftShape;

  type LinkGesture = {
    fromId: string;
    start: SketchPoint;
    end: SketchPoint;
    pointerId: number;
  };

  type PanGesture = {
    startX: number;
    startY: number;
    viewX: number;
    viewY: number;
    pointerId: number;
  };
  type Manipulation = {
    kind: 'move' | 'resize';
    itemIds: string[];
    handle?: SketchHandle;
    start: SketchPoint;
    initials: SketchItem[];
    pointerId: number;
    historyPushed: boolean;
  };
  type MarqueeGesture = {
    start: SketchPoint;
    end: SketchPoint;
    pointerId: number;
    additive: boolean;
    baseIds: string[];
  };
  type EraseGesture = { pointerId: number; historyPushed: boolean };

  let frame = 0;
  let panGesture: PanGesture | null = null;
  let manipulation: Manipulation | null = null;
  let marquee: MarqueeGesture | null = null;
  let erasing: EraseGesture | null = null;
  let draft = $state.raw<Draft | null>(null);
  let linking: LinkGesture | null = null;
  let guides: { x?: number; y?: number } = {};
  let hoveredNodeId: string | null = null;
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
      if (!fillColorTouched) {
        fillColor = store.data.theme === 'dark' ? '#21463a' : '#dbe9df';
      }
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
    view.grid;
    view.snap;
    selectedIds;
    tool;
    strokeWidth;
    color;
    fill;
    fillColor;
    editing;
    editorSyncTick;
    scheduleDraw();
  });

  $effect(() => {
    project.id;
    selectedIds = [];
    editing = null;
    undoStack = [];
    redoStack = [];
    images.clear();
    failedImages.clear();
    draft = null;
    linking = null;
    marquee = null;
    guides = {};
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
    const viewport = {
      x: -view.x / view.zoom,
      y: -view.y / view.zoom,
      w: w / view.zoom,
      h: h / view.zoom,
    };
    for (const item of items) {
      if (sketchItemIntersectsViewport(item, viewport, items)) drawItem(context, item);
    }
    if (draft) drawDraft(context, draft);
    if (linking) drawLinkPreview(context, linking);
    context.restore();

    if (tool === 'select' && !editing) {
      if (selectedItems.length === 1) drawSelection(context, selectedItems[0]);
      else if (selectedItems.length > 1) drawMultiSelection(context, selectedItems);
      if (marquee) drawMarquee(context, marquee);
    }
    drawGuides(context, w, h);
  }

  function drawGuides(context: CanvasRenderingContext2D, w: number, h: number): void {
    const zoom = view.zoom;
    if (guides.x !== undefined) {
      const x = Math.round(guides.x * zoom + view.x) + 0.5;
      context.save();
      context.strokeStyle = colors.accent;
      context.lineWidth = 1;
      context.setLineDash([4, 3]);
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, h);
      context.stroke();
      context.restore();
    }
    if (guides.y !== undefined) {
      const y = Math.round(guides.y * zoom + view.y) + 0.5;
      context.save();
      context.strokeStyle = colors.accent;
      context.lineWidth = 1;
      context.setLineDash([4, 3]);
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(w, y);
      context.stroke();
      context.restore();
    }
  }

  function drawLinkPreview(context: CanvasRenderingContext2D, link: LinkGesture): void {
    const node = items.find((item) => item.id === link.fromId);
    if (!node) return;
    const from = nodeAnchorOf(node, link.end);
    context.save();
    context.strokeStyle = color;
    context.lineWidth = Math.max(1.2, strokeWidth / view.zoom > 0 ? Math.min(strokeWidth, 3) : 2);
    context.setLineDash([6 / view.zoom, 4 / view.zoom]);
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(link.end.x, link.end.y);
    context.stroke();
    const target = hoveredNodeId
      ? items.find((item) => item.id === hoveredNodeId && item.type === 'diagram')
      : null;
    if (target) {
      context.setLineDash([]);
      context.lineWidth = 2 / view.zoom;
      context.strokeStyle = colors.accent;
      context.strokeRect(target.x - 4 / view.zoom, target.y - 4 / view.zoom, target.w + 8 / view.zoom, target.h + 8 / view.zoom);
    }
    context.restore();
  }

  function nodeAnchorOf(node: SketchItem, toward: SketchPoint): SketchPoint {
    const cx = node.x + node.w / 2;
    const cy = node.y + node.h / 2;
    const dx = toward.x - cx;
    const dy = toward.y - cy;
    if (Math.abs(dx) < 0.0001 && Math.abs(dy) < 0.0001) return { x: cx, y: cy };
    const tx = Math.abs(dx) < 0.0001 ? Infinity : (node.w / 2) / Math.abs(dx);
    const ty = Math.abs(dy) < 0.0001 ? Infinity : (node.h / 2) / Math.abs(dy);
    const t = Math.min(tx, ty);
    return { x: cx + dx * t, y: cy + dy * t };
  }

  function drawGrid(context: CanvasRenderingContext2D, w: number, h: number): void {
    const zoom = view.zoom;
    const step = gridStepForZoom(zoom);
    const spacing = step * zoom;
    if (!Number.isFinite(spacing) || spacing <= 0) return;
    if (view.grid) {
      const startX = ((view.x % spacing) + spacing) % spacing;
      const startY = ((view.y % spacing) + spacing) % spacing;
      context.save();
      context.strokeStyle = colors.border;
      context.lineWidth = 1;
      context.globalAlpha = 0.45;
      context.beginPath();
      for (let x = startX; x < w; x += spacing) {
        const px = Math.round(x) + 0.5;
        context.moveTo(px, 0);
        context.lineTo(px, h);
      }
      for (let y = startY; y < h; y += spacing) {
        const py = Math.round(y) + 0.5;
        context.moveTo(0, py);
        context.lineTo(w, py);
      }
      context.stroke();
      context.restore();
      return;
    }
    let dotStep = 24;
    while (dotStep * zoom < 16) dotStep *= 2;
    while (dotStep * zoom > 72) dotStep /= 2;
    const dotSpacing = dotStep * zoom;
    const startX = ((view.x % dotSpacing) + dotSpacing) % dotSpacing;
    const startY = ((view.y % dotSpacing) + dotSpacing) % dotSpacing;
    context.fillStyle = colors.border;
    context.globalAlpha = 0.5;
    for (let x = startX; x < w; x += dotSpacing) {
      for (let y = startY; y < h; y += dotSpacing) {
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

  /** Quebra o texto em linhas que cabem em `maxWidth`. */
  function wrapText(
    context: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
  ): string[] {
    const lines: string[] = [];
    const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
    for (const paragraph of paragraphs) {
      if (paragraph === '') {
        lines.push('');
        continue;
      }
      const words = paragraph.split(/(\s+)/);
      let current = '';
      for (const word of words) {
        const candidate = current + word;
        if (current !== '' && context.measureText(candidate).width > maxWidth) {
          lines.push(current.trimEnd());
          current = word.trimStart();
          while (context.measureText(current).width > maxWidth && current.length > 1) {
            let cut = current.length - 1;
            while (cut > 1 && context.measureText(current.slice(0, cut)).width > maxWidth) cut -= 1;
            lines.push(current.slice(0, cut));
            current = current.slice(cut);
          }
        } else {
          current = candidate;
        }
      }
      lines.push(current.trimEnd());
    }
    return lines;
  }

  function applyTextFont(context: CanvasRenderingContext2D, item: SketchItem): void {
    context.font = `${item.fontWeight ?? 400} ${item.fontSize ?? 16}px ${SKETCH_FONT}`;
    context.textBaseline = 'top';
    context.textAlign = 'left';
  }

  function drawTextLines(
    context: CanvasRenderingContext2D,
    item: SketchItem,
    centerVertically = false,
  ): void {
    if (editing?.id === item.id) return;
    const text = item.text ?? '';
    if (!text) return;
    applyTextFont(context, item);
    const size = item.fontSize ?? 16;
    const lineHeight = size * SKETCH_LINE_HEIGHT;
    const lines = wrapText(context, text, Math.max(8, item.w));
    const totalHeight = lines.length * lineHeight;
    const startY = centerVertically
      ? item.y + Math.max(0, (item.h - totalHeight) / 2)
      : item.y;
    const align = item.align ?? (centerVertically ? 'center' : 'left');
    context.fillStyle = item.color;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const y = startY + index * lineHeight;
      if (align === 'center') {
        context.fillText(line, item.x + item.w / 2, y, Math.max(8, item.w));
      } else if (align === 'right') {
        const width = Math.min(context.measureText(line).width, item.w);
        context.fillText(line, item.x + item.w - width, y, Math.max(8, item.w));
      } else {
        context.fillText(line, item.x, y, Math.max(8, item.w));
      }
    }
  }

  function roundRectPath(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
  ): void {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    context.moveTo(x + r, y);
    context.lineTo(x + w - r, y);
    context.quadraticCurveTo(x + w, y, x + w, y + r);
    context.lineTo(x + w, y + h - r);
    context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    context.lineTo(x + r, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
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

    if (item.type === 'text') {
      drawTextLines(context, item);
      context.restore();
      return;
    }

    if (item.type === 'line' || item.type === 'arrow') {
      const endpoints = resolveArrowEndpoints(item, items);
      if (endpoints) {
        const [from, to] = endpoints;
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
      case 'diagram':
        roundRectPath(context, item.x, item.y, item.w, item.h, Math.min(12, item.h / 4, item.w / 6));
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
    const isNode = item.type === 'diagram';
    if (item.fill || isNode) {
      if (item.fillColor) context.fillStyle = item.fillColor;
      else context.fillStyle = hexWithAlpha(item.color, isNode ? 0.12 : 0.16);
      context.fill();
    }
    context.strokeStyle = item.color;
    context.lineWidth = Math.max(0.6, item.width);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.stroke();
    if (isNode) {
      context.globalAlpha = 1;
      drawTextLines(context, item, true);
    }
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
      {
        color: active.color,
        width: active.width,
        fill: active.fill,
        fillColor: active.fillColor,
      },
      active.constrain,
    );
    if (preview) drawItem(context, preview);
  }

  function selectionBounds(item: SketchItem): { x: number; y: number; w: number; h: number } {
    if (item.type === 'arrow' && (item.fromId || item.toId)) {
      const endpoints = resolveArrowEndpoints(item, items);
      if (endpoints) {
        const [from, to] = endpoints;
        return {
          x: Math.min(from.x, to.x),
          y: Math.min(from.y, to.y),
          w: Math.max(Math.abs(to.x - from.x), 0.01),
          h: Math.max(Math.abs(to.y - from.y), 0.01),
        };
      }
    }
    return { x: item.x, y: item.y, w: item.w, h: item.h };
  }

  function handlePositions(
    item: SketchItem,
  ): { handle: SketchHandle; sx: number; sy: number }[] {
    const bounds = selectionBounds(item);
    const sx = bounds.x * view.zoom + view.x;
    const sy = bounds.y * view.zoom + view.y;
    const sw = bounds.w * view.zoom;
    const sh = bounds.h * view.zoom;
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
    const bounds = selectionBounds(item);
    const sx = bounds.x * view.zoom + view.x;
    const sy = bounds.y * view.zoom + view.y;
    const sw = bounds.w * view.zoom;
    const sh = bounds.h * view.zoom;
    context.save();
    context.strokeStyle = colors.accent;
    context.lineWidth = 1.25;
    context.setLineDash([5, 4]);
    context.strokeRect(sx - 0.5, sy - 0.5, sw + 1, sh + 1);
    context.setLineDash([]);
    if (item.type === 'arrow' && (item.fromId || item.toId)) {
      context.restore();
      return;
    }
    context.fillStyle = colors.surface;
    for (const point of handlePositions(item)) {
      context.beginPath();
      context.rect(point.sx - 4, point.sy - 4, 8, 8);
      context.fill();
      context.stroke();
    }
    context.restore();
  }

  function drawMultiSelection(context: CanvasRenderingContext2D, selected: SketchItem[]): void {
    const zoom = view.zoom;
    context.save();
    context.strokeStyle = hexWithAlpha(colors.accent, 0.55);
    context.lineWidth = 1;
    context.setLineDash([]);
    for (const item of selected) {
      const bounds = selectionBounds(item);
      const sx = bounds.x * zoom + view.x;
      const sy = bounds.y * zoom + view.y;
      const sw = bounds.w * zoom;
      const sh = bounds.h * zoom;
      context.strokeRect(sx - 0.5, sy - 0.5, sw + 1, sh + 1);
    }
    const group = sketchBounds(selected, items);
    if (group) {
      const sx = group.x * zoom + view.x - 4;
      const sy = group.y * zoom + view.y - 4;
      const sw = group.w * zoom + 8;
      const sh = group.h * zoom + 8;
      context.fillStyle = hexWithAlpha(colors.accent, 0.04);
      context.fillRect(sx, sy, sw, sh);
      context.strokeStyle = colors.accent;
      context.lineWidth = 1.25;
      context.setLineDash([5, 4]);
      context.strokeRect(sx - 0.5, sy - 0.5, sw + 1, sh + 1);
    }
    context.restore();
  }

  function drawMarquee(context: CanvasRenderingContext2D, active: MarqueeGesture): void {
    const rect = rectFromPoints(active.start, active.end);
    const zoom = view.zoom;
    const sx = rect.x * zoom + view.x;
    const sy = rect.y * zoom + view.y;
    const sw = rect.w * zoom;
    const sh = rect.h * zoom;
    if (Math.hypot(sw, sh) < 3) return;

    const preview = itemsInRect(items, rect);
    context.save();
    context.strokeStyle = hexWithAlpha(colors.accent, 0.7);
    context.lineWidth = 1;
    for (const item of preview) {
      const bounds = selectionBounds(item);
      context.strokeRect(
        bounds.x * zoom + view.x - 0.5,
        bounds.y * zoom + view.y - 0.5,
        bounds.w * zoom + 1,
        bounds.h * zoom + 1,
      );
    }
    context.fillStyle = hexWithAlpha(colors.accent, 0.12);
    context.strokeStyle = colors.accent;
    context.lineWidth = 1.25;
    context.fillRect(sx, sy, sw, sh);
    context.strokeRect(Math.round(sx) + 0.5, Math.round(sy) + 0.5, Math.round(sw), Math.round(sh));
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
    if (marquee) {
      canvas.style.cursor = 'crosshair';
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
    undoStack = [...undoStack.slice(-(MAX_SKETCH_HISTORY - 1)), snapshot()];
    redoStack = [];
  }

  function undo(): void {
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return;
    redoStack = [...redoStack.slice(-(MAX_SKETCH_HISTORY - 1)), snapshot()];
    undoStack = undoStack.slice(0, -1);
    store.updateSketch((sketch) => {
      sketch.items = cloneSketchItems(previous);
    });
    selectedIds = [];
    scheduleDraw();
  }

  function redo(): void {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    undoStack = [...undoStack.slice(-(MAX_SKETCH_HISTORY - 1)), snapshot()];
    redoStack = redoStack.slice(0, -1);
    store.updateSketch((sketch) => {
      sketch.items = cloneSketchItems(next);
    });
    selectedIds = [];
    scheduleDraw();
  }

  /* ---------------- ferramentas e estilo ---------------- */

  function setTool(next: Tool): void {
    if (editing) commitEditing();
    tool = next;
    menu = null;
    if (next !== 'select' && next !== 'text' && next !== 'diagram') selectedIds = [];
    scheduleDraw();
    updateCursor();
  }

  function syncControlsFromItem(item: SketchItem): void {
    if (item.type !== 'image' && item.type !== 'text') {
      color = item.color;
      colorTouched = true;
    }
    if (item.width >= 1) strokeWidth = Math.min(20, Math.max(1, Math.round(item.width)));
    if (shapeTypes.has(item.type) || item.type === 'diagram') {
      fill = item.fill || item.type === 'diagram';
      if (item.fillColor) {
        fillColor = item.fillColor;
        fillColorTouched = true;
      }
    }
    if (item.type === 'text' || item.type === 'diagram') {
      fontSize = item.fontSize ?? (item.type === 'text' ? 18 : 14);
      fontWeight = item.fontWeight ?? (item.type === 'text' ? 400 : 500);
      textAlign = item.align ?? (item.type === 'diagram' ? 'center' : 'left');
    }
  }

  function applyToSelected(
    patch: Partial<SketchItem>,
    predicate?: (item: SketchItem) => boolean,
  ): void {
    const targets = predicate ? selectedItems.filter(predicate) : selectedItems;
    if (targets.length === 0) return;
    if (!(tool === 'select' || tool === 'text' || tool === 'diagram')) return;
    const ids = new Set(targets.map((item) => item.id));
    pushUndo();
    for (const item of project.sketch.items) {
      if (ids.has(item.id)) Object.assign(item, patch);
    }
    store.save();
    scheduleDraw();
  }

  function pickColor(value: string): void {
    colorTouched = true;
    color = value;
    applyToSelected({ color: value }, (item) => item.type !== 'image');
  }

  function pickFillColor(value: string): void {
    fillColorTouched = true;
    fillColor = value;
    fill = true;
    applyToSelected(
      { fill: true, fillColor: value },
      (item) => shapeTypes.has(item.type) || item.type === 'diagram',
    );
  }

  function setWidth(value: number): void {
    const safe = Math.min(20, Math.max(1, Math.round(value) || 4));
    strokeWidth = safe;
    applyToSelected({ width: safe }, (item) => item.type !== 'text' && item.type !== 'image');
  }

  function toggleFill(): void {
    fill = !fill;
    applyToSelected(
      { fill, ...(fill && fillColor ? { fillColor } : {}) },
      (item) => shapeTypes.has(item.type) || item.type === 'diagram',
    );
  }

  function setFontSize(value: number): void {
    const safe = Math.min(400, Math.max(6, Math.round(value) || 16));
    fontSize = safe;
    applyToSelected({ fontSize: safe }, (item) => item.type === 'text' || item.type === 'diagram');
  }

  function toggleBold(): void {
    const next = fontWeight >= 600 ? 400 : 700;
    fontWeight = next;
    applyToSelected({ fontWeight: next }, (item) => item.type === 'text' || item.type === 'diagram');
  }

  function setTextAlign(value: SketchTextAlign): void {
    textAlign = value;
    applyToSelected({ align: value }, (item) => item.type === 'text' || item.type === 'diagram');
  }

  function measureTextHeight(text: string, width: number, item: { fontSize?: number; fontWeight?: number }): number {
    const context = canvasEl?.getContext('2d');
    const size = item.fontSize ?? 16;
    const lineHeight = size * SKETCH_LINE_HEIGHT;
    if (!text) return lineHeight;
    if (!context) return text.split('\n').length * lineHeight;
    context.save();
    context.font = `${item.fontWeight ?? 400} ${size}px ${SKETCH_FONT}`;
    const lines = wrapText(context, text, Math.max(8, width));
    context.restore();
    return Math.max(lineHeight, lines.length * lineHeight);
  }

  /* ---------------- edição de texto ---------------- */

  function startEditing(itemId: string, isNew = false): void {
    if (editing && editing.id === itemId) return;
    if (editing) commitEditing();
    const item = project.sketch.items.find((candidate) => candidate.id === itemId);
    if (!item || (item.type !== 'text' && item.type !== 'diagram')) return;
    selectedIds = [itemId];
    editing = { id: itemId, isNew };
    editorValue = item.text ?? '';
    void (async () => {
      await tick();
      if (!editing || editing.id !== itemId) return;
      editorEl?.focus();
      if (isNew) editorEl?.select();
      else {
        const end = editorEl?.value.length ?? 0;
        editorEl?.setSelectionRange(end, end);
      }
    })();
    scheduleDraw();
  }

  function onEditorInput(event: Event): void {
    editorValue = (event.currentTarget as HTMLTextAreaElement).value;
    editorSyncTick += 1;
  }

  function commitEditing(): void {
    const current = editing;
    if (!current) return;
    editing = null;
    const target = project.sketch.items.find((item) => item.id === current.id);
    if (!target) return;
    const value = editorValue.replace(/\s+$/, '');
    if (value.trim() === '') {
      if (current.isNew) {
        store.updateSketch((sketch) => {
          sketch.items = sketch.items.filter((item) => item.id !== current.id);
        });
        if (undoStack.length > 0) undoStack = undoStack.slice(0, -1);
        selectedIds = selectedIds.filter((id) => id !== current.id);
      } else if ((target.text ?? '') !== '') {
        pushUndo();
        target.text = '';
        if (target.type === 'text') target.h = measureTextHeight('', target.w, target);
        store.save();
      }
      scheduleDraw();
      return;
    }
    const normalized = target.type === 'text' ? value : editorValue;
    const changed = (target.text ?? '') !== normalized;
    if (changed && !current.isNew) pushUndo();
    target.text = normalized;
    if (target.type === 'text') {
      target.h = measureTextHeight(normalized, target.w, target);
    }
    store.save();
    scheduleDraw();
  }

  function cancelEditing(): void {
    const current = editing;
    if (!current) return;
    editing = null;
    if (current.isNew) {
      store.updateSketch((sketch) => {
        sketch.items = sketch.items.filter((item) => item.id !== current.id);
      });
      if (undoStack.length > 0) undoStack = undoStack.slice(0, -1);
      selectedIds = selectedIds.filter((id) => id !== current.id);
    }
    scheduleDraw();
  }

  function onEditorKeyDown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
      return;
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      commitEditing();
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey && editingItem?.type === 'diagram') {
      event.preventDefault();
      commitEditing();
    }
  }

  /* ---------------- ações de itens ---------------- */

  function deleteItems(ids: string[]): void {
    if (ids.length === 0) return;
    const doomed = new Set(ids);
    if (!project.sketch.items.some((item) => doomed.has(item.id))) return;
    pushUndo();
    store.updateSketch((sketch) => {
      sketch.items = sketch.items.filter((item) => !doomed.has(item.id));
    });
    selectedIds = selectedIds.filter((id) => !doomed.has(id));
    scheduleDraw();
  }

  function deleteSelected(): void {
    deleteItems(selectedIds);
  }

  function duplicateItems(ids: string[]): void {
    const idSet = new Set(ids);
    const sources = project.sketch.items.filter((item) => idSet.has(item.id));
    if (sources.length === 0) return;
    const copies = duplicateSketchItems(sources);
    pushUndo();
    store.updateSketch((sketch) => {
      sketch.items = [...sketch.items, ...copies];
    });
    selectedIds = copies.map((copy) => copy.id);
    if (copies.length === 1) syncControlsFromItem(copies[0]);
    scheduleDraw();
  }

  function duplicateSelected(): void {
    duplicateItems(selectedIds);
  }

  function copySelected(): void {
    if (selectedItems.length === 0) return;
    store.sketchClipboard = cloneSketchItems(selectedItems);
    store.notify(
      store.sketchClipboard.length === 1
        ? 'Objeto copiado.'
        : `${store.sketchClipboard.length} objetos copiados.`,
    );
  }

  function cutSelected(): void {
    if (selectedItems.length === 0) return;
    copySelected();
    deleteSelected();
  }

  function pasteItem(): void {
    if (store.sketchClipboard.length === 0) return;
    const copies = duplicateSketchItems(store.sketchClipboard, 22);
    pushUndo();
    store.updateSketch((sketch) => {
      sketch.items = [...sketch.items, ...copies];
    });
    selectedIds = copies.map((copy) => copy.id);
    tool = 'select';
    if (copies.length === 1) syncControlsFromItem(copies[0]);
    scheduleDraw();
    updateCursor();
  }

  function nudgeSelected(dx: number, dy: number): void {
    const movableIds = new Set(
      selectedItems
        .filter((item) => !(item.type === 'arrow' && item.fromId && item.toId))
        .map((item) => item.id),
    );
    if (movableIds.size === 0) return;
    pushUndo();
    for (const item of project.sketch.items) {
      if (!movableIds.has(item.id)) continue;
      item.x += dx;
      item.y += dy;
    }
    store.save();
    scheduleDraw();
  }

  async function exportSvg(): Promise<void> {
    const svg = buildSketchSvg(project.sketch.items, { background: colors.surface, padding: 32 });
    if (!svg) {
      store.notify('Não há nada para exportar no quadro.', 'error');
      return;
    }
    if (isTauri) {
      const saved = await saveTextAs(svg, 'quadro.svg');
      if (saved) store.notify('Quadro exportado como SVG.');
      return;
    }
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'quadro.svg';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    store.notify('Quadro exportado como SVG.');
  }

  async function exportPng(): Promise<void> {
    const bounds = sketchBounds(project.sketch.items);
    if (!bounds) {
      store.notify('Não há nada para exportar no quadro.', 'error');
      return;
    }
    await Promise.all(
      project.sketch.items
        .filter((item) => item.type === 'image' && item.src)
        .map(
          (item) =>
            new Promise<void>((resolve) => {
              const image = new Image();
              image.onload = () => {
                images.set(item.src!, image);
                resolve();
              };
              image.onerror = () => resolve();
              image.src = item.src!;
            }),
        ),
    );
    const padding = 32;
    const width = Math.max(1, Math.ceil(bounds.w + padding * 2));
    const height = Math.max(1, Math.ceil(bounds.h + padding * 2));
    const scale = Math.min(2, Math.max(1, 4096 / Math.max(width, height)));
    const offscreen = document.createElement('canvas');
    offscreen.width = Math.ceil(width * scale);
    offscreen.height = Math.ceil(height * scale);
    const context = offscreen.getContext('2d');
    if (!context) return;
    context.scale(scale, scale);
    context.fillStyle = colors.surface;
    context.fillRect(0, 0, width, height);
    context.translate(padding - bounds.x, padding - bounds.y);
    for (const item of project.sketch.items) drawItem(context, item);
    const blob = await new Promise<Blob | null>((resolve) => offscreen.toBlob(resolve, 'image/png'));
    if (!blob) {
      store.notify('Não foi possível gerar a imagem.', 'error');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'quadro.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    store.notify('Quadro exportado como PNG.');
  }

  function reorderItems(ids: string[], toFront: boolean): void {
    const idSet = new Set(ids);
    const current = project.sketch.items;
    const picked = current.filter((item) => idSet.has(item.id));
    if (picked.length === 0) return;
    const rest = current.filter((item) => !idSet.has(item.id));
    const next = toFront ? [...rest, ...picked] : [...picked, ...rest];
    if (!next.some((item, index) => item.id !== current[index].id)) return;
    pushUndo();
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
    selectedIds = [];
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
    selectedIds = [item.id];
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
    selectedIds = selectedIds.filter((id) => !doomed.has(id));
    scheduleDraw();
  }

  function snapGridPoint(point: SketchPoint): SketchPoint {
    if (!view.snap || !view.grid) return point;
    return snapPointToGrid(point, gridStepForZoom(view.zoom));
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button === 2) return;
    if (editing) commitEditing();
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
    const zoom = project.sketch.view.zoom;

    if (tool === 'select') {
      const current = selectedItem;
      if (current && !(current.type === 'arrow' && (current.fromId || current.toId))) {
        const handle = handleAt(current, event.clientX, event.clientY);
        if (handle) {
          manipulation = {
            kind: 'resize',
            itemIds: [current.id],
            handle,
            start: world,
            initials: cloneSketchItems([current]),
            pointerId: event.pointerId,
            historyPushed: false,
          };
          capture(event.pointerId);
          updateCursor(false, handle);
          return;
        }
      }
      const hit = hitTopItem(project.sketch.items, world, zoom);
      if (hit) {
        if (event.shiftKey) {
          selectedIds = selectedSet.has(hit.id)
            ? selectedIds.filter((id) => id !== hit.id)
            : [...selectedIds, hit.id];
          if (selectedIds.length === 1) {
            const only = project.sketch.items.find((item) => item.id === selectedIds[0]);
            if (only) syncControlsFromItem(only);
          }
          updateCursor(true, null);
          scheduleDraw();
          return;
        }
        if (!selectedSet.has(hit.id)) {
          selectedIds = [hit.id];
          syncControlsFromItem(hit);
        }
        const activeIds = selectedSet.has(hit.id) ? selectedIds : [hit.id];
        const activeSet = new Set(activeIds);
        const moving = project.sketch.items.filter(
          (item) => activeSet.has(item.id) && !(item.type === 'arrow' && item.fromId && item.toId),
        );
        if (moving.length > 0) {
          manipulation = {
            kind: 'move',
            itemIds: moving.map((item) => item.id),
            start: world,
            initials: cloneSketchItems(moving),
            pointerId: event.pointerId,
            historyPushed: false,
          };
          capture(event.pointerId);
        }
        updateCursor(moving.length > 0, null);
        scheduleDraw();
        return;
      }
      const baseIds = event.shiftKey ? [...selectedIds] : [];
      if (!event.shiftKey) selectedIds = [];
      marquee = {
        start: world,
        end: world,
        pointerId: event.pointerId,
        additive: event.shiftKey,
        baseIds,
      };
      capture(event.pointerId);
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

    if (tool === 'text') {
      const at = snapGridPoint(world);
      const item = createTextItem(
        '',
        at,
        { color, fontSize, fontWeight, align: textAlign },
        240,
      );
      pushUndo();
      store.updateSketch((sketch) => {
        sketch.items = [...sketch.items, item];
      });
      selectedIds = [item.id];
      tool = 'select';
      startEditing(item.id, true);
      updateCursor();
      return;
    }

    if (tool === 'diagram') {
      const existing = hitDiagramNode(project.sketch.items, world, zoom);
      if (existing) {
        linking = {
          fromId: existing.id,
          start: world,
          end: world,
          pointerId: event.pointerId,
        };
        selectedIds = [existing.id];
        capture(event.pointerId);
        scheduleDraw();
        return;
      }
      const at = snapGridPoint(world);
      const item = createDiagramItem(
        at,
        168,
        58,
        {
          color,
          width: Math.min(strokeWidth, 6),
          fill: true,
          fillColor: fill ? fillColor : undefined,
        },
        'Bloco',
      );
      pushUndo();
      store.updateSketch((sketch) => {
        sketch.items = [...sketch.items, item];
      });
      selectedIds = [item.id];
      tool = 'select';
      syncControlsFromItem(item);
      startEditing(item.id, true);
      updateCursor();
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
      const start = snapGridPoint(world);
      draft = {
        kind: 'shape',
        type: tool as ShapeTool,
        start,
        end: start,
        color,
        fillColor: fill ? fillColor : undefined,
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

    if (marquee && event.pointerId === marquee.pointerId) {
      marquee.end = toWorld(event.clientX, event.clientY);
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
      if (manipulation.kind === 'move') {
        let dx = deltaWorldX;
        let dy = deltaWorldY;
        guides = {};
        if (view.snap) {
          const bounds = sketchBounds(manipulation.initials, project.sketch.items);
          if (bounds) {
            const gridStep = view.grid ? gridStepForZoom(zoom) : null;
            const snapped = snapMove(
              bounds,
              deltaWorldX,
              deltaWorldY,
              project.sketch.items,
              new Set(selectedIds),
              8 / zoom,
              gridStep,
            );
            dx = snapped.dx;
            dy = snapped.dy;
            guides = {
              ...(snapped.guideX !== undefined ? { x: snapped.guideX } : {}),
              ...(snapped.guideY !== undefined ? { y: snapped.guideY } : {}),
            };
          }
        }
        const byId = new Map(project.sketch.items.map((item) => [item.id, item]));
        for (const initial of manipulation.initials) {
          const target = byId.get(initial.id);
          if (!target) continue;
          target.x = initial.x + dx;
          target.y = initial.y + dy;
        }
      } else if (manipulation.handle && manipulation.initials[0]) {
        const initial = manipulation.initials[0];
        const target = project.sketch.items.find((item) => item.id === initial.id);
        if (!target) return;
        const keepAspect = event.shiftKey;
        const resized =
          initial.type === 'text' && keepAspect
            ? resizeSketchItemKeepingFont(initial, manipulation.handle, deltaWorldX, deltaWorldY, 0.5 / zoom)
            : resizeSketchItem(initial, manipulation.handle, deltaWorldX, deltaWorldY, 0.5 / zoom, keepAspect);
        target.x = resized.x;
        target.y = resized.y;
        target.w = resized.w;
        target.h = resized.h;
        if (initial.type === 'text' && keepAspect && resized.fontSize !== undefined) {
          target.fontSize = resized.fontSize;
        } else if (initial.type === 'text') {
          target.h = measureTextHeight(target.text ?? '', target.w, target);
        }
      }
      scheduleDraw();
      return;
    }

    if (erasing && event.pointerId === erasing.pointerId) {
      eraseAt(toWorld(event.clientX, event.clientY));
      return;
    }

    if (linking && event.pointerId === linking.pointerId) {
      const world = toWorld(event.clientX, event.clientY);
      linking.end = world;
      const node = hitDiagramNode(project.sketch.items, world, project.sketch.view.zoom, linking.fromId);
      hoveredNodeId = node?.id ?? null;
      scheduleDraw();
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
        draft.end = snapGridPoint(world);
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
    selectedIds = [item.id];
    scheduleDraw();
  }

  function finishLinking(link: LinkGesture, world: SketchPoint): void {
    const target = hitDiagramNode(project.sketch.items, world, project.sketch.view.zoom, link.fromId);
    if (!target) return;
    const source = project.sketch.items.find((item) => item.id === link.fromId);
    if (!source) return;
    const fromCenter = { x: source.x + source.w / 2, y: source.y + source.h / 2 };
    const toCenter = { x: target.x + target.w / 2, y: target.y + target.h / 2 };
    const arrow = createShapeItem(
      'arrow',
      fromCenter,
      toCenter,
      { color, width: Math.max(1.5, Math.min(strokeWidth, 4)), fill: false },
      false,
    );
    if (!arrow) return;
    arrow.fromId = source.id;
    arrow.toId = target.id;
    commitNewItem(arrow);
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

    if (marquee && event.pointerId === marquee.pointerId) {
      const finished = marquee;
      marquee = null;
      const end = toWorld(event.clientX, event.clientY);
      const dx = (end.x - finished.start.x) * project.sketch.view.zoom;
      const dy = (end.y - finished.start.y) * project.sketch.view.zoom;
      if (Math.hypot(dx, dy) >= 3) {
        const rect = rectFromPoints(finished.start, end);
        const hits = itemsInRect(project.sketch.items, rect).map((item) => item.id);
        if (finished.additive) {
          const combined = new Set([...finished.baseIds, ...hits]);
          selectedIds = project.sketch.items
            .filter((item) => combined.has(item.id))
            .map((item) => item.id);
        } else {
          selectedIds = hits;
        }
        if (selectedIds.length === 1) {
          const only = project.sketch.items.find((item) => item.id === selectedIds[0]);
          if (only) syncControlsFromItem(only);
        }
      }
      scheduleDraw();
      updateCursor();
      return;
    }

    if (manipulation && event.pointerId === manipulation.pointerId) {
      if (manipulation.historyPushed) store.save();
      manipulation = null;
      guides = {};
      updateCursor();
      scheduleDraw();
      return;
    }

    if (erasing && event.pointerId === erasing.pointerId) {
      erasing = null;
      updateCursor();
      return;
    }

    if (linking && event.pointerId === linking.pointerId) {
      const finished = linking;
      linking = null;
      hoveredNodeId = null;
      finishLinking(finished, toWorld(event.clientX, event.clientY));
      updateCursor();
      scheduleDraw();
      return;
    }

    if (draft && activePointer === event.pointerId) {
      const finished = draft;
      draft = null;
      activePointer = null;
      if (finished.kind === 'stroke') {
        const created = createStrokeItems(finished.points, finished.brush, {
          color: finished.color,
          width: finished.width,
          fill: false,
          opacity: finished.opacity,
        });
        if (created.length > 0) {
          pushUndo();
          store.updateSketch((sketch) => {
            sketch.items = [...sketch.items, ...created];
          });
          selectedIds = created.map((entry) => entry.id);
          scheduleDraw();
        }
      } else {
        const item = createShapeItem(
          finished.type,
          finished.start,
          finished.end,
          {
            color: finished.color,
            width: finished.width,
            fill: finished.fill,
            fillColor: finished.fillColor,
          },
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
    marquee = null;
    erasing = null;
    draft = null;
    linking = null;
    hoveredNodeId = null;
    guides = {};
    activePointer = null;
    scheduleDraw();
    updateCursor();
  }

  function onDoubleClick(event: MouseEvent): void {
    const world = toWorld(event.clientX, event.clientY);
    const hit = hitTopItem(project.sketch.items, world, project.sketch.view.zoom);
    if (!hit) return;
    if (hit.type === 'text' || hit.type === 'diagram') {
      event.preventDefault();
      selectedIds = [hit.id];
      startEditing(hit.id, false);
    }
  }

  function onContextMenu(event: MouseEvent): void {
    event.preventDefault();
    if (editing) commitEditing();
    const world = toWorld(event.clientX, event.clientY);
    const hit = hitTopItem(project.sketch.items, world, project.sketch.view.zoom);
    if (hit) {
      if (!selectedSet.has(hit.id)) {
        selectedIds = [hit.id];
        syncControlsFromItem(hit);
      }
    } else {
      selectedIds = [];
    }
    menu = { x: event.clientX, y: event.clientY, itemIds: hit ? [...selectedIds] : [] };
    scheduleDraw();
  }

  function toggleGrid(): void {
    store.updateSketch((sketch) => {
      sketch.view.grid = !sketch.view.grid;
    });
    scheduleDraw();
  }

  function toggleSnap(): void {
    store.updateSketch((sketch) => {
      sketch.view.snap = !sketch.view.snap;
    });
  }

  function buildMenu(itemIds: string[]): ContextMenuItem[] {
    if (itemIds.length > 1) {
      return [
        { id: 'copy', label: `Copiar (${itemIds.length})`, icon: Copy, hint: 'Ctrl+C' },
        { id: 'cut', label: `Recortar (${itemIds.length})`, icon: Scissors, hint: 'Ctrl+X' },
        {
          id: 'duplicate',
          label: `Duplicar (${itemIds.length})`,
          icon: CopyPlus,
          hint: 'Ctrl+D',
          separated: true,
        },
        { id: 'front', label: 'Trazer para frente', icon: BringToFront },
        { id: 'back', label: 'Enviar para trás', icon: SendToBack },
        {
          id: 'delete',
          label: `Excluir (${itemIds.length})`,
          icon: Trash2,
          hint: 'Del',
          danger: true,
          separated: true,
        },
      ];
    }
    if (itemIds.length === 1) {
      const item = project.sketch.items.find((candidate) => candidate.id === itemIds[0]);
      const editableText = item && (item.type === 'text' || item.type === 'diagram');
      return [
        ...(editableText
          ? [{ id: 'edit', label: 'Editar texto', icon: Type, hint: 'Duplo clique' }]
          : []),
        { id: 'copy', label: 'Copiar', icon: Copy, hint: 'Ctrl+C', separated: editableText },
        { id: 'cut', label: 'Recortar', icon: Scissors, hint: 'Ctrl+X' },
        { id: 'duplicate', label: 'Duplicar', icon: CopyPlus, hint: 'Ctrl+D', separated: true },
        { id: 'front', label: 'Trazer para frente', icon: BringToFront },
        { id: 'back', label: 'Enviar para trás', icon: SendToBack },
        { id: 'delete', label: 'Excluir', icon: Trash2, hint: 'Del', danger: true, separated: true },
      ];
    }
    const pasteLabel =
      store.sketchClipboard.length > 1
        ? 'Colar objetos'
        : store.sketchClipboard.length === 1
          ? 'Colar objeto'
          : 'Colar imagem';
    return [
      { id: 'image', label: 'Inserir imagem', icon: ImagePlus },
      { id: 'paste', label: pasteLabel, icon: ClipboardPaste, hint: 'Ctrl+V' },
      { id: 'grid', label: view.grid ? 'Ocultar grade' : 'Mostrar grade', icon: Grid3x3, separated: true },
      { id: 'snap', label: view.snap ? 'Desligar ímã' : 'Ligar ímã', icon: Magnet },
      { id: 'export', label: 'Exportar PNG', icon: Download },
      { id: 'export-svg', label: 'Exportar SVG', icon: FileCode },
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
    const itemIds = current.itemIds;
    if (id === 'edit' && itemIds.length === 1) startEditing(itemIds[0], false);
    else if (id === 'copy' && itemIds.length > 0) copySelected();
    else if (id === 'cut' && itemIds.length > 0) cutSelected();
    else if (id === 'duplicate' && itemIds.length > 0) duplicateItems(itemIds);
    else if (id === 'front' && itemIds.length > 0) reorderItems(itemIds, true);
    else if (id === 'back' && itemIds.length > 0) reorderItems(itemIds, false);
    else if (id === 'delete' && itemIds.length > 0) deleteItems(itemIds);
    else if (id === 'image') openImagePicker();
    else if (id === 'paste') {
      if (store.sketchClipboard.length > 0) pasteItem();
      else void pasteFromClipboard();
    }
    else if (id === 'grid') toggleGrid();
    else if (id === 'snap') toggleSnap();
    else if (id === 'export') void exportPng();
    else if (id === 'export-svg') void exportSvg();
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
      if (mod && key === 'a') {
        if (project.sketch.items.length > 0) {
          event.preventDefault();
          if (editing) commitEditing();
          tool = 'select';
          selectedIds = project.sketch.items.map((item) => item.id);
          if (selectedIds.length === 1) syncControlsFromItem(project.sketch.items[0]);
          scheduleDraw();
          updateCursor();
        }
        return;
      }
      if (mod && key === 'd') {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if (mod && key === 'c') {
        if (selectedIds.length > 0) {
          event.preventDefault();
          copySelected();
        }
        return;
      }
      if (mod && key === 'x') {
        if (selectedIds.length > 0) {
          event.preventDefault();
          cutSelected();
        }
        return;
      }
      if (mod && key === 'v') {
        if (store.sketchClipboard.length > 0) {
          event.preventDefault();
          pasteItem();
        }
        return;
      }
      if (mod && (key === '=' || key === '+')) {
        event.preventDefault();
        zoomByButton(1.2);
        return;
      }
      if (mod && key === '-') {
        event.preventDefault();
        zoomByButton(1 / 1.2);
        return;
      }
      if (mod && key === '0') {
        event.preventDefault();
        resetZoom();
        return;
      }
      if (mod || event.altKey) return;

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedIds.length > 0) {
          event.preventDefault();
          deleteSelected();
        }
        return;
      }
      if (event.key.startsWith('Arrow') && selectedIds.length > 0) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        if (event.key === 'ArrowLeft') nudgeSelected(-step, 0);
        else if (event.key === 'ArrowRight') nudgeSelected(step, 0);
        else if (event.key === 'ArrowUp') nudgeSelected(0, -step);
        else if (event.key === 'ArrowDown') nudgeSelected(0, step);
        return;
      }
      if (event.key === 'Escape') {
        menu = null;
        selectedIds = [];
        draft = null;
        marquee = null;
        activePointer = null;
        scheduleDraw();
        updateCursor();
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
      <Button
        variant="ghost"
        size="sm"
        onclick={() => void exportSvg()}
        disabled={project.sketch.items.length === 0}
        title="Exportar o quadro como vetor SVG"
      >
        <FileCode size={13} strokeWidth={1.8} /> Exportar SVG
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onclick={() => void exportPng()}
        disabled={project.sketch.items.length === 0}
        title="Exportar o quadro como imagem PNG"
      >
        <Download size={13} strokeWidth={1.8} /> Exportar PNG
      </Button>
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
        if (!panGesture && !manipulation && !draft && !linking && !marquee) updateCursor();
      }}
      ondblclick={onDoubleClick}
      oncontextmenu={onContextMenu}
    ></canvas>

    {#if editing && editingItem}
      <textarea
        class="text-editor"
        class:text-editor--node={editingItem.type === 'diagram'}
        style={editorStyle}
        bind:this={editorEl}
        bind:value={editorValue}
        aria-label={editingItem.type === 'diagram' ? 'Texto do bloco' : 'Texto'}
        spellcheck="false"
        oninput={onEditorInput}
        onkeydown={onEditorKeyDown}
        onblur={() => commitEditing()}
        onpointerdown={(event) => event.stopPropagation()}
      ></textarea>
    {/if}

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
      <span class="tool-sep" aria-hidden="true"></span>
      <button
        type="button"
        class="tool-btn"
        data-active={Boolean(view.grid)}
        aria-pressed={Boolean(view.grid)}
        aria-label="Grade de linhas"
        title="Grade de linhas e colunas"
        onclick={toggleGrid}
      >
        <Grid3x3 size={15} strokeWidth={1.8} />
      </button>
      <button
        type="button"
        class="tool-btn"
        data-active={view.snap !== false}
        aria-pressed={view.snap !== false}
        aria-label="Ímã de alinhamento"
        title="Ímã: alinha bordas e centros (e a grade, quando ligada)"
        onclick={toggleSnap}
      >
        <Magnet size={15} strokeWidth={1.8} />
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
      {#if showsWidth}
        <span class="opt-sep" aria-hidden="true"></span>
        <label class="width-control" title="Espessura do traço">
          <span class="width-preview" aria-hidden="true">
            <span
              class="width-dot"
              style:width={`${Math.min(16, 2 + strokeWidth * 0.8)}px`}
              style:height={`${Math.min(16, 2 + strokeWidth * 0.8)}px`}
            ></span>
          </span>
          <input
            class="width-slider"
            type="range"
            min="1"
            max="20"
            step="1"
            value={strokeWidth}
            style:--progress={`${((strokeWidth - 1) / 19) * 100}%`}
            aria-label="Espessura do traço"
            oninput={(event) => setWidth(Number((event.currentTarget as HTMLInputElement).value))}
          />
          <span class="width-value">{strokeWidth}</span>
        </label>
      {/if}
      {#if showsFill}
        <span class="opt-sep" aria-hidden="true"></span>
        <button
          type="button"
          class="fill-toggle"
          data-active={fill}
          aria-pressed={fill}
          title={fill ? 'Remover preenchimento' : 'Preencher a forma com uma cor separada'}
          onclick={toggleFill}
        >
          <span class="fill-chip" style:background={fill ? fillColor : 'transparent'}></span>
          <span>{fill ? 'Preenchido' : 'Sem preenchimento'}</span>
        </button>
        {#if fill}
          <label class="fill-color" title="Cor de preenchimento">
            <input
              type="color"
              value={fillColor}
              aria-label="Cor de preenchimento"
              oninput={(event) => pickFillColor((event.currentTarget as HTMLInputElement).value)}
            />
          </label>
        {/if}
      {/if}
      {#if showsTextOptions}
        <span class="opt-sep" aria-hidden="true"></span>
        <div class="text-controls" role="group" aria-label="Texto">
          <button
            type="button"
            class="opt-btn"
            data-active={fontWeight >= 600}
            aria-pressed={fontWeight >= 600}
            title="Negrito"
            onclick={toggleBold}
          >
            <Bold size={13} strokeWidth={2} />
          </button>
          <label class="font-size-control" title="Tamanho da fonte">
            <span class="font-size-label">A</span>
            <input
              class="font-size-input"
              type="number"
              min="6"
              max="400"
              step="1"
              value={fontSize}
              aria-label="Tamanho da fonte"
              onchange={(event) => setFontSize(Number((event.currentTarget as HTMLInputElement).value))}
            />
            <span class="font-size-unit">px</span>
          </label>
          <span class="opt-sep opt-sep--inner" aria-hidden="true"></span>
          <button
            type="button"
            class="opt-btn"
            data-active={textAlign === 'left'}
            title="Alinhar à esquerda"
            onclick={() => setTextAlign('left')}
          >
            <AlignLeft size={13} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            class="opt-btn"
            data-active={textAlign === 'center'}
            title="Centralizar"
            onclick={() => setTextAlign('center')}
          >
            <AlignCenter size={13} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            class="opt-btn"
            data-active={textAlign === 'right'}
            title="Alinhar à direita"
            onclick={() => setTextAlign('right')}
          >
            <AlignRight size={13} strokeWidth={1.8} />
          </button>
        </div>
      {/if}
    </div>

    {#if selectedItems.length > 1 && tool === 'select' && !editing}
      <div class="selectionbar" role="toolbar" aria-label="Ações da seleção">
        <span class="sel-count">{selectedItems.length} selecionados</span>
        <span class="tool-sep" aria-hidden="true"></span>
        <button
          type="button"
          class="tool-btn"
          aria-label="Copiar seleção"
          title="Copiar (Ctrl+C)"
          onclick={copySelected}
        >
          <Copy size={14} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          class="tool-btn"
          aria-label="Duplicar seleção"
          title="Duplicar (Ctrl+D)"
          onclick={duplicateSelected}
        >
          <CopyPlus size={14} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          class="tool-btn"
          aria-label="Trazer seleção para frente"
          title="Trazer para frente"
          onclick={() => reorderItems(selectedIds, true)}
        >
          <BringToFront size={14} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          class="tool-btn"
          aria-label="Enviar seleção para trás"
          title="Enviar para trás"
          onclick={() => reorderItems(selectedIds, false)}
        >
          <SendToBack size={14} strokeWidth={1.8} />
        </button>
        <span class="tool-sep" aria-hidden="true"></span>
        <button
          type="button"
          class="tool-btn sel-btn--danger"
          aria-label="Excluir seleção"
          title="Excluir (Del)"
          onclick={deleteSelected}
        >
          <Trash2 size={14} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          class="tool-btn"
          aria-label="Limpar seleção"
          title="Limpar seleção (Esc)"
          onclick={() => {
            selectedIds = [];
            scheduleDraw();
          }}
        >
          <X size={14} strokeWidth={1.8} />
        </button>
      </div>
    {/if}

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

    {#if project.sketch.items.length === 0 && !draft}
      <div class="empty-hint" aria-hidden="true">
        <strong>Rascunhe à vontade</strong>
        <span>Desenhe, crie formas, textos, diagramas ou solte uma imagem aqui.</span>
        <span class="empty-keys">
          <kbd>V</kbd> selecionar · <kbd>X</kbd> texto · <kbd>G</kbd> diagrama · <kbd>Ctrl</kbd>+roda para zoom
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
      label={menu.itemIds.length > 1
        ? `Ações dos ${menu.itemIds.length} objetos selecionados`
        : menu.itemIds.length === 1
          ? 'Ações do objeto'
          : 'Ações do quadro'}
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
  .selectionbar,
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
    gap: 7px;
    flex: none;
    font-size: 11px;
    color: var(--muted-foreground);
  }

  .width-preview {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    flex: none;
    border-radius: 5px;
    background: var(--surface-2);
    border: 1px solid var(--border);
  }

  .width-dot {
    display: block;
    border-radius: 50%;
    background: var(--foreground);
    opacity: 0.82;
    transition:
      width 110ms ease,
      height 110ms ease;
  }

  .width-slider {
    -webkit-appearance: none;
    appearance: none;
    width: 104px;
    min-width: 64px;
    height: 18px;
    margin: 0;
    background: transparent;
    cursor: pointer;
  }

  .width-slider::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 999px;
    background: linear-gradient(
      to right,
      var(--accent) 0,
      var(--accent) var(--progress, 20%),
      var(--border) var(--progress, 20%),
      var(--border) 100%
    );
  }

  .width-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 14px;
    height: 14px;
    margin-top: -5px;
    border-radius: 50%;
    background: var(--accent);
    border: 2px solid var(--surface);
    box-shadow: 0 0 0 1px var(--accent);
    transition: transform 100ms ease;
  }

  .width-slider:hover::-webkit-slider-thumb,
  .width-slider:focus-visible::-webkit-slider-thumb {
    transform: scale(1.12);
  }

  .width-slider::-moz-range-track {
    height: 4px;
    border-radius: 999px;
    background: var(--border);
  }

  .width-slider::-moz-range-progress {
    height: 4px;
    border-radius: 999px;
    background: var(--accent);
  }

  .width-slider::-moz-range-thumb {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--accent);
    border: 2px solid var(--surface);
    box-shadow: 0 0 0 1px var(--accent);
  }

  .width-value {
    font-family: var(--font-mono);
    font-size: 10px;
    min-width: 18px;
    text-align: right;
    color: var(--foreground);
  }

  .fill-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 8px 0 6px;
    flex: none;
    border-radius: 5px;
    border: 1px solid var(--border);
    font-size: 10.5px;
    color: var(--muted-foreground);
    white-space: nowrap;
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

  .fill-chip {
    width: 12px;
    height: 12px;
    flex: none;
    border-radius: 50%;
    border: 1px solid var(--border-strong);
  }

  .fill-color {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    flex: none;
    border-radius: 50%;
    border: 1px solid var(--border-strong);
    overflow: hidden;
    cursor: pointer;
  }

  .fill-color:hover {
    border-color: var(--accent);
  }

  .fill-color input {
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
  }

  .fill-color input::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  .fill-color input::-webkit-color-swatch {
    border: none;
  }

  .text-controls {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex: none;
  }

  .opt-btn {
    display: grid;
    place-items: center;
    width: 26px;
    height: 24px;
    border-radius: 5px;
    color: var(--muted-foreground);
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .opt-btn:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .opt-btn[data-active='true'] {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .font-size-control {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 24px;
    padding: 0 5px;
    border: 1px solid var(--border);
    border-radius: 5px;
    color: var(--muted-foreground);
    cursor: text;
  }

  .font-size-control:focus-within {
    border-color: var(--accent);
  }

  .font-size-label {
    font-size: 9.5px;
    opacity: 0.8;
  }

  .font-size-input {
    width: 32px;
    padding: 0;
    border: none;
    background: transparent;
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--foreground);
    text-align: right;
    outline: none;
    -moz-appearance: textfield;
    appearance: textfield;
  }

  .font-size-input::-webkit-inner-spin-button,
  .font-size-input::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  .font-size-unit {
    font-size: 9px;
    opacity: 0.7;
  }

  .opt-sep--inner {
    height: 14px;
    margin: 0 2px;
  }

  .text-editor {
    position: absolute;
    z-index: 12;
    margin: 0;
    padding: 1px 3px;
    border: 1.5px solid var(--accent);
    border-radius: 4px;
    background: color-mix(in srgb, var(--surface) 86%, transparent);
    box-shadow: 0 6px 20px -12px rgb(20 24 20 / 0.55);
    resize: none;
    overflow: hidden;
    outline: none;
    white-space: pre-wrap;
    word-break: break-word;
    caret-color: var(--accent);
  }

  .text-editor--node {
    padding: 8px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--surface) 78%, transparent);
  }

  .selectionbar {
    left: 50%;
    bottom: 14px;
    transform: translateX(-50%);
    gap: 2px;
    padding: 4px 6px;
    max-width: calc(100% - 24px);
    overflow-x: auto;
    border-radius: 9px;
  }

  .sel-count {
    padding: 0 6px;
    font-size: 11px;
    font-weight: 500;
    color: var(--foreground);
    white-space: nowrap;
  }

  .sel-btn--danger:hover:not(:disabled) {
    background: var(--danger-soft);
    color: var(--danger);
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

    .selectionbar {
      bottom: 56px;
    }

    .width-slider {
      width: 64px;
    }
  }
</style>
