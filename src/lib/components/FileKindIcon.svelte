<script lang="ts">
  import IconFileSettings from '@tabler/icons-svelte-runes/icons/file-settings';
  import IconFileTypeCsv from '@tabler/icons-svelte-runes/icons/file-type-csv';
  import IconFileTypeTxt from '@tabler/icons-svelte-runes/icons/file-type-txt';
  import IconFileTypeXml from '@tabler/icons-svelte-runes/icons/file-type-xml';
  import IconJson from '@tabler/icons-svelte-runes/icons/json';
  import IconMarkdown from '@tabler/icons-svelte-runes/icons/markdown';
  import { fileKindInfo, type FileKind } from '$lib/formats';

  let {
    kind,
    size = 15,
    stroke = 1.75,
  }: {
    kind: FileKind;
    size?: number;
    stroke?: number;
  } = $props();

  const info = $derived(fileKindInfo(kind));
</script>

<span class="file-kind-icon" data-kind={kind} title={info.label} aria-hidden="true">
  {#if kind === 'md'}
    <IconMarkdown {size} {stroke} />
  {:else if kind === 'csv'}
    <IconFileTypeCsv {size} {stroke} />
  {:else if kind === 'json'}
    <IconJson {size} {stroke} />
  {:else if kind === 'xml'}
    <IconFileTypeXml {size} {stroke} />
  {:else if kind === 'yaml'}
    <IconFileSettings {size} {stroke} />
  {:else}
    <IconFileTypeTxt {size} {stroke} />
  {/if}
</span>
