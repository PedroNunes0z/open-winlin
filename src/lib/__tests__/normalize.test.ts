import { describe, expect, it } from 'vitest';
import { flattenFolderFiles, folderKey, folderLabels, normalizeWorkspace } from '../normalize';

describe('normalize', () => {
  it('desambigua nomes repetidos de pastas usando a pasta pai', () => {
    const labels = folderLabels([
      { path: 'C:\\repo\\api\\src' },
      { path: 'C:\\repo\\web\\src' },
      { path: 'C:\\repo\\docs' },
    ]);
    expect(labels).toEqual(['api/src', 'web/src', 'docs']);
  });

  it('prefixed flattenFolderFiles apenas quando há múltiplas pastas', () => {
    expect(flattenFolderFiles([{ path: '/a', files: ['index.ts'] }])).toEqual(['index.ts']);
    expect(
      flattenFolderFiles([
        { path: '/repo/api', files: ['a.ts'] },
        { path: '/repo/web', files: ['b.ts'] },
      ]),
    ).toEqual(['api/a.ts', 'web/b.ts']);
  });

  it('normaliza caminhos Windows ignorando barra final e caixa', () => {
    expect(folderKey('C:\\Users\\Dev\\Proj\\')).toBe('c:\\users\\dev\\proj');
    expect(folderKey('/home/dev/Proj/')).toBe('/home/dev/Proj');
  });

  it('retorna seed válido para entrada inválida ou vazia', () => {
    const ws = normalizeWorkspace(null);
    expect(ws.version).toBe(2);
    expect(ws.projects.length).toBeGreaterThan(0);
  });

  it('converte grupos legados (A/B) em pastas aninhadas', () => {
    const ws = normalizeWorkspace({
      theme: 'dark',
      accent: 'azul',
      projects: [
        {
          id: 'p1',
          name: 'Meu Projeto',
          prompts: [
            { id: 'pr1', name: 'post.md', group: 'Marketing/Redes', content: '# Oi' },
          ],
        },
      ],
    });

    expect(ws.theme).toBe('dark');
    expect(ws.accent).toBe('azul');
    const project = ws.projects[0];
    expect(project.promptFolders.map((f) => f.name)).toEqual(['Marketing', 'Redes']);
    const [marketing, redes] = project.promptFolders;
    expect(redes.parentId).toBe(marketing.id);
    expect(project.prompts[0].folderId).toBe(redes.id);
  });

  it('normaliza itens da lixeira e limpa folderId inexistente', () => {
    const ws = normalizeWorkspace({
      projects: [
        {
          id: 'p1',
          name: 'P',
          prompts: [],
          trash: [
            {
              prompt: { id: 'old1', name: 'apagado.md', content: 'oi', folderId: 'inexistente' },
              deletedAt: '2026-02-01T00:00:00.000Z',
              folderTrail: 'Docs',
            },
          ],
        },
      ],
    });
    expect(ws.projects[0].trash).toHaveLength(1);
    expect(ws.projects[0].trash[0].prompt.folderId).toBeNull();
    expect(ws.projects[0].trash[0].folderTrail).toBe('Docs');
  });

  it('normaliza notas antigas sem campo title extraindo da primeira linha', () => {
    const ws = normalizeWorkspace({
      projects: [
        {
          id: 'p1',
          name: 'P',
          prompts: [],
          notes: [
            { id: 'n1', text: '## Pauta da reunião\n\n- Tópico A', paper: 'mint' },
            { id: 'n2', title: '', text: 'Corpo sem título', paper: 'invalid' },
          ],
        },
      ],
    });
    expect(ws.projects[0].notes[0]).toMatchObject({
      id: 'n1',
      title: 'Pauta da reunião',
      paper: 'mint',
    });
    expect(ws.projects[0].notes[1]).toMatchObject({
      id: 'n2',
      title: '',
      paper: 'cream',
    });
  });
});
