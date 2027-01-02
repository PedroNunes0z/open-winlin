import { legacyNoteTitle } from './notes';
import { BOARD_COLUMNS, createSeedWorkspace } from './seed';
import { normalizeSketch } from './sketch';
import type { Workspace } from './types';
import { nowIso, uid } from './utils';

const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

/** Rótulo curto e único para cada pasta de referência (usa o pai quando há nomes iguais). */
export function folderLabels(folders: { path: string }[]): string[] {
  const parts = folders.map((item) => item.path.split(/[\\/]/).filter(Boolean));
  const bases = parts.map((segments, index) => segments[segments.length - 1] || folders[index].path);
  const counts = new Map<string, number>();
  for (const base of bases) {
    const key = base.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const used = new Map<string, number>();
  return bases.map((base, index) => {
    let label = base;
    if ((counts.get(base.toLowerCase()) ?? 0) > 1) {
      const segments = parts[index];
      if (segments.length >= 2) {
        label = `${segments[segments.length - 2]}/${base}`;
      }
    }
    const key = label.toLowerCase();
    const seen = used.get(key) ?? 0;
    used.set(key, seen + 1);
    return seen > 0 ? `${label} (${seen + 1})` : label;
  });
}

/** Lista plana de arquivos para @referências; com várias pastas, prefixa com o nome da pasta. */
export function flattenFolderFiles(folders: { path: string; files: string[] }[]): string[] {
  if (folders.length === 0) return [];
  if (folders.length === 1) return [...folders[0].files];
  const labels = folderLabels(folders);
  const out: string[] = [];
  folders.forEach((folder, index) => {
    const prefix = labels[index];
    for (const file of folder.files) out.push(`${prefix}/${file}`);
  });
  return out;
}

/** Normaliza o caminho para detectar pastas duplicadas (ignora barra final e caixa no Windows). */
export function folderKey(path: string): string {
  const trimmed = path.trim().replace(/[\\/]+$/, '');
  return trimmed.includes('\\') ? trimmed.toLowerCase() : trimmed;
}

/** Aceita o workspace novo (v2) e também os backups antigos (v1) do app em navegador. */
export function normalizeWorkspace(raw: unknown): Workspace {
  if (!raw || typeof raw !== 'object') return createSeedWorkspace();
  const input = raw as Record<string, any>;
  if (!Array.isArray(input.projects) || input.projects.length === 0) return createSeedWorkspace();

  const seed = createSeedWorkspace();
  const workspace: Workspace = {
    version: 2,
    theme: input.theme === 'dark' ? 'dark' : 'light',
    accent: ['verde', 'azul', 'roxo', 'turquesa', 'ambar', 'rosa'].includes(input.accent)
      ? input.accent
      : 'verde',
    wordSuggestions: typeof input.wordSuggestions === 'boolean' ? input.wordSuggestions : true,
    ai: {
      enabled: Boolean(input.ai?.enabled),
      when: ['pause', 'typing', 'manual'].includes(input.ai?.when) ? input.ai.when : 'pause',
      size: ['auto', 'short', 'medium', 'long'].includes(input.ai?.size) ? input.ai.size : 'auto',
      model: asString(input.ai?.model, seed.ai.model) || seed.ai.model,
      customActions: Array.isArray(input.ai?.customActions)
        ? input.ai.customActions
            .map((action: any) => ({
              id: asString(action?.id) || uid('act'),
              label: asString(action?.label).trim(),
              instruction: asString(action?.instruction).trim(),
            }))
            .filter((action: { label: string; instruction: string }) => action.label && action.instruction)
        : [],
    },
    activeProjectId: asString(input.activeProjectId),
    activePromptId: asString(input.activePromptId),
    openTabs: Array.isArray(input.openTabs) ? input.openTabs.filter((id: unknown) => typeof id === 'string') : [],
    pinnedTabs: Array.isArray(input.pinnedTabs)
      ? input.pinnedTabs.filter((id: unknown) => typeof id === 'string')
      : [],
    projects: [],
    templates: (Array.isArray(input.templates) ? input.templates : [])
      .filter((item: any) => item && typeof item === 'object' && asString(item.name).trim())
      .map((item: any) => ({
        id: asString(item.id) || uid('tpl'),
        name: asString(item.name).trim(),
        content: asString(item.content),
        createdAt: asString(item.createdAt, nowIso()),
      })),
    backup: {
      lastAt: asString(input.drive?.lastBackupAt) || asString(input.backup?.lastAt),
      fileName: asString(input.drive?.fileName) || asString(input.backup?.fileName),
    },
  };

  for (const project of input.projects) {
    const rawPrompts = Array.isArray(project.prompts) ? project.prompts : [];

    /* Pastas da lateral. Backups antigos só tinham `prompt.group`; esses
       grupos viram pastas (inclusive `A/B` como subpasta) mais abaixo. */
    const promptFolders: { id: string; name: string; parentId: string | null }[] = [];
    const folderIds = new Set<string>();
    const folderKeyByName = new Map<string, string>();
    const folderKeyOf = (parentId: string | null, name: string) =>
      `${parentId ?? ''}\u0000${name.trim().toLowerCase()}`;
    const addFolder = (parentId: string | null, name: string): string => {
      const clean = name.trim();
      if (!clean) return parentId ?? '';
      const key = folderKeyOf(parentId, clean);
      const existing = folderKeyByName.get(key);
      if (existing) return existing;
      const id = uid('folder');
      promptFolders.push({ id, name: clean, parentId });
      folderIds.add(id);
      folderKeyByName.set(key, id);
      return id;
    };

    if (Array.isArray(project.promptFolders)) {
      const entries = project.promptFolders
        .map((entry: any) => ({
          id: asString(entry?.id) || uid('folder'),
          name: asString(entry?.name).trim(),
          parentId: asString(entry?.parentId) || null,
        }))
        .filter((entry: { name: string }) => Boolean(entry.name));
      const knownIds = new Set(entries.map((entry: { id: string }) => entry.id));
      for (const entry of entries) {
        if (folderIds.has(entry.id)) continue;
        promptFolders.push({
          ...entry,
          parentId: entry.parentId && knownIds.has(entry.parentId) ? entry.parentId : null,
        });
        folderIds.add(entry.id);
      }
    }

    const prompts = rawPrompts.map((prompt: any) => {
      let folderId = asString(prompt.folderId) || null;
      if (folderId && !folderIds.has(folderId)) folderId = null;
      const legacyGroup = asString(prompt.group).trim();
      if (!folderId && legacyGroup) {
        let parentId: string | null = null;
        for (const part of legacyGroup.split(/[\\/]+/)) {
          if (!part.trim()) continue;
          parentId = addFolder(parentId, part);
        }
        folderId = parentId;
      }
      return {
        id: asString(prompt.id) || uid('doc'),
        name: asString(prompt.name, 'Sem título.md'),
        content: asString(prompt.content),
        folderId,
        snapshots: (Array.isArray(prompt.snapshots) ? prompt.snapshots : [])
          .filter((snap: any) => snap && typeof snap === 'object')
          .map((snap: any) => ({
            id: asString(snap.id) || uid('snap'),
            label: asString(snap.label),
            content: asString(snap.content),
            savedAt: asString(snap.savedAt, nowIso()),
          }))
          .slice(0, 30),
        createdAt: asString(prompt.createdAt, nowIso()),
        updatedAt: asString(prompt.updatedAt, nowIso()),
      };
    });

    const columns =
      Array.isArray(project.board?.columns) && project.board.columns.length > 0
        ? project.board.columns.map((column: any) => ({
            id: asString(column.id) || uid('col'),
            name: asString(column.name, 'Coluna'),
          }))
        : BOARD_COLUMNS();

    const notes = (Array.isArray(project.notes) ? project.notes : []).map((note: any) => {
      const text = asString(note.text);
      return {
        id: asString(note.id) || uid('note'),
        title: typeof note.title === 'string' ? note.title : legacyNoteTitle(text),
        text,
        paper: ['cream', 'rose', 'mint', 'sky', 'lilac', 'sand'].includes(note.paper) ? note.paper : 'cream',
        remindAt: asString(note.remindAt),
        createdAt: asString(note.createdAt, nowIso()),
        updatedAt: asString(note.updatedAt, nowIso()),
      };
    });

    const tasks = (Array.isArray(project.tasks) ? project.tasks : []).map((task: any) => ({
      id: asString(task.id) || uid('task'),
      title: asString(task.title, 'Tarefa'),
      detail: asString(task.detail),
      color: ['yellow', 'pink', 'mint', 'sky', 'lilac', 'peach'].includes(task.color)
        ? task.color
        : 'yellow',
      columnId: asString(task.columnId) || columns[0].id,
      createdAt: asString(task.createdAt, nowIso()),
    }));

    const legacyFolder = asString(project.folder).trim();
    const legacyFiles = Array.isArray(project.files)
      ? project.files.filter((file: unknown) => typeof file === 'string')
      : [];
    const seenFolders = new Set<string>();
    const folders: { path: string; files: string[] }[] = [];
    if (Array.isArray(project.folders)) {
      for (const entry of project.folders) {
        const path = asString(entry?.path).trim();
        if (!path) continue;
        const key = folderKey(path);
        if (seenFolders.has(key)) continue;
        seenFolders.add(key);
        const files = Array.isArray(entry?.files)
          ? entry.files.filter((file: unknown) => typeof file === 'string')
          : [];
        folders.push({ path, files });
      }
    } else if (legacyFolder) {
      folders.push({ path: legacyFolder, files: legacyFiles });
    }

    workspace.projects.push({
      id: asString(project.id) || uid('proj'),
      name: asString(project.name, 'Projeto sem nome'),
      createdAt: asString(project.createdAt, nowIso()),
      folders,
      folder: folders[0]?.path ?? '',
      storagePath: asString(project.storagePath),
      promptFolders,
      files: flattenFolderFiles(folders),
      prompts,
      attachments: (Array.isArray(project.attachments) ? project.attachments : []).map(
        (attachment: any) => ({
          id: asString(attachment.id) || uid('att'),
          name: asString(attachment.name, 'anexo'),
          mime: asString(attachment.mime, 'application/octet-stream'),
          size: Number(attachment.size) || 0,
          binary: Boolean(attachment.binary),
          data: asString(attachment.data),
          file: asString(attachment.file) || undefined,
          hash: asString(attachment.hash) || undefined,
          path: asString(attachment.path) || undefined,
          createdAt: asString(attachment.createdAt, nowIso()),
        }),
      ),
      apis: (Array.isArray(project.apis) ? project.apis : []).map((api: any) => ({
        id: asString(api.id) || uid('api'),
        provider: asString(api.provider, 'API'),
        siteUrl: asString(api.siteUrl),
        baseUrl: asString(api.baseUrl),
        apiKey: asString(api.apiKey),
        modelIds: asString(api.modelIds),
        createdAt: asString(api.createdAt, nowIso()),
      })),
      ides: (Array.isArray(project.ides) ? project.ides : []).map((ide: any) => ({
        id: asString(ide.id) || uid('ide'),
        name: asString(ide.name, 'IDE'),
        siteUrl: asString(ide.siteUrl),
        description: asString(ide.description),
        createdAt: asString(ide.createdAt, nowIso()),
      })),
      websites: (Array.isArray(project.websites) ? project.websites : []).map((site: any) => ({
        id: asString(site.id) || uid('web'),
        name: asString(site.name, 'Site'),
        siteUrl: asString(site.siteUrl),
        description: asString(site.description),
        createdAt: asString(site.createdAt, nowIso()),
      })),
      board: { columns },
      sketch: normalizeSketch(project.sketch),
      tasks,
      notes,
      activeNoteId: asString(project.activeNoteId) || notes[0]?.id || null,
      trash: (Array.isArray(project.trash) ? project.trash : [])
        .filter((entry: any) => entry?.prompt && typeof entry.prompt === 'object')
        .map((entry: any) => ({
          prompt: {
            id: asString(entry.prompt.id) || uid('prompt'),
            name: asString(entry.prompt.name, 'arquivo.md'),
            content: asString(entry.prompt.content),
            folderId:
              typeof entry.prompt.folderId === 'string' && folderIds.has(entry.prompt.folderId)
                ? entry.prompt.folderId
                : null,
            createdAt: asString(entry.prompt.createdAt, nowIso()),
            updatedAt: asString(entry.prompt.updatedAt, nowIso()),
          },
          deletedAt: asString(entry.deletedAt, nowIso()),
          folderTrail: asString(entry.folderTrail),
        })),
    });
  }

  if (!workspace.projects.some((project) => project.id === workspace.activeProjectId)) {
    workspace.activeProjectId = workspace.projects[0].id;
  }
  const activeProject = workspace.projects.find((project) => project.id === workspace.activeProjectId)!;
  workspace.openTabs = workspace.openTabs.filter((id) =>
    workspace.projects.some((project) => project.prompts.some((prompt) => prompt.id === id)),
  );
  const inProject = (id: string) => activeProject.prompts.some((prompt) => prompt.id === id);
  if (!inProject(workspace.activePromptId)) {
    // Sem abas abertas: o workspace fica limpo e mostra os atalhos, em vez de
    // reabrir o primeiro prompt à força.
    workspace.activePromptId = workspace.openTabs.find((id) => inProject(id)) ?? '';
  } else if (!workspace.openTabs.includes(workspace.activePromptId)) {
    workspace.openTabs = [workspace.activePromptId, ...workspace.openTabs];
  }
  return workspace;
}
