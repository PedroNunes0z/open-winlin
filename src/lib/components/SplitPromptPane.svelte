<script lang="ts">
  import { ArrowLeftRight, Eye, Pencil, X } from '@lucide/svelte';
  import { editor } from '$lib/editor.svelte';
  import { fileKind, stripFileExtension } from '$lib/formats';
  import { renderMarkdown } from '$lib/markdown';
  import type { Prompt } from '$lib/types';
  import { store } from '$lib/workspace.svelte';
  import FileKindIcon from './FileKindIcon.svelte';

  let { prompt }: { prompt: Prompt } = $props();

  let previewMode = $state(false);
  const kind = $derived(fileKind(prompt.name));
  const renderedHtml = $derived(
    previewMode && kind === 'md' ? renderMarkdown(prompt.content, store.project.files) : '',
  );

  function onInput(event: Event) {
    const value = (event.currentTarget as HTMLTextAreaElement).value;
    store.setPromptContent(prompt.id, value);
    if (prompt.id === store.data.activePromptId) {
      editor.setValueQuiet(value);
    }
  }

  function swapWithMain() {
    const currentMain = store.data.activePromptId;
    const currentSplit = prompt.id;
    store.openPrompt(currentSplit);
    if (currentMain && currentMain !== currentSplit) {
      store.openSplit(currentMain);
    }
  }
</script>

<section class="split-pane" aria-label="Segundo arquivo lado a lado">
  <header class="split-head">
    <span class="split-icon">
      <FileKindIcon {kind} size={14} />
    </span>
    <select
      class="split-select"
      aria-label="Selecionar arquivo para visualizar ao lado"
      value={prompt.id}
      onchange={(event) => store.openSplit((event.currentTarget as HTMLSelectElement).value)}
    >
      {#each store.project.prompts as item (item.id)}
        <option value={item.id}>{stripFileExtension(item.name) || item.name}</option>
      {/each}
    </select>

    <div class="split-actions">
      <button
        type="button"
        class="split-btn"
        title="Trocar com o arquivo principal"
        aria-label="Trocar com o arquivo principal"
        onclick={swapWithMain}
      >
        <ArrowLeftRight size={13} strokeWidth={1.8} />
      </button>
      {#if kind === 'md'}
        <button
          type="button"
          class="split-btn"
          class:active={previewMode}
          aria-pressed={previewMode}
          title={previewMode ? 'Voltar para edição' : 'Ver prévia formatada'}
          aria-label={previewMode ? 'Voltar para edição' : 'Ver prévia formatada'}
          onclick={() => (previewMode = !previewMode)}
        >
          {#if previewMode}
            <Pencil size={13} strokeWidth={1.8} />
          {:else}
            <Eye size={13} strokeWidth={1.8} />
          {/if}
        </button>
      {/if}
      <button
        type="button"
        class="split-btn"
        title="Fechar divisão de tela"
        aria-label="Fechar divisão de tela"
        onclick={() => store.closeSplit()}
      >
        <X size={13} strokeWidth={1.9} />
      </button>
    </div>
  </header>

  <div class="split-body">
    {#if previewMode && kind === 'md'}
      <article class="split-preview markdown-body">
        {@html renderedHtml}
      </article>
    {:else}
      <textarea
        class="split-editor"
        spellcheck={kind === 'md' || kind === 'txt'}
        aria-label={`Conteúdo de ${prompt.name}`}
        value={prompt.content}
        oninput={onInput}
      ></textarea>
    {/if}
  </div>
</section>

<style>
  .split-pane {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    min-height: 0;
    background: var(--surface);
  }

  .split-head {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 8px 0 10px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-2);
    flex: none;
  }

  .split-icon {
    display: grid;
    place-items: center;
    flex: none;
  }

  .split-select {
    flex: 1;
    min-width: 0;
    height: 24px;
    padding: 0 6px;
    border: 1px solid transparent;
    border-radius: 5px;
    background: transparent;
    color: var(--foreground);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .split-select:hover,
  .split-select:focus {
    outline: none;
    background: var(--surface);
    border-color: var(--border);
  }

  .split-actions {
    display: flex;
    align-items: center;
    gap: 2px;
    flex: none;
  }

  .split-btn {
    width: 24px;
    height: 24px;
    border-radius: 5px;
    display: grid;
    place-items: center;
    color: var(--muted-foreground);
    transition:
      background var(--fast),
      color var(--fast);
  }

  .split-btn:hover,
  .split-btn.active {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .split-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
  }

  .split-editor {
    flex: 1;
    width: 100%;
    min-height: 100%;
    max-width: calc(100ch + 40px);
    padding: 18px 20px 40px;
    border: 0;
    outline: none;
    resize: none;
    background: transparent;
    color: var(--foreground);
    font-family: var(--font-mono);
    font-size: 13px;
    line-height: 1.72;
    white-space: break-spaces;
    overflow-wrap: break-word;
  }

  .split-preview {
    padding: 18px 22px 40px;
    max-width: 78ch;
  }
</style>
