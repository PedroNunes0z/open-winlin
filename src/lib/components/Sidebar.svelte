<script lang="ts">
  import {
    ChevronDown,
    ChevronRight,
    Copy,
    ExternalLink,
    FileText,
    FolderOpen,
    FolderPlus,
    Globe,
    KeyRound,
    LayoutGrid,
    Pencil,
    Plus,
    RefreshCw,
    RotateCcw,
    Star,
    StickyNote,
    Sparkles,
    Tag,
    Terminal,
    Trash2,
    X,
  } from '@lucide/svelte';
  import { clickOutside } from '$lib/actions';
  import { fileKind, stripFileExtension } from '$lib/formats';
  import { modals, type LibraryKind } from '$lib/modals.svelte';
  import { openExternal, normalizeExternalUrl, pickFolderPath, revealPath, revealProjectFolder } from '$lib/native';
  import { folderLabels } from '$lib/normalize';
  import { skills } from '$lib/skills.svelte';
  import { store } from '$lib/workspace.svelte';
  import { formatBytes } from '$lib/utils';
  import type { Prompt } from '$lib/types';
  import AttachmentThumb from './AttachmentThumb.svelte';
  import FileKindBadge from './FileKindBadge.svelte';

  let libraryMenuOpen = $state(false);
  let dragDepth = $state(0);
  let collapsedGroups = $state<Record<string, boolean>>({});

  const project = $derived(store.project);
  const favoritePrompts = $derived(project.prompts.filter((item) => item.favorite));
  const groupedPrompts = $derived.by(() => {
    const map = new Map<string, Prompt[]>();
    const ungrouped: Prompt[] = [];
    for (const item of project.prompts) {
      if (item.favorite) continue;
      const group = item.group?.trim() ?? '';
      if (!group) {
        ungrouped.push(item);
      } else {
        const list = map.get(group) ?? [];
        list.push(item);
        map.set(group, list);
      }
    }
    const groups = [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
      .map(([name, items]) => ({ name, items }));
    return { groups, ungrouped };
  });
  const hasOrganization = $derived(favoritePrompts.length > 0 || groupedPrompts.groups.length > 0);

  function toggleGroup(name: string) {
    collapsedGroups = { ...collapsedGroups, [name]: !collapsedGroups[name] };
  }
  const libraryKinds: { id: LibraryKind; label: string; icon: typeof KeyRound }[] = [
    { id: 'api', label: 'API', icon: KeyRound },
    { id: 'ide', label: 'IDE', icon: Terminal },
    { id: 'website', label: 'Site', icon: Globe },
  ];
  const storagePercent = $derived(Math.min(100, (store.storageBytes / (5 * 1024 * 1024)) * 100));

  function hasFiles(event: DragEvent): boolean {
    return Array.from(event.dataTransfer?.types ?? []).includes('Files');
  }

  function onDragEnter(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth += 1;
  }

  function onDragOver(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  }

  function onDragLeave(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
  }

  async function onDrop(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length) await store.addAttachments(files);
  }

  /** Ctrl+V na lateral anexa a imagem copiada, sem atrapalhar texto no editor. */
  async function onPaste(event: ClipboardEvent) {
    const files = Array.from(event.clipboardData?.files ?? []).filter((file) =>
      file.type.startsWith('image/'),
    );
    if (!files.length) return;
    event.preventDefault();
    await store.addAttachments(files);
  }

  const referenceFolders = $derived.by(() => {
    const labels = folderLabels(project.folders);
    return project.folders.map((folder, index) => ({
      path: folder.path,
      label: labels[index],
      count: folder.files.length,
    }));
  });

  async function pickFolder() {
    const folder = await pickFolderPath();
    if (folder) await store.addFolder(folder);
  }

  /** Abre um item da biblioteca e avisa quando o endereço não serve. */
  async function openLink(url: string, label: string) {
    if (!normalizeExternalUrl(url)) {
      store.notify(`"${label}" está sem endereço. Edite o item na biblioteca.`, 'error');
      return;
    }
    try {
      await openExternal(url);
    } catch (error) {
      console.error(error);
      store.notify(`Não foi possível abrir "${label}" no navegador.`, 'error');
    }
  }
</script>

