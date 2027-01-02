import {
  ensureFileName,
  extensionOf,
  fileKind,
  hasSupportedExtension,
  starterFor,
  stripFileExtension,
  type FileKind,
} from './formats';
import { flattenFolderFiles, folderKey, folderLabels, normalizeWorkspace } from './normalize';
import { BOARD_COLUMNS, createSeedWorkspace } from './seed';
import { cloneSketchBoard, emptySketchBoard } from './sketch';
import type {
  ApiItem,
  Attachment,
  BoardColumn,
  IdeItem,
  Note,
  Project,
  Prompt,
  PromptFolder,
  SiteItem,
  SketchBoard,
  SketchItem,
  StickyColor,
  Task,
  Workspace,
  WorkspaceView,
} from './types';
import {
  addBoardColumn,
  deleteBoardColumn,
  moveTaskInList,
  renameBoardColumn,
  reorderBoardColumns,
  shiftBoardColumn,
  shiftTaskInBoard,
  type ColumnDirection,
  type TaskDirection,
} from './board';
import { formatNoteForDisk } from './notes';
import { promptFolderDescendants, promptFolderTrail, promptOutline, type PromptOutlineRow } from './prompt-tree';
import { isTextFileName, joinPath, mimeFromName, nowIso, sha256Hex, uid } from './utils';
import * as native from './native';
import { secrets } from './secrets.svelte';
import { wordbook } from './wordbook.svelte';

export type SaveState = 'saved' | 'saving' | 'error';
export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

function isTextLike(file: File): boolean {
  if (
    file.type.startsWith('image/') ||
    file.type.startsWith('audio/') ||
    file.type.startsWith('video/')
  ) {
    return false;
  }
  if (file.type.startsWith('text/')) return true;
  if (/json|javascript|xml|csv|markdown|yaml|x-sh/.test(file.type)) return true;
  return isTextFileName(file.name);
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler o arquivo'));
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.readAsDataURL(file);
  });
}

export type MentionTarget =
  | { kind: 'prompt'; prompt: Prompt }
  | { kind: 'attachment'; attachment: Attachment }
  | { kind: 'file'; name: string; path: string };

class WorkspaceStore {
  data = $state<Workspace>(createSeedWorkspace());
  loaded = $state(false);
  saveState = $state<SaveState>('saved');

  view = $state<WorkspaceView>('editor');
  activeAttachmentId = $state<string | null>(null);
  selectedFolderId = $state<string | null>(null);
  sketchClipboard = $state<SketchItem[]>([]);
  settingsOpen = $state(false);
  paletteOpen = $state(false);
  sidebarOpen = $state(true);
  previewVisible = $state(true);
  splitPromptId = $state<string | null>(null);
  split = $state(52);
  toasts = $state<Toast[]>([]);
  closedTabs = $state<string[]>([]);

  #saveTimer: ReturnType<typeof setTimeout> | null = null;
  #toastId = 0;
  #syncPromise: Promise<void> | null = null;
  #syncQueued: Promise<void> | null = null;
  #projectSyncError = false;

  /* ---------------- leitura ---------------- */

  get project(): Project {
    return (
      this.data.projects.find((project) => project.id === this.data.activeProjectId) ??
      this.data.projects[0]
    );
  }

  get prompt(): Prompt | undefined {
    return this.project.prompts.find((prompt) => prompt.id === this.data.activePromptId);
  }

  get splitPrompt(): Prompt | undefined {
    if (!this.splitPromptId) return undefined;
    return this.project.prompts.find((prompt) => prompt.id === this.splitPromptId);
  }

  get tabs(): Prompt[] {
    const lookup = new Map(this.project.prompts.map((prompt) => [prompt.id, prompt]));
    return this.data.openTabs
      .map((id) => lookup.get(id))
      .filter((prompt): prompt is Prompt => Boolean(prompt));
  }

  /** Pastas e arquivos na ordem de leitura da lateral: pasta, seu conteúdo, depois irmãos. */
  get promptOutline(): PromptOutlineRow[] {
    return promptOutline(this.project);
  }

  /** Pastas numa lista achatada, para os seletores "pasta de destino". */
  get promptFolderOptions(): { id: string; label: string }[] {
    return this.promptOutline.flatMap((row) =>
      row.type === 'folder'
        ? [{ id: row.folder.id, label: `${'\u00a0\u00a0'.repeat(row.depth)}${row.folder.name}` }]
        : [],
    );
  }

  /** Caminho da pasta (`Marketing/Posts`), usado em títulos e buscas. */
  promptFolderPath(id: string | null): string {
    return promptFolderTrail(this.project, id)
      .map((folder) => folder.name)
      .join('/');
  }

  /** A pasta e todas as pastas dentro dela. */
  promptFolderDescendants(id: string): Set<string> {
    return promptFolderDescendants(this.project, id);
  }

