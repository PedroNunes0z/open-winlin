import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  createDiagramItem,
  createShapeItem,
  createStrokeItem,
  createStrokeItems,
  createTextItem,
  duplicateSketchItems,
  gridStepForZoom,
  hitSketchItem,
  itemIntersectsRect,
  itemsInRect,
  normalizeSketch,
  rectFromPoints,
  resolveArrowEndpoints,
  resizeSketchItem,
  resizeSketchItemKeepingFont,
  sketchBounds,
  sketchItemIntersectsViewport,
  snapMove,
  snapPointToGrid,
  splitStrokePoints,
} from '../sketch';
import { buildSketchSvg } from '../sketch-svg';
import type { SketchItem } from '../types';

const style = { color: '#191d19', width: 4, fill: false };

describe('sketch', () => {
  it('normaliza backups antigos sem o campo do quadro', () => {
    expect(normalizeSketch(undefined)).toEqual({
      items: [],
      view: { x: 0, y: 0, zoom: 1, grid: false, snap: true },
    });
  });

  it('preserva texto, diagrama, preenchimento e preferências de grade', () => {
    const board = normalizeSketch({
      view: { x: 0, y: 0, zoom: 1, grid: true, snap: false },
      items: [
        {
          type: 'text',
          id: 't1',
          x: 0,
          y: 0,
          w: 200,
          h: 30,
          color: '#222222',
          width: 0,
          opacity: 1,
          fill: false,
          text: 'Olá',
          fontSize: 22,
          fontWeight: 700,
          align: 'center',
        },
        {
          type: 'diagram',
          id: 'd1',
          x: 10,
          y: 10,
          w: 160,
          h: 56,
          color: '#222222',
          fillColor: '#dbe9df',
          width: 2,
          opacity: 1,
          fill: true,
          text: 'Início',
        },
        {
          type: 'rect',
          x: 0,
          y: 0,
          w: 50,
          h: 50,
          color: '#222222',
          fillColor: '#ffeeaa',
          width: 3,
          opacity: 1,
          fill: true,
        },
      ],
    });
    expect(board.view).toEqual({ x: 0, y: 0, zoom: 1, grid: true, snap: false });
    expect(board.items).toHaveLength(3);
    expect(board.items[0]).toMatchObject({
      type: 'text',
      text: 'Olá',
      fontSize: 22,
      fontWeight: 700,
      align: 'center',
    });
    expect(board.items[1]).toMatchObject({
      type: 'diagram',
      fillColor: '#dbe9df',
      align: 'center',
      fontSize: 14,
    });
    expect(board.items[2].fillColor).toBe('#ffeeaa');
  });

  it('cria texto e bloco de diagrama com dimensões válidas', () => {
    const text = createTextItem(
      'Rascunho',
      { x: 40, y: 50 },
      { color: '#111111', fontSize: 20, fontWeight: 600, align: 'right' },
    );
    expect(text).toMatchObject({ type: 'text', x: 40, y: 50, w: 220, text: 'Rascunho' });
    expect(text.h).toBeGreaterThan(20);

    const node = createDiagramItem({ x: 300, y: 200 }, 20, 10, {
      color: '#111111',
      width: 2,
      fill: true,
      fillColor: '#ffffff',
    }, 'Etapa');
    expect(node.w).toBe(80);
    expect(node.h).toBe(44);
    expect(node.x).toBe(260);
    expect(node.type).toBe('diagram');
  });

  it('redimensiona mantendo proporção com Shift', () => {
    const item: SketchItem = {
      id: 'r',
      type: 'rect',
      x: 0,
      y: 0,
      w: 100,
      h: 50,
      color: '#000',
      width: 2,
      opacity: 1,
      fill: false,
    };
    const proportional = resizeSketchItem(item, 'se', 100, 0, 0.5, true);
    expect(proportional.w).toBe(200);
    expect(proportional.h).toBe(100);

    const corner = resizeSketchItem(item, 'nw', -50, 0, 0.5, true);
    expect(corner.x + corner.w).toBeCloseTo(100);
    expect(corner.y + corner.h).toBeCloseTo(50);
    expect(corner.w / corner.h).toBeCloseTo(2);

    const free = resizeSketchItem(item, 'se', 100, 0);
    expect(free).toMatchObject({ w: 200, h: 50 });
  });

  it('escala a fonte ao redimensionar texto com proporção', () => {
    const text: SketchItem = {
      id: 't',
      type: 'text',
      x: 0,
      y: 0,
      w: 220,
      h: 27,
      color: '#000',
      width: 0,
      opacity: 1,
      fill: false,
      text: 'Oi',
      fontSize: 20,
      fontWeight: 400,
      align: 'left',
    };
    const scaled = resizeSketchItemKeepingFont(text, 'se', 220, 27);
    expect(scaled.w).toBeCloseTo(440);
    expect(scaled.h).toBeCloseTo(54);
    expect(scaled.fontSize).toBeCloseTo(40);
  });

  it('liga setas aos blocos do diagrama e acompanha o movimento', () => {
    const a = createDiagramItem({ x: 100, y: 100 }, 120, 50, style, 'A');
    const b = createDiagramItem({ x: 400, y: 100 }, 120, 50, style, 'B');
    const arrow = createShapeItem(
      'arrow',
      { x: a.x + a.w / 2, y: a.y + a.h / 2 },
      { x: b.x + b.w / 2, y: b.y + b.h / 2 },
      style,
    ) as SketchItem;
    arrow.fromId = a.id;
    arrow.toId = b.id;
    const moved = { ...b, y: b.y + 100 };
    const endpoints = resolveArrowEndpoints(arrow, [a, moved, arrow]);
    expect(endpoints).not.toBeNull();
    expect(endpoints![0].x).toBeCloseTo(a.x + a.w, 1);
    expect(endpoints![1].x).toBeCloseTo(moved.x, 1);
    expect(endpoints![1].y).toBeGreaterThanOrEqual(moved.y);
    expect(endpoints![1].y).toBeLessThanOrEqual(moved.y + moved.h);
    const midpoint = {
      x: (endpoints![0].x + endpoints![1].x) / 2,
      y: (endpoints![0].y + endpoints![1].y) / 2,
    };
    expect(hitSketchItem(arrow, midpoint, 1, [a, moved, arrow])).toBe(true);
  });

  it('encaixa itens nas bordas/centros de outros e na grade', () => {
    const anchor: SketchItem = {
      id: 'anchor',
      type: 'rect',
      x: 100,
      y: 100,
      w: 100,
      h: 100,
      color: '#000',
      width: 2,
      opacity: 1,
      fill: false,
    };
    const moving: SketchItem = {
      id: 'moving',
      type: 'rect',
      x: 300,
      y: 300,
      w: 100,
      h: 100,
      color: '#000',
      width: 2,
      opacity: 1,
      fill: false,
    };
    const snapped = snapMove(moving, -194, -195, [anchor, moving], moving.id, 8, null);
    expect(snapped.dx).toBe(-200);
    expect(snapped.dy).toBe(-200);
    expect(snapped.guideX).toBe(100);
    expect(snapped.guideY).toBe(100);

    const gridSnapped = snapMove(
      { x: 22, y: 10, w: 40, h: 20 },
      0,
      0,
      [],
      undefined,
      8,
      24,
    );
    expect(gridSnapped.dx).toBe(2);
    expect(gridSnapped.dy).toBe(-6);
    expect(snapPointToGrid({ x: 47, y: 25 }, 24)).toEqual({ x: 48, y: 24 });
  });

  it('mantém o passo da grade legível em qualquer zoom', () => {
    expect(gridStepForZoom(1)).toBeGreaterThanOrEqual(12);
    expect(gridStepForZoom(0.1) * 0.1).toBeGreaterThanOrEqual(12);
    expect(gridStepForZoom(4) * 4).toBeLessThanOrEqual(64);
  });

  it('descarta itens inválidos e preserva os válidos', () => {
    const board = normalizeSketch({
      view: { x: 10, y: -4, zoom: 99 },
      items: [
        { type: 'stroke', x: 1, y: 2, w: 10, h: 10, color: '#000', width: 2, opacity: 1, fill: false, points: [0, 0, 0.5, 0.5] },
        { type: 'stroke', points: [0, 0, 1] },
        { type: 'nope' },
        { type: 'image', src: '' },
        { type: 'image', src: 'data:image/png;base64,abc', x: 5, y: 6, w: 40, h: 30, color: '#fff', width: 0, opacity: 1, fill: false },
      ],
    });
    expect(board.view.zoom).toBe(4);
    expect(board.items.map((item) => item.type)).toEqual(['stroke', 'image']);
  });

  it('cria traço com pontos normalizados dentro da caixa', () => {
    const item = createStrokeItem(
      [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
        { x: 50, y: 20 },
      ],
      'pen',
      style,
    );
    expect(item).not.toBeNull();
    expect(item?.x).toBe(10);
    expect(item?.y).toBe(20);
    expect(item?.w).toBe(40);
    expect(item?.h).toBe(20);
    expect(item?.points).toEqual([0, 0, 0.5, 1, 1, 0]);
  });

  it('mantém as extremidades ao criar linha e seta', () => {
    const arrow = createShapeItem('arrow', { x: 80, y: 60 }, { x: 20, y: 60 }, style);
    expect(arrow).not.toBeNull();
    expect(arrow?.x).toBe(20);
    expect(arrow?.w).toBe(60);
    expect(arrow?.points).toEqual([1, 0, 0, 0]);
  });

  it('respeita proporção ao criar forma com restrição', () => {
    const rect = createShapeItem('rect', { x: 0, y: 0 }, { x: 80, y: 30 }, style, true);
    expect(rect?.w).toBe(80);
    expect(rect?.h).toBe(80);
  });

  it('redimensiona pelas bordas sem inverter a caixa', () => {
    const item: SketchItem = {
      id: 'a',
      type: 'rect',
      x: 10,
      y: 10,
      w: 100,
      h: 60,
      color: '#000',
      width: 4,
      opacity: 1,
      fill: false,
    };
    const resized = resizeSketchItem(item, 'nw', 20, -10);
    expect(resized).toMatchObject({ x: 30, y: 0, w: 80, h: 70 });

    const clamped = resizeSketchItem(item, 'se', -500, -500, 2);
    expect(clamped.w).toBe(2);
    expect(clamped.h).toBe(2);
  });

  it('detecta clique em traço, forma e calcula limites', () => {
    const stroke = createStrokeItem(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      'pen',
      style,
    ) as SketchItem;
    expect(hitSketchItem(stroke, { x: 50, y: 2 }, 1)).toBe(true);
    expect(hitSketchItem(stroke, { x: 50, y: 40 }, 1)).toBe(false);

    const rect = createShapeItem('rect', { x: 200, y: 100 }, { x: 300, y: 200 }, style) as SketchItem;
    expect(hitSketchItem(rect, { x: 250, y: 150 }, 1)).toBe(true);
    expect(sketchBounds([stroke, rect])).toEqual({ x: 0, y: 0, w: 300, h: 200 });
  });

  it('limita o zoom ao intervalo permitido', () => {
    expect(clampZoom(0)).toBe(0.1);
    expect(clampZoom(10)).toBe(4);
    expect(clampZoom(1.5)).toBe(1.5);
  });

  it('seleciona itens que tocam ou cruzam a área de seleção', () => {
    const inside = createShapeItem('rect', { x: 20, y: 20 }, { x: 60, y: 60 }, style) as SketchItem;
    const outside = createShapeItem('rect', { x: 200, y: 200 }, { x: 240, y: 240 }, style) as SketchItem;
    const diagonal = createShapeItem('line', { x: 0, y: 200 }, { x: 200, y: 0 }, style) as SketchItem;
    const stroke = createStrokeItem(
      [
        { x: 90, y: 10 },
        { x: 90, y: 120 },
      ],
      'pen',
      style,
    ) as SketchItem;
    const a = createDiagramItem({ x: 300, y: 60 }, 80, 44, style, 'A');
    const b = createDiagramItem({ x: 500, y: 60 }, 80, 44, style, 'B');
    const linked = createShapeItem(
      'arrow',
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      style,
    ) as SketchItem;
    linked.fromId = a.id;
    linked.toId = b.id;

    const marquee = rectFromPoints({ x: 100, y: 100 }, { x: 10, y: 10 });
    expect(marquee).toEqual({ x: 10, y: 10, w: 90, h: 90 });

    const all = [inside, outside, diagonal, stroke, a, b, linked];
    expect(itemsInRect(all, marquee).map((item) => item.id)).toEqual([
      inside.id,
      diagonal.id,
      stroke.id,
    ]);

    expect(itemIntersectsRect(diagonal, { x: 10, y: 10, w: 30, h: 30 }, all)).toBe(false);
    expect(itemIntersectsRect(linked, { x: 390, y: 50, w: 30, h: 20 }, all)).toBe(true);
    expect(itemIntersectsRect(linked, { x: 0, y: 0, w: 20, h: 20 }, all)).toBe(false);
  });

  it('calcula limites de seta ligada usando os blocos de origem e destino', () => {
    const a = createDiagramItem({ x: 100, y: 100 }, 100, 50, style, 'A');
    const b = createDiagramItem({ x: 400, y: 100 }, 100, 50, style, 'B');
    const arrow = createShapeItem('arrow', { x: 0, y: 0 }, { x: 10, y: 10 }, style) as SketchItem;
    arrow.fromId = a.id;
    arrow.toId = b.id;
    const bounds = sketchBounds([arrow], [a, b, arrow]);
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeCloseTo(150, 1);
    expect(bounds!.x + bounds!.w).toBeCloseTo(350, 1);
  });

  it('duplica múltiplos itens remapeando ligações internas', () => {
    const a = createDiagramItem({ x: 100, y: 100 }, 100, 50, style, 'A');
    const b = createDiagramItem({ x: 300, y: 100 }, 100, 50, style, 'B');
    const arrow = createShapeItem('arrow', { x: 100, y: 100 }, { x: 300, y: 100 }, style) as SketchItem;
    arrow.fromId = a.id;
    arrow.toId = b.id;

    const copies = duplicateSketchItems([a, b, arrow], 20);
    expect(copies).toHaveLength(3);
    expect(copies[0].id).not.toBe(a.id);
    expect(copies[1].id).not.toBe(b.id);
    expect(copies[0].x).toBe(a.x + 20);
    expect(copies[2].fromId).toBe(copies[0].id);
    expect(copies[2].toId).toBe(copies[1].id);
  });

  it('ignora um conjunto de itens ao encaixar movimento em grupo', () => {
    const first: SketchItem = {
      id: 'g1',
      type: 'rect',
      x: 100,
      y: 100,
      w: 50,
      h: 50,
      color: '#000',
      width: 2,
      opacity: 1,
      fill: false,
    };
    const second: SketchItem = {
      id: 'g2',
      type: 'rect',
      x: 160,
      y: 100,
      w: 50,
      h: 50,
      color: '#000',
      width: 2,
      opacity: 1,
      fill: false,
    };
    const snapped = snapMove(
      { x: 100, y: 100, w: 110, h: 50 },
      5,
      0,
      [first, second],
      new Set(['g1', 'g2']),
      8,
      null,
    );
    expect(snapped.dx).toBe(5);
    expect(snapped.guideX).toBeUndefined();
  });

  it('divide traços longos preservando o ponto de junção', () => {
    const pts = Array.from({ length: 10 }, (_, i) => ({ x: i * 5, y: 0 }));
    const chunks = splitStrokePoints(pts, 4);
    expect(chunks).toHaveLength(3);
    expect(chunks[0][chunks[0].length - 1]).toEqual(chunks[1][0]);
    expect(chunks[1][chunks[1].length - 1]).toEqual(chunks[2][0]);

    const items = createStrokeItems(pts, 'pen', style, 4);
    expect(items).toHaveLength(3);
  });

  it('filtra itens fora da área visível e exporta SVG válido', () => {
    const inside = createShapeItem('rect', { x: 10, y: 10 }, { x: 60, y: 50 }, style) as SketchItem;
    const far = createShapeItem('ellipse', { x: 2000, y: 2000 }, { x: 2100, y: 2100 }, style) as SketchItem;
    const node = createDiagramItem({ x: 150, y: 80 }, 100, 50, style, 'A & B');

    expect(sketchItemIntersectsViewport(inside, { x: 0, y: 0, w: 400, h: 300 })).toBe(true);
    expect(sketchItemIntersectsViewport(far, { x: 0, y: 0, w: 400, h: 300 })).toBe(false);

    const svg = buildSketchSvg([inside, node], { background: '#fbfbf6', padding: 16 });
    expect(svg).not.toBeNull();
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('<rect ');
    expect(svg).toContain('A &amp; B');
    expect(buildSketchSvg([])).toBeNull();
  });
});
