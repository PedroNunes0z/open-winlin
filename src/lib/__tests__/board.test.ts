import { describe, expect, it } from 'vitest';
import {
  addBoardColumn,
  deleteBoardColumn,
  moveTaskInList,
  renameBoardColumn,
  reorderBoardColumns,
  resolveSelectedFolderId,
  shiftBoardColumn,
  shiftTaskInBoard,
} from '../board';
import type { BoardColumn, PromptFolder, Task } from '../types';

const baseColumns = (): BoardColumn[] => [
  { id: 'c1', name: 'A fazer' },
  { id: 'c2', name: 'Em andamento' },
  { id: 'c3', name: 'Concluído' },
];

const makeTask = (id: string, columnId: string): Task => ({
  id,
  title: id,
  detail: '',
  color: 'yellow',
  columnId,
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('board state helpers', () => {
  it('move e reordena tarefas dentro e entre colunas', () => {
    const tasks = [
      makeTask('t1', 'c1'),
      makeTask('t2', 'c1'),
      makeTask('t3', 'c2'),
    ];

    const reordered = moveTaskInList(tasks, 't1', 'c1', 't2', true);
    expect(reordered?.map((t) => `${t.id}:${t.columnId}`)).toEqual([
      't2:c1',
      't1:c1',
      't3:c2',
    ]);

    const movedToEnd = moveTaskInList(tasks, 't1', 'c2');
    expect(movedToEnd?.map((t) => `${t.id}:${t.columnId}`)).toEqual([
      't2:c1',
      't3:c2',
      't1:c2',
    ]);

    expect(moveTaskInList(tasks, 't1', 'c1', 't2', false)).toBeNull();
  });

  it('move tarefas por direção (teclado/acessibilidade)', () => {
    const cols = baseColumns();
    const tasks = [makeTask('t1', 'c1'), makeTask('t2', 'c1'), makeTask('t3', 'c2')];

    const down = shiftTaskInBoard(tasks, cols, 't1', 'down');
    expect(down?.filter((t) => t.columnId === 'c1').map((t) => t.id)).toEqual(['t2', 't1']);

    const right = shiftTaskInBoard(tasks, cols, 't1', 'right');
    expect(right?.find((t) => t.id === 't1')?.columnId).toBe('c2');

    expect(shiftTaskInBoard(tasks, cols, 't1', 'up')).toBeNull();
    expect(shiftTaskInBoard(tasks, cols, 't1', 'left')).toBeNull();
  });

  it('cria, renomeia, reordena, desloca e exclui colunas com segurança', () => {
    const { columns: withNew, created } = addBoardColumn(baseColumns());
    expect(withNew).toHaveLength(4);
    expect(created.name).toBe('Nova coluna');

    const { created: second } = addBoardColumn(withNew);
    expect(second.name).toBe('Nova coluna 2');

    const renamed = renameBoardColumn(withNew, created.id, 'Revisão');
    expect(renamed?.find((c) => c.id === created.id)?.name).toBe('Revisão');
    expect(renameBoardColumn(withNew, created.id, '   ')).toBeNull();

    const reordered = reorderBoardColumns(baseColumns(), 'c1', 'c3', true);
    expect(reordered?.map((c) => c.id)).toEqual(['c2', 'c3', 'c1']);

    const shifted = shiftBoardColumn(baseColumns(), 'c2', 'left');
    expect(shifted?.map((c) => c.id)).toEqual(['c2', 'c1', 'c3']);
    expect(shiftBoardColumn(baseColumns(), 'c1', 'left')).toBeNull();

    const tasks = [makeTask('t1', 'c2'), makeTask('t2', 'c1')];
    const deleted = deleteBoardColumn(baseColumns(), tasks, 'c2');
    expect(deleted?.columns.map((c) => c.id)).toEqual(['c1', 'c3']);
    expect(deleted?.movedCount).toBe(1);
    expect(deleted?.tasks.every((t) => t.columnId === 'c1')).toBe(true);

    expect(deleteBoardColumn([{ id: 'only', name: 'Única' }], tasks, 'only')).toBeNull();
  });

  it('resolve pasta selecionada ignorando seleção inválida ou durante filtro', () => {
    const folders: PromptFolder[] = [
      { id: 'f1', name: 'Marketing', parentId: null },
      { id: 'f2', name: 'Posts', parentId: 'f1' },
    ];
    expect(resolveSelectedFolderId(folders, 'f2', false)).toBe('f2');
    expect(resolveSelectedFolderId(folders, 'f2', true)).toBeNull();
    expect(resolveSelectedFolderId(folders, 'inexistente', false)).toBeNull();
    expect(resolveSelectedFolderId(folders, null, false)).toBeNull();
  });
});
