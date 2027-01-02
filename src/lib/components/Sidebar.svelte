<script lang="ts">
  import {
    ArrowDownAZ,
    BookmarkPlus,
    ChevronDown,
    ChevronRight,
    Clock3,
    Columns2,
    Copy,
    Download,
    ExternalLink,
    FilePlus,
    FileText,
    Folder,
    FolderOpen,
    FolderPlus,
    Globe,
    History,
    KeyRound,
    LayoutGrid,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    Shapes,
    Sparkles,
    StickyNote,
    Terminal,
    Trash2,
    X,
  } from '@lucide/svelte';
  import { tick } from 'svelte';
  import { resolveSelectedFolderId } from '$lib/board';
  import { clickOutside } from '$lib/actions';
  import { fileKind, stripFileExtension } from '$lib/formats';
  import { modals, type LibraryKind } from '$lib/modals.svelte';
  import { openExternal, normalizeExternalUrl, pickFolderPath, revealPath, revealProjectFolder } from '$lib/native';
  import { folderLabels } from '$lib/normalize';
  import { skills } from '$lib/skills.svelte';
  import { store } from '$lib/workspace.svelte';
  import { formatBytes } from '$lib/utils';
  import type { Prompt } from '$lib/types';
  import type { PromptOutlineRow } from '$lib/prompt-tree';
  import AttachmentThumb from './AttachmentThumb.svelte';
  import FileKindIcon from './FileKindIcon.svelte';
  import SidebarTrash from './SidebarTrash.svelte';
  import ContextMenu from './ui/ContextMenu.svelte';
  import type { ContextMenuItem } from './ui/ContextMenu.svelte';

  let { onExport }: { onExport: () => void } = $props();

  let libraryMenuOpen = $state(false);
  let dragDepth = $state(0);
  let collapsedFolders = $state<Record<string, boolean>>({});
  let fileFilter = $state('');
  let filterOpen = $state(false);
  let sortMode = $state<'name' | 'recent'>('name');

  const SIDEBAR_COLLAPSED_KEY = 'winlin:sidebar:collapsed';

  function loadCollapsedGroups(): Record<string, boolean> {
    try {
      const raw = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (!raw) return {};
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  }

  let collapsedGroups = $state<Record<string, boolean>>(loadCollapsedGroups());

  function groupCollapsed(id: string): boolean {
    return collapsedGroups[id] === true;
  }

  function toggleGroup(id: string): void {
    const next = { ...collapsedGroups, [id]: !groupCollapsed(id) };
    collapsedGroups = next;
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, JSON.stringify(next));
    } catch {
      /* Preferência só vale para esta sessão se o armazenamento falhar. */
    }
  }

  const project = $derived(store.project);

  const referenceFolders = $derived.by(() => {
    const folders = project.folders;
    const labels = folderLabels(folders);
    return folders.map((folder, index) => ({
      path: folder.path,
      label: labels[index],
      count: folder.files.length,
    }));
  });

  async function pickReferenceFolder(): Promise<void> {
    const folder = await pickFolderPath();
    if (folder) await store.addFolder(folder);
  }

  /* ---------------- árvore de arquivos ---------------- */

  /** Linhas visíveis na ordem do VS Code (A-Z) ou filtradas/ordenadas por recentes. */
  const rows = $derived.by<PromptOutlineRow[]>(() => {
    const query = fileFilter.trim().toLowerCase();
    if (query || sortMode === 'recent') {
      const list = project.prompts.filter((prompt) => {
        if (!query) return true;
        const path = store.promptFolderPath(prompt.folderId).toLowerCase();
        return prompt.name.toLowerCase().includes(query) || path.includes(query);
      });
      const sorted = [...list].sort((a, b) =>
        sortMode === 'recent'
          ? b.updatedAt.localeCompare(a.updatedAt)
          : a.name.localeCompare(b.name, 'pt-BR'),
      );
      return sorted.map((prompt) => ({ type: 'file', prompt, depth: 0 }));
    }

    const out: PromptOutlineRow[] = [];
    let hiddenBelow: number | null = null;
    for (const row of store.promptOutline) {
      /* Pasta recolhida esconde todo o ramo abaixo dela. */
      if (hiddenBelow !== null) {
        if (row.depth > hiddenBelow) continue;
        hiddenBelow = null;
      }
      out.push(row);
      if (row.type === 'folder' && collapsedFolders[row.folder.id]) hiddenBelow = row.depth;
    }
    return out;
  });

  const isEmptyTree = $derived(project.prompts.length === 0 && project.promptFolders.length === 0);
  const selectedFolder = $derived.by(() => {
    const id = resolveSelectedFolderId(
      project.promptFolders,
      store.selectedFolderId,
      Boolean(fileFilter.trim()) || sortMode === 'recent',
    );
    return id ? (project.promptFolders.find((folder) => folder.id === id) ?? null) : null;
  });
  const targetFolderId = $derived(selectedFolder?.id ?? null);

  function setCollapsed(id: string, collapsed: boolean) {
    collapsedFolders = { ...collapsedFolders, [id]: collapsed };
  }

  function toggleFolder(id: string) {
    setCollapsed(id, !collapsedFolders[id]);
  }

  /* ---------------- criação e renomeação na própria linha ---------------- */

  type TreeTarget = { type: 'file' | 'folder'; id: string };

  let editing = $state<TreeTarget | null>(null);
  let editValue = $state('');
  let editOriginal = $state('');
  let editInput = $state<HTMLInputElement | null>(null);

  const editingRow = (target: TreeTarget) => editing?.type === target.type && editing.id === target.id;

  /** Abre o nome para edição na linha, com o texto todo selecionado. */
  async function beginEdit(target: TreeTarget, value: string) {
    editing = target;
    editOriginal = value;
    editValue = value;
    await tick();
    const input = editInput;
    if (!input) return;
    input.focus();
    input.select();
    input.scrollIntoView({ block: 'nearest' });
  }

  function commitEdit() {
    const target = editing;
    if (!target) return;
    const value = editValue.trim();
    editing = null;
    if (!value || value === editOriginal) return;
    if (target.type === 'folder') store.renamePromptFolder(target.id, value);
    else store.renamePrompt(target.id, value);
  }

  function cancelEdit() {
    editing = null;
  }

  function startRename(target: TreeTarget) {
    if (target.type === 'folder') {
      const folder = project.promptFolders.find((item) => item.id === target.id);
      if (folder) void beginEdit(target, folder.name);
      return;
    }
    const prompt = project.prompts.find((item) => item.id === target.id);
    if (prompt) void beginEdit(target, stripFileExtension(prompt.name) || prompt.name);
  }

  /** Cria a pasta com um nome livre e já deixa o nome pronto para trocar. */
  async function createFolder(parentId: string | null) {
    const id = store.createPromptFolder(parentId, store.nextFolderName(parentId));
    if (!id) return;
    if (parentId) setCollapsed(parentId, false);
    store.selectedFolderId = id;
    const created = project.promptFolders.find((folder) => folder.id === id);
    await beginEdit({ type: 'folder', id }, created?.name ?? '');
  }

  /** F2 renomeia; o menu de contexto segue no Menu e no Shift+F10. */
  function onRowKey(event: KeyboardEvent, target: TreeTarget) {
    if (event.key === 'F2' || (event.altKey && event.key === 'Enter')) {
      event.preventDefault();
      startRename(target);
      return;
    }
    openMenuFromKey(event, target);
  }

  /* ---------------- menu de contexto ---------------- */

  type MenuTarget = TreeTarget | { type: 'project' };

  let menu = $state<{ target: MenuTarget; mode: 'main' | 'move'; x: number; y: number } | null>(null);

  const menuPrompt = $derived.by(() => {
    const target = menu?.target;
    return target?.type === 'file' ? project.prompts.find((item) => item.id === target.id) : undefined;
  });
  const menuFolder = $derived.by(() => {
    const target = menu?.target;
    return target?.type === 'folder' ? project.promptFolders.find((item) => item.id === target.id) : undefined;
  });

  /** Pastas possíveis como destino, sem a própria pasta nem suas subpastas. */
  const moveTargets = $derived.by<ContextMenuItem[]>(() => {
    if (menu?.mode !== 'move') return [];
    const blocked =
      menu.target.type === 'folder' ? store.promptFolderDescendants(menu.target.id) : new Set<string>();
    return store.promptFolderOptions
      .filter((option) => !blocked.has(option.id))
      .map((option) => ({ id: `move:${option.id}`, label: option.label, icon: Folder }));
  });

  const menuItems = $derived.by<ContextMenuItem[]>(() => {
    if (!menu) return [];
    if (menu.target.type === 'project') {
      const items: ContextMenuItem[] = [
        { id: 'project:export', label: 'Exportar backup (.json)', icon: Download },
        { id: 'project:rename', label: 'Renomear projeto…', icon: Pencil },
        { id: 'project:duplicate', label: 'Duplicar projeto', icon: Copy },
      ];
      if (project.storagePath) {
        items.push({ id: 'project:storage', label: 'Pasta do projeto', icon: FolderOpen, separated: true });
        items.push({ id: 'project:data', label: 'Pasta de dados', icon: FolderOpen });
      } else {
        items.push({ id: 'project:data', label: 'Pasta de dados', icon: FolderOpen, separated: true });
      }
      items.push({
        id: 'project:delete',
        label: 'Excluir projeto…',
        icon: Trash2,
        danger: true,
        separated: true,
        disabled: store.data.projects.length <= 1,
      });
      return items;
    }
    const prompt = menuPrompt;
    const folder = menuFolder;
    if (menu.mode === 'move') {
      return [
        { id: 'move:root', label: 'Raiz do projeto', icon: FolderOpen },
        ...moveTargets,
        { id: 'move-back', label: 'Voltar', separated: true },
      ];
    }
    if (prompt) {
      return [
        { id: 'open', label: 'Abrir', icon: FileText },
        { id: 'open-split', label: 'Abrir ao lado', icon: Columns2 },
        { id: 'rename', label: 'Renomear…', icon: Pencil, separated: true },
        { id: 'duplicate', label: 'Duplicar', icon: Copy },
        { id: 'history', label: 'Histórico de versões…', icon: History },
        { id: 'template', label: 'Salvar como modelo', icon: BookmarkPlus },
        { id: 'move', label: 'Mover para…', icon: Folder, separated: true },
        { id: 'delete', label: 'Excluir…', icon: Trash2, danger: true, separated: true },
      ];
    }
    if (folder) {
      return [
        { id: 'new-file', label: 'Novo arquivo aqui', icon: FilePlus },
        { id: 'new-folder', label: 'Nova subpasta', icon: FolderPlus },
        { id: 'rename', label: 'Renomear pasta…', icon: Pencil, separated: true },
        { id: 'move', label: 'Mover para…', icon: Folder },
        { id: 'delete', label: 'Excluir pasta…', icon: Trash2, danger: true, separated: true },
      ];
    }
    return [];
  });

  function openMenu(event: MouseEvent, target: MenuTarget) {
    event.preventDefault();
    event.stopPropagation();
    if (target.type === 'folder') store.selectedFolderId = target.id;
    menu = { target, mode: 'main', x: event.clientX, y: event.clientY };
  }

  /** Abre o menu pelo teclado (Menu ou Shift+F10), ancorado na linha. */
  function openMenuFromKey(event: KeyboardEvent, target: MenuTarget) {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { target, mode: 'main', x: rect.left + 12, y: rect.bottom - 4 };
  }

  async function runMenuAction(id: string) {
    const current = menu;
    if (!current) return;
    const { target } = current;

    if (target.type === 'project') {
      menu = null;
      if (id === 'project:export') onExport();
      else if (id === 'project:rename') modals.rename = { id: project.id, value: project.name };
      else if (id === 'project:duplicate') store.duplicateProject(project.id);
      else if (id === 'project:storage') void store.revealProjectStorage();
      else if (id === 'project:data') void revealProjectFolder();
      else if (id === 'project:delete') {
        modals.askDeleteProject(project.name, () => store.deleteProject(project.id));
      }
      return;
    }

    const prompt = menuPrompt;
    const folder = menuFolder;

    if (id === 'move-back') {
      menu = { ...current, mode: 'main' };
      return;
    }
    if (id === 'move') {
      menu = { ...current, mode: 'move' };
      return;
    }
    if (id.startsWith('move:')) {
      const destination = id === 'move:root' ? null : id.slice('move:'.length);
      menu = null;
      moveItem(target, destination);
      return;
    }

    menu = null;
    if (target.type === 'file' && prompt) {
      if (id === 'open') store.openPrompt(prompt.id);
      else if (id === 'open-split') store.openSplit(prompt.id);
      else if (id === 'rename') startRename(target);
      else if (id === 'duplicate') store.duplicatePrompt(prompt.id);
      else if (id === 'history') modals.openHistory(prompt.id);
      else if (id === 'template') store.saveAsTemplate(prompt.id);
      else if (id === 'delete') modals.askDeletePrompt(prompt.name, () => store.deletePrompt(prompt.id));
      return;
    }
    if (target.type === 'folder' && folder) {
      if (id === 'new-file') {
        newFile(folder.id);
      } else if (id === 'new-folder') {
        void createFolder(folder.id);
      } else if (id === 'rename') {
        startRename(target);
      } else if (id === 'delete') {
        modals.askDeleteFolder(folder.name, () => store.deletePromptFolder(folder.id));
      }
    }
  }

  /* ---------------- arrastar para mover ---------------- */

  const PROMPT_DRAG = 'application/x-winlin-prompt';
  let draggedItem = $state<TreeTarget | null>(null);
  let dropFolderId = $state<string | null>(null);
  let rootDropActive = $state(false);

  function isPromptDrag(event: DragEvent): boolean {
    return Array.from(event.dataTransfer?.types ?? []).includes(PROMPT_DRAG);
  }

  function clearDrag() {
    draggedItem = null;
    dropFolderId = null;
    rootDropActive = false;
  }

  function moveItem(target: TreeTarget, destination: string | null) {
    if (target.type === 'file') store.movePromptToFolder(target.id, destination);
    else store.movePromptFolder(target.id, destination);
  }

  function onItemDragStart(event: DragEvent, target: TreeTarget) {
    draggedItem = target;
    if (!event.dataTransfer) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(PROMPT_DRAG, JSON.stringify(target));
    event.dataTransfer.setData('text/plain', target.id);
  }

  function onItemDragEnd() {
    clearDrag();
  }

  function readDrag(event: DragEvent): TreeTarget | null {
    const raw = event.dataTransfer?.getData(PROMPT_DRAG);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as TreeTarget;
      return parsed?.id && (parsed.type === 'file' || parsed.type === 'folder') ? parsed : null;
    } catch {
      return null;
    }
  }

  /** Aceita o arrasto sobre um destino: sem isso o navegador recusa a soltura. */
  function dragOverTarget(event: DragEvent): boolean {
    if (!isPromptDrag(event)) return false;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    return true;
  }

  /** Solta num destino (pasta ou raiz); devolve se o item realmente mudou de lugar. */
  function dropOn(event: DragEvent, destination: string | null): boolean {
    if (!isPromptDrag(event)) return false;
    event.preventDefault();
    event.stopPropagation();
    const dragged = readDrag(event);
    clearDrag();
    if (!dragged || dragged.id === destination) return false;
    moveItem(dragged, destination);
    return true;
  }

  function onFolderDragOver(event: DragEvent, folderId: string) {
    if (!dragOverTarget(event)) return;
    event.stopPropagation();
    dropFolderId = folderId;
    rootDropActive = false;
  }

  function onFolderDrop(event: DragEvent, folderId: string) {
    if (!dropOn(event, folderId)) return;
    /* Pasta fechada que recebeu item abre, senão o movimento some da vista. */
    if (collapsedFolders[folderId]) setCollapsed(folderId, false);
  }

  function onRootDragOver(event: DragEvent) {
    if (dragOverTarget(event)) rootDropActive = true;
  }

  function onRootDrop(event: DragEvent) {
    dropOn(event, null);
  }

  function newFile(folderId: string | null = null) {
    if (folderId && collapsedFolders[folderId]) setCollapsed(folderId, false);
    modals.openCreatePrompt(folderId);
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
  <div
    class="project-head"
    role="group"
    aria-label={`Projeto ${project.name}`}
    title="Clique com o botão direito para opções do projeto"
    oncontextmenu={(event) => openMenu(event, { type: 'project' })}
  >
    <div class="project-text">
      <h1>{project.name}</h1>
    </div>
    <div class="head-actions">
      <button
        type="button"
        class="icon-btn"
        title="Renomear projeto"
        aria-label="Renomear projeto"
        onclick={() => (modals.rename = { id: project.id, value: project.name })}
      >
        <Pencil size={13} strokeWidth={1.7} />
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
      data-active={store.view === 'sketch'}
      onclick={() => (store.view = 'sketch')}
    >
      <Shapes size={14} strokeWidth={1.7} />
      <span>Quadro</span>
      <span class="nav-count">{project.sketch.items.length}</span>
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

  <div class="scroll" onscroll={() => (menu = null)}>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <section
      class="group group--tree"
      role="group"
      aria-label="Arquivos"
      data-root-drop={rootDropActive}
      onclick={(event) => {
        if (!(event.target as HTMLElement | null)?.closest('.tree-row, .group-head, .tree-filter')) {
          store.selectedFolderId = null;
        }
      }}
      ondragover={onRootDragOver}
      ondragleave={() => (rootDropActive = false)}
      ondrop={onRootDrop}
    >
      <div class="group-head">
        <span class="group-label">Arquivos</span>
        <button
          type="button"
          class="icon-btn"
          class:icon-btn--active={filterOpen || Boolean(fileFilter)}
          title="Filtrar arquivos"
          aria-label="Filtrar arquivos"
          aria-pressed={filterOpen || Boolean(fileFilter)}
          onclick={() => {
            filterOpen = !filterOpen;
            if (!filterOpen) fileFilter = '';
          }}
        >
          <Search size={12} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          class="icon-btn"
          class:icon-btn--active={sortMode === 'recent'}
          title={sortMode === 'name' ? 'Ordenando A–Z (clique para recentes)' : 'Ordenando por recentes (clique para A–Z)'}
          aria-label="Alternar ordenação dos arquivos"
          onclick={() => (sortMode = sortMode === 'name' ? 'recent' : 'name')}
        >
          {#if sortMode === 'recent'}
            <Clock3 size={12} strokeWidth={1.9} />
          {:else}
            <ArrowDownAZ size={13} strokeWidth={1.8} />
          {/if}
        </button>
        <button
          type="button"
          class="icon-btn"
          title={selectedFolder ? `Nova pasta em ${selectedFolder.name}` : 'Nova pasta'}
          aria-label="Nova pasta"
          onclick={() => void createFolder(targetFolderId)}
        >
          <FolderPlus size={13} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          class="icon-btn"
          title={selectedFolder ? `Novo arquivo em ${selectedFolder.name} (Ctrl+N)` : 'Novo arquivo (Ctrl+N)'}
          aria-label="Novo arquivo"
          onclick={() => newFile(targetFolderId)}
        >
          <Plus size={13} strokeWidth={2} />
        </button>
      </div>
      {#if filterOpen || fileFilter}
        <div class="tree-filter">
          <input
            class="tree-filter-input"
            type="search"
            placeholder="Filtrar por nome ou .ext…"
            aria-label="Filtrar arquivos do projeto"
            bind:value={fileFilter}
          />
        </div>
      {/if}
      {#if isEmptyTree}
        <p class="empty-hint">
          Nenhum arquivo ainda. Crie um arquivo ou uma pasta para organizar o projeto.
        </p>
      {:else if rows.length === 0 && fileFilter.trim()}
        <p class="empty-hint">Nenhum arquivo encontrado para "{fileFilter.trim()}".</p>
      {/if}

      {#snippet folderGlyphs(open: boolean)}
        <span class="twisty">
          {#if open}
            <ChevronDown size={11} strokeWidth={2} />
          {:else}
            <ChevronRight size={11} strokeWidth={2} />
          {/if}
        </span>
        <span class="row-icon">
          {#if open}
            <FolderOpen size={13} strokeWidth={1.7} />
          {:else}
            <Folder size={13} strokeWidth={1.7} />
          {/if}
        </span>
      {/snippet}

      {#snippet nameInput(ariaLabel: string)}
        <input
          class="row-input"
          bind:this={editInput}
          bind:value={editValue}
          aria-label={ariaLabel}
          spellcheck="false"
          onkeydown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitEdit();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              cancelEdit();
            }
          }}
          onblur={commitEdit}
        />
      {/snippet}

      {#snippet fileRow(prompt: Prompt, depth: number)}
        {@const promptKind = fileKind(prompt.name)}
        {@const promptPath = store.promptFolderPath(prompt.folderId)}
        {@const target = { type: 'file' as const, id: prompt.id }}
        <li
          class="tree-row"
          role="treeitem"
          aria-selected={store.data.activePromptId === prompt.id}
          data-active={store.data.activePromptId === prompt.id}
          data-dragging={draggedItem?.type === 'file' && draggedItem.id === prompt.id}
          style:--depth={depth}
          draggable={!editingRow(target)}
          ondragstart={(event) => onItemDragStart(event, target)}
          ondragend={onItemDragEnd}
        >
          {#if editingRow(target)}
            <div class="tree-main">
              <span class="twisty" aria-hidden="true"></span>
              <span class="row-icon">
                <FileKindIcon kind={promptKind} size={15} />
              </span>
              {@render nameInput(`Nome do arquivo ${prompt.name}`)}
            </div>
          {:else}
            <button
              type="button"
              class="tree-main"
              onclick={() => {
                store.selectedFolderId = null;
                store.openPrompt(prompt.id);
              }}
              oncontextmenu={(event) => openMenu(event, target)}
              onkeydown={(event) => onRowKey(event, target)}
              title={promptPath
                ? `${prompt.name} · ${promptPath}`
                : `${prompt.name} — clique com o botão direito para as opções`}
            >
              <span class="twisty" aria-hidden="true"></span>
              <span class="row-icon">
                <FileKindIcon kind={promptKind} size={15} />
              </span>
              <span class="row-name">{stripFileExtension(prompt.name) || prompt.name}</span>
            </button>
          {/if}
        </li>
      {/snippet}

      {#if rows.length > 0}
        <ul class="tree" role="tree" aria-label="Arquivos do projeto">
          {#each rows as row (row.type === 'folder' ? `folder:${row.folder.id}` : row.prompt.id)}
            {#if row.type === 'folder'}
              {@const folderId = row.folder.id}
              {@const collapsed = collapsedFolders[folderId]}
              {@const isSelected = selectedFolder?.id === folderId}
              {@const target = { type: 'folder' as const, id: folderId }}
              <li
                class="tree-row"
                role="treeitem"
                aria-expanded={!collapsed}
                aria-selected={isSelected}
                data-selected={isSelected}
                data-drop={dropFolderId === folderId}
                data-dragging={draggedItem?.type === 'folder' && draggedItem.id === folderId}
                style:--depth={row.depth}
                draggable={!editingRow(target)}
                ondragstart={(event) => onItemDragStart(event, target)}
                ondragend={onItemDragEnd}
                ondragover={(event) => onFolderDragOver(event, folderId)}
                ondragleave={() => {
                  if (dropFolderId === folderId) dropFolderId = null;
                }}
                ondrop={(event) => onFolderDrop(event, folderId)}
              >
                {#if editingRow(target)}
                  <div class="tree-main">
                    {@render folderGlyphs(!collapsed)}
                    {@render nameInput(`Nome da pasta ${row.folder.name}`)}
                  </div>
                {:else}
                  <button
                    type="button"
                    class="tree-main"
                    onclick={() => {
                      store.selectedFolderId = folderId;
                      toggleFolder(folderId);
                    }}
                    oncontextmenu={(event) => openMenu(event, target)}
                    onkeydown={(event) => onRowKey(event, target)}
                    title={store.promptFolderPath(folderId)}
                  >
                    {@render folderGlyphs(!collapsed)}
                    <span class="row-name">{row.folder.name}</span>
                  </button>
                {/if}
              </li>
            {:else}
              {@render fileRow(row.prompt, row.depth)}
            {/if}
          {/each}
        </ul>
      {/if}

      {#if draggedItem}
        <div class="root-hint" data-active={rootDropActive}>
          Solte aqui para mover para a raiz
        </div>
      {/if}
    </section>

    <section class="group" aria-label="Bibliotecas">
      <div class="group-head">
        <button
          type="button"
          class="group-toggle"
          aria-expanded={!groupCollapsed('bibliotecas')}
          onclick={() => toggleGroup('bibliotecas')}
        >
          {#if groupCollapsed('bibliotecas')}
            <ChevronRight size={11} strokeWidth={1.9} />
          {:else}
            <ChevronDown size={11} strokeWidth={1.9} />
          {/if}
          <span class="group-label">Bibliotecas</span>
        </button>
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

      {#if !groupCollapsed('bibliotecas')}
        <div
          class="subgroup group--drop"
          role="group"
          aria-label="Anexos"
          data-drop={dragDepth > 0}
          ondragenter={onDragEnter}
          ondragover={onDragOver}
          ondragleave={onDragLeave}
          ondrop={onDrop}
        >
          <div class="library-head">
            <button
              type="button"
              class="group-toggle"
              aria-expanded={!groupCollapsed('anexos')}
              onclick={() => toggleGroup('anexos')}
            >
              {#if groupCollapsed('anexos')}
                <ChevronRight size={11} strokeWidth={1.9} />
              {:else}
                <ChevronDown size={11} strokeWidth={1.9} />
              {/if}
              <span>Anexos</span>
            </button>
            <span class="sub-count">{project.attachments.length}</span>
            <button
              type="button"
              class="mini-add"
              title="Anexar arquivos"
              aria-label="Anexar arquivos"
              onclick={() => void store.addAttachmentsFromDisk()}
            >
              +
            </button>
          </div>
          {#if dragDepth > 0}
            <div class="drop-hint" aria-hidden="true">Solte para anexar</div>
          {/if}
          {#if !groupCollapsed('anexos')}
            {#if project.attachments.length === 0}
              <p class="empty-hint empty-hint--sub">
                Arraste arquivos para cá, cole uma imagem com <kbd>Ctrl</kbd>+<kbd>V</kbd> ou use o botão +.
              </p>
            {/if}
            <ul class="list list--sub">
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
          {/if}
        </div>

        <div class="subgroup" role="group" aria-label="Pastas de referência">
          <div class="library-head">
            <button
              type="button"
              class="group-toggle"
              aria-expanded={!groupCollapsed('pastas')}
              onclick={() => toggleGroup('pastas')}
            >
              {#if groupCollapsed('pastas')}
                <ChevronRight size={11} strokeWidth={1.9} />
              {:else}
                <ChevronDown size={11} strokeWidth={1.9} />
              {/if}
              <span>Pastas de referência</span>
            </button>
            <span class="sub-count">{referenceFolders.length}</span>
            <button
              type="button"
              class="mini-add"
              title="Adicionar pasta de referência para usar com @"
              aria-label="Adicionar pasta de referência"
              onclick={() => void pickReferenceFolder()}
            >
              +
            </button>
          </div>
          {#if !groupCollapsed('pastas')}
            {#if referenceFolders.length === 0}
              <p class="empty-hint empty-hint--sub">
                Adicione pastas do computador para mencionar os arquivos delas com <kbd>@</kbd>.
              </p>
            {:else}
              <ul class="list list--sub">
                {#each referenceFolders as refFolder (refFolder.path)}
                  <li class="row">
                    <button
                      type="button"
                      class="row-main"
                      title={`${refFolder.path} (${refFolder.count} ${refFolder.count === 1 ? 'arquivo' : 'arquivos'})`}
                      onclick={() => void revealPath(refFolder.path)}
                    >
                      <span class="row-icon"><FolderOpen size={13} strokeWidth={1.7} /></span>
                      <span class="row-name">{refFolder.label}</span>
                      <span class="ref-count">{refFolder.count}</span>
                    </button>
                    <div class="row-actions">
                      <button
                        type="button"
                        class="icon-btn"
                        title={`Atualizar os arquivos de ${refFolder.label}`}
                        onclick={() => void store.refreshFolder(refFolder.path)}
                      >
                        <RefreshCw size={12} strokeWidth={1.7} />
                      </button>
                      <button
                        type="button"
                        class="icon-btn danger"
                        title={`Remover ${refFolder.label} do projeto`}
                        onclick={() => store.removeFolder(refFolder.path)}
                      >
                        <X size={12} strokeWidth={1.7} />
                      </button>
                    </div>
                  </li>
                {/each}
              </ul>
            {/if}
          {/if}
        </div>

        <div class="subgroup" role="group" aria-label="APIs">
          <div class="library-head">
            <button
              type="button"
              class="group-toggle"
              aria-expanded={!groupCollapsed('apis')}
              onclick={() => toggleGroup('apis')}
            >
              {#if groupCollapsed('apis')}
                <ChevronRight size={11} strokeWidth={1.9} />
              {:else}
                <ChevronDown size={11} strokeWidth={1.9} />
              {/if}
              <KeyRound size={12} strokeWidth={1.7} />
              <span>APIs</span>
            </button>
            <span class="sub-count">{project.apis.length}</span>
            <button type="button" class="mini-add" title="Adicionar API" onclick={() => (modals.library = { kind: 'api' })}>+</button>
          </div>
          {#if !groupCollapsed('apis')}
            <ul class="list list--sub">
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
          {/if}
        </div>

        <div class="subgroup" role="group" aria-label="IDEs">
          <div class="library-head">
            <button
              type="button"
              class="group-toggle"
              aria-expanded={!groupCollapsed('ides')}
              onclick={() => toggleGroup('ides')}
            >
              {#if groupCollapsed('ides')}
                <ChevronRight size={11} strokeWidth={1.9} />
              {:else}
                <ChevronDown size={11} strokeWidth={1.9} />
              {/if}
              <Terminal size={12} strokeWidth={1.7} />
              <span>IDEs</span>
            </button>
            <span class="sub-count">{project.ides.length}</span>
            <button type="button" class="mini-add" title="Adicionar IDE" onclick={() => (modals.library = { kind: 'ide' })}>+</button>
          </div>
          {#if !groupCollapsed('ides')}
            <ul class="list list--sub">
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
          {/if}
        </div>

        <div class="subgroup" role="group" aria-label="WebSites">
          <div class="library-head">
            <button
              type="button"
              class="group-toggle"
              aria-expanded={!groupCollapsed('websites')}
              onclick={() => toggleGroup('websites')}
            >
              {#if groupCollapsed('websites')}
                <ChevronRight size={11} strokeWidth={1.9} />
              {:else}
                <ChevronDown size={11} strokeWidth={1.9} />
              {/if}
              <Globe size={12} strokeWidth={1.7} />
              <span>WebSites</span>
            </button>
            <span class="sub-count">{project.websites.length}</span>
            <button type="button" class="mini-add" title="Adicionar site" onclick={() => (modals.library = { kind: 'website' })}>+</button>
          </div>
          {#if !groupCollapsed('websites')}
            <ul class="list list--sub">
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
          {/if}
        </div>
      {/if}
    </section>
    <SidebarTrash />
  </div>

  <div class="foot">
    <div class="storage-head">
      <span>Armazenamento</span>
      <span class="mono">{formatBytes(store.storageBytes)}</span>
    </div>
    <div class="storage-track" aria-hidden="true">
      <div class="storage-fill" style:width={`${Math.max(1.5, storagePercent)}%`}></div>
    </div>
  </div>
</aside>

{#if menu}
  <ContextMenu
    x={menu.x}
    y={menu.y}
    label={menu.target.type === 'project'
      ? 'Ações do projeto'
      : menu.target.type === 'folder'
        ? 'Ações da pasta'
        : 'Ações do arquivo'}
    items={menuItems}
    onpick={runMenuAction}
    onclose={() => (menu = null)}
  />
{/if}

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
    align-items: center;
    gap: 8px;
    padding: 14px 10px 10px 14px;
    cursor: context-menu;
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

  /* ---------------- árvore de arquivos ---------------- */

  .tree {
    list-style: none;
    margin: 2px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .tree-row {
    display: flex;
    align-items: center;
    border-radius: 5px;
    transition: background-color 120ms ease;
  }

  .tree-row:hover {
    background: var(--surface-2);
  }

  .tree-row[data-active='true'] {
    background: var(--accent-soft);
  }

  .tree-row[data-selected='true'] {
    background: color-mix(in srgb, var(--accent-soft) 68%, transparent);
    outline: 1px solid color-mix(in srgb, var(--accent) 32%, transparent);
    outline-offset: -1px;
  }

  .tree-row[data-selected='true'] .row-name,
  .tree-row[data-selected='true'] .row-icon,
  .tree-row[data-selected='true'] .twisty {
    color: var(--accent);
  }

  .tree-row[data-dragging='true'] {
    opacity: 0.45;
  }

  /* Destino do arrasto: a pasta inteira fica evidente. */
  .tree-row[data-drop='true'] {
    background: var(--accent-soft);
    outline: 1px dashed var(--accent);
    outline-offset: -1px;
  }

  .tree-row[data-drop='true'] .row-name {
    color: var(--accent);
  }

  .tree-main {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 0;
    height: 26px;
    padding: 0 6px 0 calc(2px + var(--depth, 0) * 12px);
    color: var(--foreground);
    text-align: left;
  }

  .twisty {
    display: grid;
    place-items: center;
    width: 11px;
    flex: none;
    color: var(--muted-foreground);
  }

  .tree-row[data-active='true'] .row-name {
    color: var(--accent);
    font-weight: 500;
  }

  .tree-row[data-active='true'] .row-icon,
  .tree-row[data-active='true'] .twisty {
    color: var(--accent);
  }

  /* Com uma linha de arquivo arrastando, a seção aceita soltar na raiz. */
  .root-hint {
    margin: 4px 6px 0;
    padding: 5px 8px;
    border: 1px dashed var(--border);
    border-radius: 6px;
    color: var(--muted-foreground);
    font-family: var(--font-mono);
    font-size: 10px;
    text-align: center;
    pointer-events: none;
  }

  .root-hint[data-active='true'] {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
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

  /* Nome em edição na própria linha (criar ou renomear), como no VS Code. */
  .row-input {
    flex: 1;
    min-width: 0;
    height: 20px;
    padding: 0 4px;
    border: 1px solid var(--accent);
    border-radius: 3px;
    background: var(--surface);
    color: var(--foreground);
    font: inherit;
    font-size: 12.5px;
    outline: none;
  }

  .row-input:focus {
    box-shadow: 0 0 0 2px var(--accent-soft);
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

  .group-head > .group-toggle {
    flex: 1;
  }

  .group-toggle {
    display: flex;
    align-items: center;
    gap: 5px;
    flex: 1;
    min-width: 0;
    height: 22px;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .group-toggle:hover {
    color: var(--foreground);
  }

  .group-toggle :global(svg) {
    flex: none;
  }

  .library-head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 6px 6px 2px;
    font-size: 11px;
    color: var(--muted-foreground);
  }

  .library-head .group-toggle {
    height: 18px;
    gap: 4px;
  }

  .library-head span {
    flex: 1;
  }

  .library-head .sub-count {
    flex: none;
    font-family: var(--font-mono);
    font-size: 9.5px;
    color: var(--muted-foreground);
    opacity: 0.8;
  }

  .subgroup {
    display: flex;
    flex-direction: column;
  }

  .list--sub {
    margin: 0 0 4px 13px;
    padding-left: 6px;
    border-left: 1px solid var(--border);
  }

  .empty-hint--sub {
    margin: 2px 6px 6px 19px;
    font-size: 11px;
  }

  .ref-count {
    flex: none;
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--muted-foreground);
  }

  .icon-btn.danger:hover {
    color: var(--destructive);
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

  .icon-btn--active {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .tree-filter {
    padding: 2px 6px 6px;
  }

  .tree-filter-input {
    width: 100%;
    height: 26px;
    padding: 0 8px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    color: var(--foreground);
    font-size: 11.5px;
  }

  .tree-filter-input:focus {
    outline: none;
    border-color: var(--accent);
  }
</style>
