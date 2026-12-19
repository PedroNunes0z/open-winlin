import { describe, expect, it } from 'vitest';
import { promptFolderDescendants, promptFolderTrail, promptOutline } from '../prompt-tree';
import type { Project, Prompt, PromptFolder } from '../types';

function makePrompt(id: string, name: string, folderId: string | null = null): Prompt {
  return {
    id,
    name,
    folderId,
    content: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeProject(promptFolders: PromptFolder[], prompts: Prompt[]): Project {
  return {
    id: 'p1',
    name: 'Projeto',
    createdAt: '2026-01-01T00:00:00.000Z',
    folder: '',
    storagePath: '',
    folders: [],
    files: [],
    promptFolders,
    prompts,
    attachments: [],
    apis: [],
    ides: [],
    websites: [],
    board: { columns: [] },
    sketch: { items: [], view: { x: 0, y: 0, zoom: 1 } },
    tasks: [],
    notes: [],
    activeNoteId: null,
    trash: [],
  };
}

describe('prompt-tree', () => {
  it('ordena pastas e arquivos por hierarquia e ordem alfabética pt-BR', () => {
    const project = makeProject(
      [
        { id: 'f2', name: 'Zebra', parentId: null },
        { id: 'f1', name: 'Árvore', parentId: null },
        { id: 'f1a', name: 'Sub', parentId: 'f1' },
      ],
      [
        makePrompt('a', 'raiz-b.md', null),
        makePrompt('b', 'raiz-a.md', null),
        makePrompt('c', 'sub.md', 'f1a'),
        makePrompt('d', 'arvore.md', 'f1'),
      ],
    );

    const rows = promptOutline(project);
    expect(
      rows.map((row) =>
        row.type === 'folder'
          ? `D:${row.depth}:${row.folder.name}`
          : `F:${row.depth}:${row.prompt.name}`,
      ),
    ).toEqual([
      'D:0:Árvore',
      'D:1:Sub',
      'F:2:sub.md',
      'F:1:arvore.md',
      'D:0:Zebra',
      'F:0:raiz-a.md',
      'F:0:raiz-b.md',
    ]);
  });

  it('não perde pastas quando existe ciclo em parentId', () => {
    const project = makeProject(
      [
        { id: 'a', name: 'A', parentId: 'b' },
        { id: 'b', name: 'B', parentId: 'a' },
      ],
      [makePrompt('p1', 'x.md', 'a')],
    );

    const rows = promptOutline(project);
    const folderIds = rows.filter((row) => row.type === 'folder').map((row) => row.folder.id);
    expect(folderIds).toEqual(['a', 'b']);
    expect(rows.some((row) => row.type === 'file' && row.prompt.id === 'p1')).toBe(true);
  });

  it('retorna trilha da raiz até a pasta e todos os descendentes', () => {
    const project = makeProject(
      [
        { id: 'root', name: 'Marketing', parentId: null },
        { id: 'mid', name: 'Campanhas', parentId: 'root' },
        { id: 'leaf', name: '2026', parentId: 'mid' },
        { id: 'other', name: 'Outros', parentId: null },
      ],
      [],
    );

    expect(promptFolderTrail(project, 'leaf').map((f) => f.name)).toEqual([
      'Marketing',
      'Campanhas',
      '2026',
    ]);
    expect(promptFolderTrail(project, null)).toEqual([]);
    expect([...promptFolderDescendants(project, 'root')].sort()).toEqual(['leaf', 'mid', 'root']);
  });
});