<aside class="sidebar app-chrome" onpaste={onPaste}>
  <div class="project-head">
    <div class="project-text">
      <h1>{project.name}</h1>
    </div>
    <div class="head-actions">
      <button
        type="button"
        class="icon-btn"
        title="Renomear projeto"
        aria-label="Renomear projeto"
        onclick={() => (modals.rename = { kind: 'project', id: project.id, value: project.name })}
      >
        <Pencil size={13} strokeWidth={1.7} />
      </button>
    </div>
  </div>

  <div class="folders-list">
    {#each referenceFolders as refFolder (refFolder.path)}
      <div class="folder-line">
        <button
          type="button"
          class="folder-chip"
          title={`${refFolder.path} (${refFolder.count} ${refFolder.count === 1 ? 'arquivo' : 'arquivos'})`}
          onclick={() => void revealPath(refFolder.path)}
        >
          <FolderOpen size={11} strokeWidth={1.8} />
          <span class="folder-label">{refFolder.label}</span>
        </button>
        <button
          type="button"
          class="icon-btn"
          title={`Atualizar os arquivos de ${refFolder.label}`}
          aria-label={`Atualizar os arquivos de ${refFolder.label}`}
          onclick={() => void store.refreshFolder(refFolder.path)}
        >
          <RefreshCw size={11} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          class="icon-btn"
          title={`Remover ${refFolder.label}`}
          aria-label={`Remover ${refFolder.label}`}
          onclick={() => store.removeFolder(refFolder.path)}
        >
          <X size={11} strokeWidth={1.8} />
        </button>
      </div>
    {/each}
    <div class="folder-line">
      <button
        type="button"
        class="folder-chip folder-chip--empty"
        title="Adicionar uma pasta do projeto para referenciar os arquivos dela com @"
        onclick={() => void pickFolder()}
      >
        <FolderPlus size={11} strokeWidth={1.8} />
        <span class="folder-label">
          {referenceFolders.length === 0 ? 'Pasta de referência' : 'Adicionar pasta'}
        </span>
      </button>
    </div>
  </div>

  <nav class="quick-nav" aria-label="Organização">
    <button
      type="button"
      class="nav-row"
      data-active={store.view === 'board'}
      onclick={() => (store.view = 'board')}
    >
      <LayoutGrid size={14} strokeWidth={1.7} />
      <span>Quadro de tarefas</span>
      <span class="nav-count">{project.tasks.length}</span>
    </button>
    <button
      type="button"
      class="nav-row"
      data-active={store.view === 'notes'}
      onclick={() => (store.view = 'notes')}
    >
      <StickyNote size={14} strokeWidth={1.7} />
      <span>Notas e lembretes</span>
      <span class="nav-count">{project.notes.length}</span>
    </button>
    <button
      type="button"
      class="nav-row"
      data-active={store.view === 'skills'}
      onclick={() => (store.view = 'skills')}
    >
      <Sparkles size={14} strokeWidth={1.7} />
      <span>Skills</span>
      <span class="nav-count">{skills.installed.length}</span>
    </button>
  </nav>

  <div class="scroll">
    <section class="group">
      <div class="group-head">
        <span class="group-label">Arquivos</span>
        <button
          type="button"
          class="icon-btn"
          title="Novo arquivo"
          onclick={() => (modals.createPrompt = true)}
        >
          <Plus size={13} strokeWidth={2} />
        </button>
      </div>
      {#if project.prompts.length === 0}
        <p class="empty-hint">Nenhum arquivo ainda. Crie o primeiro para começar.</p>
      {/if}

      {#snippet promptRow(prompt: Prompt)}
        {@const promptKind = fileKind(prompt.name)}
        <li class="row" data-active={store.data.activePromptId === prompt.id}>
          <button
            type="button"
            class="row-main"
            onclick={() => store.openPrompt(prompt.id)}
            title={prompt.group ? `${prompt.name} · ${prompt.group}` : prompt.name}
          >
            <span class="row-icon">
              {#if prompt.favorite}
                <Star size={12} strokeWidth={1.8} class="star-filled" />
              {:else}
                <FileText size={13} strokeWidth={1.7} />
              {/if}
            </span>
            <span class="row-name">{stripFileExtension(prompt.name) || prompt.name}</span>
            <FileKindBadge kind={promptKind} />
          </button>
          <div class="row-actions">
            <button
              type="button"
              class="icon-btn"
              class:is-favorite={prompt.favorite}
              title={prompt.favorite ? 'Remover dos favoritos' : 'Fixar nos favoritos'}
              aria-label={prompt.favorite ? 'Remover dos favoritos' : 'Fixar nos favoritos'}
              onclick={() => store.toggleFavoritePrompt(prompt.id)}
            >
              <Star size={12} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              class="icon-btn"
              title={prompt.group ? `Grupo: ${prompt.group}` : 'Definir grupo'}
              aria-label="Definir grupo"
              onclick={() =>
                (modals.promptGroup = { id: prompt.id, name: prompt.name, group: prompt.group ?? '' })}
            >
              <Tag size={12} strokeWidth={1.7} />
            </button>
            <button
              type="button"
              class="icon-btn"
              title="Duplicar arquivo"
              aria-label="Duplicar arquivo"
              onclick={() => store.duplicatePrompt(prompt.id)}
            >
              <Copy size={12} strokeWidth={1.7} />
            </button>
            <button
              type="button"
              class="icon-btn"
              title="Renomear"
              aria-label="Renomear"
              onclick={() =>
                (modals.rename = { kind: 'prompt', id: prompt.id, value: prompt.name })}
            >
              <Pencil size={12} strokeWidth={1.7} />
            </button>
            <button
              type="button"
              class="icon-btn"
              title="Excluir"
              aria-label="Excluir"
              onclick={() =>
                modals.askDeletePrompt(prompt.name, () => store.deletePrompt(prompt.id))}
            >
              <Trash2 size={12} strokeWidth={1.7} />
            </button>
          </div>
        </li>
      {/snippet}

      {#if hasOrganization}
        {#if favoritePrompts.length > 0}
          <div class="subgroup">
            <button
              type="button"
              class="subgroup-head"
              onclick={() => toggleGroup('__fav__')}
            >
              {#if collapsedGroups['__fav__']}
                <ChevronRight size={11} strokeWidth={2} />
              {:else}
                <ChevronDown size={11} strokeWidth={2} />
              {/if}
              <span>Favoritos</span>
              <span class="subgroup-count">{favoritePrompts.length}</span>
            </button>
            {#if !collapsedGroups['__fav__']}
              <ul class="list">
                {#each favoritePrompts as prompt (prompt.id)}
                  {@render promptRow(prompt)}
                {/each}
              </ul>
            {/if}
          </div>
        {/if}

        {#each groupedPrompts.groups as folder (folder.name)}
          <div class="subgroup">
            <button
              type="button"
              class="subgroup-head"
              onclick={() => toggleGroup(folder.name)}
            >
              {#if collapsedGroups[folder.name]}
                <ChevronRight size={11} strokeWidth={2} />
              {:else}
                <ChevronDown size={11} strokeWidth={2} />
              {/if}
              <span class="subgroup-name">{folder.name}</span>
              <span class="subgroup-count">{folder.items.length}</span>
            </button>
            {#if !collapsedGroups[folder.name]}
              <ul class="list">
                {#each folder.items as prompt (prompt.id)}
                  {@render promptRow(prompt)}
                {/each}
              </ul>
            {/if}
          </div>
        {/each}

        {#if groupedPrompts.ungrouped.length > 0}
          <div class="subgroup">
            <button
              type="button"
              class="subgroup-head"
              onclick={() => toggleGroup('__other__')}
            >
              {#if collapsedGroups['__other__']}
                <ChevronRight size={11} strokeWidth={2} />
              {:else}
                <ChevronDown size={11} strokeWidth={2} />
              {/if}
              <span>Outros</span>
              <span class="subgroup-count">{groupedPrompts.ungrouped.length}</span>
            </button>
            {#if !collapsedGroups['__other__']}
              <ul class="list">
                {#each groupedPrompts.ungrouped as prompt (prompt.id)}
                  {@render promptRow(prompt)}
                {/each}
              </ul>
            {/if}
          </div>
        {/if}
      {:else}
        <ul class="list">
          {#each project.prompts as prompt (prompt.id)}
            {@render promptRow(prompt)}
          {/each}
        </ul>
      {/if}
    </section>

    <section
      class="group group--drop"
      role="group"
      aria-label="Anexos"
      data-drop={dragDepth > 0}
      ondragenter={onDragEnter}
      ondragover={onDragOver}
      ondragleave={onDragLeave}
      ondrop={onDrop}
    >
      <div class="group-head">
        <span class="group-label">Anexos</span>
        <button
          type="button"
          class="icon-btn"
          title="Anexar arquivos"
          onclick={() => void store.addAttachmentsFromDisk()}
        >
          <Plus size={13} strokeWidth={2} />
        </button>
      </div>
      {#if project.attachments.length === 0}
        <p class="empty-hint">
          Arraste arquivos para cá, cole uma imagem com <kbd>Ctrl</kbd>+<kbd>V</kbd> ou use o botão +.
        </p>
      {/if}
      {#if dragDepth > 0}
        <div class="drop-hint" aria-hidden="true">Solte para anexar</div>
      {/if}
      <ul class="list">
        {#each project.attachments as attachment (attachment.id)}
          <li class="row" data-active={store.activeAttachmentId === attachment.id && store.view === 'attachment'}>
            <button
              type="button"
              class="row-main"
              onclick={() => store.openAttachment(attachment.id)}
              title={`${attachment.name} · ${formatBytes(attachment.size)}`}
            >
              <AttachmentThumb {attachment} size={24} />
              <span class="row-name">{attachment.name}</span>
            </button>
            <div class="row-actions">
              <button
                type="button"
                class="icon-btn"
                title="Remover"
                onclick={() =>
                  modals.askDeleteAttachment(attachment.name, () => store.deleteAttachment(attachment.id))}
              >
                <Trash2 size={12} strokeWidth={1.7} />
              </button>
            </div>
          </li>
        {/each}
      </ul>
    </section>

    <section class="group">
      <div class="group-head">
        <span class="group-label">Biblioteca</span>
        <div class="library-anchor">
          <button
            type="button"
            class="icon-btn"
            title="Adicionar item à biblioteca"
            aria-label="Adicionar item à biblioteca"
            aria-haspopup="menu"
            aria-expanded={libraryMenuOpen}
            onclick={() => (libraryMenuOpen = !libraryMenuOpen)}
          >
            <Plus size={13} strokeWidth={2} />
          </button>
          {#if libraryMenuOpen}
            <div class="library-menu" role="menu" use:clickOutside={() => (libraryMenuOpen = false)}>
              {#each libraryKinds as kind (kind.id)}
                <button
                  type="button"
                  class="library-menu-row"
                  role="menuitem"
                  onclick={() => {
                    modals.library = { kind: kind.id };
                    libraryMenuOpen = false;
                  }}
                >
                  <kind.icon size={13} strokeWidth={1.8} />
                  <span>{kind.label}</span>
                </button>
              {/each}
            </div>
          {/if}
        </div>
      </div>

      <div class="library-head">
        <KeyRound size={12} strokeWidth={1.7} />
        <span>APIs</span>
        <button type="button" class="mini-add" onclick={() => (modals.library = { kind: 'api' })}>+</button>
      </div>
      <ul class="list list--tight">
        {#each project.apis as api (api.id)}
          <li class="row">
            <button
              type="button"
              class="row-main"
              title={api.baseUrl || api.provider}
              onclick={() => openLink(api.siteUrl || api.baseUrl, api.provider)}
            >
              <span class="row-name">{api.provider}</span>
              <span class="row-out"><ExternalLink size={11} strokeWidth={1.6} /></span>
            </button>
            <div class="row-actions">
              <button
                type="button"
                class="icon-btn"
                title="Remover"
                onclick={() => store.removeLibraryItem('api', api.id)}
              >
                <Trash2 size={12} strokeWidth={1.7} />
              </button>
            </div>
          </li>
        {/each}
      </ul>

      <div class="library-head">
        <Terminal size={12} strokeWidth={1.7} />
        <span>IDEs</span>
        <button type="button" class="mini-add" onclick={() => (modals.library = { kind: 'ide' })}>+</button>
      </div>
      <ul class="list list--tight">
        {#each project.ides as ide (ide.id)}
          <li class="row">
            <button type="button" class="row-main" title={ide.siteUrl} onclick={() => openLink(ide.siteUrl, ide.name)}>
              <span class="row-name">{ide.name}</span>
              <span class="row-out"><ExternalLink size={11} strokeWidth={1.6} /></span>
            </button>
            <div class="row-actions">
              <button
                type="button"
                class="icon-btn"
                title="Remover"
                onclick={() => store.removeLibraryItem('ide', ide.id)}
              >
                <Trash2 size={12} strokeWidth={1.7} />
              </button>
            </div>
          </li>
        {/each}
      </ul>

      <div class="library-head">
        <Globe size={12} strokeWidth={1.7} />
        <span>WebSites</span>
        <button type="button" class="mini-add" onclick={() => (modals.library = { kind: 'website' })}>+</button>
      </div>
      <ul class="list list--tight">
        {#each project.websites as site (site.id)}
          <li class="row">
            <button type="button" class="row-main" title={site.siteUrl} onclick={() => openLink(site.siteUrl, site.name)}>
              <span class="row-name">{site.name}</span>
              <span class="row-out"><ExternalLink size={11} strokeWidth={1.6} /></span>
            </button>
            <div class="row-actions">
              <button
                type="button"
                class="icon-btn"
                title="Remover"
                onclick={() => store.removeLibraryItem('website', site.id)}
              >
                <Trash2 size={12} strokeWidth={1.7} />
              </button>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  </div>

  <div class="foot">
    <div class="storage-head">
      <span>Armazenamento</span>
      <span class="mono">{formatBytes(store.storageBytes)}</span>
    </div>
    <div class="storage-track" aria-hidden="true">
      <div class="storage-fill" style:width={`${Math.max(1.5, storagePercent)}%`}></div>
    </div>
    <div class="foot-actions">
      {#if project.storagePath}
        <button
          type="button"
          class="link-btn"
          title={project.storagePath}
          onclick={() => void store.revealProjectStorage()}
        >
          <FolderOpen size={12} strokeWidth={1.7} /> Pasta do projeto
        </button>
      {/if}
      <button type="button" class="link-btn" onclick={() => revealProjectFolder()}>
        <FolderOpen size={12} strokeWidth={1.7} /> Pasta de dados
      </button>
      <button
        type="button"
        class="link-btn"
        onclick={() =>
          modals.ask({
            title: 'Restaurar o exemplo?',
            message: 'O workspace atual será substituído pelo projeto de demonstração.',
            confirmLabel: 'Restaurar exemplo',
            action: () => store.reset(),
          })}
      >
        <RotateCcw size={12} strokeWidth={1.7} /> Restaurar exemplo
      </button>
    </div>
  </div>
</aside>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    width: 252px;
    flex: none;
    min-height: 0;
    background: var(--surface);
    border-right: 1px solid var(--border);
  }

  @media (max-width: 900px) {
    .sidebar {
      width: 216px;
    }
  }

  .project-head {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 14px 10px 10px 14px;
  }

  .project-text {
    flex: 1;
    min-width: 0;
  }

  .head-actions {
    display: flex;
    align-items: center;
    gap: 1px;
    flex: none;
  }

  .project-head h1 {
    margin: 0;
    font-family: var(--font-serif);
    font-size: 17px;
    font-weight: 500;
    letter-spacing: -0.015em;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }


  /* Pastas apontadas: chips discretos logo abaixo do nome do projeto. */
  .folders-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 0 8px 8px 12px;
  }

  .folder-line {
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }

  .folder-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: 22px;
    padding: 0 8px;
    border-radius: 5px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--muted-foreground);
    font-family: var(--font-mono);
    font-size: 10.5px;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      color 120ms ease;
  }

  .folder-chip:hover {
    background: var(--accent-soft);
    border-color: color-mix(in srgb, var(--accent) 35%, var(--border));
    color: var(--accent);
  }

  .folder-chip--empty {
    border-style: dashed;
    background: transparent;
  }

  .folder-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .icon-btn {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 4px;
    color: var(--muted-foreground);
    flex: none;
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .icon-btn:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .quick-nav {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 0 8px 8px;
    border-bottom: 1px solid var(--border);
  }

  .nav-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 29px;
    padding: 0 8px;
    border-radius: 5px;
    font-size: 12.5px;
    color: var(--muted-foreground);
    text-align: left;
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .nav-row:hover {
    background: var(--surface-2);
    color: var(--foreground);
  }

  .nav-row[data-active='true'] {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .nav-row span:first-of-type {
    flex: 1;
  }

  .nav-count {
    font-family: var(--font-mono);
    font-size: 10px;
    opacity: 0.8;
  }

  .subgroup {
    margin-bottom: 6px;
  }

  .subgroup-head {
    display: flex;
    align-items: center;
    gap: 5px;
    width: 100%;
    padding: 3px 6px;
    border-radius: 5px;
    font-size: 11px;
    font-weight: 500;
    color: var(--muted-foreground);
    text-align: left;
  }

  .subgroup-head:hover {
    background: var(--surface-2);
    color: var(--foreground);
  }

  .subgroup-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .subgroup-count {
    margin-left: auto;
    font-family: var(--font-mono);
    font-size: 10px;
    opacity: 0.7;
  }

  .icon-btn.is-favorite,
  .row-icon :global(.star-filled) {
    color: var(--accent);
  }

  .row-icon :global(.star-filled) {
    fill: currentColor;
  }

  .scroll {
    flex: 1;
    overflow-y: auto;
    padding: 4px 8px 16px;
  }

  .group {
    padding-top: 10px;
  }

  .group--drop {
    position: relative;
    border-radius: 8px;
  }

  .group--drop[data-drop='true'] {
    background: var(--accent-soft);
    outline: 1px dashed var(--accent);
    outline-offset: 2px;
  }

  .drop-hint {
    position: absolute;
    inset: 24px 0 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
    background: color-mix(in srgb, var(--surface) 72%, transparent);
    color: var(--accent);
    font-family: var(--font-mono);
    font-size: 10.5px;
    letter-spacing: 0.04em;
    pointer-events: none;
    z-index: 2;
  }

  .empty-hint kbd {
    padding: 1px 3px;
    border: 1px solid var(--border);
    border-radius: 3px;
    font-family: var(--font-mono);
    font-size: 9px;
  }

  .group-head {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 6px;
  }

  .group-label {
    flex: 1;
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: var(--muted-foreground);
  }

  .list {
    list-style: none;
    margin: 2px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .list--tight {
    margin-bottom: 6px;
  }

  .row {
    display: flex;
    align-items: center;
    border-radius: 5px;
    padding-right: 2px;
    transition: background-color 120ms ease;
  }

  .row:hover {
    background: var(--surface-2);
  }

  .row[data-active='true'] {
    background: var(--accent-soft);
  }

  .row[data-active='true'] .row-name {
    color: var(--accent);
    font-weight: 500;
  }

  .row-main {
    display: flex;
    align-items: center;
    gap: 7px;
    flex: 1;
    min-width: 0;
    height: 27px;
    padding: 0 6px;
    color: var(--foreground);
    text-align: left;
  }

  .row-icon {
    display: grid;
    place-items: center;
    color: var(--muted-foreground);
    flex: none;
  }

  .row[data-active='true'] .row-icon {
    color: var(--accent);
  }

  .row-name {
    flex: 1;
    font-size: 12.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-main :global(.file-kind-badge) {
    flex: none;
    margin-right: 2px;
  }

  .row-out {
    display: grid;
    place-items: center;
    color: var(--muted-foreground);
    opacity: 0;
    transition: opacity 120ms ease;
  }

  .row:hover .row-out {
    opacity: 1;
  }

  .row-actions {
    display: none;
    align-items: center;
    gap: 1px;
  }

  .row:hover .row-actions,
  .row:focus-within .row-actions {
    display: flex;
  }

  .empty-hint {
    margin: 4px 6px 8px;
    font-size: 11.5px;
    line-height: 1.45;
    color: var(--muted-foreground);
  }

  .library-head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 8px 6px 2px;
    font-size: 11px;
    color: var(--muted-foreground);
  }

  .library-head span {
    flex: 1;
  }

  .mini-add {
    width: 16px;
    height: 16px;
    border-radius: 4px;
    color: var(--muted-foreground);
    font-size: 13px;
    line-height: 1;
    display: grid;
    place-items: center;
  }

  .mini-add:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  /* O + da Biblioteca pergunta o tipo antes de abrir o formulário. */
  .library-anchor {
    position: relative;
    display: flex;
  }

  .library-menu {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
    width: 184px;
    padding: 5px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 9px;
    box-shadow: var(--shadow-panel);
    z-index: 45;
    animation: pop-in 120ms ease-out;
  }

  .library-menu-row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 7px 8px;
    border-radius: 5px;
    color: var(--foreground);
    font-size: 12.5px;
    text-align: left;
  }

  .library-menu-row:hover {
    background: var(--muted);
  }


  @keyframes pop-in {
    from {
      opacity: 0;
      transform: translateY(-3px);
    }
  }

  .foot {
    flex: none;
    padding: 10px 12px 12px;
    border-top: 1px solid var(--border);
    background: var(--surface-2);
  }

  .storage-head {
    display: flex;
    justify-content: space-between;
    font-size: 10.5px;
    color: var(--muted-foreground);
    margin-bottom: 5px;
  }

  .mono {
    font-family: var(--font-mono);
  }

  .storage-track {
    height: 3px;
    border-radius: 2px;
    background: var(--border);
    overflow: hidden;
  }

  .storage-fill {
    height: 100%;
    background: var(--accent);
    border-radius: 2px;
  }

  .foot-actions {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 3px;
    margin-top: 9px;
  }

  .link-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    color: var(--muted-foreground);
    padding: 2px 0;
  }

  .link-btn:hover {
    color: var(--accent);
  }
</style>
