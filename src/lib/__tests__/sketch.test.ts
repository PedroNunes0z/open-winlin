import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  createShapeItem,
  createStrokeItem,
  hitSketchItem,
  normalizeSketch,
  resizeSketchItem,
  sketchBounds,
} from '../sketch';
import type { SketchItem } from '../types';

const style = { color: '#191d19', width: 4, fill: false };

describe('sketch', () => {
  it('normaliza backups antigos sem o campo do quadro', () => {
    expect(normalizeSketch(undefined)).toEqual({
      items: [],
      view: { x: 0, y: 0, zoom: 1 },
    });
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
});
