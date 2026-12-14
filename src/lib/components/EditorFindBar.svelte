<script lang="ts">
  import { ChevronDown, ChevronRight, ChevronUp, Search, X } from '@lucide/svelte';

  let {
    findQuery = $bindable(''),
    replaceQuery = $bindable(''),
    matchCase = $bindable(false),
    useRegex = $bindable(false),
    findReplace = $bindable(false),
    matchCount,
    currentMatch,
    regexError,
    onResetFind,
    onPrev,
    onNext,
    onClose,
    onToggleCase,
    onToggleRegex,
    onReplaceCurrent,
    onReplaceAll,
  }: {
    findQuery: string;
    replaceQuery: string;
    matchCase: boolean;
    useRegex: boolean;
    findReplace: boolean;
    matchCount: number;
    currentMatch: number;
    regexError: string | null;
    onResetFind: () => void;
    onPrev: () => void;
    onNext: () => void;
    onClose: () => void;
    onToggleCase: () => void;
    onToggleRegex: () => void;
    onReplaceCurrent: () => void;
    onReplaceAll: () => void;
  } = $props();

  let findInput = $state<HTMLInputElement | null>(null);
  let replaceInput = $state<HTMLInputElement | null>(null);

  export function focusFind(select = false): void {
    findInput?.focus();
    if (select) findInput?.select();
  }

  export function focusReplace(): void {
    replaceInput?.focus();
  }

  function onFindKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) onPrev();
      else onNext();
    }
  }

  function onReplaceKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) onReplaceAll();
      else onReplaceCurrent();
    }
  }
</script>

<div class="find-panel" role="search" aria-label="Localizar e substituir">
  <div class="find-row">
    <button
      type="button"
      class="find-icon"
      title={findReplace ? 'Ocultar substituição' : 'Mostrar substituição'}
      aria-label={findReplace ? 'Ocultar substituição' : 'Mostrar substituição'}
      aria-expanded={findReplace}
      onclick={() => (findReplace = !findReplace)}
    >
      {#if findReplace}
        <ChevronDown size={13} strokeWidth={2} />
      {:else}
        <ChevronRight size={13} strokeWidth={2} />
      {/if}
    </button>
    <Search size={13} strokeWidth={1.8} />
    <input
      bind:this={findInput}
      class="find-input"
      class:find-input--error={Boolean(regexError)}
      type="text"
      placeholder="Localizar"
      aria-label="Localizar"
      bind:value={findQuery}
      oninput={onResetFind}
      onkeydown={onFindKey}
    />
    <span class="find-count" aria-live="polite">
      {matchCount ? `${currentMatch + 1}/${matchCount}` : '0/0'}
    </span>
    <button
      type="button"
      class="find-icon find-case"
      class:active={matchCase}
      aria-pressed={matchCase}
      title="Diferenciar maiúsculas e minúsculas"
      onclick={onToggleCase}
    >
      Aa
    </button>
    <button
      type="button"
      class="find-icon find-case"
      class:active={useRegex}
      aria-pressed={useRegex}
      title="Usar expressão regular (regex)"
      onclick={onToggleRegex}
    >
      .*
    </button>
    <button
      type="button"
      class="find-icon"
      title="Ocorrência anterior"
      aria-label="Ocorrência anterior"
      disabled={!matchCount}
      onclick={onPrev}
    >
      <ChevronUp size={13} strokeWidth={2} />
    </button>
    <button
      type="button"
      class="find-icon"
      title="Próxima ocorrência"
      aria-label="Próxima ocorrência"
      disabled={!matchCount}
      onclick={onNext}
    >
      <ChevronDown size={13} strokeWidth={2} />
    </button>
    <button
      type="button"
      class="find-icon"
      title="Fechar"
      aria-label="Fechar busca"
      onclick={onClose}
    >
      <X size={13} strokeWidth={2} />
    </button>
  </div>

  {#if regexError}
    <p class="find-error">{regexError}</p>
  {/if}

  {#if findReplace}
    <div class="find-row find-row--replace">
      <input
        bind:this={replaceInput}
        class="find-input"
        type="text"
        placeholder="Substituir por"
        aria-label="Substituir por"
        bind:value={replaceQuery}
        onkeydown={onReplaceKey}
      />
      <button
        type="button"
        class="find-action"
        disabled={!matchCount}
        onclick={onReplaceCurrent}
        title="Substituir esta ocorrência (Enter)"
      >
        Substituir
      </button>
      <button
        type="button"
        class="find-action"
        disabled={!matchCount}
        onclick={onReplaceAll}
        title="Substituir todas as ocorrências (Ctrl+Enter)"
      >
        Tudo
      </button>
    </div>
  {/if}
</div>

<style>
  .find-panel {
    position: absolute;
    top: 10px;
    right: 14px;
    z-index: 6;
    width: min(410px, calc(100% - 28px));
    padding: 6px;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: 0 14px 32px -20px rgb(20 24 20 / 0.6);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .find-row {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    color: var(--muted-foreground);
  }

  .find-row--replace {
    padding-left: 26px;
  }

  .find-input {
    flex: 1;
    min-width: 0;
    padding: 5px 7px;
    border: 1px solid var(--border);
    border-radius: 5px;
    background: var(--surface-2);
    color: var(--foreground);
    font-family: var(--font-mono);
    font-size: 11.5px;
  }

  .find-input:focus {
    outline: none;
    border-color: var(--accent);
    background: var(--surface);
  }

  .find-input--error,
  .find-input--error:focus {
    border-color: var(--destructive);
  }

  .find-error {
    margin: 0;
    padding-left: 26px;
    font-size: 10.5px;
    color: var(--destructive);
  }

  .find-count {
    flex: none;
    min-width: 38px;
    text-align: right;
    font-family: var(--font-mono);
    font-size: 9.5px;
    color: var(--muted-foreground);
  }

  .find-icon {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 4px;
    color: var(--muted-foreground);
  }

  .find-icon:hover:not(:disabled) {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .find-icon:disabled {
    opacity: 0.35;
  }

  .find-case {
    width: auto;
    padding: 0 5px;
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: -0.02em;
  }

  .find-case.active {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .find-action {
    flex: none;
    padding: 5px 8px;
    border: 1px solid var(--border);
    border-radius: 5px;
    font-size: 10.5px;
    color: var(--foreground);
    white-space: nowrap;
  }

  .find-action:hover:not(:disabled) {
    border-color: var(--border-strong);
    background: var(--accent-soft);
    color: var(--accent);
  }

  .find-action:disabled {
    opacity: 0.45;
  }

  @media (max-width: 640px) {
    .find-panel {
      left: 8px;
      right: 8px;
      width: auto;
    }
  }
</style>
