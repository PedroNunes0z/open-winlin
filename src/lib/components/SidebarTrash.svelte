<script lang="ts">
  import { ChevronDown, ChevronRight, RotateCcw, Trash2, X } from '@lucide/svelte';
  import { fileKind, stripFileExtension } from '$lib/formats';
  import { modals } from '$lib/modals.svelte';
  import { store } from '$lib/workspace.svelte';
  import FileKindIcon from './FileKindIcon.svelte';

  let open = $state(false);
  const items = $derived(store.project.trash);
</script>

{#if items.length > 0}
  <section class="group" aria-label="Lixeira">
    <div class="group-head">
      <button
        type="button"
        class="trash-toggle"
        aria-expanded={open}
        onclick={() => (open = !open)}
      >
        {#if open}
          <ChevronDown size={12} strokeWidth={2} />
        {:else}
          <ChevronRight size={12} strokeWidth={2} />
        {/if}
        <span class="group-label">Lixeira</span>
        <span class="trash-count">{items.length}</span>
      </button>
      <button
        type="button"
        class="icon-btn"
        title="Esvaziar lixeira"
        aria-label="Esvaziar lixeira"
        onclick={() =>
          modals.ask({
            title: 'Esvaziar a lixeira?',
            message: `${items.length} ${items.length === 1 ? 'arquivo será removido' : 'arquivos serão removidos'} definitivamente.`,
            confirmLabel: 'Esvaziar',
            action: () => store.emptyTrash(),
          })}
      >
        <Trash2 size={12} strokeWidth={1.7} />
      </button>
    </div>

    {#if open}
      <ul class="list">
        {#each items as entry (entry.prompt.id)}
          {@const kind = fileKind(entry.prompt.name)}
          <li class="row">
            <button
              type="button"
              class="row-main"
              title={entry.folderTrail
                ? `${entry.prompt.name} · ${entry.folderTrail} — clique para restaurar`
                : `${entry.prompt.name} — clique para restaurar`}
              onclick={() => store.restoreTrashedPrompt(entry.prompt.id)}
            >
              <span class="row-icon">
                <FileKindIcon {kind} size={14} />
              </span>
              <span class="row-name">{stripFileExtension(entry.prompt.name) || entry.prompt.name}</span>
            </button>
            <div class="row-actions">
              <button
                type="button"
                class="icon-btn"
                title={`Restaurar ${entry.prompt.name}`}
                aria-label={`Restaurar ${entry.prompt.name}`}
                onclick={() => store.restoreTrashedPrompt(entry.prompt.id)}
              >
                <RotateCcw size={12} strokeWidth={1.7} />
              </button>
              <button
                type="button"
                class="icon-btn danger"
                title={`Excluir ${entry.prompt.name} definitivamente`}
                aria-label={`Excluir ${entry.prompt.name} definitivamente`}
                onclick={() =>
                  modals.ask({
                    title: `Excluir "${entry.prompt.name}" definitivamente?`,
                    message: 'Esta ação não pode ser desfeita.',
                    confirmLabel: 'Excluir',
                    action: () => store.purgeTrashedPrompt(entry.prompt.id),
                  })}
              >
                <X size={12} strokeWidth={1.7} />
              </button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .group {
    margin-bottom: 14px;
  }

  .group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 6px 4px;
    gap: 4px;
  }

  .trash-toggle {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--muted-foreground);
    padding: 2px 0;
    min-width: 0;
  }

  .trash-toggle:hover {
    color: var(--foreground);
  }

  .group-label {
    font-size: 11px;
    font-weight: 600;
    color: inherit;
    letter-spacing: 0.01em;
  }

  .trash-count {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--muted-foreground);
    padding: 0 5px;
    border-radius: 999px;
    background: var(--secondary);
  }

  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .row {
    display: flex;
    align-items: center;
    border-radius: 6px;
    transition: background var(--fast);
  }

  .row:hover {
    background: var(--sidebar-accent);
  }

  .row-main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 5px 6px;
    text-align: left;
    font-size: 12.5px;
    color: var(--muted-foreground);
  }

  .row:hover .row-main {
    color: var(--foreground);
  }

  .row-icon {
    display: grid;
    place-items: center;
    flex: none;
    opacity: 0.72;
  }

  .row-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-actions {
    display: flex;
    align-items: center;
    gap: 2px;
    padding-right: 4px;
    opacity: 0;
    transition: opacity var(--fast);
  }

  .row:hover .row-actions,
  .row:focus-within .row-actions {
    opacity: 1;
  }

  .icon-btn {
    width: 22px;
    height: 22px;
    border-radius: 5px;
    display: grid;
    place-items: center;
    color: var(--muted-foreground);
    transition:
      background var(--fast),
      color var(--fast);
  }

  .icon-btn:hover {
    background: var(--secondary);
    color: var(--foreground);
  }

  .icon-btn.danger:hover {
    color: var(--destructive);
  }
</style>
