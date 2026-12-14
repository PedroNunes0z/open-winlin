<script lang="ts">
  import { FolderOpen, FolderPlus, RefreshCw, X } from '@lucide/svelte';
  import { pickFolderPath, revealPath } from '$lib/native';
  import { folderLabels } from '$lib/normalize';
  import { store } from '$lib/workspace.svelte';

  const referenceFolders = $derived.by(() => {
    const folders = store.project.folders;
    const labels = folderLabels(folders);
    return folders.map((folder, index) => ({
      path: folder.path,
      label: labels[index],
      count: folder.files.length,
    }));
  });

  async function pickFolder() {
    const folder = await pickFolderPath();
    if (folder) await store.addFolder(folder);
  }
</script>

<section class="group" aria-label="Pastas de referência">
  <div class="group-head">
    <span class="group-label">Pastas de referência</span>
    <button
      type="button"
      class="icon-btn"
      title="Adicionar pasta de referência para usar com @"
      aria-label="Adicionar pasta de referência"
      onclick={() => void pickFolder()}
    >
      <FolderPlus size={13} strokeWidth={1.8} />
    </button>
  </div>
  {#if referenceFolders.length === 0}
    <p class="empty-hint">
      Adicione pastas do computador para mencionar os arquivos delas com <kbd>@</kbd>.
    </p>
  {:else}
    <ul class="list">
      {#each referenceFolders as refFolder (refFolder.path)}
        <li class="row">
          <button
            type="button"
            class="row-main"
            title={`${refFolder.path} (${refFolder.count} ${refFolder.count === 1 ? 'arquivo' : 'arquivos'})`}
            onclick={() => void revealPath(refFolder.path)}
          >
            <span class="row-icon">
              <FolderOpen size={13} strokeWidth={1.7} />
            </span>
            <span class="row-name">{refFolder.label}</span>
            <span class="ref-count">{refFolder.count}</span>
          </button>
          <div class="row-actions">
            <button
              type="button"
              class="icon-btn"
              title={`Atualizar os arquivos de ${refFolder.label}`}
              aria-label={`Atualizar os arquivos de ${refFolder.label}`}
              onclick={() => void store.refreshFolder(refFolder.path)}
            >
              <RefreshCw size={12} strokeWidth={1.7} />
            </button>
            <button
              type="button"
              class="icon-btn danger"
              title={`Remover ${refFolder.label} do projeto`}
              aria-label={`Remover ${refFolder.label} do projeto`}
              onclick={() => store.removeFolder(refFolder.path)}
            >
              <X size={12} strokeWidth={1.7} />
            </button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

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

  .group-label {
    font-size: 11px;
    font-weight: 600;
    color: var(--muted-foreground);
    letter-spacing: 0.01em;
  }

  .empty-hint {
    margin: 0;
    padding: 2px 6px 4px;
    font-size: 11.5px;
    line-height: 1.45;
    color: var(--muted-foreground);
  }

  .empty-hint kbd {
    font-family: var(--font-mono);
    font-size: 10.5px;
    padding: 0 4px;
    border-radius: 4px;
    border: 1px solid var(--border);
    background: var(--secondary);
    color: var(--foreground);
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
    color: var(--sidebar-foreground);
  }

  .row-icon {
    display: grid;
    place-items: center;
    color: var(--muted-foreground);
    flex: none;
  }

  .row-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
    min-width: 0;
  }

  .ref-count {
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--muted-foreground);
    flex: none;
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
