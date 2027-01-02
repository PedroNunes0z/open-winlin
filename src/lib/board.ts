import type { BoardColumn, PromptFolder, Task } from './types';
import { uid } from './utils';

export type TaskDirection = 'up' | 'down' | 'left' | 'right';
export type ColumnDirection = 'left' | 'right';

/** Move uma tarefa dentro da mesma coluna ou para outra coluna, antes ou depois de `targetId`. */
export function moveTaskInList(
  tasks: Task[],
  id: string,
  columnId: string,
  targetId: string | null = null,
  after = false,
): Task[] | null {
  const task = tasks.find((item) => item.id === id);
  if (!task || targetId === id) return null;

  const rest = tasks.filter((item) => item.id !== id);
  let insertAt: number;
  if (targetId) {
    const targetIndex = rest.findIndex((item) => item.id === targetId);
    if (targetIndex === -1) return null;
    insertAt = after ? targetIndex + 1 : targetIndex;
  } else {
    insertAt = rest.length;
    for (let index = rest.length - 1; index >= 0; index -= 1) {
      if (rest[index].columnId === columnId) {
        insertAt = index + 1;
        break;
      }
    }
  }

  const next = [...rest];
  next.splice(insertAt, 0, { ...task, columnId });
  if (
    task.columnId === columnId &&
    next.every((item, index) => item.id === tasks[index].id)
  ) {
    return null;
  }
  return next;
}

/** Reordena uma coluna em relação a outra. */
export function reorderBoardColumns(
  columns: BoardColumn[],
  fromId: string,
  toId: string,
  after = false,
): BoardColumn[] | null {
  if (fromId === toId) return null;
  const fromIndex = columns.findIndex((column) => column.id === fromId);
  const targetIndex = columns.findIndex((column) => column.id === toId);
  if (fromIndex === -1 || targetIndex === -1) return null;
  const next = [...columns];
  const [moved] = next.splice(fromIndex, 1);
  const adjustedTarget = next.findIndex((column) => column.id === toId);
  if (adjustedTarget === -1) return null;
  next.splice(after ? adjustedTarget + 1 : adjustedTarget, 0, moved);
  if (next.every((column, index) => column.id === columns[index].id)) return null;
  return next;
}

/** Move uma coluna uma posição para a esquerda ou direita (suporte a teclado e menu). */
export function shiftBoardColumn(
  columns: BoardColumn[],
  id: string,
  direction: ColumnDirection,
): BoardColumn[] | null {
  const index = columns.findIndex((column) => column.id === id);
  if (index === -1) return null;
  const targetIndex = direction === 'left' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= columns.length) return null;
  return reorderBoardColumns(columns, id, columns[targetIndex].id, direction === 'right');
}

/** Move uma tarefa para cima/baixo na coluna ou para a coluna vizinha. */
export function shiftTaskInBoard(
  tasks: Task[],
  columns: BoardColumn[],
  id: string,
  direction: TaskDirection,
): Task[] | null {
  const task = tasks.find((item) => item.id === id);
  if (!task) return null;

  if (direction === 'up' || direction === 'down') {
    const siblings = tasks.filter((item) => item.columnId === task.columnId);
    const idx = siblings.findIndex((item) => item.id === id);
    const neighbor = direction === 'up' ? siblings[idx - 1] : siblings[idx + 1];
    if (!neighbor) return null;
    return moveTaskInList(tasks, id, task.columnId, neighbor.id, direction === 'down');
  }

  const colIdx = columns.findIndex((column) => column.id === task.columnId);
  if (colIdx === -1) return null;
  const nextCol = direction === 'left' ? columns[colIdx - 1] : columns[colIdx + 1];
  if (!nextCol) return null;
  return moveTaskInList(tasks, id, nextCol.id);
}

/** Cria uma nova coluna com nome padrão livre caso nenhum seja informado. */
export function addBoardColumn(
  columns: BoardColumn[],
  name = '',
): { columns: BoardColumn[]; created: BoardColumn } {
  const clean = name.trim();
  let label = clean;
  if (!label) {
    const taken = new Set(columns.map((column) => column.name.toLowerCase()));
    label = 'Nova coluna';
    let suffix = 2;
    while (taken.has(label.toLowerCase())) {
      label = `Nova coluna ${suffix}`;
      suffix += 1;
    }
  }
  const created: BoardColumn = { id: uid('col'), name: label };
  return { columns: [...columns, created], created };
}

export function renameBoardColumn(
  columns: BoardColumn[],
  id: string,
  name: string,
): BoardColumn[] | null {
  const clean = name.trim();
  if (!clean) return null;
  const index = columns.findIndex((column) => column.id === id);
  if (index === -1 || columns[index].name === clean) return null;
  return columns.map((column) => (column.id === id ? { ...column, name: clean } : column));
}

/**
 * Remove uma coluna, mantendo sempre ao menos uma. Tarefas da coluna removida
 * são movidas para a primeira coluna restante para nunca perder trabalho.
 */
export function deleteBoardColumn(
  columns: BoardColumn[],
  tasks: Task[],
  id: string,
): { columns: BoardColumn[]; tasks: Task[]; fallbackColumnId: string; movedCount: number } | null {
  if (columns.length <= 1) return null;
  if (!columns.some((column) => column.id === id)) return null;
  const remaining = columns.filter((column) => column.id !== id);
  const fallbackColumnId = remaining[0].id;
  let movedCount = 0;
  const nextTasks = tasks.map((task) => {
    if (task.columnId !== id) return task;
    movedCount += 1;
    return { ...task, columnId: fallbackColumnId };
  });
  return { columns: remaining, tasks: nextTasks, fallbackColumnId, movedCount };
}

/** Resolve a pasta de destino para criação considerando seleção e filtros ativos. */
export function resolveSelectedFolderId(
  folders: PromptFolder[],
  selectedFolderId: string | null,
  filtering = false,
): string | null {
  if (filtering || !selectedFolderId) return null;
  return folders.some((folder) => folder.id === selectedFolderId) ? selectedFolderId : null;
}
