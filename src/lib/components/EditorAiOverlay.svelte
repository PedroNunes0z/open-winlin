<script lang="ts">
  import { Sparkles } from '@lucide/svelte';
  import type { CustomSelectionAction } from '$lib/types';
  import Button from './ui/Button.svelte';
  import Dialog from './ui/Dialog.svelte';

  export type SelectionActionInput = 'reduce' | 'expand' | 'grammar' | CustomSelectionAction;

  let {
    suggestion,
    suggesting,
    onacceptSuggestion,
    ondismissSuggestion,
    oncancelSuggestion,
    showSelectionTools,
    selectionAbove,
    selectionToolsStyle,
    selectionBusy,
    customActions,
    selectionToolsEl = $bindable<HTMLDivElement | null>(null),
    onrunAction,
    resultOpen = $bindable(false),
    resultTitle,
    resultText = $bindable(''),
    onapplyResult,
  }: {
    suggestion: { text: string } | null;
    suggesting: boolean;
    onacceptSuggestion: () => void;
    ondismissSuggestion: () => void;
    oncancelSuggestion: () => void;
    showSelectionTools: boolean;
    selectionAbove: boolean;
    selectionToolsStyle: string;
    selectionBusy: boolean;
    customActions: CustomSelectionAction[];
    selectionToolsEl?: HTMLDivElement | null;
    onrunAction: (action: SelectionActionInput) => void;
    resultOpen?: boolean;
    resultTitle: string;
    resultText?: string;
    onapplyResult: () => void;
  } = $props();
</script>

{#if suggestion}
  <div class="suggestion">
    <div class="suggestion-head">
      <Sparkles size={12} strokeWidth={1.8} />
      <span>Continuação sugerida</span>
      <span class="suggestion-hint"><kbd>Tab</kbd> aceitar · <kbd>Esc</kbd> ignorar</span>
    </div>
    <p class="suggestion-text">{suggestion.text}</p>
    <div class="suggestion-actions">
      <Button size="sm" variant="soft" onclick={onacceptSuggestion}>Aceitar</Button>
      <Button size="sm" variant="ghost" onclick={ondismissSuggestion}>Ignorar</Button>
      {#if suggesting}
        <Button size="sm" variant="ghost" onclick={oncancelSuggestion}>Cancelar</Button>
      {/if}
    </div>
  </div>
{:else if suggesting}
  <div class="suggestion suggestion--loading">
    <span class="spin"><Sparkles size={12} strokeWidth={1.8} /></span>
    <span>A IA local está lendo o contexto…</span>
  </div>
{/if}

{#if showSelectionTools}
  <div
    bind:this={selectionToolsEl}
    class="selection-tools"
    role="toolbar"
    aria-label="Revisar seleção com a IA local"
    data-above={selectionAbove}
    style={selectionToolsStyle}
  >
    <button type="button" onclick={() => onrunAction('reduce')} disabled={selectionBusy}>Reduzir</button>
    <button type="button" onclick={() => onrunAction('expand')} disabled={selectionBusy}>Aumentar</button>
    <button type="button" onclick={() => onrunAction('grammar')} disabled={selectionBusy}>
      Gramática
    </button>
    {#each customActions as custom (custom.id)}
      <button
        type="button"
        title={custom.instruction}
        onclick={() => onrunAction(custom)}
        disabled={selectionBusy}
      >
        {custom.label}
      </button>
    {/each}
    {#if selectionBusy}<span class="selection-spinner">…</span>{/if}
  </div>
{/if}

<Dialog bind:open={resultOpen} title={resultTitle} description="Revise o resultado antes de aplicar na seleção.">
  <textarea class="field field-area result" rows="9" bind:value={resultText}></textarea>
  <div class="dialog-actions">
    <Button variant="ghost" onclick={() => (resultOpen = false)}>Descartar</Button>
    <Button variant="primary" onclick={onapplyResult}>Substituir seleção</Button>
  </div>
</Dialog>

<style>
  .suggestion {
    position: absolute;
    left: 20px;
    right: 20px;
    bottom: 56px;
    padding: 10px 12px;
    border: 1px solid var(--border-strong);
    border-left: 3px solid var(--marker);
    border-radius: 8px;
    background: var(--surface-2);
    box-shadow: 0 10px 24px -16px rgb(20 24 20 / 0.5);
    z-index: 4;
  }

  .suggestion--loading {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11.5px;
    color: var(--muted-foreground);
  }

  .suggestion-head {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 10.5px;
    color: var(--muted-foreground);
  }

  .suggestion-hint {
    margin-left: auto;
    font-size: 10px;
  }

  .suggestion-text {
    margin: 7px 0 9px;
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.6;
    color: var(--foreground);
    max-height: 120px;
    overflow-y: auto;
    white-space: pre-wrap;
  }

  .suggestion-actions {
    display: flex;
    gap: 6px;
  }

  /*
   * A barra flutua ancorada no fim da seleção (posição medida em
   * `measureSelectionAnchor`), não mais centralizada no rodapé do editor.
   */
  .selection-tools {
    position: absolute;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    max-width: min(520px, calc(100% - 16px));
    padding: 3px 4px;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    box-shadow: 0 12px 30px -18px rgb(20 24 20 / 0.55);
    z-index: 6;
    animation: selection-tools-in 110ms ease-out;
  }

  .selection-tools[data-above='true'] {
    transform: translateY(-100%);
  }

  .selection-tools button {
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 11.5px;
    color: var(--foreground);
  }

  .selection-tools button:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .selection-tools button:disabled {
    opacity: 0.45;
  }

  .selection-spinner {
    font-size: 11px;
    color: var(--muted-foreground);
    padding-left: 4px;
  }

  .result {
    font-family: var(--font-mono);
    font-size: 12.5px;
    line-height: 1.6;
  }

  .dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 14px;
  }

  .spin {
    display: grid;
    place-items: center;
    animation: pulse 1s ease-in-out infinite;
  }

  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }

  @keyframes selection-tools-in {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .selection-tools,
    .spin {
      animation: none;
    }
  }
</style>
