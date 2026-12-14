<script lang="ts">
  import IconFileTypeHtml from '@tabler/icons-svelte-runes/icons/file-type-html';
  import IconFileTypePdf from '@tabler/icons-svelte-runes/icons/file-type-pdf';
  import { exportOptionsForKind, exportPromptFile, type ExportFormatId } from '$lib/export';
  import { fileKind, stripFileExtension } from '$lib/formats';
  import { modals } from '$lib/modals.svelte';
  import { store } from '$lib/workspace.svelte';
  import FileKindIcon from './FileKindIcon.svelte';
  import Button from './ui/Button.svelte';
  import Dialog from './ui/Dialog.svelte';

  const prompt = $derived(store.prompt);
  const kind = $derived(prompt ? fileKind(prompt.name) : 'md');
  const options = $derived(exportOptionsForKind(kind));
  const title = $derived(prompt ? stripFileExtension(prompt.name) || prompt.name : '');

  let selected = $state<ExportFormatId>('original');
  let busy = $state(false);

  $effect(() => {
    if (modals.exportPrompt) {
      selected = options[0]?.id ?? 'original';
    }
  });

  async function confirmExport() {
    if (!prompt || busy) return;
    busy = true;
    try {
      const refs = [
        ...store.project.prompts.map((item) => item.name),
        ...store.project.attachments.map((item) => item.name),
        ...store.project.files,
      ];
      await exportPromptFile({
        name: prompt.name,
        kind,
        content: prompt.content,
        format: selected,
        refs,
      });
      modals.exportPrompt = false;
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : 'Não foi possível exportar o arquivo.';
      store.notify(message, 'error');
    } finally {
      busy = false;
    }
  }
</script>

<Dialog
  bind:open={modals.exportPrompt}
  title="Exportar arquivo"
  description={prompt ? `Escolha o formato para exportar “${title}”.` : undefined}
>
  {#snippet children()}
    <div class="export-list" role="radiogroup" aria-label="Formato de exportação">
      {#each options as option (option.id)}
        <button
          type="button"
          class="export-option"
          role="radio"
          aria-checked={selected === option.id}
          data-active={selected === option.id}
          onclick={() => (selected = option.id)}
        >
          <span class="export-icon" data-extra={option.iconKind === 'html' || option.iconKind === 'pdf' ? option.iconKind : undefined}>
            {#if option.iconKind === 'html'}
              <IconFileTypeHtml size={20} stroke={1.75} />
            {:else if option.iconKind === 'pdf'}
              <IconFileTypePdf size={20} stroke={1.75} />
            {:else}
              <FileKindIcon kind={option.iconKind} size={20} />
            {/if}
          </span>
          <span class="export-info">
            <span class="export-head">
              <strong>{option.label}</strong>
              <span class="export-ext">.{option.extension}</span>
            </span>
            <span class="export-desc">{option.description}</span>
          </span>
        </button>
      {/each}
    </div>
  {/snippet}
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (modals.exportPrompt = false)} disabled={busy}>Cancelar</Button>
    <Button variant="primary" onclick={confirmExport} disabled={!prompt || busy}>
      {busy ? 'Exportando…' : 'Exportar'}
    </Button>
  {/snippet}
</Dialog>

<style>
  .export-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .export-option {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface-2);
    text-align: left;
    transition:
      border-color 120ms ease,
      background-color 120ms ease;
  }

  .export-option:hover {
    border-color: var(--border-strong);
    background: var(--muted);
  }

  .export-option[data-active='true'] {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .export-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 7px;
    background: var(--surface);
    border: 1px solid var(--border);
    flex: none;
  }

  .export-icon[data-extra='html'] {
    color: #ea580c;
  }

  .export-icon[data-extra='pdf'] {
    color: #dc2626;
  }

  :global([data-theme='dark']) .export-icon[data-extra='html'] {
    color: #fb923c;
  }

  :global([data-theme='dark']) .export-icon[data-extra='pdf'] {
    color: #f87171;
  }

  .export-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .export-head {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  .export-head strong {
    font-size: 13px;
    font-weight: 500;
    color: var(--foreground);
  }

  .export-ext {
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--muted-foreground);
  }

  .export-desc {
    font-size: 11.5px;
    color: var(--muted-foreground);
    line-height: 1.4;
  }
</style>
