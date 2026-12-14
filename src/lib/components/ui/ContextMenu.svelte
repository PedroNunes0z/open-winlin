<script module lang="ts">
  import type { Component } from 'svelte';

  export type ContextMenuItem = {
    id: string;
    label: string;
    icon?: Component;
    disabled?: boolean;
    danger?: boolean;
    /** Desenha uma linha divisória antes do item. */
    separated?: boolean;
    /** Texto curto à direita, como o atalho ou o destino. */
    hint?: string;
  };
</script>

<script lang="ts">
  import { clickOutside } from '$lib/actions';

  type Item = ContextMenuItem;

  let {
    x,
    y,
    label = 'Ações',
    items,
    onpick,
    onclose,
  }: {
    x: number;
    y: number;
    label?: string;
    items: Item[];
    onpick: (id: string) => void;
    onclose: () => void;
  } = $props();

  let menu = $state<HTMLDivElement | null>(null);
  let position = $state({ left: 0, top: 0 });
  let measured = $state(false);

  /* O menu é fixo, mas não pode sair da janela: mede depois de montar. */
  $effect(() => {
    const element = menu;
    if (!element) return;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    position = {
      left: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    };
    measured = true;
  });
</script>

<div
  bind:this={menu}
  class="context-menu"
  role="menu"
  tabindex="-1"
  aria-label={label}
  style:left="{position.left}px"
  style:top="{position.top}px"
  style:visibility={measured ? 'visible' : 'hidden'}
  use:clickOutside={onclose}
  oncontextmenu={(event) => event.preventDefault()}
>
  {#each items as item (item.id)}
    {#if item.separated}
      <div class="sep" role="separator"></div>
    {/if}
    {@const Icon = item.icon}
    <button
      type="button"
      class="row"
      role="menuitem"
      data-danger={item.danger}
      disabled={item.disabled}
      onclick={() => onpick(item.id)}
    >
      <span class="row-icon">
        {#if Icon}
          <Icon size={13} strokeWidth={1.7} />
        {/if}
      </span>
      <span class="row-label">{item.label}</span>
      {#if item.hint}
        <span class="row-hint">{item.hint}</span>
      {/if}
    </button>
  {/each}
</div>

<style>
  .context-menu {
    position: fixed;
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 196px;
    max-width: 260px;
    max-height: min(420px, 80vh);
    overflow-y: auto;
    padding: 5px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 9px;
    box-shadow: var(--shadow-panel);
    z-index: 70;
    animation: pop-in 120ms ease-out;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    padding: 6px 8px;
    border-radius: 5px;
    color: var(--foreground);
    font-size: 12.5px;
    text-align: left;
  }

  .row:hover:not(:disabled) {
    background: var(--muted);
  }

  .row:disabled {
    color: var(--muted-foreground);
    opacity: 0.5;
    cursor: default;
  }

  .row[data-danger='true'] {
    color: var(--danger);
  }

  .row-icon {
    display: grid;
    place-items: center;
    width: 13px;
    flex: none;
    color: var(--muted-foreground);
  }

  .row[data-danger='true'] .row-icon {
    color: inherit;
  }

  .row-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-hint {
    font-family: var(--font-mono);
    font-size: 9.5px;
    color: var(--muted-foreground);
    max-width: 96px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sep {
    height: 1px;
    margin: 4px 6px;
    background: var(--border);
  }

  @keyframes pop-in {
    from {
      opacity: 0;
      transform: translateY(-3px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .context-menu {
      animation: none;
    }
  }
</style>
