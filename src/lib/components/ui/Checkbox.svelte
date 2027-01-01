<script lang="ts">
  import { Check, Minus } from '@lucide/svelte';
  import { cn } from '$lib/utils';

  let {
    id,
    checked = $bindable(false),
    indeterminate = false,
    label,
    ariaLabel,
    description,
    disabled = false,
    class: klass = '',
    onchange,
  }: {
    id?: string;
    checked?: boolean;
    indeterminate?: boolean;
    label?: string;
    ariaLabel?: string;
    description?: string;
    disabled?: boolean;
    class?: string;
    onchange?: (checked: boolean) => void;
  } = $props();

  const generatedId = $props.id();
  const controlId = $derived(id ?? generatedId);

  function toggle(): void {
    if (disabled) return;
    checked = indeterminate ? true : !checked;
    onchange?.(checked);
  }
</script>

<div class={cn('cb-row', disabled && 'cb-row--disabled', klass)}>
  <button
    id={controlId}
    type="button"
    class="cb-box"
    role="checkbox"
    aria-checked={indeterminate ? 'mixed' : checked}
    aria-label={ariaLabel}
    data-checked={checked || indeterminate}
    {disabled}
    onclick={toggle}
  >
    {#if indeterminate}
      <Minus size={11} strokeWidth={2.6} />
    {:else if checked}
      <Check size={11} strokeWidth={2.6} />
    {/if}
  </button>
  {#if label || description}
    <label class="cb-copy" for={controlId}>
      {#if label}<span class="cb-label">{label}</span>{/if}
      {#if description}<span class="cb-desc">{description}</span>{/if}
    </label>
  {/if}
</div>

<style>
  .cb-row {
    display: inline-flex;
    align-items: flex-start;
    gap: 8px;
  }

  .cb-row--disabled {
    opacity: 0.48;
  }

  .cb-box {
    display: grid;
    place-items: center;
    width: 15px;
    height: 15px;
    margin-top: 2px;
    padding: 0;
    flex: none;
    border-radius: 4.5px;
    border: 1.5px solid var(--border-strong);
    background: var(--surface);
    color: var(--accent-foreground);
    box-shadow: inset 0 1px 2px rgb(24 28 22 / 0.06);
    transition:
      background-color 130ms ease,
      border-color 130ms ease,
      box-shadow 130ms ease;
  }

  .cb-box:hover:not(:disabled):not([data-checked='true']) {
    border-color: color-mix(in srgb, var(--accent) 55%, var(--border-strong));
    background: var(--accent-soft);
  }

  .cb-box[data-checked='true'] {
    border-color: var(--accent);
    background: var(--accent);
    box-shadow: 0 3px 8px -5px color-mix(in srgb, var(--accent) 75%, transparent);
  }

  :global([data-theme='dark']) .cb-box[data-checked='true'] {
    box-shadow: none;
  }

  .cb-copy {
    display: flex;
    flex-direction: column;
    gap: 1px;
    cursor: pointer;
    user-select: none;
  }

  .cb-row--disabled .cb-copy {
    cursor: default;
  }

  .cb-label {
    font-size: 12.5px;
    line-height: 1.4;
    color: var(--foreground);
  }

  .cb-desc {
    font-size: 11px;
    line-height: 1.4;
    color: var(--muted-foreground);
  }

  @media (prefers-reduced-motion: reduce) {
    .cb-box {
      transition: none;
    }
  }
</style>
