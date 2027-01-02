<script lang="ts">
  import { Clock, GripVertical, Plus } from '@lucide/svelte';
  import { modals } from '$lib/modals.svelte';
  import { store } from '$lib/workspace.svelte';
  import type { Task } from '$lib/types';
  import Button from './ui/Button.svelte';

  const COLUMN_MIME = 'application/x-winlin-column';
  const TASK_MIME = 'application/x-winlin-task';

  let dragId = $state<string | null>(null);
  let overColumn = $state<string | null>(null);
  let draggedColumnId = $state<string | null>(null);
  let columnDropTarget = $state<{ id: string; side: 'before' | 'after' } | null>(null);
  let cardDropTarget = $state<{ id: string; side: 'before' | 'after' } | null>(null);

  const project = $derived(store.project);
  const tasksFor = (columnId: string) => project.tasks.filter((task) => task.columnId === columnId);
  const doneColumn = $derived(project.board.columns[project.board.columns.length - 1].id);
  const doneCount = $derived(project.tasks.filter((task) => task.columnId === doneColumn).length);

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
    if ((event.target as HTMLElement | null)?.closest('.column-add')) {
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
        {doneCount === 1 ? 'concluída' : 'concluídas'}
      </p>
    </div>
    <Button variant="primary" size="sm" onclick={() => (modals.task = { columnId: project.board.columns[0].id })}>
      <Plus size={14} strokeWidth={2} /> Nova tarefa
    </Button>
  </header>

  <div class="board">
    {#each project.board.columns as column (column.id)}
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
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <header
          class="column-head"
          draggable="true"
          title="Arraste para reordenar a coluna"
          ondragstart={(event) => onColumnDragStart(column.id, event)}
          ondragend={onColumnDragEnd}
        >
          <span class="column-grip" aria-hidden="true">
            <GripVertical size={12} strokeWidth={1.8} />
          </span>
          <span class="column-name">{column.name}</span>
          <span class="column-count">{tasks.length}</span>
          <button
            type="button"
            class="column-add"
            title={`Nova tarefa em ${column.name}`}
            onclick={() => (modals.task = { columnId: column.id })}
          >
            <Plus size={13} strokeWidth={2} />
          </button>
        </header>

        <div class="cards">
          {#each tasks as task (task.id)}
            <div
              class="sticky"
              data-color={task.color}
              data-dragging={dragId === task.id}
              data-drop={cardDropTarget?.id === task.id ? cardDropTarget.side : undefined}
              draggable="true"
              role="button"
              tabindex="0"
              ondragstart={(event) => onCardDragStart(task, event)}
              ondragover={(event) => onCardDragOver(task, event)}
              ondragleave={(event) => onCardDragLeave(task, event)}
              ondrop={(event) => onCardDrop(task, event)}
              ondragend={() => {
                dragId = null;
                overColumn = null;
                cardDropTarget = null;
              }}
              onclick={() => openTask(task)}
              onkeydown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  openTask(task);
                }
              }}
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
  </div>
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

  .board {
    flex: 1;
    min-height: 0;
    display: flex;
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
    gap: 7px;
    padding: 2px 4px 9px;
    cursor: grab;
    user-select: none;
  }

  .column-head:active {
    cursor: grabbing;
  }

  .column-grip {
    display: grid;
    place-items: center;
    margin-right: -3px;
    color: var(--muted-foreground);
    opacity: 0.45;
    transition: opacity 120ms ease;
  }

  .column-head:hover .column-grip {
    opacity: 0.9;
  }

  .column-name {
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 0.01em;
  }

  .column-count {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--muted-foreground);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 0 4px;
  }

  .column-add {
    margin-left: auto;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 4px;
    color: var(--muted-foreground);
  }

  .column-add:hover {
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
</style>
