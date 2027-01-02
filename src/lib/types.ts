export interface PromptSnapshot {
  id: string;
  label: string;
  content: string;
  savedAt: string;
}

export interface PromptTemplate {
  id: string;
  name: string;
  content: string;
  createdAt: string;
}

export interface Prompt {
  id: string;
  name: string;
  content: string;
  /** Pasta que contém o arquivo; `null` deixa o arquivo na raiz do projeto. */
  folderId: string | null;
  snapshots?: PromptSnapshot[];
  createdAt: string;
  updatedAt: string;
}

/** Pasta da lateral, como no VS Code: contém arquivos e outras pastas. */
export interface PromptFolder {
  id: string;
  name: string;
  /** Pasta pai; `null` cria a pasta na raiz do projeto. */
  parentId: string | null;
}

export interface Attachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  /** Imagem, PDF, áudio e vídeo ficam em base64; texto fica legível. */
  binary: boolean;
  /** Bytes do anexo. Vazio quando o conteúdo já está no arquivo do disco. */
  data: string;
  /** Caminho do arquivo do anexo, relativo à pasta do projeto (`anexos/…`). */
  file?: string;
  /** Hash do conteúdo, para reconhecer o mesmo arquivo de novo. */
  hash?: string;
  /** Caminho original no disco, quando o arquivo veio de lá. */
  path?: string;
  createdAt: string;
}

export interface ApiItem {
  id: string;
  provider: string;
  siteUrl: string;
  baseUrl: string;
  /** Fica vazio: a chave mora em `secrets.json`, fora do workspace. */
  apiKey: string;
  modelIds: string;
  createdAt: string;
}

export interface IdeItem {
  id: string;
  name: string;
  siteUrl: string;
  description: string;
  createdAt: string;
}

export interface SiteItem {
  id: string;
  name: string;
  siteUrl: string;
  description: string;
  createdAt: string;
}

export interface BoardColumn {
  id: string;
  name: string;
}

export type StickyColor = 'yellow' | 'pink' | 'mint' | 'sky' | 'lilac' | 'peach';

export interface Task {
  id: string;
  title: string;
  detail: string;
  color: StickyColor;
  columnId: string;
  createdAt: string;
}

export type PaperColor = 'cream' | 'rose' | 'mint' | 'sky' | 'lilac' | 'sand';

export interface Note {
  id: string;
  title: string;
  text: string;
  paper: PaperColor;
  remindAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReferenceFolder {
  path: string;
  files: string[];
}

export interface TrashedPrompt {
  prompt: Prompt;
  deletedAt: string;
  /** Caminho legível das pastas onde o arquivo estava antes de ir para a lixeira. */
  folderTrail: string;
}

export type SketchBrush = 'pencil' | 'pen' | 'marker' | 'highlighter';

export type SketchTextAlign = 'left' | 'center' | 'right';

export type SketchItemType =
  | 'stroke'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'ellipse'
  | 'triangle'
  | 'diamond'
  | 'image'
  | 'text'
  | 'diagram';

export interface SketchPoint {
  x: number;
  y: number;
}

export interface SketchItem {
  id: string;
  type: SketchItemType;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** Cor de preenchimento das formas; ausente mantém o preenchimento translúcido antigo. */
  fillColor?: string;
  width: number;
  opacity: number;
  fill: boolean;
  brush?: SketchBrush;
  /** Pontos normalizados (0..1) para traços; extremidades para linhas e setas. */
  points?: number[];
  /** Imagem em data URL, quando `type` é `image`. */
  src?: string;
  /** Texto de itens `text` e `diagram`. */
  text?: string;
  fontSize?: number;
  fontWeight?: number;
  align?: SketchTextAlign;
  /** Ponta de seta ligada a um bloco do diagrama. */
  fromId?: string;
  toId?: string;
}

export interface SketchView {
  x: number;
  y: number;
  zoom: number;
  /** Grid de linhas/colunas visível. */
  grid?: boolean;
  /** Alinhamento magnético às bordas dos objetos e ao grid. */
  snap?: boolean;
}

export interface SketchBoard {
  items: SketchItem[];
  view: SketchView;
}

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  /** Pastas do disco que o projeto acompanha para @referências. */
  folders: ReferenceFolder[];
  /** Espelha `folders[0].path` por compatibilidade com backups antigos. */
  folder: string;
  /** Pasta gerenciada pelo app no desktop, com prompts e histórico em arquivos. */
  storagePath: string;
  /** Pastas da lateral que organizam os arquivos do projeto. */
  promptFolders: PromptFolder[];
  /** Arquivos das pastas de referência, em caminhos relativos com barras normais. */
  files: string[];
  prompts: Prompt[];
  attachments: Attachment[];
  apis: ApiItem[];
  ides: IdeItem[];
  websites: SiteItem[];
  board: { columns: BoardColumn[] };
  tasks: Task[];
  /** Quadro livre: tela infinita de rascunhos, formas, textos, diagramas e imagens. */
  sketch: SketchBoard;
  notes: Note[];
  activeNoteId: string | null;
  trash: TrashedPrompt[];
}

export interface CustomSelectionAction {
  id: string;
  label: string;
  instruction: string;
}

export interface AiSettings {
  enabled: boolean;
  when: 'pause' | 'typing' | 'manual';
  size: 'auto' | 'short' | 'medium' | 'long';
  model: string;
  customActions: CustomSelectionAction[];
}

export interface Workspace {
  version: 2;
  theme: 'light' | 'dark';
  accent: 'verde' | 'azul' | 'roxo' | 'turquesa' | 'ambar' | 'rosa';
  wordSuggestions: boolean;
  ai: AiSettings;
  activeProjectId: string;
  activePromptId: string;
  openTabs: string[];
  pinnedTabs: string[];
  projects: Project[];
  templates: PromptTemplate[];
  backup: { lastAt: string; fileName: string };
}

export type WorkspaceView = 'editor' | 'board' | 'sketch' | 'notes' | 'attachment' | 'skills';

/* ---------------- skills ---------------- */

/** Skill instalada em `~/.agents/skills`. */
export interface LocalSkill {
  name: string;
  title: string;
  description: string;
  files: number;
  /** Modificação do SKILL.md em milissegundos desde 1970. */
  updatedAt: number;
  source: string;
}

/** Skill do índice do skills.sh. */
export interface RemoteSkill {
  id: string;
  source: string;
  skillId: string;
  name: string;
  installs: number;
}

export interface NodeStatus {
  installed: boolean;
  version: string;
}

