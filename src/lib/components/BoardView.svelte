<script lang="ts">
  import { tick } from 'svelte';
  import {
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    Clock,
    EllipsisVertical,
    GripVertical,
    Pencil,
    Plus,
    Trash2,
  } from '@lucide/svelte';
  import { modals } from '$lib/modals.svelte';
  import type { ColumnDirection, TaskDirection } from '$lib/board';
  import type { BoardColumn, Task } from '$lib/types';
  import { store } from '$lib/workspace.svelte';
  import Button from './ui/Button.svelte';
  import ContextMenu, { type ContextMenuItem } from './ui/ContextMenu.svelte';

  const COLUMN_MIME = 'application/x-winlin-column';
  const TASK_MIME = 'application/x-winlin-task';

  let dragId = $state<string | null>(null);
  let overColumn = $state<string | null>(null);
  let draggedColumnId = $state<string | null>(null);
  let columnDropTarget = $state<{ id: string; side: 'before' | 'after' } | null>(null);
  let cardDropTarget = $state<{ id: string; side: 'before' | 'after' } | null>(null);

  let renamingColumnId = $state<string | null>(null);
  let renameValue = $state('');
  let renameInput = $state<HTMLInputElement | null>(null);

  type BoardMenu =
    | { kind: 'column'; id: string; x: number; y: number }
    | { kind: 'task'; id: string; x: number; y: number };

  let menu = $state<BoardMenu | null>(null);
  let announcement = $state('');

  const project = $derived(store.project);
  const columns = $derived(project.board.columns);
  const tasksFor = (columnId: string) => project.tasks.filter((task) => task.columnId === columnId);
  const doneColumn = $derived(columns[columns.length - 1]?.id ?? '');
  const doneCount = $derived(project.tasks.filter((task) => task.columnId === doneColumn).length);

  const menuItems = $derived.by<ContextMenuItem[]>(() => {
    if (!menu) return [];
    if (menu.kind === 'column') {
      const idx = columns.findIndex((column) => column.id === menu!.id);
      if (idx === -1) return [];
      const column = columns[idx];
      return [
        { id: 'col:add-task', label: 'Nova tarefa aqui', icon: Plus },
        { id: 'col:rename', label: 'Renomear coluna', icon: Pencil, hint: 'F2', separated: true },
        {
          id: 'col:left',
          label: 'Mover para a esquerda',
          icon: ArrowLeft,
          hint: 'Alt+←',
          disabled: idx === 0,
          separated: true,
        },
        {
          id: 'col:right',
          label: 'Mover para a direita',
          icon: ArrowRight,
          hint: 'Alt+→',
          disabled: idx === columns.length - 1,
        },
        {
          id: 'col:delete',
          label: `Excluir "${column.name}"`,
          icon: Trash2,
          danger: true,
          separated: true,
          disabled: columns.length <= 1,
        },
      ];
    }
    const task = project.tasks.find((item) => item.id === menu!.id);
    if (!task) return [];
    const siblings = tasksFor(task.columnId);
    const taskIdx = siblings.findIndex((item) => item.id === task.id);
    const colIdx = columns.findIndex((column) => column.id === task.columnId);
    return [
      { id: 'task:edit', label: 'Editar tarefa', icon: Pencil },
      {
        id: 'task:up',
        label: 'Mover para cima',
        icon: ArrowUp,
        hint: 'Alt+↑',
        disabled: taskIdx <= 0,
        separated: true,
      },
      {
        id: 'task:down',
        label: 'Mover para baixo',
        icon: ArrowDown,
        hint: 'Alt+↓',
        disabled: taskIdx === -1 || taskIdx >= siblings.length - 1,
      },
      {
        id: 'task:left',
        label: 'Mover para a esquerda',
        icon: ArrowLeft,
        hint: 'Alt+←',
        disabled: colIdx <= 0,
      },
      {
        id: 'task:right',
        label: 'Mover para a direita',
        icon: ArrowRight,
        hint: 'Alt+→',
        disabled: colIdx === -1 || colIdx >= columns.length - 1,
      },
      { id: 'task:delete', label: 'Excluir tarefa', icon: Trash2, danger: true, separated: true },
    ];
  });

  function announce(message: string) {
    announcement = '';
    queueMicrotask(() => (announcement = message));
  }

  async function startColumnRename(column: BoardColumn) {
    renamingColumnId = column.id;
    renameValue = column.name;
    await tick();
    renameInput?.focus();
    renameInput?.select();
  }

  function commitColumnRename() {
    const id = renamingColumnId;
    if (!id) return;
    renamingColumnId = null;
    store.renameColumn(id, renameValue);
  }

  function cancelColumnRename() {
    renamingColumnId = null;
  }

  async function addColumn() {
    const created = store.addColumn();
    announce(`Coluna "${created.name}" criada.`);
    await startColumnRename(created);
  }

  function requestDeleteColumn(column: BoardColumn) {
    if (columns.length <= 1) return;
    const count = tasksFor(column.id).length;
    const fallback = columns.find((item) => item.id !== column.id)?.name ?? 'a primeira coluna';
    const message =
      count > 0
        ? `A coluna "${column.name}" será excluída e ${count} ${count === 1 ? 'tarefa será movida' : 'tarefas serão movidas'} para "${fallback}".`
        : `A coluna vazia "${column.name}" será excluída.`;
    modals.ask({
      title: 'Excluir coluna?',
      message,
      confirmLabel: 'Excluir coluna',
      action: () => {
        if (store.deleteColumn(column.id)) announce(`Coluna "${column.name}" excluída.`);
      },
    });
  }

  function moveColumnByKey(column: BoardColumn, direction: ColumnDirection) {
    if (!store.shiftColumn(column.id, direction)) return;
    announce(`Coluna "${column.name}" movida para a ${direction === 'left' ? 'esquerda' : 'direita'}.`);
    void tick().then(() => {
      document.querySelector<HTMLElement>(`[data-column-head="${CSS.escape(column.id)}"]`)?.focus();
    });
  }

  function moveTaskByKey(task: Task, direction: TaskDirection) {
    if (!store.shiftTask(task.id, direction)) return;
    const label =
      direction === 'up'
        ? 'para cima'
        : direction === 'down'
          ? 'para baixo'
          : direction === 'left'
            ? 'para a coluna à esquerda'
            : 'para a coluna à direita';
    announce(`Tarefa "${task.title}" movida ${label}.`);
    void tick().then(() => {
      document.querySelector<HTMLElement>(`[data-task-card="${CSS.escape(task.id)}"]`)?.focus();
    });
  }

  function openColumnMenu(event: MouseEvent, columnId: string) {
    event.preventDefault();
    event.stopPropagation();
    menu = { kind: 'column', id: columnId, x: event.clientX, y: event.clientY };
  }

  function openColumnMenuButton(event: MouseEvent, columnId: string) {
    event.stopPropagation();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { kind: 'column', id: columnId, x: rect.left, y: rect.bottom + 4 };
  }

  function openTaskMenu(event: MouseEvent, taskId: string) {
    event.preventDefault();
    event.stopPropagation();
    menu = { kind: 'task', id: taskId, x: event.clientX, y: event.clientY };
  }

  function onMenuPick(id: string) {
    const current = menu;
    menu = null;
    if (!current) return;

    if (current.kind === 'column') {
      const column = columns.find((item) => item.id === current.id);
      if (!column) return;
      if (id === 'col:add-task') modals.task = { columnId: column.id };
      else if (id === 'col:rename') void startColumnRename(column);
      else if (id === 'col:left') moveColumnByKey(column, 'left');
      else if (id === 'col:right') moveColumnByKey(column, 'right');
      else if (id === 'col:delete') requestDeleteColumn(column);
      return;
    }

    const task = project.tasks.find((item) => item.id === current.id);
    if (!task) return;
    if (id === 'task:edit') openTask(task);
    else if (id === 'task:up') moveTaskByKey(task, 'up');
    else if (id === 'task:down') moveTaskByKey(task, 'down');
    else if (id === 'task:left') moveTaskByKey(task, 'left');
    else if (id === 'task:right') moveTaskByKey(task, 'right');
    else if (id === 'task:delete') {
      modals.ask({
        title: 'Excluir tarefa?',
        message: `"${task.title}" sai do quadro.`,
        confirmLabel: 'Excluir tarefa',
        action: () => store.deleteTask(task.id),
      });
    }
  }

  function columnSide(element: HTMLElement, clientX: number): 'before' | 'after' {
    const rect = element.getBoundingClientRect();
    return clientX - rect.left > rect.width / 2 ? 'after' : 'before';
  }

  function cardSide(element: HTMLElement, clientY: number): 'before' | 'after' {
    const rect = element.getBoundingClientRect();
    return clientY - rect.top > rect.height / 2 ? 'after' : 'before';
  }

  function onCardDragStart(task: Task, event: DragEvent) {
    event.stopPropagation();
    draggedColumnId = null;
    columnDropTarget = null;
    cardDropTarget = null;
    dragId = task.id;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData(TASK_MIME, task.id);
      event.dataTransfer.setData('text/plain', task.id);
    }
  }

  function onCardDragOver(task: Task, event: DragEvent) {
    if (draggedColumnId !== null) return;
    const draggingTask = dragId !== null || Boolean(event.dataTransfer?.types.includes(TASK_MIME));
    if (!draggingTask) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (dragId === task.id) {
      cardDropTarget = null;
      return;
    }
    const side = cardSide(event.currentTarget as HTMLElement, event.clientY);
    if (cardDropTarget?.id !== task.id || cardDropTarget.side !== side) {
      cardDropTarget = { id: task.id, side };
    }
    overColumn = task.columnId;
  }

  function onCardDragLeave(task: Task, event: DragEvent) {
    const current = event.currentTarget as HTMLElement;
    if (current.contains(event.relatedTarget as Node | null)) return;
    if (cardDropTarget?.id === task.id) cardDropTarget = null;
  }

  function onCardDrop(task: Task, event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    const id = dragId ?? event.dataTransfer?.getData(TASK_MIME) ?? event.dataTransfer?.getData('text/plain');
    const side =
      cardDropTarget?.id === task.id
        ? cardDropTarget.side
        : cardSide(event.currentTarget as HTMLElement, event.clientY);
    dragId = null;
    overColumn = null;
    cardDropTarget = null;
    if (!id || id === task.id) return;
    store.moveTask(id, task.columnId, task.id, side === 'after');
  }

  function onColumnDragStart(columnId: string, event: DragEvent) {
    if (renamingColumnId === columnId) {
      event.preventDefault();
      return;
    }
    if ((event.target as HTMLElement | null)?.closest('.column-action')) {
      event.preventDefault();
      return;
    }
    dragId = null;
    overColumn = null;
    cardDropTarget = null;
    draggedColumnId = columnId;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData(COLUMN_MIME, columnId);
      const columnEl = (event.currentTarget as HTMLElement).closest('.column') as HTMLElement | null;
      if (columnEl) {
        const rect = columnEl.getBoundingClientRect();
        event.dataTransfer.setDragImage(
          columnEl,
          Math.max(0, event.clientX - rect.left),
          Math.max(0, event.clientY - rect.top),
        );
      }
    }
  }

  function onColumnDragOver(columnId: string, event: DragEvent) {
    const draggingColumn =
      draggedColumnId !== null || Boolean(event.dataTransfer?.types.includes(COLUMN_MIME));
    if (draggingColumn) {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      if (draggedColumnId === columnId) {
        columnDropTarget = null;
        return;
      }
      const side = columnSide(event.currentTarget as HTMLElement, event.clientX);
      if (columnDropTarget?.id !== columnId || columnDropTarget.side !== side) {
        columnDropTarget = { id: columnId, side };
      }
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    overColumn = columnId;
  }

  function onColumnDragLeave(columnId: string, event: DragEvent) {
    const current = event.currentTarget as HTMLElement;
    if (current.contains(event.relatedTarget as Node | null)) return;
    if (overColumn === columnId) overColumn = null;
    if (columnDropTarget?.id === columnId) columnDropTarget = null;
  }

  function onColumnDragEnd() {
    draggedColumnId = null;
    columnDropTarget = null;
  }

  function onDrop(columnId: string, event: DragEvent) {
    event.preventDefault();
    const fromColumnId = draggedColumnId ?? event.dataTransfer?.getData(COLUMN_MIME);
    if (fromColumnId) {
      const side =
        columnDropTarget?.id === columnId
          ? columnDropTarget.side
          : columnSide(event.currentTarget as HTMLElement, event.clientX);
      if (fromColumnId !== columnId) {
        store.reorderColumn(fromColumnId, columnId, side === 'after');
      }
      draggedColumnId = null;
      columnDropTarget = null;
      return;
    }
    const id =
      dragId ?? event.dataTransfer?.getData(TASK_MIME) ?? event.dataTransfer?.getData('text/plain');
    cardDropTarget = null;
    if (id) store.moveTask(id, columnId);
    dragId = null;
    overColumn = null;
  }

  function onColumnHeadKeyDown(column: BoardColumn, event: KeyboardEvent) {
    if (renamingColumnId === column.id) return;
    if (event.altKey && event.key === 'ArrowLeft') {
      event.preventDefault();
      moveColumnByKey(column, 'left');
      return;
    }
    if (event.altKey && event.key === 'ArrowRight') {
      event.preventDefault();
      moveColumnByKey(column, 'right');
      return;
    }
    if (event.key === 'F2') {
      event.preventDefault();
      void startColumnRename(column);
      return;
    }
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      menu = { kind: 'column', id: column.id, x: rect.left + 12, y: rect.bottom + 4 };
    }
  }

  function onCardKeyDown(task: Task, event: KeyboardEvent) {
    if (event.altKey && event.key === 'ArrowUp') {
      event.preventDefault();
      moveTaskByKey(task, 'up');
      return;
    }
    if (event.altKey && event.key === 'ArrowDown') {
      event.preventDefault();
      moveTaskByKey(task, 'down');
      return;
    }
    if (event.altKey && event.key === 'ArrowLeft') {
      event.preventDefault();
      moveTaskByKey(task, 'left');
      return;
    }
    if (event.altKey && event.key === 'ArrowRight') {
      event.preventDefault();
      moveTaskByKey(task, 'right');
      return;
    }
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      menu = { kind: 'task', id: task.id, x: rect.left + 12, y: rect.bottom - 4 };
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openTask(task);
    }
  }

  function openTask(task: Task) {
    modals.task = { task, columnId: task.columnId };
  }
