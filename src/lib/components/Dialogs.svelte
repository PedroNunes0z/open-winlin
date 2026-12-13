<script lang="ts">
  import {
    FILE_KINDS,
    fileKind,
    fileKindInfo,
    hasSupportedExtension,
    stripFileExtension,
    type FileKind,
  } from '$lib/formats';
  import { modals } from '$lib/modals.svelte';
  import { readTextFile, revealPath } from '$lib/native';
  import { fillTemplateVariables, formatBytes, isTextFileName } from '$lib/utils';
  import { store, type MentionTarget } from '$lib/workspace.svelte';
  import FileKindBadge from './FileKindBadge.svelte';
  import Button from './ui/Button.svelte';
  import Dialog from './ui/Dialog.svelte';

  let projectName = $state('');
  let promptName = $state('');
  let promptKind = $state<FileKind>('md');
  let promptGroupCreate = $state('');
  let renameValue = $state('');
  let editGroupValue = $state('');
  let varValues = $state<Record<string, string>>({});

  let mentionLoading = $state(false);
  let mentionContent = $state('');
  let mentionError = $state('');
  let mentionTarget = $state<MentionTarget | null>(null);

  const pickedInfo = $derived(fileKindInfo(promptKind));

  $effect(() => {
    if (modals.createProject) projectName = '';
  });

  $effect(() => {
    if (modals.createPrompt) {
      promptName = '';
      promptKind = 'md';
      promptGroupCreate = '';
    }
  });

  $effect(() => {
    if (modals.rename) renameValue = stripFileExtension(modals.rename.value);
  });

  $effect(() => {
    if (modals.promptGroup) editGroupValue = modals.promptGroup.group;
  });

  $effect(() => {
    const req = modals.variables;
    if (!req) return;
    const next: Record<string, string> = {};
    for (const name of req.vars) next[name] = '';
    varValues = next;
  });

  $effect(() => {
    const preview = modals.mentionPreview;
    if (!preview) {
      mentionTarget = null;
      mentionContent = '';
      mentionError = '';
      mentionLoading = false;
      return;
    }
    const target = store.resolveMentionTarget(preview.name);
    mentionTarget = target;
    mentionContent = '';
    mentionError = '';
    mentionLoading = false;

    if (!target) {
      mentionError = 'Referência não encontrada neste projeto.';
      return;
    }
    if (target.kind === 'prompt') {
      mentionContent = target.prompt.content;
      return;
    }
    if (target.kind === 'attachment') {
      if (!target.attachment.binary) {
        mentionContent = target.attachment.data;
      } else {
        mentionError = `Anexo binário (${formatBytes(target.attachment.size)}). Abra o anexo para visualizar.`;
      }
      return;
    }
    if (!isTextFileName(target.name)) {
      mentionError = 'Arquivo binário ou não textual. Use "Mostrar na pasta" para abrir fora do app.';
      return;
    }
    let cancelled = false;
    mentionLoading = true;
    void readTextFile(target.path)
      .then((text) => {
        if (cancelled) return;
        const limit = 20000;
        mentionContent =
          text.length > limit ? `${text.slice(0, limit)}\n\n… (prévia limitada aos primeiros 20.000 caracteres)` : text;
      })
      .catch(() => {
        if (!cancelled) mentionError = 'Não foi possível ler este arquivo no disco.';
      })
      .finally(() => {
        if (!cancelled) mentionLoading = false;
      });
    return () => {
      cancelled = true;
    };
  });

  function createProject() {
    store.createProject(projectName);
    modals.createProject = false;
  }

  function trackName() {
    if (hasSupportedExtension(promptName)) promptKind = fileKind(promptName);
  }

  /** Ao trocar o tipo, acompanha a extensão já digitada no nome. */
  function chooseKind(kind: FileKind) {
    promptKind = kind;
    const base = stripFileExtension(promptName).trim();
    if (base) promptName = `${base}.${fileKindInfo(kind).extension}`;
  }

  function createPrompt() {
    store.createPrompt(promptName, promptKind, promptGroupCreate);
    modals.createPrompt = false;
  }

  function confirmRename() {
    const rename = modals.rename;
    if (!rename) return;
    if (rename.kind === 'project') store.renameProject(rename.id, renameValue);
    else store.renamePrompt(rename.id, renameValue);
    modals.rename = null;
  }

  function confirmPromptGroup() {
    const target = modals.promptGroup;
    if (!target) return;
    store.setPromptGroup(target.id, editGroupValue);
    modals.promptGroup = null;
  }

  function confirmVariables(fill: boolean) {
    const req = modals.variables;
    if (!req) return;
    const result = fill ? fillTemplateVariables(req.text, varValues) : req.text;
    modals.variables = null;
    req.onConfirm(result);
  }

  async function copyMentionPreview() {
    if (!mentionContent) return;
    try {
      await navigator.clipboard.writeText(mentionContent);
      store.notify('Conteúdo da referência copiado.');
    } catch {
      store.notify('Não foi possível copiar.', 'error');
    }
  }

  function openMentionTarget() {
    const target = mentionTarget;
    if (!target) return;
    if (target.kind === 'prompt') {
      modals.mentionPreview = null;
      store.openPrompt(target.prompt.id);
    } else if (target.kind === 'attachment') {
      modals.mentionPreview = null;
      store.openAttachment(target.attachment.id);
    } else if (target.kind === 'file') {
      void revealPath(target.path);
    }
  }
