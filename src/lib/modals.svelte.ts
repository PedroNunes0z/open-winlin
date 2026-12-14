import type { ApiItem, IdeItem, SiteItem, Task } from './types';

export type LibraryKind = 'api' | 'ide' | 'website';

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  action: () => void;
}

interface RenameState {
  kind: 'prompt' | 'project' | 'folder';
  id: string;
  value: string;
}

interface TaskState {
  task?: Task;
  columnId: string;
}

interface AttachmentPreviewState {
  id: string;
}

interface PasswordState {
  title: string;
  description: string;
  confirmLabel: string;
  resolve: (value: string | null) => void;
}

interface VariablesState {
  text: string;
  vars: string[];
  onConfirm: (filled: string) => void;
}

interface MentionPreviewState {
  name: string;
}

interface PromptFolderState {
  /** Pasta onde a nova pasta nasce; `null` cria na raiz do projeto. */
  parentId: string | null;
}

class Modals {
  createProject = $state(false);
  createPrompt = $state(false);
  projectSearch = $state(false);
  rename = $state<RenameState | null>(null);
  confirm = $state<ConfirmState | null>(null);
  password = $state<PasswordState | null>(null);
  library = $state<{ kind: LibraryKind; item?: ApiItem | IdeItem | SiteItem } | null>(null);
  task = $state<TaskState | null>(null);
  attachment = $state<AttachmentPreviewState | null>(null);
  variables = $state<VariablesState | null>(null);
  mentionPreview = $state<MentionPreviewState | null>(null);
  promptFolder = $state<PromptFolderState | null>(null);
  /** Pasta sugerida ao criar um arquivo pelo menu da lateral. */
  createPromptFolderId = $state<string | null>(null);

  /** Pede uma senha e devolve o que foi digitado (ou `null` se cancelar). */
  /** Abre o diálogo de novo arquivo já apontando para uma pasta (ou a raiz). */
  openCreatePrompt(folderId: string | null = null): void {
    this.createPromptFolderId = folderId;
    this.createPrompt = true;
  }

  askPassword(options: { title: string; description: string; confirmLabel: string }): Promise<string | null> {
    return new Promise((resolve) => {
      this.password = { ...options, resolve };
    });
  }

  answerPassword(value: string | null): void {
    const current = this.password;
    this.password = null;
    current?.resolve(value);
  }

  ask(state: ConfirmState): void {
    this.confirm = state;
  }

  askDeletePrompt(name: string, action: () => void): void {
    this.ask({
      title: 'Excluir arquivo?',
      message: `"${name}" será removido deste projeto. Não dá para desfazer.`,
      confirmLabel: 'Excluir arquivo',
      action,
    });
  }

  askDeleteFolder(name: string, action: () => void): void {
    this.ask({
      title: 'Excluir pasta?',
      message: `A pasta "${name}" e as subpastas saem da lateral. Os arquivos dentro dela são mantidos e vão para a pasta de cima.`,
      confirmLabel: 'Excluir pasta',
      action,
    });
  }

  askDeleteAttachment(name: string, action: () => void): void {
    this.ask({
      title: 'Remover anexo?',
      message: `"${name}" deixa de acompanhar este projeto.`,
      confirmLabel: 'Remover anexo',
      action,
    });
  }
}

export const modals = new Modals();
