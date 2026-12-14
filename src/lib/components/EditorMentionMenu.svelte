<script lang="ts">
  import type { WordEntry } from '$lib/wordbook.svelte';

  export interface MentionOption {
    kind: 'file' | 'attachment';
    name: string;
    insert: string;
  }

  export interface OverlayPosition {
    x: number;
    y: number;
    above: boolean;
  }

  let {
    showMentions,
    mentions,
    mentionPos,
    activeMentionIndex,
    mentionIndex = $bindable(0),
    mentionListEl = $bindable<HTMLDivElement | null>(null),
    oninsertMention,
    wordCandidates,
    wordPos,
    activeWordIndex,
    wordIndex = $bindable(0),
    wordListEl = $bindable<HTMLDivElement | null>(null),
    onacceptWord,
  }: {
    showMentions: boolean;
    mentions: MentionOption[];
    mentionPos: OverlayPosition;
    activeMentionIndex: number;
    mentionIndex?: number;
    mentionListEl?: HTMLDivElement | null;
    oninsertMention: (insert: string) => void;
    wordCandidates: WordEntry[];
    wordPos: OverlayPosition;
    activeWordIndex: number;
    wordIndex?: number;
    wordListEl?: HTMLDivElement | null;
    onacceptWord: (entry: WordEntry) => void;
  } = $props();
</script>

{#if showMentions && mentions.length}
  <div
    bind:this={mentionListEl}
    class="mention"
    role="listbox"
    aria-label="Referências"
    data-above={mentionPos.above}
    style:left="{mentionPos.x}px"
    style:top="{mentionPos.y}px"
  >
    <p class="mention-label">Referenciar</p>
    {#each mentions as item, index (item.insert)}
      <button
        type="button"
        class="mention-row"
        class:selected={index === activeMentionIndex}
        role="option"
        aria-selected={index === activeMentionIndex}
        data-selected={index === activeMentionIndex}
        onmouseenter={() => (mentionIndex = index)}
        onclick={() => oninsertMention(item.insert)}
      >
        <span class="mention-kind">{item.kind === 'attachment' ? 'anexo' : 'arquivo'}</span>
        <span class="mention-name">{item.name}</span>
      </button>
    {/each}
    <p class="word-suggest-hint"><kbd>↑</kbd><kbd>↓</kbd> navegar · <kbd>Enter</kbd> inserir</p>
  </div>
{/if}

{#if wordCandidates.length}
  <div
    bind:this={wordListEl}
    class="mention word-suggest"
    role="listbox"
    aria-label="Palavras frequentes"
    data-above={wordPos.above}
    style:left="{wordPos.x}px"
    style:top="{wordPos.y}px"
  >
    <p class="mention-label">Palavras frequentes</p>
    {#each wordCandidates as entry, index (entry.word)}
      <button
        type="button"
        class="mention-row word-suggest-row"
        class:selected={index === activeWordIndex}
        role="option"
        aria-selected={index === activeWordIndex}
        data-selected={index === activeWordIndex}
        onmouseenter={() => (wordIndex = index)}
        onmousedown={(event) => event.preventDefault()}
        onclick={() => onacceptWord(entry)}
      >
        <span class="mention-name">{entry.word}</span>
        <span class="word-count">{entry.count}×</span>
      </button>
    {/each}
    <p class="word-suggest-hint"><kbd>↑</kbd><kbd>↓</kbd> navegar · <kbd>Tab</kbd> completar · <kbd>Esc</kbd> fechar</p>
  </div>
{/if}

<style>
  /* A lista abre acima do cursor, ancorada na posição medida do caret. */
  .mention {
    position: absolute;
    width: min(300px, calc(100% - 16px));
    max-height: 240px;
    overflow-y: auto;
    padding: 5px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: var(--shadow-panel);
    z-index: 5;
  }

  .mention[data-above='true'] {
    transform: translateY(calc(-100% - 10px));
  }

  .mention[data-above='false'] {
    transform: translateY(10px);
  }

  .mention-label {
    margin: 3px 7px 5px;
    font-family: var(--font-mono);
    font-size: 9.5px;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: var(--muted-foreground);
  }

  .mention-row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 5px 7px;
    border-radius: 5px;
    text-align: left;
  }

  .mention-row:hover,
  .mention-row.selected {
    background: var(--accent-soft);
  }

  .mention-row.selected {
    box-shadow: inset 2px 0 0 var(--accent);
  }

  .mention-kind {
    font-family: var(--font-mono);
    font-size: 9px;
    color: var(--muted-foreground);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 1px 4px;
    flex: none;
  }

  .mention-name {
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .word-suggest {
    width: min(260px, calc(100% - 16px));
  }

  .word-suggest-row {
    justify-content: space-between;
  }

  .word-count {
    flex: none;
    font-family: var(--font-mono);
    font-size: 9.5px;
    color: var(--muted-foreground);
  }

  .word-suggest-hint {
    margin: 5px 7px 2px;
    font-size: 9.5px;
    color: var(--muted-foreground);
  }
</style>
