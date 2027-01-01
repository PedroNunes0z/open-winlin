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
  import RadioGroup, { type RadioOption } from './ui/RadioGroup.svelte';

  const prompt = $derived(store.prompt);
  const kind = $derived(prompt ? fileKind(prompt.name) : 'md');
  const options = $derived(exportOptionsForKind(kind));
  const radioOptions = $derived<RadioOption<ExportFormatId>[]>(
    options.map((option) => ({
      value: option.id,
      label: option.label,
      badge: `.${option.extension}`,
      description: option.description,
    })),
  );
  const optionById = $derived(new Map(options.map((option) => [option.id, option])));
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
    <RadioGroup
      class="export-list"
      label="Formato de exportação"
      layout="stack"
      options={radioOptions}
      bind:value={selected}
    >
      {#snippet leading(option)}
        {@const raw = optionById.get(option.value)}
        {#if raw}
          <span
            class="export-icon"
            data-extra={raw.iconKind === 'html' || raw.iconKind === 'pdf' ? raw.iconKind : undefined}
          >
            {#if raw.iconKind === 'html'}
              <IconFileTypeHtml size={20} stroke={1.75} />
            {:else if raw.iconKind === 'pdf'}
              <IconFileTypePdf size={20} stroke={1.75} />
            {:else}
              <FileKindIcon kind={raw.iconKind} size={20} />
            {/if}
          </span>
        {/if}
      {/snippet}
    </RadioGroup>
  {/snippet}
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (modals.exportPrompt = false)} disabled={busy}>Cancelar</Button>
    <Button variant="primary" onclick={confirmExport} disabled={!prompt || busy}>
      {busy ? 'Exportando…' : 'Exportar'}
    </Button>
  {/snippet}
</Dialog>

<style>
  :global(.export-list .rg-option) {
    gap: 11px;
    padding: 10px 12px;
    background: var(--surface-2);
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
</style>