</script>

<div class="view">
  <header class="view-head">
    <div>
      <h2>Quadro de tarefas</h2>
      <p>
        {project.tasks.length - doneCount} em aberto · {doneCount}
        {doneCount === 1 ? 'concluída' : 'concluídas'} · {columns.length}
        {columns.length === 1 ? 'coluna' : 'colunas'}
      </p>
    </div>
    <div class="head-actions">
      <Button variant="outline" size="sm" onclick={() => void addColumn()}>
        <Plus size={14} strokeWidth={2} /> Coluna
      </Button>
      <Button variant="primary" size="sm" onclick={() => (modals.task = { columnId: columns[0].id })}>
        <Plus size={14} strokeWidth={2} /> Nova tarefa
      </Button>
    </div>
  </header>

  <div class="board">
    {#each columns as column (column.id)}
      {@const tasks = tasksFor(column.id)}
      <div
        class="column"
        role="region"
        aria-label={column.name}
        data-over={overColumn === column.id}
        data-dragging={draggedColumnId === column.id}
        data-drop={columnDropTarget?.id === column.id ? columnDropTarget.side : undefined}
        ondragover={(event) => onColumnDragOver(column.id, event)}
        ondragleave={(event) => onColumnDragLeave(column.id, event)}
        ondrop={(event) => onDrop(column.id, event)}
      >
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
        <header
          class="column-head"
          data-column-head={column.id}
          role="group"
          tabindex="0"
          aria-label={`Coluna ${column.name} (${tasks.length} tarefas). Alt+← ou Alt+→ para reordenar, F2 para renomear.`}
          draggable={renamingColumnId !== column.id}
          title="Arraste (ou Alt+←/→) para reordenar · duplo clique para renomear"
          ondragstart={(event) => onColumnDragStart(column.id, event)}
          ondragend={onColumnDragEnd}
          oncontextmenu={(event) => openColumnMenu(event, column.id)}
          onkeydown={(event) => onColumnHeadKeyDown(column, event)}
        >
          <span class="column-grip" aria-hidden="true">
            <GripVertical size={12} strokeWidth={1.8} />
          </span>
          {#if renamingColumnId === column.id}
            <input
              bind:this={renameInput}
              class="column-name-input"
              type="text"
              bind:value={renameValue}
              aria-label={`Novo nome para a coluna ${column.name}`}
              onkeydown={(event) => {
                event.stopPropagation();
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitColumnRename();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  cancelColumnRename();
                }
              }}
              onblur={commitColumnRename}
            />
          {:else}
            <span
              class="column-name"
              role="presentation"
              ondblclick={(event) => {
                event.stopPropagation();
                void startColumnRename(column);
              }}
            >
              {column.name}
            </span>
            <span class="column-count">{tasks.length}</span>
            <div class="column-actions">
              <button
                type="button"
                class="column-action"
                title={`Opções de ${column.name}`}
                aria-label={`Opções da coluna ${column.name}`}
                onclick={(event) => openColumnMenuButton(event, column.id)}
              >
                <EllipsisVertical size={13} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                class="column-action"
                title={`Nova tarefa em ${column.name}`}
                aria-label={`Nova tarefa em ${column.name}`}
                onclick={() => (modals.task = { columnId: column.id })}
              >
                <Plus size={13} strokeWidth={2} />
              </button>
            </div>
          {/if}
        </header>

        <div class="cards">
          {#each tasks as task (task.id)}
            <div
              class="sticky"
              data-color={task.color}
              data-task-card={task.id}
              data-dragging={dragId === task.id}
              data-drop={cardDropTarget?.id === task.id ? cardDropTarget.side : undefined}
              draggable="true"
              role="button"
              tabindex="0"
              aria-label={`${task.title}. Enter para editar, Alt+setas para mover.`}
              ondragstart={(event) => onCardDragStart(task, event)}
              ondragover={(event) => onCardDragOver(task, event)}
              ondragleave={(event) => onCardDragLeave(task, event)}
              ondrop={(event) => onCardDrop(task, event)}
              ondragend={() => {
                dragId = null;
                overColumn = null;
                cardDropTarget = null;
              }}
              oncontextmenu={(event) => openTaskMenu(event, task.id)}
              onclick={() => openTask(task)}
              onkeydown={(event) => onCardKeyDown(task, event)}
            >
              <h3>{task.title}</h3>
              {#if task.detail}<p>{task.detail}</p>{/if}
              <footer>
                <Clock size={10} strokeWidth={1.7} />
                <span>{new Date(task.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span>
              </footer>
            </div>
          {/each}

          {#if tasks.length === 0}
            <p class="column-empty">Arraste um cartão para cá ou crie uma tarefa.</p>
          {/if}
        </div>
      </div>
    {/each}

    <button
      type="button"
      class="add-column-tile"
      onclick={() => void addColumn()}
      aria-label="Adicionar nova coluna"
    >
      <Plus size={14} strokeWidth={2} />
      <span>Nova coluna</span>
    </button>
  </div>

  <div class="sr-only" aria-live="polite" role="status">{announcement}</div>
</div>

{#if menu}
  <ContextMenu
    x={menu.x}
    y={menu.y}
    label={menu.kind === 'column' ? 'Ações da coluna' : 'Ações da tarefa'}
    items={menuItems}
    onpick={onMenuPick}
    onclose={() => (menu = null)}
  />
{/if}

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
    gap: 6px;
    flex: none;
  }

  .board {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 16px 20px 24px;
    overflow-x: auto;
    background: var(--background);
  }

  .column {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 268px;
    max-height: 100%;
    flex: none;
    min-height: 0;
    border-radius: 10px;
    border: 1px solid transparent;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      opacity 120ms ease;
  }

  .column[data-over='true'] {
    background: var(--accent-soft);
    border-color: var(--accent);
  }

  .column[data-dragging='true'] {
    opacity: 0.45;
  }

  .column[data-drop='before']::before,
  .column[data-drop='after']::before {
    content: '';
    position: absolute;
    top: 2px;
    bottom: 8px;
    width: 2px;
    border-radius: 999px;
    background: var(--accent);
    pointer-events: none;
  }

  .column[data-drop='before']::before {
    left: -8px;
  }

  .column[data-drop='after']::before {
    right: -8px;
  }

  .column-head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 3px 4px 9px;
    border-radius: 6px;
    cursor: grab;
    user-select: none;
  }

  .column-head:active {
    cursor: grabbing;
  }

  .column-grip {
    display: grid;
    place-items: center;
    margin-right: -2px;
    color: var(--muted-foreground);
    opacity: 0.45;
    transition: opacity 120ms ease;
  }

  .column-head:hover .column-grip,
  .column-head:focus-visible .column-grip {
    opacity: 0.9;
  }

  .column-name {
    min-width: 0;
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 0.01em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .column-name-input {
    flex: 1;
    min-width: 0;
    height: 22px;
    padding: 0 6px;
    border: 1px solid var(--accent);
    border-radius: 4px;
    background: var(--surface);
    color: var(--foreground);
    font-size: 12px;
    font-weight: 500;
    outline: none;
  }

  .column-count {
    flex: none;
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--muted-foreground);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 0 4px;
  }

  .column-actions {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 1px;
    flex: none;
  }

  .column-action {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 4px;
    color: var(--muted-foreground);
  }

  .column-action:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .cards {
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-y: auto;
    padding: 2px 2px 12px;
    min-height: 60px;
  }

  .sticky {
    position: relative;
    padding: 10px 12px 8px;
    border-radius: 3px 3px 3px 12px;
    background: var(--sticky-bg);
    color: var(--sticky-ink);
    box-shadow: 0 1px 1px rgb(20 24 20 / 0.14), 0 6px 14px -12px rgb(20 24 20 / 0.4);
    cursor: grab;
    overflow: hidden;
    transition: transform 120ms ease;
  }

  .sticky::after {
    content: '';
    position: absolute;
    right: 0;
    bottom: 0;
    width: 14px;
    height: 14px;
    background: linear-gradient(315deg, var(--surface) 46%, rgb(0 0 0 / 0.08) 50%, rgb(255 255 255 / 0.35) 54%);
    border-radius: 2px 0 0 0;
  }

  .sticky[data-dragging='true'] {
    opacity: 0.45;
  }

  .sticky[data-drop='before']::before,
  .sticky[data-drop='after']::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    height: 2px;
    background: var(--accent);
    z-index: 1;
    pointer-events: none;
  }

  .sticky[data-drop='before']::before {
    top: 0;
  }

  .sticky[data-drop='after']::before {
    bottom: 0;
  }

  .sticky:hover {
    transform: translateY(-1px);
  }

  .sticky:active {
    transform: translateY(0);
  }

  .sticky[data-color='yellow'] {
    --sticky-bg: #f6e7a2;
    --sticky-ink: #2c2b1c;
  }

  .sticky[data-color='pink'] {
    --sticky-bg: #f6d6e0;
    --sticky-ink: #322229;
  }

  .sticky[data-color='mint'] {
    --sticky-bg: #d8ecd7;
    --sticky-ink: #1e2d22;
  }

  .sticky[data-color='sky'] {
    --sticky-bg: #d6e6f3;
    --sticky-ink: #1d2a33;
  }

  .sticky[data-color='lilac'] {
    --sticky-bg: #e4dcf2;
    --sticky-ink: #282234;
  }

  .sticky[data-color='peach'] {
    --sticky-bg: #f8ddc5;
    --sticky-ink: #33261c;
  }

  :global([data-theme='dark']) .sticky[data-color='yellow'] {
    --sticky-bg: #4a4326;
    --sticky-ink: #f0ecda;
  }

  :global([data-theme='dark']) .sticky[data-color='pink'] {
    --sticky-bg: #473039;
    --sticky-ink: #f1e6e8;
  }

  :global([data-theme='dark']) .sticky[data-color='mint'] {
    --sticky-bg: #2c4033;
    --sticky-ink: #e4f0e4;
  }

  :global([data-theme='dark']) .sticky[data-color='sky'] {
    --sticky-bg: #2b3a45;
    --sticky-ink: #e2edf4;
  }

  :global([data-theme='dark']) .sticky[data-color='lilac'] {
    --sticky-bg: #37314a;
    --sticky-ink: #ebe6f5;
  }

  :global([data-theme='dark']) .sticky[data-color='peach'] {
    --sticky-bg: #453528;
    --sticky-ink: #f3e7dc;
  }

  .sticky h3 {
    margin: 0 18px 4px 0;
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.35;
  }

  .sticky p {
    margin: 0 0 6px;
    font-size: 11.5px;
    line-height: 1.45;
    opacity: 0.82;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .sticky footer {
    display: flex;
    align-items: center;
    gap: 4px;
    font-family: var(--font-mono);
    font-size: 9.5px;
    opacity: 0.6;
  }

  .column-empty {
    margin: 4px;
    padding: 16px 10px;
    border: 1px dashed var(--border-strong);
    border-radius: 8px;
    font-size: 11px;
    line-height: 1.5;
    text-align: center;
    color: var(--muted-foreground);
  }

  .add-column-tile {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 210px;
    height: 44px;
    flex: none;
    border: 1px dashed var(--border-strong);
    border-radius: 10px;
    background: transparent;
    color: var(--muted-foreground);
    font-size: 12px;
    transition:
      border-color 120ms ease,
      color 120ms ease,
      background-color 120ms ease;
  }

  .add-column-tile:hover {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
  }
</style>
