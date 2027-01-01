<script lang="ts">
  import { Upload } from '@lucide/svelte';
  import { importBackup } from '$lib/backup';
  import {
    FILE_KINDS,
    fileKind,
    fileKindInfo,
    hasSupportedExtension,
    stripFileExtension,
    type FileKind,
  } from '$lib/formats';
  import { modals } from '$lib/modals.svelte';
  import { openTextFile, readTextFile, revealPath } from '$lib/native';
  import { fillTemplateVariables, formatBytes, isTextFileName } from '$lib/utils';
  import { store, type MentionTarget } from '$lib/workspace.svelte';
  import FileKindIcon from './FileKindIcon.svelte';
  import Button from './ui/Button.svelte';
  import Dialog from './ui/Dialog.svelte';
  import RadioGroup, { type RadioOption } from './ui/RadioGroup.svelte';
  import Select, { type SelectOption } from './ui/Select.svelte';

  let projectName = $state('');
  let promptName = $state('');
  let promptKind = $state<FileKind>('md');
  let promptFolderId = $state('');
  let renameValue = $state('');
  let varValues = $state<Record<string, string>>({});

  let mentionLoading = $state(false);
  let mentionContent = $state('');
  let mentionError = $state('');
  let mentionTarget = $state<MentionTarget | null>(null);

  const pickedInfo = $derived(fileKindInfo(promptKind));
  const kindOptions: RadioOption<FileKind>[] = FILE_KINDS.map((entry) => ({
    value: entry.kind,
    label: entry.label,
    badge: `.${entry.extension}`,
    description: entry.description,
  }));
  const folderOptions = $derived<SelectOption<string>[]>([
    { value: '', label: 'Raiz do projeto' },
    ...store.promptFolderOptions.map((folder) => ({ value: folder.id, label: folder.label })),
  ]);

  $effect(() => {
    if (modals.createProject) projectName = '';
  });

  $effect(() => {
    if (modals.createPrompt) {
      promptName = '';
      promptKind = 'md';
      promptFolderId = modals.createPromptFolderId ?? '';
    }
  });

  $effect(() => {
    if (modals.rename) renameValue = modals.rename.value;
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

  async function importExistingProject() {
    const file = await openTextFile();
    if (!file) return;
    modals.createProject = false;
    await importBackup(file.contents);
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
    store.createPrompt(promptName, promptKind, promptFolderId || null);
    modals.createPrompt = false;
  }

  function confirmRename() {
    const rename = modals.rename;
    if (!rename) return;
    store.renameProject(rename.id, renameValue);
    modals.rename = null;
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
    <div class="import-divider" aria-hidden="true"><span>ou</span></div>
    <div class="import-card">
      <div class="import-copy">
        <strong>Importar projeto existente</strong>
        <span>Restaura um arquivo de backup (<code>.json</code>) com projetos, anexos, quadro e notas.</span>
      </div>
      <Button variant="outline" size="sm" onclick={() => void importExistingProject()}>
        <Upload size={13} strokeWidth={1.8} /> Importar (.json)
      </Button>
    </div>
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
    <RadioGroup
      class="kind-grid"
      labelledby="prompt-kind-label"
      layout="grid"
      columns={3}
      options={kindOptions}
      value={promptKind}
      onchange={(kind) => chooseKind(kind)}
    >
      {#snippet leading(option)}
        <FileKindIcon kind={option.value} size={16} />
      {/snippet}
    </RadioGroup>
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

    <label class="label label--spaced" for="prompt-folder-create">Pasta</label>
    <Select
      id="prompt-folder-create"
      bind:value={promptFolderId}
      options={folderOptions}
      label="Pasta"
    />

    {#if store.data.templates.length > 0}
      <span class="label label--spaced">Ou usar um modelo salvo</span>
      <ul class="template-list" aria-label="Modelos salvos">
        {#each store.data.templates as tpl (tpl.id)}
          <li class="template-row">
            <button
              type="button"
              class="template-main"
              onclick={() => {
                store.createPromptFromTemplate(tpl.id, promptFolderId || null, promptName);
                modals.createPrompt = false;
              }}
            >
              <FileKindIcon kind={fileKind(tpl.name)} size={14} />
              <span class="template-name">{tpl.name}</span>
            </button>
            <button
              type="button"
              class="template-del"
              title={`Remover modelo ${tpl.name}`}
              aria-label={`Remover modelo ${tpl.name}`}
              onclick={() => store.deleteTemplate(tpl.id)}
            >
              ×
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/snippet}
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (modals.createPrompt = false)}>Cancelar</Button>
    <Button variant="primary" onclick={createPrompt}>Criar arquivo</Button>
  {/snippet}
</Dialog>

<Dialog
  open={Boolean(modals.rename)}
  onclose={() => (modals.rename = null)}
  title="Renomear projeto"
  description="O nome aparece no topo da lateral e nos arquivos exportados."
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

  .import-divider {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 14px 0 12px;
    font-size: 11px;
    color: var(--muted-foreground);
  }

  .import-divider::before,
  .import-divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--border);
  }

  .import-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface-2);
  }

  .import-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .import-copy strong {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--foreground);
  }

  .import-copy span {
    font-size: 11px;
    line-height: 1.4;
    color: var(--muted-foreground);
  }

  .import-copy code {
    font-family: var(--font-mono);
    font-size: 10px;
    padding: 0 3px;
    border-radius: 3px;
    background: var(--muted);
  }

  :global(.kind-grid .rg-option) {
    gap: 7px;
    padding: 7px 8px;
    border-radius: 7px;
  }

  :global(.kind-grid .rg-indicator) {
    width: 13px;
    height: 13px;
  }

  :global(.kind-grid .rg-dot) {
    width: 6px;
    height: 6px;
  }

  :global(.kind-grid .rg-label) {
    font-size: 12px;
    font-weight: 400;
  }

  .template-list {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 150px;
    overflow-y: auto;
  }

  .template-row {
    display: flex;
    align-items: center;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
  }

  .template-row:hover {
    border-color: var(--border-strong);
    background: var(--surface-2);
  }

  .template-main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 6px 8px;
    text-align: left;
    font-size: 12px;
    color: var(--foreground);
  }

  .template-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .template-del {
    flex: none;
    width: 26px;
    height: 26px;
    display: grid;
    place-items: center;
    color: var(--muted-foreground);
    font-size: 15px;
  }

  .template-del:hover {
    color: var(--destructive);
  }

  .kind-hint {
    margin: 7px 0 13px;
    font-size: 11px;
    line-height: 1.45;
    color: var(--muted-foreground);
  }

  @media (max-width: 520px) {
    .import-card {
      flex-direction: column;
      align-items: flex-start;
    }

    :global(.kind-grid) {
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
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