  /** Pasta existente ou `null` (raiz): um id desconhecido nunca vira destino. */
  #folderOrRoot(id: string | null): string | null {
    return id && this.project.promptFolders.some((folder) => folder.id === id) ? id : null;
  }

  /** Nome já usado no mesmo nível, fora a própria pasta quando é um rename. */
  #folderTaken(parentId: string | null, name: string, exceptId = ''): boolean {
    return this.project.promptFolders.some(
      (folder) =>
        folder.id !== exceptId &&
        folder.parentId === parentId &&
        folder.name.toLowerCase() === name.toLowerCase(),
    );
  }

  /** Destino em texto para os avisos: `Marketing/Posts` ou `a raiz`. */
  #folderLabel(id: string | null): string {
    return this.promptFolderPath(id) || 'a raiz';
  }

  createPromptFolder(parentId: string | null, name: string): string {
    const clean = name.trim();
    if (!clean) return '';
    const parent = this.#folderOrRoot(parentId);
    if (this.#folderTaken(parent, clean)) {
      this.notify(`Já existe a pasta "${clean}" aqui.`, 'error');
      return '';
    }
    const folder: PromptFolder = { id: uid('folder'), name: clean, parentId: parent };
    this.project.promptFolders.push(folder);
    this.save();
    return folder.id;
  }

  /** Primeiro nome livre no nível, no estilo do VS Code: "Nova pasta", "Nova pasta 2". */
  nextFolderName(parentId: string | null): string {
    const parent = this.#folderOrRoot(parentId);
    const base = 'Nova pasta';
    if (!this.#folderTaken(parent, base)) return base;
    let suffix = 2;
    while (this.#folderTaken(parent, `${base} ${suffix}`)) suffix += 1;
    return `${base} ${suffix}`;
  }

  renamePromptFolder(id: string, name: string): void {
    const folder = this.project.promptFolders.find((item) => item.id === id);
    const clean = name.trim();
    if (!folder || !clean || clean === folder.name) return;
    if (this.#folderTaken(folder.parentId, clean, id)) {
      this.notify(`Já existe a pasta "${clean}" aqui.`, 'error');
      return;
    }
    folder.name = clean;
    this.save();
  }

  /**
   * Remove a pasta, as subpastas e devolve os arquivos para a pasta pai —
   * excluir uma pasta da lateral não deve apagar texto de ninguém.
   */
  deletePromptFolder(id: string): void {
    const folders = this.project.promptFolders;
    const target = folders.find((folder) => folder.id === id);
    if (!target) return;
    const doomed = this.promptFolderDescendants(id);
    const destination = target.parentId && doomed.has(target.parentId) ? null : target.parentId;
    for (const prompt of this.project.prompts) {
      if (prompt.folderId && doomed.has(prompt.folderId)) prompt.folderId = destination;
    }
    this.project.promptFolders = folders.filter((folder) => !doomed.has(folder.id));
    if (this.selectedFolderId && doomed.has(this.selectedFolderId)) this.selectedFolderId = null;
    this.save();
    this.notify(`Pasta "${target.name}" removida; os arquivos foram para ${this.#folderLabel(destination)}.`);
  }

  movePromptToFolder(promptId: string, folderId: string | null): void {
    const prompt = this.project.prompts.find((item) => item.id === promptId);
    if (!prompt) return;
    const target = this.#folderOrRoot(folderId);
    if (prompt.folderId === target) return;
    prompt.folderId = target;
    prompt.updatedAt = nowIso();
    this.save();
    this.notify(`"${prompt.name}" movido para ${this.#folderLabel(target)}.`);
  }

  movePromptFolder(folderId: string, parentId: string | null): void {
    const folders = this.project.promptFolders;
    const folder = folders.find((item) => item.id === folderId);
    if (!folder) return;
    const target = this.#folderOrRoot(parentId);
    if (target && this.promptFolderDescendants(folderId).has(target)) {
      this.notify('Uma pasta não pode ir para dentro dela mesma.', 'error');
      return;
    }
    if (folder.parentId === target) return;
    if (this.#folderTaken(target, folder.name, folderId)) {
      this.notify(`Já existe a pasta "${folder.name}" em ${this.#folderLabel(target)}.`, 'error');
      return;
    }
    folder.parentId = target;
    this.save();
    this.notify(`Pasta "${folder.name}" movida para ${this.#folderLabel(target)}.`);
  }

  isTabPinned(id: string): boolean {
    return this.data.pinnedTabs.includes(id);
  }

  get activeAttachment(): Attachment | undefined {
    return this.project.attachments.find((attachment) => attachment.id === this.activeAttachmentId);
  }

  get activeNote(): Note | undefined {
    return (
      this.project.notes.find((note) => note.id === this.project.activeNoteId) ?? this.project.notes[0]
    );
  }

  get hasPrompt(): boolean {
    return Boolean(this.prompt);
  }

  /** Prompts do projeto, do editado mais recentemente para o mais antigo. */
  get recentPrompts(): Prompt[] {
    return [...this.project.prompts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  /**
   * Tamanho do workspace em bytes.
   *
   * É calculado quando o workspace é gravado (e não a cada leitura): o getter
   * antigo fazia `JSON.stringify` do workspace inteiro toda vez que a barra
   * lateral lia o valor, o que pesava em workspace grande.
   */
  get storageBytes(): number {
    return this.#storageBytes;
  }

  #storageBytes = $state(0);

  #measureStorage(json: string): void {
    try {
      this.#storageBytes = new Blob([json]).size;
    } catch {
      this.#storageBytes = 0;
    }
  }

  /* ---------------- ciclo de vida ---------------- */

  async init(): Promise<void> {
    try {
      const raw = await native.loadWorkspaceRaw();
      this.data = raw ? normalizeWorkspace(JSON.parse(raw)) : createSeedWorkspace();
      if (!raw) await native.saveWorkspaceRaw(JSON.stringify(this.data));
      this.#measureStorage(raw ?? JSON.stringify(this.data));
    } catch (error) {
      console.error('Não foi possível carregar o workspace:', error);
      this.notify('O workspace salvo não pôde ser lido. Começamos com um exemplo.', 'error');
      this.data = createSeedWorkspace();
    } finally {
      await wordbook.init(this.data.projects);
      this.loaded = true;
      await this.syncProjectFiles();
      await this.#migrateAttachments();
      if (this.project.folders.length) void this.refreshFolder();
    }
  }

  /**
   * Anexos antigos guardavam os bytes no workspace: nesta primeira execução
   * eles passam para arquivo do projeto, como os novos.
   */
  async #migrateAttachments(): Promise<void> {
    let changed = false;
    for (const project of this.data.projects) {
      for (const attachment of project.attachments) {
        if (!attachment.binary || !attachment.data || attachment.file) continue;
        await this.#storeAttachment(attachment, project);
        if (attachment.file) changed = true;
      }
    }
    if (changed) await this.saveNow();
  }

  save(): void {
    if (!this.loaded) return;
    this.saveState = 'saving';
    if (this.#saveTimer) clearTimeout(this.#saveTimer);
    this.#saveTimer = setTimeout(() => void this.saveNow(), 400);
  }

  async saveNow(): Promise<void> {
    if (this.#saveTimer) clearTimeout(this.#saveTimer);
    try {
      const json = this.#serialize();
      await native.saveWorkspaceRaw(json);
      this.#measureStorage(json);
      this.saveState = 'saved';
      wordbook.refresh(this.data.projects);
      void this.syncProjectFiles();
    } catch (error) {
      console.error('Falha ao salvar:', error);
      this.saveState = 'error';
      this.notify('Não foi possível salvar o workspace.', 'error');
    }
  }

  /**
   * JSON do workspace sem os bytes dos anexos que já estão no disco.
   *
   * O conteúdo sai da memória só durante a serialização e volta logo depois:
   * sem isso o `workspace.json` voltaria a carregar dezenas de MB em base64 a
   * cada gravação, que é justamente o que guardar os anexos em arquivo evita.
   */
  #serialize(): string {
    const detached: { attachment: Attachment; data: string }[] = [];
    for (const project of this.data.projects) {
      for (const attachment of project.attachments) {
        if (attachment.file && attachment.data) {
          detached.push({ attachment, data: attachment.data });
          attachment.data = '';
        }
      }
    }
    try {
      return JSON.stringify(this.data);
    } finally {
      for (const item of detached) item.attachment.data = item.data;
    }
  }

  notify(message: string, tone: 'info' | 'error' = 'info'): void {
    const toast: Toast = { id: ++this.#toastId, message, tone };
    this.toasts = [...this.toasts, toast];
    setTimeout(() => {
      this.toasts = this.toasts.filter((item) => item.id !== toast.id);
    }, 4200);
  }

  /* ---------------- projetos ---------------- */

  createProject(name: string): void {
    const project: Project = {
      id: uid('proj'),
      name: name.trim() || 'Projeto sem nome',
      createdAt: nowIso(),
      folders: [],
      folder: '',
      storagePath: '',
      promptFolders: [],
      files: [],
      prompts: [],
      attachments: [],
      apis: [],
      ides: [],
      websites: [],
      board: { columns: BOARD_COLUMNS() },
      sketch: emptySketchBoard(),
      tasks: [],
      notes: [],
      activeNoteId: null,
      trash: [],
    };
    this.data.projects.push(project);
    this.selectProject(project.id);
    this.save();
  }

  selectProject(id: string): void {
    const project = this.data.projects.find((item) => item.id === id);
    if (!project) return;
    this.data.activeProjectId = id;
    this.data.activePromptId = project.prompts[0]?.id ?? '';
    this.data.openTabs = project.prompts.map((prompt) => prompt.id).slice(0, 4);
    this.splitPromptId = null;
    this.view = 'editor';
    this.activeAttachmentId = null;
    this.selectedFolderId = null;
    this.save();
    if (project.folders.length) void this.refreshFolder();
  }

  renameProject(id: string, name: string): void {
    const project = this.data.projects.find((item) => item.id === id);
    if (!project) return;
    project.name = name.trim() || project.name;
    this.save();
  }

  duplicateProject(id: string): void {
    const source = this.data.projects.find((item) => item.id === id);
    if (!source) return;

    const folderMap = new Map<string, string>();
    for (const folder of source.promptFolders) folderMap.set(folder.id, uid('pdir'));

    const noteMap = new Map<string, string>();
    const notes = source.notes.map((note) => {
      const nextId = uid('note');
      noteMap.set(note.id, nextId);
      return { ...note, id: nextId };
    });

    const copy: Project = {
      id: uid('proj'),
      name: `${source.name} (cópia)`,
      createdAt: nowIso(),
      folders: source.folders.map((folder) => ({ path: folder.path, files: [...folder.files] })),
      folder: source.folder,
      storagePath: '',
      promptFolders: source.promptFolders.map((folder) => ({
        ...folder,
        id: folderMap.get(folder.id) ?? uid('pdir'),
        parentId: folder.parentId ? (folderMap.get(folder.parentId) ?? null) : null,
      })),
      files: [...source.files],
      prompts: source.prompts.map((prompt) => ({
        ...prompt,
        id: uid('prompt'),
        folderId: prompt.folderId ? (folderMap.get(prompt.folderId) ?? null) : null,
        diskPath: undefined,
      })),
      attachments: source.attachments.map((attachment) => ({
        ...attachment,
        id: uid('att'),
        file: attachment.data ? '' : attachment.file,
      })),
      apis: source.apis.map((api) => ({ ...api, id: uid('api') })),
      ides: source.ides.map((ide) => ({ ...ide, id: uid('ide') })),
      websites: source.websites.map((site) => ({ ...site, id: uid('site') })),
      board: { columns: source.board.columns.map((column) => ({ ...column })) },
      sketch: cloneSketchBoard(source.sketch),
      tasks: source.tasks.map((task) => ({
        ...task,
        id: uid('task'),
      })),
      notes,
      activeNoteId: source.activeNoteId ? (noteMap.get(source.activeNoteId) ?? null) : null,
      trash: [],
    };

    this.data.projects.push(copy);
    this.selectProject(copy.id);
    this.save();
    this.notify('Projeto duplicado.');
  }

  deleteProject(id: string): void {
    if (this.data.projects.length <= 1) {
      this.notify('É preciso manter ao menos um projeto.', 'error');
      return;
    }
    const removed = this.data.projects.find((project) => project.id === id);
    const storagePath = removed?.storagePath ?? '';
    this.data.projects = this.data.projects.filter((project) => project.id !== id);
    if (this.data.activeProjectId === id) this.selectProject(this.data.projects[0].id);
    this.save();
    if (storagePath) {
      void native.deleteProjectFolder(storagePath).catch((error) => {
        console.error(error);
        this.notify('A pasta do projeto não pôde ser apagada.', 'error');
      });
    }
  }

  /* ---------------- pastas de referência ---------------- */

  #syncProjectFolders(project: Project = this.project): void {
    project.folder = project.folders[0]?.path ?? '';
    project.files = flattenFolderFiles(project.folders);
  }

  /** Adiciona uma pasta do disco às referências do projeto. */
  async addFolder(folder: string): Promise<void> {
    const trimmed = folder.trim();
    if (!trimmed) return;
    const key = folderKey(trimmed);
    if (this.project.folders.some((item) => folderKey(item.path) === key)) {
      this.notify('Esta pasta já está nas referências.');
      return;
    }
    this.project.folders.push({ path: trimmed, files: [] });
    this.#syncProjectFolders();
    await this.refreshFolder(trimmed);
    this.save();
  }

  /** Remove uma pasta de referência do projeto. */
  removeFolder(folder: string): void {
    const key = folderKey(folder);
    const next = this.project.folders.filter((item) => folderKey(item.path) !== key);
    if (next.length === this.project.folders.length) return;
    this.project.folders = next;
    this.#syncProjectFolders();
    this.save();
  }

  /** Atualiza os arquivos de uma pasta específica ou de todas as pastas de referência. */
  async refreshFolder(targetPath?: string): Promise<void> {
    const project = this.project;
    const targets = targetPath
      ? project.folders.filter((item) => folderKey(item.path) === folderKey(targetPath))
      : project.folders;
    if (targets.length === 0) return;

    let failed = 0;
    await Promise.all(
      targets.map(async (item) => {
        try {
          item.files = await native.listFolderFiles(item.path);
        } catch (error) {
          console.error(error);
          failed += 1;
        }
      }),
    );

    this.#syncProjectFolders(project);
    this.save();
    if (failed > 0) {
      this.notify(
        failed === 1
          ? 'Não foi possível ler uma pasta de referência.'
          : `Não foi possível ler ${failed} pastas de referência.`,
        'error',
      );
    }
  }

  /**
   * Cria/atualiza a pasta real do projeto: prompts, notas e histórico.
   *
   * A promessa resolve quando a gravação termina, para quem precisa do
   * `storagePath` logo em seguida (anexos, por exemplo) poder esperar. Se já
   * roda uma gravação, a chamada entra na fila e resolve depois dela.
   */
  syncProjectFiles(): Promise<void> {
    if (this.#syncPromise) {
      this.#syncQueued ??= this.#syncPromise.then(() => {
        this.#syncQueued = null;
        return this.syncProjectFiles();
      });
      return this.#syncQueued;
    }
    const run = this.#runProjectSync();
    this.#syncPromise = run;
    void run.finally(() => {
      if (this.#syncPromise === run) this.#syncPromise = null;
    });
    return run;
  }

  async #runProjectSync(): Promise<void> {
    try {
      const results = await native.syncProjects(
        this.data.projects.map((project) => {
          return {
            id: project.id,
            name: project.name,
            createdAt: project.createdAt,
            storagePath: project.storagePath,
            prompts: project.prompts.map((prompt) => ({
              id: prompt.id,
              name: prompt.name,
              content: prompt.content,
              updatedAt: prompt.updatedAt,
              /* O disco espelha a lateral: o caminho vem da mesma regra da árvore. */
              folder: promptFolderTrail(project, prompt.folderId).map((folder) => folder.name),
            })),
            notes: project.notes.map((note) => ({
              id: note.id,
              text: formatNoteForDisk(note),
              updatedAt: note.updatedAt,
            })),
            meta: {
              folders: project.folders,
              folder: project.folder,
              files: project.files,
              promptFolders: project.promptFolders,
              board: project.board,
              sketch: project.sketch,
              tasks: project.tasks,
              apis: project.apis.map((api) => ({ ...api, apiKey: '' })),
              ides: project.ides,
              websites: project.websites,
              activeNoteId: project.activeNoteId,
              trash: project.trash,
              attachments: project.attachments.map((attachment) => ({
                id: attachment.id,
                name: attachment.name,
                mime: attachment.mime,
                size: attachment.size,
                path: attachment.path,
                file: attachment.file,
                hash: attachment.hash,
                createdAt: attachment.createdAt,
              })),
            },
          };
        }),
      );
      let changed = false;
      for (const result of results) {
        const project = this.data.projects.find((item) => item.id === result.id);
        if (project && project.storagePath !== result.path) {
          project.storagePath = result.path;
          changed = true;
        }
      }
      this.#projectSyncError = false;
      if (changed) this.save();
    } catch (error) {
      console.error('Não foi possível gravar os arquivos do projeto:', error);
      if (!this.#projectSyncError) {
        this.#projectSyncError = true;
        this.notify('Os arquivos do projeto não puderam ser gravados no disco.', 'error');
      }
    }
  }

  async revealProjectStorage(): Promise<void> {
    if (!this.project.storagePath) await this.syncProjectFiles();
    const path = this.project.storagePath;
    if (path) await native.revealPath(path);
  }

  /** Troca @referências pelos caminhos completos no disco, para colar fora do app. */
  resolveMentions(text: string): string {
    const project = this.project;
    const lookup = new Map<string, string>();
    const folders = project.folders;
    if (folders.length === 1) {
      for (const file of folders[0].files) {
        lookup.set(file.toLowerCase(), joinPath(folders[0].path, file));
      }
    } else if (folders.length > 1) {
      const labels = folderLabels(folders);
      folders.forEach((folder, index) => {
        const prefix = labels[index];
        for (const file of folder.files) {
          const full = joinPath(folder.path, file);
          lookup.set(`${prefix}/${file}`.toLowerCase(), full);
          if (!lookup.has(file.toLowerCase())) lookup.set(file.toLowerCase(), full);
        }
      });
    }
    for (const attachment of project.attachments) {
      if (attachment.path) lookup.set(attachment.name.toLowerCase(), attachment.path);
    }
    if (lookup.size === 0) return text;
    return text.replace(/@([\p{L}\w][\p{L}\w./-]*)/gu, (match, raw: string) => {
      const name = raw.replace(/[.,;:!?]+$/, '');
      const path = lookup.get(name.toLowerCase());
      return path ? path + raw.slice(name.length) : match;
    });
  }

  /** Localiza o alvo de uma @referência para prévia rápida sem sair do app. */
  resolveMentionTarget(rawName: string): MentionTarget | null {
    const clean = rawName.replace(/^@/, '').replace(/[.,;:!?]+$/, '').trim();
    if (!clean) return null;
    const key = clean.toLowerCase();
    const project = this.project;

    const prompt = project.prompts.find((item) => item.name.toLowerCase() === key);
    if (prompt) return { kind: 'prompt', prompt };

    const attachment = project.attachments.find((item) => item.name.toLowerCase() === key);
    if (attachment) return { kind: 'attachment', attachment };

    const folders = project.folders;
    if (folders.length === 1) {
      const match = folders[0].files.find((file) => file.toLowerCase() === key);
      if (match) return { kind: 'file', name: match, path: joinPath(folders[0].path, match) };
    } else if (folders.length > 1) {
      const labels = folderLabels(folders);
      for (let index = 0; index < folders.length; index += 1) {
        const folder = folders[index];
        const prefix = labels[index];
        for (const file of folder.files) {
          const prefixed = `${prefix}/${file}`;
          if (prefixed.toLowerCase() === key) {
            return { kind: 'file', name: prefixed, path: joinPath(folder.path, file) };
          }
        }
      }
      for (let index = 0; index < folders.length; index += 1) {
        const folder = folders[index];
        const match = folder.files.find((file) => file.toLowerCase() === key);
        if (match) return { kind: 'file', name: match, path: joinPath(folder.path, match) };
      }
    }

    return null;
  }

  /* ---------------- prompts ---------------- */

  createPrompt(name = '', kind: FileKind = 'md', folderId: string | null = null): void {
    const fileName = ensureFileName(name, kind);
    const prompt: Prompt = {
      id: uid('doc'),
      name: fileName,
      content: starterFor(fileKind(fileName)),
      folderId: this.#folderOrRoot(folderId),
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.project.prompts.unshift(prompt);
    this.openPrompt(prompt.id);
    this.save();
    this.notify(`"${fileName}" criado.`);
  }

  duplicatePrompt(id: string): void {
    const source = this.project.prompts.find((item) => item.id === id);
    if (!source) return;
    const ext = extensionOf(source.name) || 'md';
    const base = stripFileExtension(source.name) || source.name;
    const existing = new Set(this.project.prompts.map((item) => item.name.toLowerCase()));
    let candidate = `${base} (cópia).${ext}`;
    let count = 2;
    while (existing.has(candidate.toLowerCase())) {
      candidate = `${base} (cópia ${count}).${ext}`;
      count += 1;
    }
    const copy: Prompt = {
      id: uid('doc'),
      name: candidate,
      content: source.content,
      folderId: source.folderId ?? null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    const index = this.project.prompts.findIndex((item) => item.id === id);
    this.project.prompts.splice(index + 1, 0, copy);
    this.openPrompt(copy.id);
    this.save();
    this.notify(`"${candidate}" duplicado.`);
  }

  addCustomAction(label: string, instruction: string): void {
    const cleanLabel = label.trim();
    const cleanInstruction = instruction.trim();
    if (!cleanLabel || !cleanInstruction) return;
    this.data.ai.customActions.push({
      id: uid('act'),
      label: cleanLabel,
      instruction: cleanInstruction,
    });
    this.save();
  }

  removeCustomAction(id: string): void {
    this.data.ai.customActions = this.data.ai.customActions.filter((item) => item.id !== id);
    this.save();
  }

  #recordClosedTabs(ids: string[]): void {
    if (ids.length === 0) return;
    const next = this.closedTabs.filter((item) => !ids.includes(item));
    next.push(...ids);
    this.closedTabs = next.slice(-30);
  }

  openPrompt(id: string): void {
    const prompt = this.project.prompts.find((item) => item.id === id);
    if (!prompt) return;
    if (!this.data.openTabs.includes(id)) this.data.openTabs.push(id);
    this.closedTabs = this.closedTabs.filter((item) => item !== id);
    this.data.activePromptId = id;
    this.view = 'editor';
    this.activeAttachmentId = null;
    this.selectedFolderId = null;
    this.save();
  }

  togglePinTab(id: string): void {
    if (!this.data.openTabs.includes(id)) return;
    const pinned = this.isTabPinned(id);
    if (pinned) {
      this.data.pinnedTabs = this.data.pinnedTabs.filter((tabId) => tabId !== id);
    } else {
      this.data.pinnedTabs = [...this.data.pinnedTabs, id];
    }
    /* Mantém as abas fixadas agrupadas no início da barra. */
    const pinnedSet = new Set(this.data.pinnedTabs);
    const visible = this.tabs.map((tab) => tab.id);
    const pinnedVisible = visible.filter((tabId) => pinnedSet.has(tabId));
    const regularVisible = visible.filter((tabId) => !pinnedSet.has(tabId));
    this.data.openTabs = [...pinnedVisible, ...regularVisible];
    this.save();
  }

  reopenClosedTab(): void {
    const existing = new Set(this.project.prompts.map((item) => item.id));
    const open = new Set(this.data.openTabs);
    while (this.closedTabs.length > 0) {
      const id = this.closedTabs.pop()!;
      if (existing.has(id) && !open.has(id)) {
        this.openPrompt(id);
        return;
      }
    }
    this.notify('Nenhuma aba fechada para reabrir.');
  }

  cycleTab(delta: 1 | -1): void {
    const visible = this.tabs;
    if (visible.length <= 1) return;
    const current = visible.findIndex((tab) => tab.id === this.data.activePromptId);
    const start = current === -1 ? 0 : current;
    const next = visible[(start + delta + visible.length) % visible.length];
    if (next) this.openPrompt(next.id);
  }

  closeTab(id: string, force = false): void {
    if (!force && this.isTabPinned(id)) return;
    const index = this.data.openTabs.indexOf(id);
    if (index === -1) return;
    this.#recordClosedTabs([id]);
    this.data.openTabs = this.data.openTabs.filter((tabId) => tabId !== id);
    this.data.pinnedTabs = this.data.pinnedTabs.filter((tabId) => tabId !== id);
    if (this.data.activePromptId === id) {
      const next = this.data.openTabs[Math.min(index, this.data.openTabs.length - 1)];
      // Sem abas abertas o editor fica livre: a tela de atalhos assume.
      this.data.activePromptId = next ?? '';
      this.view = 'editor';
    }
    this.save();
  }

  closeOtherTabs(id: string): void {
    const visible = this.tabs.map((tab) => tab.id);
    if (!visible.includes(id)) return;
    const kept = visible.filter((tabId) => tabId === id || this.isTabPinned(tabId));
    const closed = visible.filter((tabId) => !kept.includes(tabId));
    if (closed.length === 0) return;
    this.#recordClosedTabs(closed);
    this.data.openTabs = kept;
    if (!kept.includes(this.data.activePromptId)) {
      this.data.activePromptId = id;
      this.view = 'editor';
    }
    this.save();
  }

  closeAllTabs(): void {
    const visible = this.tabs.map((tab) => tab.id);
    if (visible.length === 0) return;
    const kept = visible.filter((tabId) => this.isTabPinned(tabId));
    const closed = visible.filter((tabId) => !kept.includes(tabId));
    if (closed.length === 0) return;
    this.#recordClosedTabs(closed);
    this.data.openTabs = kept;
    if (!kept.includes(this.data.activePromptId)) {
      this.data.activePromptId = kept[0] ?? '';
      this.view = 'editor';
    }
    this.save();
  }

  closeTabsToRight(id: string): void {
    const visible = this.tabs.map((tab) => tab.id);
    const index = visible.indexOf(id);
    if (index === -1 || index === visible.length - 1) return;
    const kept = visible.filter((tabId, i) => i <= index || this.isTabPinned(tabId));
    const closed = visible.filter((tabId) => !kept.includes(tabId));
    if (closed.length === 0) return;
    this.#recordClosedTabs(closed);
    this.data.openTabs = kept;
    if (!kept.includes(this.data.activePromptId)) {
      this.data.activePromptId = kept[kept.length - 1] ?? '';
      this.view = 'editor';
    }
    this.save();
  }

  closeTabsToLeft(id: string): void {
    const visible = this.tabs.map((tab) => tab.id);
    const index = visible.indexOf(id);
    if (index <= 0) return;
    const kept = visible.filter((tabId, i) => i >= index || this.isTabPinned(tabId));
    const closed = visible.filter((tabId) => !kept.includes(tabId));
    if (closed.length === 0) return;
    this.#recordClosedTabs(closed);
    this.data.openTabs = kept;
    if (!kept.includes(this.data.activePromptId)) {
      this.data.activePromptId = kept[0] ?? '';
      this.view = 'editor';
    }
    this.save();
  }

  reorderTab(fromId: string, toId: string, after = false): void {
    if (fromId === toId) return;
    const visible = this.tabs.map((tab) => tab.id);
    const fromIndex = visible.indexOf(fromId);
    const targetIndex = visible.indexOf(toId);
    if (fromIndex === -1 || targetIndex === -1) return;
    const next = [...visible];
    const [moved] = next.splice(fromIndex, 1);
    const adjustedTarget = next.indexOf(toId);
    if (adjustedTarget === -1) return;
    next.splice(after ? adjustedTarget + 1 : adjustedTarget, 0, moved);
    if (next.every((tabId, index) => tabId === visible[index])) return;
    this.data.openTabs = next;
    this.save();
  }

  renamePrompt(id: string, name: string): void {
    const prompt = this.project.prompts.find((item) => item.id === id);
    if (!prompt) return;
    const base = name.trim();
    if (!base) return;
    const extension = extensionOf(prompt.name) || 'md';
    const next = hasSupportedExtension(base)
      ? base
      : `${stripFileExtension(base)}.${extension}`;
    prompt.name = ensureFileName(next, fileKind(next));
    prompt.updatedAt = nowIso();
    this.save();
  }

  deletePrompt(id: string): void {
    const target = this.project.prompts.find((prompt) => prompt.id === id);
    if (!target) return;
    const folderTrail = this.promptFolderPath(target.folderId);
    this.project.prompts = this.project.prompts.filter((prompt) => prompt.id !== id);
    this.project.trash = [
      { prompt: { ...target }, deletedAt: nowIso(), folderTrail },
      ...this.project.trash.filter((entry) => entry.prompt.id !== id),
    ].slice(0, 50);
    this.data.openTabs = this.data.openTabs.filter((tabId) => tabId !== id);
    this.data.pinnedTabs = this.data.pinnedTabs.filter((tabId) => tabId !== id);
    this.closedTabs = this.closedTabs.filter((tabId) => tabId !== id);
    if (this.data.activePromptId === id) {
      this.data.activePromptId = this.data.openTabs[0] ?? '';
    }
    if (this.splitPromptId === id) {
      this.splitPromptId = null;
    }
    this.save();
    this.notify(`"${target.name}" movido para a lixeira.`);
  }

  restoreTrashedPrompt(id: string): void {
    const entry = this.project.trash.find((item) => item.prompt.id === id);
    if (!entry) return;
    this.project.trash = this.project.trash.filter((item) => item.prompt.id !== id);
    const folderId = this.#folderOrRoot(entry.prompt.folderId);
    const restored: Prompt = {
      ...entry.prompt,
      folderId,
      updatedAt: nowIso(),
    };
    this.project.prompts.push(restored);
    this.openPrompt(restored.id);
    this.save();
    this.notify(`"${restored.name}" restaurado.`);
  }

  undoLastDelete(): void {
    const latest = this.project.trash[0];
    if (!latest) return;
    this.restoreTrashedPrompt(latest.prompt.id);
  }

  purgeTrashedPrompt(id: string): void {
    const entry = this.project.trash.find((item) => item.prompt.id === id);
    if (!entry) return;
    this.project.trash = this.project.trash.filter((item) => item.prompt.id !== id);
    this.save();
    this.notify(`"${entry.prompt.name}" removido definitivamente.`);
  }

  emptyTrash(): void {
    if (this.project.trash.length === 0) return;
    this.project.trash = [];
    this.save();
    this.notify('Lixeira esvaziada.');
  }

  setContent(content: string): void {
    const prompt = this.prompt;
    if (!prompt || prompt.content === content) return;
    prompt.content = content;
    prompt.updatedAt = nowIso();
    this.save();
  }

  setPromptContent(id: string, content: string): void {
    const prompt = this.project.prompts.find((item) => item.id === id);
    if (!prompt || prompt.content === content) return;
    prompt.content = content;
    prompt.updatedAt = nowIso();
    this.save();
  }

  openSplit(id?: string): void {
    const prompts = this.project.prompts;
    if (!prompts.length) return;
    const picked =
      (id && prompts.find((item) => item.id === id)?.id) ||
      this.data.openTabs.find(
        (tabId) => tabId !== this.data.activePromptId && prompts.some((item) => item.id === tabId),
      ) ||
      prompts.find((item) => item.id !== this.data.activePromptId)?.id ||
      this.data.activePromptId ||
      prompts[0].id;
    this.splitPromptId = picked;
    this.view = 'editor';
  }

  closeSplit(): void {
    this.splitPromptId = null;
  }

  toggleSplit(): void {
    if (this.splitPromptId) this.closeSplit();
    else this.openSplit();
  }

  /* ---------------- histórico de versões (snapshots) ---------------- */

  savePromptSnapshot(promptId?: string, label = ''): boolean {
    const id = promptId ?? this.data.activePromptId;
    const prompt = this.project.prompts.find((item) => item.id === id);
    if (!prompt) return false;
    const list = prompt.snapshots ?? [];
    if (list[0] && list[0].content === prompt.content) {
      this.notify('Esta versão já está salva no histórico.');
      return false;
    }
    const cleanLabel = label.trim();
    prompt.snapshots = [
      {
        id: uid('snap'),
        label: cleanLabel || `Versão ${list.length + 1}`,
        content: prompt.content,
        savedAt: nowIso(),
      },
      ...list,
    ].slice(0, 30);
    this.save();
    this.notify('Versão salva no histórico.');
    return true;
  }

  restorePromptSnapshot(promptId: string, snapshotId: string): string | null {
    const prompt = this.project.prompts.find((item) => item.id === promptId);
    if (!prompt) return null;
    const list = prompt.snapshots ?? [];
    const target = list.find((snap) => snap.id === snapshotId);
    if (!target) return null;
    if (prompt.content !== target.content && (!list[0] || list[0].content !== prompt.content)) {
      prompt.snapshots = [
        {
          id: uid('snap'),
          label: 'Antes de restaurar',
          content: prompt.content,
          savedAt: nowIso(),
        },
        ...list,
      ].slice(0, 30);
    }
    prompt.content = target.content;
    prompt.updatedAt = nowIso();
    this.save();
    this.notify(`Versão "${target.label}" restaurada.`);
    return target.content;
  }

  deletePromptSnapshot(promptId: string, snapshotId: string): void {
    const prompt = this.project.prompts.find((item) => item.id === promptId);
    if (!prompt || !prompt.snapshots) return;
    prompt.snapshots = prompt.snapshots.filter((snap) => snap.id !== snapshotId);
    this.save();
  }

  /* ---------------- modelos (templates) ---------------- */

  saveAsTemplate(promptId: string, customName?: string): void {
    const prompt = this.project.prompts.find((item) => item.id === promptId);
    if (!prompt) return;
    const name = (customName?.trim() || prompt.name).trim();
    if (!name) return;
    this.data.templates = [
      {
        id: uid('tpl'),
        name,
        content: prompt.content,
        createdAt: nowIso(),
      },
      ...this.data.templates,
    ].slice(0, 50);
    this.save();
    this.notify(`Modelo "${name}" salvo.`);
  }

  createPromptFromTemplate(templateId: string, folderId: string | null = null, customName?: string): void {
    const template = this.data.templates.find((item) => item.id === templateId);
    if (!template) return;
    const rawName = customName?.trim() || template.name;
    const kind = fileKind(rawName);
    const prompt: Prompt = {
      id: uid('doc'),
      name: ensureFileName(rawName, kind),
      content: template.content,
      folderId: this.#folderOrRoot(folderId),
      snapshots: [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.project.prompts.push(prompt);
    this.openPrompt(prompt.id);
    this.save();
    this.notify(`Criado a partir do modelo "${template.name}".`);
  }

  deleteTemplate(id: string): void {
    const target = this.data.templates.find((item) => item.id === id);
    if (!target) return;
    this.data.templates = this.data.templates.filter((item) => item.id !== id);
    this.save();
    this.notify(`Modelo "${target.name}" removido.`);
  }

  /* ---------------- anexos ---------------- */

  /**
   * Pasta do projeto no disco, criando-a se preciso. É onde ficam os arquivos
   * de anexo, então quem grava ou lê espera por ela.
   */
  async #projectStorage(project: Project): Promise<string> {
    if (!project.storagePath) await this.syncProjectFiles();
    return project.storagePath;
  }

  /**
   * Tira os bytes do anexo de dentro do workspace gravado: escreve em
   * `anexos/` do projeto e deixa caminho + metadados. Na memória o conteúdo
   * continua durante a sessão (prévia e miniatura funcionam na hora); o que
   * vai para o `workspace.json` vai sem os bytes.
   */
  async #storeAttachment(attachment: Attachment, project: Project = this.project): Promise<void> {
    if (!attachment.data || !attachment.binary) return;
    const dir = await this.#projectStorage(project);
    if (!dir) return;
    try {
      attachment.hash = attachment.hash || (await sha256Hex(attachment.data));
      attachment.file = await native.writeAttachmentFile(
        dir,
        attachment.id,
        attachment.name,
        attachment.data,
      );
    } catch (error) {
      console.error('Não foi possível guardar o anexo no disco:', error);
      this.notify(`"${attachment.name}" ficou só na memória: o arquivo não pôde ser gravado.`, 'error');
    }
  }

  /**
   * Bytes do anexo: os que estão no workspace ou, quando o conteúdo já foi
   * para o disco, os lidos do arquivo do projeto.
   */
  async attachmentData(attachment: Attachment): Promise<string> {
    if (attachment.data) return attachment.data;
    if (!attachment.file || !this.project.storagePath) return '';
    return native.readFileBase64(joinPath(this.project.storagePath, attachment.file));
  }

  async addAttachments(files: File[]): Promise<void> {
    for (const file of files) {
      if (file.size > 50 * 1024 * 1024) {
        this.notify(`"${file.name}" passa de 50 MB e ficou de fora.`, 'error');
        continue;
      }
      try {
        const binary = !isTextLike(file);
        const attachment: Attachment = {
          id: uid('att'),
          name: file.name,
          mime:
            file.type ||
            mimeFromName(file.name) ||
            (binary ? 'application/octet-stream' : 'text/plain'),
          size: file.size,
          binary,
          data: binary ? await readAsBase64(file) : await file.text(),
          createdAt: nowIso(),
        };
        this.project.attachments.unshift(attachment);
        await this.#storeAttachment(attachment);
        this.notify(`"${file.name}" anexado.`);
      } catch (error) {
        console.error(error);
        this.notify(`Não foi possível ler "${file.name}".`, 'error');
      }
    }
    this.save();
  }

  /** Anexa arquivos escolhidos no disco, guardando o caminho original. Devolve os nomes anexados. */
  async addAttachmentsFromDisk(): Promise<string[]> {
    const added: string[] = [];
    const files = await native.pickFilesFromDisk();
    for (const file of files) {
      if (file.size > 50 * 1024 * 1024) {
        this.notify(`"${file.name}" passa de 50 MB e ficou de fora.`, 'error');
        continue;
      }
      const attachment: Attachment = {
        id: uid('att'),
        name: file.name,
        mime: file.binary
          ? mimeFromName(file.name) || 'application/octet-stream'
          : 'text/plain',
        size: file.size,
        binary: file.binary,
        data: file.data,
        path: file.path,
        createdAt: nowIso(),
      };
      this.project.attachments.unshift(attachment);
      await this.#storeAttachment(attachment);
      added.push(file.name);
      this.notify(`"${file.name}" anexado.`);
    }
    if (added.length) this.save();
    return added;
  }

  openAttachment(id: string): void {
    this.activeAttachmentId = id;
    this.view = 'attachment';
  }

  deleteAttachment(id: string): void {
    const removed = this.project.attachments.find((item) => item.id === id);
    this.project.attachments = this.project.attachments.filter((item) => item.id !== id);
    if (this.activeAttachmentId === id) {
      this.activeAttachmentId = null;
      this.view = 'editor';
    }
    if (removed?.file && this.project.storagePath) {
      void native
        .deleteAttachmentFile(this.project.storagePath, removed.file)
        .catch((error) => console.error('Não foi possível apagar o arquivo do anexo:', error));
    }
    this.save();
  }

  /* ---------------- biblioteca ---------------- */

  addApi(item: Omit<ApiItem, 'id' | 'createdAt'>): ApiItem {
    const api: ApiItem = { ...item, id: uid('api'), createdAt: nowIso() };
    this.project.apis.push(api);
    this.save();
    return api;
  }

  addIde(item: Omit<IdeItem, 'id' | 'createdAt'>): void {
    this.project.ides.push({ ...item, id: uid('ide'), createdAt: nowIso() });
    this.save();
  }

  addWebsite(item: Omit<SiteItem, 'id' | 'createdAt'>): void {
    this.project.websites.push({ ...item, id: uid('web'), createdAt: nowIso() });
    this.save();
  }

  removeLibraryItem(kind: 'api' | 'ide' | 'website', id: string): void {
    if (kind === 'api') this.project.apis = this.project.apis.filter((item) => item.id !== id);
    if (kind === 'ide') this.project.ides = this.project.ides.filter((item) => item.id !== id);
    if (kind === 'website') this.project.websites = this.project.websites.filter((item) => item.id !== id);
    /* A chave da API sai junto do item. */
    if (kind === 'api') secrets.remove(id);
    this.save();
  }

  /* ---------------- quadro livre ---------------- */

  updateSketch(mutator: (sketch: SketchBoard) => void): void {
    mutator(this.project.sketch);
    this.save();
  }

  /* ---------------- quadro de tarefas ---------------- */

  addTask(input: { title: string; detail: string; color: StickyColor; columnId: string }): void {
    const task: Task = {
      id: uid('task'),
      title: input.title.trim() || 'Tarefa',
      detail: input.detail,
      color: input.color,
      columnId: input.columnId,
      createdAt: nowIso(),
    };
    this.project.tasks.push(task);
    this.save();
  }

  updateTask(id: string, patch: Partial<Omit<Task, 'id'>>): void {
    const task = this.project.tasks.find((item) => item.id === id);
    if (!task) return;
    Object.assign(task, patch);
    this.save();
  }

  moveTask(id: string, columnId: string, targetId: string | null = null, after = false): void {
    const next = moveTaskInList(this.project.tasks, id, columnId, targetId, after);
    if (!next) return;
    this.project.tasks = next;
    this.save();
  }

  shiftTask(id: string, direction: TaskDirection): boolean {
    const next = shiftTaskInBoard(this.project.tasks, this.project.board.columns, id, direction);
    if (!next) return false;
    this.project.tasks = next;
    this.save();
    return true;
  }

  addColumn(name = ''): BoardColumn {
    const { columns, created } = addBoardColumn(this.project.board.columns, name);
    this.project.board.columns = columns;
    this.save();
    return created;
  }

  renameColumn(id: string, name: string): boolean {
    const next = renameBoardColumn(this.project.board.columns, id, name);
    if (!next) return false;
    this.project.board.columns = next;
    this.save();
    return true;
  }

  deleteColumn(id: string): boolean {
    const result = deleteBoardColumn(this.project.board.columns, this.project.tasks, id);
    if (!result) return false;
    this.project.board.columns = result.columns;
    this.project.tasks = result.tasks;
    this.save();
    if (result.movedCount > 0) {
      const target = result.columns.find((col) => col.id === result.fallbackColumnId);
      this.notify(
        `${result.movedCount} ${result.movedCount === 1 ? 'tarefa movida' : 'tarefas movidas'} para "${target?.name ?? 'a primeira coluna'}".`,
      );
    }
    return true;
  }

  reorderColumn(fromId: string, toId: string, after = false): void {
    const next = reorderBoardColumns(this.project.board.columns, fromId, toId, after);
    if (!next) return;
    this.project.board.columns = next;
    this.save();
  }

  shiftColumn(id: string, direction: ColumnDirection): boolean {
    const next = shiftBoardColumn(this.project.board.columns, id, direction);
    if (!next) return false;
    this.project.board.columns = next;
    this.save();
    return true;
  }

  deleteTask(id: string): void {
    this.project.tasks = this.project.tasks.filter((task) => task.id !== id);
    this.save();
  }

  /* ---------------- notas ---------------- */

  addNote(): void {
    const note: Note = {
      id: uid('note'),
      title: '',
      text: '',
      paper: 'cream',
      remindAt: '',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.project.notes.unshift(note);
    this.project.activeNoteId = note.id;
    this.save();
  }

  updateNote(id: string, patch: Partial<Omit<Note, 'id' | 'createdAt'>>): void {
    const note = this.project.notes.find((item) => item.id === id);
    if (!note) return;
    Object.assign(note, patch);
    note.updatedAt = nowIso();
    this.save();
  }

  deleteNote(id: string): void {
    this.project.notes = this.project.notes.filter((note) => note.id !== id);
    if (this.project.activeNoteId === id) this.project.activeNoteId = this.project.notes[0]?.id ?? null;
    this.save();
  }

  selectNote(id: string): void {
    this.project.activeNoteId = id;
    this.save();
  }

  /* ---------------- workspace ---------------- */

  /**
   * Backup do workspace em objeto, com os bytes dos anexos que moram no disco
   * trazidos de volta (o workspace em si não os guarda).
   */
  async exportWorkspace(): Promise<Workspace> {
    const copy = JSON.parse(JSON.stringify(this.data)) as Workspace;
    for (const project of copy.projects) {
      if (!project.storagePath) continue;
      for (const attachment of project.attachments) {
        if (attachment.data || !attachment.file) continue;
        try {
          attachment.data = await native.readFileBase64(
            joinPath(project.storagePath, attachment.file),
          );
        } catch (error) {
          console.error(`Anexo "${attachment.name}" não pôde entrar no backup:`, error);
        }
      }
    }
    return copy;
  }

  async exportJson(): Promise<string> {
    return JSON.stringify(await this.exportWorkspace(), null, 2);
  }

  async importJson(text: string): Promise<boolean> {
    try {
      this.data = normalizeWorkspace(JSON.parse(text));
      /* Caminhos do backup podem ser de outra máquina. O sync recria abaixo. */
      for (const project of this.data.projects) project.storagePath = '';
      this.view = 'editor';
      this.activeAttachmentId = null;
      await this.saveNow();
      /* Anexos do backup chegam embutidos: voltam para o disco do projeto. */
      await this.syncProjectFiles();
      for (const project of this.data.projects) {
        for (const attachment of project.attachments) {
          await this.#storeAttachment(attachment, project);
        }
      }
      await this.saveNow();
      this.notify('Backup restaurado.');
      return true;
    } catch (error) {
      console.error(error);
      this.notify('Este arquivo não é um backup válido.', 'error');
      return false;
    }
  }

  setTheme(theme: 'light' | 'dark'): void {
    this.data.theme = theme;
    this.save();
  }

  setAccent(accent: Workspace['accent']): void {
    this.data.accent = accent;
    this.save();
  }
}

export const store = new WorkspaceStore();
