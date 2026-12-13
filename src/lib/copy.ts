import { fileKind } from './formats';
import { modals } from './modals.svelte';
import { extractTemplateVariables } from './utils';
import { store } from './workspace.svelte';

/**
 * Copia o texto do arquivo atual para a área de transferência.
 * Quando encontra variáveis `{{variavel}}`, abre um formulário rápido para
 * preencher os valores antes de copiar.
 */
export async function copyActivePrompt(onCopied?: () => void): Promise<void> {
  const prompt = store.prompt;
  if (!prompt) return;
  const kind = fileKind(prompt.name);
  const textTools = kind === 'md' || kind === 'txt';
  const resolved = textTools ? store.resolveMentions(prompt.content) : prompt.content;
  const vars = textTools ? extractTemplateVariables(resolved) : [];

  const writeClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (onCopied) onCopied();
      else store.notify('Conteúdo copiado.');
    } catch {
      store.notify('Não foi possível copiar.', 'error');
    }
  };

  if (vars.length > 0) {
    modals.variables = {
      text: resolved,
      vars,
      onConfirm: (filled) => {
        void writeClipboard(filled);
      },
    };
    return;
  }

  await writeClipboard(resolved);
}
