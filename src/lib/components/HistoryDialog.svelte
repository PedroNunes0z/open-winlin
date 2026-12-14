<script lang="ts">
  import { BookmarkPlus, History, RotateCcw, Trash2 } from '@lucide/svelte';
  import { computeLineDiff, diffStats } from '$lib/diff';
  import { editor } from '$lib/editor.svelte';
  import { modals } from '$lib/modals.svelte';
  import { store } from '$lib/workspace.svelte';
  import Button from './ui/Button.svelte';
  import Dialog from './ui/Dialog.svelte';

  let labelInput = $state('');
  let selectedId = $state<string | null>(null);

  const open = $derived(Boolean(modals.historyPromptId));
  const prompt = $derived(
    modals.historyPromptId
      ? store.project.prompts.find((item) => item.id === modals.historyPromptId)
      : undefined,
  );
  const snapshots = $derived(prompt?.snapshots ?? []);
  const selected = $derived(
    snapshots.find((snap) => snap.id === selectedId) ?? snapshots[0] ?? null,
  );

  const diffLines = $derived(
    prompt && selected ? computeLineDiff(selected.content, prompt.content) : [],
  );
  const stats = $derived(diffStats(diffLines));

  $effect(() => {
    if (!open) {
      labelInput = '';
      selectedId = null;
      return;
    }
    if (!selectedId && snapshots[0]) {
      selectedId = snapshots[0].id;
    }
  });

  function formatDate(iso: string): string {
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function saveSnapshot() {
    if (!prompt) return;
    const saved = store.savePromptSnapshot(prompt.id, labelInput);
    if (saved) {
      labelInput = '';
      selectedId = prompt.snapshots?.[0]?.id ?? null;
    }
  }

  function restoreSelected() {
    if (!prompt || !selected) return;
    const restored = store.restorePromptSnapshot(prompt.id, selected.id);
    if (restored !== null && prompt.id === store.data.activePromptId) {
      editor.setValueQuiet(restored);
    }
    modals.closeHistory();
  }

  function removeSnapshot(id: string) {
    if (!prompt) return;
    store.deletePromptSnapshot(prompt.id, id);
    if (selectedId === id) {
      selectedId = prompt.snapshots?.[0]?.id ?? null;
    }
  }
</script>

<Dialog
  open={open}
  onclose={() => modals.closeHistory()}
  title={prompt ? `Histórico — ${prompt.name}` : 'Histórico de versões'}
  description="Salve versões antes de grandes edições e compare diferenças com o texto atual."
  class="history-dialog"
>
  {#snippet children()}
    {#if prompt}
      <form
        class="save-bar"
        onsubmit={(event) => {
          event.preventDefault();
          saveSnapshot();
        }}
      >
        <input
          class="field"
          type="text"
          placeholder="Rótulo opcional (ex.: antes da revisão)"
          aria-label="Rótulo da versão"
          bind:value={labelInput}
        />
        <Button type="submit" variant="primary" size="sm">
          <BookmarkPlus size={13} strokeWidth={1.8} /> Salvar versão atual
        </Button>
      </form>

      {#if snapshots.length === 0}
        <div class="empty">
          <History size={20} strokeWidth={1.5} />
          <p>Nenhuma versão salva para este arquivo ainda.</p>
        </div>
      {:else}
        <div class="history-grid">
          <ul class="snap-list" aria-label="Versões salvas">
            {#each snapshots as snap (snap.id)}
              <li class="snap-row" data-active={selected?.id === snap.id}>
                <button
                  type="button"
                  class="snap-main"
                  onclick={() => (selectedId = snap.id)}
                >
                  <span class="snap-label">{snap.label}</span>
                  <span class="snap-date">{formatDate(snap.savedAt)}</span>
                </button>
                <button
                  type="button"
                  class="snap-del"
                  title="Excluir esta versão"
                  aria-label={`Excluir ${snap.label}`}
                  onclick={() => removeSnapshot(snap.id)}
                >
                  <Trash2 size={12} strokeWidth={1.7} />
                </button>
              </li>
            {/each}
          </ul>

          <div class="diff-pane">
            {#if selected}
              <div class="diff-head">
                <span class="diff-title">
                  Comparando <strong>{selected.label}</strong> → atual
                </span>
                <span class="diff-stats">
                  <span class="stat-add">+{stats.added}</span>
                  <span class="stat-rem">−{stats.removed}</span>
                </span>
              </div>
              <div class="diff-body" role="region" aria-label="Diferenças da versão">
                {#if stats.added === 0 && stats.removed === 0}
                  <p class="diff-same-note">Esta versão é idêntica ao conteúdo atual.</p>
                {/if}
                {#each diffLines as line, idx (idx)}
                  <div class="diff-line" data-type={line.type}>
                    <span class="diff-num">{line.oldLine ?? ''}</span>
                    <span class="diff-num">{line.newLine ?? ''}</span>
                    <span class="diff-sign">
                      {line.type === 'add' ? '+' : line.type === 'remove' ? '−' : ' '}
                    </span>
                    <span class="diff-text">{line.text || ' '}</span>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        </div>
      {/if}
    {/if}
  {/snippet}

  {#snippet footer()}
    <Button variant="ghost" onclick={() => modals.closeHistory()}>Fechar</Button>
    {#if selected}
      <Button
        variant="primary"
        disabled={stats.added === 0 && stats.removed === 0}
        onclick={restoreSelected}
      >
        <RotateCcw size={13} strokeWidth={1.8} /> Restaurar esta versão
      </Button>
    {/if}
  {/snippet}
</Dialog>

<style>
  :global(dialog.history-dialog) {
    width: min(760px, calc(100vw - 32px));
  }

  .save-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
  }

  .save-bar .field {
    flex: 1;
  }

  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 28px 16px;
    color: var(--muted-foreground);
    font-size: 12.5px;
  }

  .empty p {
    margin: 0;
  }

  .history-grid {
    display: grid;
    grid-template-columns: 200px minmax(0, 1fr);
    gap: 10px;
    min-height: 280px;
    max-height: 52vh;
  }

  .snap-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow-y: auto;
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 4px;
    background: var(--surface-2);
  }

  .snap-row {
    display: flex;
    align-items: center;
    border-radius: 5px;
    transition: background var(--fast);
  }

  .snap-row:hover {
    background: var(--muted);
  }

  .snap-row[data-active='true'] {
    background: var(--accent-soft);
  }

  .snap-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 7px;
    text-align: left;
  }

  .snap-label {
    font-size: 12px;
    font-weight: 500;
    color: var(--foreground);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .snap-row[data-active='true'] .snap-label {
    color: var(--accent);
  }

  .snap-date {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--muted-foreground);
  }

  .snap-del {
    flex: none;
    width: 24px;
    height: 24px;
    margin-right: 3px;
    border-radius: 4px;
    display: grid;
    place-items: center;
    color: var(--muted-foreground);
    opacity: 0;
    transition: opacity var(--fast), color var(--fast);
  }

  .snap-row:hover .snap-del,
  .snap-row:focus-within .snap-del {
    opacity: 1;
  }

  .snap-del:hover {
    color: var(--destructive);
  }

  .diff-pane {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border: 1px solid var(--border);
    border-radius: 7px;
    overflow: hidden;
    background: var(--surface);
  }

  .diff-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 10px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-2);
    font-size: 11.5px;
    color: var(--muted-foreground);
  }

  .diff-title strong {
    color: var(--foreground);
    font-weight: 600;
  }

  .diff-stats {
    display: flex;
    gap: 8px;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
  }

  .stat-add {
    color: var(--accent);
  }

  .stat-rem {
    color: var(--destructive);
  }

  .diff-body {
    flex: 1;
    overflow: auto;
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.55;
  }

  .diff-same-note {
    margin: 0;
    padding: 8px 10px;
    font-family: var(--font-sans);
    font-size: 11.5px;
    color: var(--muted-foreground);
    border-bottom: 1px solid var(--border);
  }

  .diff-line {
    display: grid;
    grid-template-columns: 32px 32px 16px minmax(0, 1fr);
    padding: 0 8px;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .diff-line[data-type='add'] {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }

  .diff-line[data-type='remove'] {
    background: color-mix(in srgb, var(--destructive) 13%, transparent);
  }

  .diff-num {
    color: var(--muted-foreground);
    opacity: 0.65;
    text-align: right;
    padding-right: 6px;
    user-select: none;
    font-size: 10px;
  }

  .diff-sign {
    user-select: none;
    color: var(--muted-foreground);
    font-weight: 600;
  }

  .diff-line[data-type='add'] .diff-sign {
    color: var(--accent);
  }

  .diff-line[data-type='remove'] .diff-sign {
    color: var(--destructive);
  }

  @media (max-width: 640px) {
    .history-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