</script>

<Dialog
  bind:open={modals.createProject}
  title="Novo projeto"
  description="Um projeto reúne arquivos, anexos, tarefas e notas de um mesmo assunto."
>
  {#snippet children()}
    <label class="label" for="project-name">Nome do projeto</label>
    <input
      id="project-name"
      class="field"
      bind:value={projectName}
      placeholder="ex.: Cliente Aurora"
      onkeydown={(event) => event.key === 'Enter' && createProject()}
    />
  {/snippet}
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (modals.createProject = false)}>Cancelar</Button>
    <Button variant="primary" onclick={createProject}>Criar projeto</Button>
  {/snippet}
</Dialog>

<Dialog
  bind:open={modals.createPrompt}
  title="Novo arquivo"
  description="Escolha o tipo, dê um nome e comece a escrever no editor."
>
  {#snippet children()}
    <span class="label" id="prompt-kind-label">Tipo do arquivo</span>
    <div class="kind-grid" role="radiogroup" aria-labelledby="prompt-kind-label">
      {#each FILE_KINDS as entry (entry.kind)}
        <button
          type="button"
          class="kind-option"
          role="radio"
          aria-checked={promptKind === entry.kind}
          data-active={promptKind === entry.kind}
          title={entry.description}
          onclick={() => chooseKind(entry.kind)}
        >
          <FileKindBadge kind={entry.kind} />
          <span class="kind-label">{entry.label}</span>
          <span class="kind-ext">.{entry.extension}</span>
        </button>
      {/each}
    </div>
    <p class="kind-hint">{pickedInfo.description}</p>

    <label class="label" for="prompt-name">Nome do arquivo</label>
    <input
      id="prompt-name"
      class="field"
      bind:value={promptName}
      placeholder={`ex.: anotações.${pickedInfo.extension}`}
      oninput={trackName}
      onkeydown={(event) => event.key === 'Enter' && createPrompt()}
    />

    <label class="label label--spaced" for="prompt-group-create">Grupo (opcional)</label>
    <input
      id="prompt-group-create"
      class="field"
      bind:value={promptGroupCreate}
      list="project-groups-list"
      placeholder="ex.: Marketing, Engenharia, Templates"
      onkeydown={(event) => event.key === 'Enter' && createPrompt()}
    />
    <datalist id="project-groups-list">
      {#each store.projectGroups as group (group)}
        <option value={group}></option>
      {/each}
    </datalist>
  {/snippet}
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (modals.createPrompt = false)}>Cancelar</Button>
    <Button variant="primary" onclick={createPrompt}>Criar arquivo</Button>
  {/snippet}
</Dialog>

<Dialog
  open={Boolean(modals.rename)}
  onclose={() => (modals.rename = null)}
  title={modals.rename?.kind === 'project' ? 'Renomear projeto' : 'Renomear arquivo'}
  description="O nome aparece na lateral e no arquivo exportado. Troque a extensão para mudar o tipo."
>
  {#snippet children()}
    <label class="label" for="rename-value">Nome</label>
    <input
      id="rename-value"
      class="field"
      bind:value={renameValue}
      onkeydown={(event) => event.key === 'Enter' && confirmRename()}
    />
  {/snippet}
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (modals.rename = null)}>Cancelar</Button>
    <Button variant="primary" onclick={confirmRename}>Salvar nome</Button>
  {/snippet}
</Dialog>

<Dialog
  open={Boolean(modals.confirm)}
  onclose={() => (modals.confirm = null)}
  title={modals.confirm?.title ?? ''}
  description={modals.confirm?.message}
>
  {#snippet children()}
    <p class="confirm-note">Esta ação não pode ser desfeita.</p>
  {/snippet}
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (modals.confirm = null)}>Cancelar</Button>
    <Button
      variant="danger"
      class="border border-border"
      onclick={() => {
        const action = modals.confirm?.action;
        modals.confirm = null;
        action?.();
      }}
    >
      {modals.confirm?.confirmLabel ?? 'Confirmar'}
    </Button>
  {/snippet}
</Dialog>

<Dialog
  open={Boolean(modals.promptGroup)}
  onclose={() => (modals.promptGroup = null)}
  title="Organizar em grupo"
  description={modals.promptGroup ? `Defina um grupo ou pasta lógica para "${modals.promptGroup.name}".` : ''}
>
  {#snippet children()}
    <label class="label" for="edit-prompt-group">Nome do grupo</label>
    <input
      id="edit-prompt-group"
      class="field"
      bind:value={editGroupValue}
      list="project-groups-list"
      placeholder="Deixe vazio para remover do grupo"
      onkeydown={(event) => event.key === 'Enter' && confirmPromptGroup()}
    />
    {#if store.projectGroups.length > 0}
      <div class="group-chips">
        {#each store.projectGroups as group (group)}
          <button
            type="button"
            class="group-chip"
            data-active={editGroupValue.trim() === group}
            onclick={() => (editGroupValue = group)}
          >
            {group}
          </button>
        {/each}
      </div>
    {/if}
  {/snippet}
  {#snippet footer()}
    {#if modals.promptGroup?.group}
      <Button
        variant="ghost"
        onclick={() => {
          editGroupValue = '';
          confirmPromptGroup();
        }}
      >
        Remover grupo
      </Button>
    {/if}
    <Button variant="ghost" onclick={() => (modals.promptGroup = null)}>Cancelar</Button>
    <Button variant="primary" onclick={confirmPromptGroup}>Salvar</Button>
  {/snippet}
</Dialog>

<Dialog
  open={Boolean(modals.variables)}
  onclose={() => (modals.variables = null)}
  title="Preencher variáveis do prompt"
  description={'Encontramos marcadores {{variavel}} neste texto. Preencha os valores abaixo antes de copiar (campos vazios mantêm o marcador).'}
>
  {#snippet children()}
    {#if modals.variables}
      <div class="vars-list">
        {#each modals.variables.vars as name, index (name)}
          <div class="var-row">
            <label class="label var-label" for={`var-input-${index}`}>
              <code>{`{{${name}}}`}</code>
            </label>
            <input
              id={`var-input-${index}`}
              class="field"
              bind:value={varValues[name]}
              placeholder={`Valor para ${name}`}
              onkeydown={(event) => event.key === 'Enter' && confirmVariables(true)}
            />
          </div>
        {/each}
      </div>
    {/if}
  {/snippet}
  {#snippet footer()}
    <Button variant="ghost" onclick={() => confirmVariables(false)}>Copiar sem preencher</Button>
    <Button variant="primary" onclick={() => confirmVariables(true)}>Copiar preenchido</Button>
  {/snippet}
</Dialog>

<Dialog
  open={Boolean(modals.mentionPreview)}
  onclose={() => (modals.mentionPreview = null)}
  title={modals.mentionPreview ? `@${modals.mentionPreview.name}` : 'Prévia da referência'}
  description={mentionTarget?.kind === 'file'
    ? mentionTarget.path
    : mentionTarget?.kind === 'prompt'
      ? 'Arquivo do projeto'
      : mentionTarget?.kind === 'attachment'
        ? `Anexo · ${formatBytes(mentionTarget.attachment.size)}`
        : ''}
  class="w-[min(680px,calc(100vw-32px))]"
>
  {#snippet children()}
    {#if mentionLoading}
      <p class="mention-state">Carregando conteúdo do arquivo…</p>
    {:else if mentionError}
      <p class="mention-state">{mentionError}</p>
    {:else}
      <pre class="mention-code">{mentionContent || '(arquivo vazio)'}</pre>
    {/if}
  {/snippet}
  {#snippet footer()}
    {#if mentionContent}
      <Button variant="outline" onclick={() => void copyMentionPreview()}>Copiar conteúdo</Button>
    {/if}
    {#if mentionTarget}
      <Button variant="outline" onclick={openMentionTarget}>
        {mentionTarget.kind === 'file'
          ? 'Mostrar na pasta'
          : mentionTarget.kind === 'prompt'
            ? 'Abrir no editor'
            : 'Abrir anexo'}
      </Button>
    {/if}
    <Button variant="primary" onclick={() => (modals.mentionPreview = null)}>Fechar</Button>
  {/snippet}
</Dialog>

<style>
  .label {
    display: block;
    margin-bottom: 6px;
    font-size: 11.5px;
    font-weight: 500;
    color: var(--muted-foreground);
  }

  .kind-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }

  .kind-option {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    padding: 7px 8px;
    border: 1px solid var(--border);
    border-radius: 7px;
    background: var(--surface);
    color: var(--foreground);
    text-align: left;
    transition:
      border-color 120ms ease,
      background-color 120ms ease;
  }

  .kind-option:hover {
    border-color: var(--border-strong);
    background: var(--surface-2);
  }

  .kind-option[data-active='true'] {
    border-color: color-mix(in srgb, var(--accent) 46%, var(--border));
    background: var(--accent-soft);
    color: var(--accent);
  }

  .kind-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
  }

  .kind-ext {
    margin-left: auto;
    flex: none;
    font-family: var(--font-mono);
    font-size: 9.5px;
    color: var(--muted-foreground);
  }

  .kind-option[data-active='true'] .kind-ext {
    color: inherit;
    opacity: 0.8;
  }

  .kind-hint {
    margin: 7px 0 13px;
    font-size: 11px;
    line-height: 1.45;
    color: var(--muted-foreground);
  }

  @media (max-width: 520px) {
    .kind-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .confirm-note {
    margin: 0;
    font-size: 12px;
    color: var(--muted-foreground);
  }

  .label--spaced {
    margin-top: 12px;
  }

  .group-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;
  }

  .group-chip {
    padding: 4px 9px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--muted-foreground);
    font-size: 11.5px;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      color 120ms ease;
  }

  .group-chip:hover,
  .group-chip[data-active='true'] {
    border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
    background: var(--accent-soft);
    color: var(--accent);
  }

  .vars-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-height: 52vh;
    overflow-y: auto;
    padding-right: 2px;
  }

  .var-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .var-label {
    margin-bottom: 0;
  }

  .var-label code {
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--accent);
    background: var(--accent-soft);
    padding: 1px 5px;
    border-radius: 4px;
  }

  .mention-state {
    margin: 0;
    font-size: 12.5px;
    color: var(--muted-foreground);
  }

  .mention-code {
    margin: 0;
    padding: 12px 14px;
    max-height: 56vh;
    overflow: auto;
    border: 1px solid var(--border);
    border-radius: 7px;
    background: var(--surface-2);
    color: var(--foreground);
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.55;
    white-space: pre-wrap;
    word-break: break-word;
  }
</style>
