import type { Project, Prompt, PromptFolder } from './types';

/** Linha da lateral: uma pasta ou um arquivo, com o nível de recuo. */
export type PromptOutlineRow =
  | { type: 'folder'; folder: PromptFolder; depth: number }
  | { type: 'file'; prompt: Prompt; depth: number };

interface FolderIndex {
  byId: Map<string, PromptFolder>;
  /** Pai efetivo de cada pasta; `null` é a raiz. */
  parentOf: Map<string, string | null>;
  /** Pastas por pai; `null` é a raiz e também abriga as pastas sem pai válido. */
  children: Map<string | null, PromptFolder[]>;
}

/**
 * Pai que a árvore deve usar: `null` para raiz, pai desconhecido e ligações
 * que voltam para a própria pasta. Um ciclo no `parentId` não pode sumir com
 * o ramo, então os envolvidos aparecem na raiz.
 */
function effectiveParent(byId: Map<string, PromptFolder>, folder: PromptFolder): string | null {
  if (!folder.parentId || !byId.has(folder.parentId)) return null;
  const chain = new Set<string>([folder.id]);
  let cursor: string | null = folder.parentId;
  while (cursor) {
    if (chain.has(cursor)) return null;
    chain.add(cursor);
    const next: string | null = byId.get(cursor)?.parentId ?? null;
    cursor = next && byId.has(next) ? next : null;
  }
  return folder.parentId;
}

function folderIndex(project: Project): FolderIndex {
  const byId = new Map(project.promptFolders.map((folder) => [folder.id, folder]));
  const parentOf = new Map<string, string | null>();
  const children = new Map<string | null, PromptFolder[]>();
  for (const folder of project.promptFolders) {
    const parent = effectiveParent(byId, folder);
    parentOf.set(folder.id, parent);
    const list = children.get(parent) ?? [];
    list.push(folder);
    children.set(parent, list);
  }
  for (const list of children.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }
  return { byId, parentOf, children };
}

/** Pastas da raiz até a pasta indicada, na ordem do caminho (`Marketing/Posts`). */
export function promptFolderTrail(project: Project, folderId: string | null): PromptFolder[] {
  const { byId, parentOf } = folderIndex(project);
  const trail: PromptFolder[] = [];
  let current = folderId ? byId.get(folderId) : undefined;
  while (current) {
    trail.unshift(current);
    const parent = parentOf.get(current.id) ?? null;
    current = parent ? byId.get(parent) : undefined;
  }
  return trail;
}

/** A pasta e todas as pastas dentro dela. */
export function promptFolderDescendants(project: Project, folderId: string): Set<string> {
  const { children } = folderIndex(project);
  const out = new Set<string>();
  const walk = (id: string) => {
    if (out.has(id)) return;
    out.add(id);
    for (const child of children.get(id) ?? []) walk(child.id);
  };
  walk(folderId);
  return out;
}

/** Pastas e arquivos na ordem de leitura da lateral: pasta, seu conteúdo, depois irmãos. */
export function promptOutline(project: Project): PromptOutlineRow[] {
  const { byId, children } = folderIndex(project);
  const files = new Map<string | null, Prompt[]>();
  for (const prompt of project.prompts) {
    const key = prompt.folderId && byId.has(prompt.folderId) ? prompt.folderId : null;
    const list = files.get(key) ?? [];
    list.push(prompt);
    files.set(key, list);
  }
  for (const list of files.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  const out: PromptOutlineRow[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const folder of children.get(parentId) ?? []) {
      out.push({ type: 'folder', folder, depth });
      walk(folder.id, depth + 1);
    }
    for (const prompt of files.get(parentId) ?? []) {
      out.push({ type: 'file', prompt, depth });
    }
  };
  walk(null, 0);
  return out;
}
