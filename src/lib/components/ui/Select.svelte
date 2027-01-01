<script module lang="ts">
  export interface SelectOption<T extends string = string> {
    value: T;
    label: string;
    description?: string;
    disabled?: boolean;
  }
</script>

<script lang="ts" generics="T extends string">
  import { tick } from 'svelte';
  import { Check, ChevronDown } from '@lucide/svelte';
  import { cn } from '$lib/utils';

  let {
    id,
    value = $bindable(),
    options,
    placeholder = 'Selecionar…',
    label,
    disabled = false,
    variant = 'default',
    emptyText = 'Nenhuma opção',
    class: klass = '',
    onchange,
  }: {
    id?: string;
    value?: T;
    options: SelectOption<T>[];
    placeholder?: string;
    label?: string;
    disabled?: boolean;
    variant?: 'default' | 'ghost';
    emptyText?: string;
    class?: string;
    onchange?: (value: T) => void;
  } = $props();

  const generatedId = $props.id();
  const listId = $derived(`${id ?? generatedId}-listbox`);
  const optionId = (index: number) => `${listId}-opt-${index}`;

  let open = $state(false);
  let activeIndex = $state(-1);
  let triggerEl = $state<HTMLButtonElement | null>(null);
  let menuEl = $state<HTMLDivElement | null>(null);
  let pos = $state({ left: 0, top: 0, width: 180, maxHeight: 260, openUp: false });

  const selectedIndex = $derived(options.findIndex((option) => option.value === value));
  const selected = $derived(selectedIndex >= 0 ? options[selectedIndex] : undefined);

  function firstEnabled(): number {
    return options.findIndex((option) => !option.disabled);
  }

  function nextEnabled(from: number, step: 1 | -1): number {
    if (options.length === 0) return -1;
    let index = from;
    for (let tried = 0; tried < options.length; tried += 1) {
      index = (index + step + options.length) % options.length;
      if (!options[index].disabled) return index;
    }
    return -1;
  }

  function positionMenu(): void {
    const trigger = triggerEl;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const margin = 8;
    const gap = 5;
    const desiredWidth = Math.min(
      Math.max(rect.width, variant === 'ghost' ? 200 : 160),
      window.innerWidth - margin * 2,
    );
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - desiredWidth - margin));
    const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
    const spaceAbove = rect.top - gap - margin;
    const estimated = Math.min(280, Math.max(44, options.length * 34 + 12));
    const openUp = spaceBelow < Math.min(estimated, 200) && spaceAbove > spaceBelow;
    const available = Math.max(96, openUp ? spaceAbove : spaceBelow);
    const maxHeight = Math.min(280, available);
    const menuHeight = menuEl ? Math.min(menuEl.scrollHeight, maxHeight) : Math.min(estimated, maxHeight);
    const top = openUp
      ? Math.max(margin, rect.top - gap - menuHeight)
      : Math.min(window.innerHeight - margin - menuHeight, rect.bottom + gap);
    pos = { left, top, width: desiredWidth, maxHeight, openUp };
  }

  async function openMenu(focusStart?: 'selected' | 'first' | 'last'): Promise<void> {
    if (disabled) return;
    open = true;
    if (focusStart === 'first') activeIndex = firstEnabled();
    else if (focusStart === 'last') activeIndex = nextEnabled(0, -1);
    else activeIndex = selectedIndex >= 0 && !options[selectedIndex].disabled ? selectedIndex : firstEnabled();
    positionMenu();
    await tick();
    positionMenu();
    scrollActiveIntoView();
  }

  function close(restoreFocus = false): void {
    if (!open) return;
    open = false;
    activeIndex = -1;
    if (restoreFocus) triggerEl?.focus();
  }

  function scrollActiveIntoView(): void {
    if (activeIndex < 0) return;
    const element = menuEl?.querySelector<HTMLElement>(`#${CSS.escape(optionId(activeIndex))}`);
    element?.scrollIntoView({ block: 'nearest' });
  }

  function pick(option: SelectOption<T>): void {
    if (option.disabled) return;
    const changed = value !== option.value;
    value = option.value;
    close(true);
    if (changed) onchange?.(option.value);
  }

  function onTriggerKeyDown(event: KeyboardEvent): void {
    if (disabled) return;
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === 'Tab') {
      close(false);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) void openMenu('selected');
      else {
        activeIndex = nextEnabled(activeIndex < 0 ? -1 : activeIndex, 1);
        scrollActiveIntoView();
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) void openMenu('selected');
      else {
        activeIndex = nextEnabled(activeIndex < 0 ? 0 : activeIndex, -1);
        scrollActiveIntoView();
      }
      return;
    }
    if (event.key === 'Home' && open) {
      event.preventDefault();
      activeIndex = firstEnabled();
      scrollActiveIntoView();
      return;
    }
    if (event.key === 'End' && open) {
      event.preventDefault();
      activeIndex = nextEnabled(0, -1);
      scrollActiveIntoView();
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) void openMenu('selected');
      else if (activeIndex >= 0 && options[activeIndex]) pick(options[activeIndex]);
    }
  }

  $effect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerEl?.contains(target) || menuEl?.contains(target)) return;
      close(false);
    };
    const onResize = () => positionMenu();
    const onScroll = (event: Event) => {
      if (menuEl?.contains(event.target as Node | null)) return;
      const rect = triggerEl?.getBoundingClientRect();
      if (!rect || rect.bottom < 0 || rect.top > window.innerHeight) {
        close(false);
        return;
      }
      positionMenu();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onResize);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('scroll', onScroll, true);
    };
  });
