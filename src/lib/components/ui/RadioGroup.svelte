<script module lang="ts">
  export interface RadioOption<T extends string = string> {
    value: T;
    label: string;
    description?: string;
    badge?: string;
    disabled?: boolean;
  }
</script>

<script lang="ts" generics="T extends string">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils';

  let {
    value = $bindable(),
    options,
    label,
    labelledby,
    layout = 'stack',
    variant = 'card',
    columns,
    showIndicator = true,
    class: klass = '',
    onchange,
    leading,
  }: {
    value?: T;
    options: RadioOption<T>[];
    label?: string;
    labelledby?: string;
    layout?: 'stack' | 'row' | 'grid';
    variant?: 'card' | 'plain';
    columns?: number;
    showIndicator?: boolean;
    class?: string;
    onchange?: (value: T) => void;
    leading?: Snippet<[RadioOption<T>, boolean]>;
  } = $props();

  let groupEl = $state<HTMLDivElement | null>(null);

  const selectedIndex = $derived(options.findIndex((option) => option.value === value && !option.disabled));
  const fallbackFocusIndex = $derived(options.findIndex((option) => !option.disabled));

  function tabIndexFor(index: number, option: RadioOption<T>): number {
    if (option.disabled) return -1;
    if (selectedIndex >= 0) return index === selectedIndex ? 0 : -1;
    return index === fallbackFocusIndex ? 0 : -1;
  }

  function select(option: RadioOption<T>): void {
    if (option.disabled) return;
    const changed = value !== option.value;
    value = option.value;
    if (changed) onchange?.(option.value);
  }

  function moveFocus(fromIndex: number, step: 1 | -1 | 'first' | 'last'): void {
    if (options.length === 0) return;
    let target = -1;
    if (step === 'first') {
      target = options.findIndex((option) => !option.disabled);
    } else if (step === 'last') {
      for (let i = options.length - 1; i >= 0; i -= 1) {
        if (!options[i].disabled) {
          target = i;
          break;
        }
      }
    } else {
      let index = fromIndex;
      for (let tried = 0; tried < options.length; tried += 1) {
        index = (index + step + options.length) % options.length;
        if (!options[index].disabled) {
          target = index;
          break;
        }
      }
    }
    if (target < 0) return;
    select(options[target]);
    const buttons = groupEl?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[target]?.focus();
  }

  function onKeyDown(event: KeyboardEvent, index: number): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      moveFocus(index, 1);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      moveFocus(index, -1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      moveFocus(index, 'first');
    } else if (event.key === 'End') {
      event.preventDefault();
      moveFocus(index, 'last');
    }
  }
</script>

<div
  bind:this={groupEl}
  class={cn('rg', `rg--${layout}`, `rg--${variant}`, klass)}
  role="radiogroup"
  aria-label={label}
  aria-labelledby={labelledby}
  style:--rg-cols={columns}
>
  {#each options as option, index (option.value)}
    {@const checked = value === option.value}
    <button
      type="button"
      class="rg-option"
      role="radio"
      tabindex={tabIndexFor(index, option)}
      aria-checked={checked}
      data-active={checked}
      disabled={option.disabled}
      title={option.description}
      onclick={() => select(option)}
      onkeydown={(event) => onKeyDown(event, index)}
    >
      {#if showIndicator}
        <span class="rg-indicator" aria-hidden="true">
          <span class="rg-dot"></span>
        </span>
      {/if}
      {#if leading}
        <span class="rg-leading">
          {@render leading(option, checked)}
        </span>
      {/if}
      <span class="rg-body">
        <span class="rg-head">
          <span class="rg-label">{option.label}</span>
          {#if option.badge}
            <span class="rg-badge">{option.badge}</span>
          {/if}
        </span>
        {#if option.description && variant === 'card' && layout === 'stack'}
          <span class="rg-desc">{option.description}</span>
        {/if}
      </span>
    </button>
  {/each}
</div>

<style>
  .rg {
    display: flex;
    gap: 8px;
  }

  .rg--stack {
    flex-direction: column;
  }

  .rg--row {
    flex-direction: row;
    flex-wrap: wrap;
  }

  .rg--grid {
    display: grid;
    grid-template-columns: repeat(var(--rg-cols, 3), minmax(0, 1fr));
    gap: 6px;
  }

  .rg-option {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    text-align: left;
    color: var(--foreground);
    transition:
      border-color 120ms ease,
      background-color 120ms ease;
  }

  .rg--card .rg-option {
    width: 100%;
    padding: 9px 11px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
  }

  .rg--card .rg-option:hover:not(:disabled) {
    border-color: var(--border-strong);
    background: var(--surface-2);
  }

  .rg--card .rg-option[data-active='true'] {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .rg--plain .rg-option {
    padding: 3px 2px;
    border-radius: 5px;
    background: transparent;
  }

  .rg--plain .rg-option:hover:not(:disabled) .rg-indicator {
    border-color: var(--accent);
  }

  .rg-option:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .rg-indicator {
    display: grid;
    place-items: center;
    width: 15px;
    height: 15px;
    flex: none;
    border-radius: 999px;
    border: 1.5px solid var(--border-strong);
    background: var(--surface);
    transition:
      border-color 120ms ease,
      background-color 120ms ease;
  }

  .rg-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: var(--accent);
    transform: scale(0);
    transition: transform 130ms cubic-bezier(0.2, 0.8, 0.3, 1);
  }

  .rg-option[data-active='true'] .rg-indicator {
    border-color: var(--accent);
  }

  .rg-option[data-active='true'] .rg-dot {
    transform: scale(1);
  }

  .rg-leading {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }

  .rg-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .rg-head {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
  }

  .rg-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--foreground);
  }

  .rg-badge {
    margin-left: auto;
    flex: none;
    font-family: var(--font-mono);
    font-size: 9.5px;
    color: var(--muted-foreground);
  }

  .rg-option[data-active='true'] .rg-badge {
    color: var(--accent);
    opacity: 0.85;
  }

  .rg-desc {
    font-size: 11.5px;
    line-height: 1.4;
    color: var(--muted-foreground);
  }

  @media (prefers-reduced-motion: reduce) {
    .rg-option,
    .rg-indicator,
    .rg-dot {
      transition: none;
    }
  }
</style>