</script>

<button
  bind:this={triggerEl}
  {id}
  type="button"
  role="combobox"
  aria-haspopup="listbox"
  aria-expanded={open}
  aria-controls={open ? listId : undefined}
  aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
  aria-label={label}
  {disabled}
  class={cn('select-trigger', variant === 'ghost' ? 'select-trigger--ghost' : 'select-trigger--default', klass)}
  data-open={open}
  onclick={() => (open ? close(false) : void openMenu('selected'))}
  onkeydown={onTriggerKeyDown}
>
  <span class="select-value" data-placeholder={!selected}>
    {selected ? selected.label : placeholder}
  </span>
  <span class="select-chevron" aria-hidden="true">
    <ChevronDown size={variant === 'ghost' ? 12 : 13} strokeWidth={1.9} />
  </span>
</button>

{#if open}
  <div
    bind:this={menuEl}
    id={listId}
    class="select-menu"
    class:select-menu--up={pos.openUp}
    role="listbox"
    tabindex="-1"
    aria-label={label}
    style:left="{pos.left}px"
    style:top="{pos.top}px"
    style:width="{pos.width}px"
    style:max-height="{pos.maxHeight}px"
  >
    {#if options.length === 0}
      <p class="select-empty">{emptyText}</p>
    {:else}
      {#each options as option, index (option.value)}
        <button
          id={optionId(index)}
          type="button"
          class="select-option"
          role="option"
          tabindex="-1"
          aria-selected={option.value === value}
          data-active={index === activeIndex}
          data-selected={option.value === value}
          disabled={option.disabled}
          onmouseenter={() => {
            if (!option.disabled) activeIndex = index;
          }}
          onmousedown={(event) => event.preventDefault()}
          onclick={() => pick(option)}
        >
          <span class="select-option__body">
            <span class="select-option__label">{option.label}</span>
            {#if option.description}
              <span class="select-option__desc">{option.description}</span>
            {/if}
          </span>
          <span class="select-option__check" aria-hidden="true">
            {#if option.value === value}
              <Check size={13} strokeWidth={2.2} />
            {/if}
          </span>
        </button>
      {/each}
    {/if}
  </div>
{/if}

<style>
  .select-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
    width: 100%;
    text-align: left;
    color: var(--foreground);
    transition:
      border-color 120ms ease,
      background-color 120ms ease,
      box-shadow 120ms ease;
  }

  .select-trigger--default {
    height: 32px;
    padding: 0 9px 0 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    font-size: 13px;
  }

  .select-trigger--default:hover:not(:disabled) {
    border-color: var(--border-strong);
  }

  .select-trigger--default[data-open='true'],
  .select-trigger--default:focus-visible {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent);
  }

  .select-trigger--ghost {
    height: 24px;
    padding: 0 6px;
    border: 1px solid transparent;
    border-radius: 5px;
    background: transparent;
    font-size: 12px;
    font-weight: 500;
  }

  .select-trigger--ghost:hover:not(:disabled),
  .select-trigger--ghost[data-open='true'],
  .select-trigger--ghost:focus-visible {
    outline: none;
    background: var(--surface);
    border-color: var(--border);
  }

  .select-trigger:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .select-value {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .select-value[data-placeholder='true'] {
    color: var(--muted-foreground);
  }

  .select-chevron {
    display: grid;
    place-items: center;
    flex: none;
    color: var(--muted-foreground);
    transition: transform 140ms ease;
  }

  .select-trigger[data-open='true'] .select-chevron {
    color: var(--accent);
    transform: rotate(180deg);
  }

  .select-menu {
    position: fixed;
    z-index: 80;
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 4px;
    overflow-y: auto;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: var(--shadow-panel);
    animation: select-in 120ms ease-out;
  }

  .select-menu--up {
    animation-name: select-in-up;
  }

  .select-option {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 6px 8px;
    border-radius: 5px;
    color: var(--foreground);
    font-size: 12.5px;
    text-align: left;
    transition: background-color 100ms ease;
  }

  .select-option[data-active='true']:not(:disabled) {
    background: var(--muted);
  }

  .select-option[data-selected='true'] {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 500;
  }

  .select-option[data-selected='true'][data-active='true']:not(:disabled) {
    background: color-mix(in srgb, var(--accent-soft) 84%, var(--accent) 10%);
  }

  .select-option:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .select-option__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .select-option__label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .select-option__desc {
    font-size: 11px;
    font-weight: 400;
    color: var(--muted-foreground);
    line-height: 1.35;
  }

  .select-option__check {
    display: grid;
    place-items: center;
    width: 14px;
    flex: none;
    color: var(--accent);
  }

  .select-empty {
    margin: 0;
    padding: 8px 10px;
    font-size: 12px;
    color: var(--muted-foreground);
    text-align: center;
  }

  @keyframes select-in {
    from {
      opacity: 0;
      transform: translateY(-3px);
    }
  }

  @keyframes select-in-up {
    from {
      opacity: 0;
      transform: translateY(3px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .select-chevron,
    .select-menu {
      transition: none;
      animation: none;
    }
  }
</style>
