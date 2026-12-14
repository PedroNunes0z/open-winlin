<script lang="ts">
  import type { Component } from 'svelte';
  import {
    DatabaseBackup,
    Download,
    ExternalLink,
    Info,
    KeyRound,
    Palette,
    PenLine,
    Plus,
    RefreshCw,
    Sparkles,
    Trash2,
    Upload,
  } from '@lucide/svelte';
  import { ai } from '$lib/ai-state.svelte';
  import { importBackup, saveBackup } from '$lib/backup';
  import { openExternal, openTextFile } from '$lib/native';
  import { secrets } from '$lib/secrets.svelte';
  import { updates } from '$lib/updates.svelte';
  import { store } from '$lib/workspace.svelte';
  import { formatDateTime } from '$lib/utils';
  import Button from './ui/Button.svelte';
  import Segmented from './ui/Segmented.svelte';
  import Sheet from './ui/Sheet.svelte';
  import Switch from './ui/Switch.svelte';

  type Section = 'aparencia' | 'editor' | 'assistente' | 'dados' | 'atualizacoes' | 'sobre';

  const sections: { id: Section; label: string; icon: Component }[] = [
    { id: 'aparencia', label: 'Aparência', icon: Palette },
    { id: 'editor', label: 'Editor', icon: PenLine },
    { id: 'assistente', label: 'Assistente', icon: Sparkles },
    { id: 'dados', label: 'Dados', icon: DatabaseBackup },
    { id: 'atualizacoes', label: 'Atualizações', icon: RefreshCw },
    { id: 'sobre', label: 'Sobre', icon: Info },
  ];

  let section = $state<Section>('aparencia');

  const accents: { value: typeof store.data.accent; label: string; color: string }[] = [
    { value: 'verde', label: 'Verde', color: '#1f6449' },
    { value: 'azul', label: 'Azul', color: '#2a5a8f' },
    { value: 'roxo', label: 'Roxo', color: '#5b4b8a' },
    { value: 'turquesa', label: 'Turquesa', color: '#1c6a68' },
    { value: 'ambar', label: 'Âmbar', color: '#8a5a12' },
    { value: 'rosa', label: 'Rosa', color: '#8c3f63' },
  ];

  const modelsLabel = $derived(
    ai.checking
      ? 'Procurando o Ollama…'
      : ai.available
        ? `Ollama ativo · ${ai.status?.models.length ?? 0} modelos instalados`
        : 'Ollama não encontrado em 127.0.0.1:11434',
  );

  async function exportBackup() {
    await saveBackup();
  }

  async function exportBackupWithKeys() {
    await saveBackup({ includeSecrets: true });
  }

  async function pickBackup() {
    const file = await openTextFile();
    if (file) await importBackup(file.contents);
  }

  async function setAiEnabled(value: boolean) {
    store.data.ai.enabled = value;
    store.save();
    if (value) {
      await ai.refresh();
      if (!ai.available) store.notify('Instale o Ollama para usar as sugestões locais.', 'error');
    }
  }

  async function checkUpdates() {
    await updates.check();
    if (updates.error) store.notify('Não foi possível verificar atualizações.', 'error');
    else if (!updates.available) store.notify('Você já está na versão mais recente.');
  }

  let customLabel = $state('');
  let customInstruction = $state('');

  function addCustomAction() {
    if (!customLabel.trim() || !customInstruction.trim()) return;
    store.addCustomAction(customLabel, customInstruction);
    customLabel = '';
    customInstruction = '';
    store.notify('Comando personalizado adicionado.');
  }

  async function installUpdate() {
    if (await updates.install()) return;
    if (updates.error) store.notify('Não foi possível instalar a atualização.', 'error');
  }
</script>

<Sheet bind:open={store.settingsOpen} title="Configurações" wide>
  <div class="settings">
    <nav class="settings-nav" aria-label="Seções das configurações">
      {#each sections as item (item.id)}
        {@const Icon = item.icon}
        <button
          type="button"
          class="nav-item"
          data-active={section === item.id}
          aria-current={section === item.id ? 'page' : undefined}
          onclick={() => (section = item.id)}
        >
          <Icon size={14} strokeWidth={1.7} />
          <span>{item.label}</span>
        </button>
      {/each}
    </nav>

    <div class="settings-body">
      {#if section === 'aparencia'}
        <section class="block">
          <header class="block-head">
            <h3>Aparência</h3>
            <p class="section-desc">Tema e cor de destaque do aplicativo.</p>
          </header>
          <div class="line">
            <span class="line-label">Tema</span>
            <Segmented
              bind:value={store.data.theme}
              label="Tema"
              options={[
                { value: 'light', label: 'Claro' },
                { value: 'dark', label: 'Escuro' },
              ]}
              onchange={() => store.save()}
            />
          </div>
          <div class="line line--stack">
            <span class="line-label">Cor de destaque</span>
            <div class="swatches">
              {#each accents as accent (accent.value)}
                <button
                  type="button"
                  class="accent"
                  style:--swatch={accent.color}
                  data-active={store.data.accent === accent.value}
                  title={accent.label}
                  aria-label={accent.label}
                  onclick={() => store.setAccent(accent.value)}
                ></button>
              {/each}
            </div>
          </div>
        </section>
      {/if}

      {#if section === 'editor'}
        <section class="block">
          <header class="block-head">
            <h3>Editor</h3>
            <p class="section-desc">Como o editor ajuda enquanto você escreve.</p>
          </header>
          <div class="line">
            <span class="line-label">Sugestões de palavras frequentes</span>
            <Switch
              checked={store.data.wordSuggestions}
              label="Sugestões de palavras frequentes"
              onchange={(value) => {
                store.data.wordSuggestions = value;
                store.save();
              }}
            />
          </div>
          <p class="hint">
            Sugere automaticamente palavras que você usa com frequência nos seus textos, aprendidas
            localmente sem depender da IA.
          </p>
        </section>
      {/if}

      {#if section === 'assistente'}
        <section class="block">
          <header class="block-head">
            <h3>Assistente de IA</h3>
            <p class="section-desc">
              A IA roda no seu computador pelo Ollama. Nada do que você escreve sai daqui.
            </p>
          </header>
          <div class="line">
            <span class="line-label">Sugestões da IA ativas</span>
            <Switch checked={store.data.ai.enabled} label="Sugestões da IA ativas" onchange={(value) => setAiEnabled(value)} />
          </div>

          <div class="status" data-ok={ai.available}>
            <span class="dot"></span>
            <span class="status-text">{modelsLabel}</span>
            <button type="button" class="refresh" title="Verificar de novo" onclick={() => ai.refresh()}>
              <span class="refresh-icon" data-busy={ai.checking}>
                <RefreshCw size={12} strokeWidth={1.8} />
              </span>
            </button>
          </div>

          <label class="field-label" for="ai-model">Modelo</label>
          <input id="ai-model" class="field" bind:value={store.data.ai.model} onchange={() => store.save()} list="ai-models" />
          <datalist id="ai-models">
            {#each [...new Set(ai.status?.models ?? [])] as model (model)}
              <option value={model}></option>
            {/each}
          </datalist>

          <div class="line line--stack">
            <span class="line-label">Quando sugerir</span>
            <select class="field" bind:value={store.data.ai.when} onchange={() => store.save()}>
              <option value="pause">Quando eu pausar digitando</option>
              <option value="typing">Enquanto eu digito</option>
              <option value="manual">Só quando eu pedir (Ctrl+Espaço)</option>
            </select>
          </div>

          <div class="line line--stack">
            <span class="line-label">Tamanho da sugestão</span>
            <select class="field" bind:value={store.data.ai.size} onchange={() => store.save()}>
              <option value="auto">Automático</option>
              <option value="short">Curta — 1 linha</option>
              <option value="medium">Média — 2 linhas</option>
              <option value="long">Longa — até 6 linhas</option>
            </select>
          </div>

          <div class="links">
            <button type="button" class="link" onclick={() => openExternal('https://ollama.com/download')}>
              <ExternalLink size={12} strokeWidth={1.7} /> Instalar o Ollama
            </button>
            <span class="hint">Depois rode <code>ollama pull {store.data.ai.model}</code> no terminal.</span>
          </div>
        </section>

        <section class="block block--sub">
          <header class="block-head">
            <h3>Comandos personalizados</h3>
            <p class="section-desc">
              Aparecem ao lado de <em>Reduzir</em>, <em>Aumentar</em> e <em>Gramática</em> quando
              você seleciona um trecho.
            </p>
          </header>
          {#if store.data.ai.customActions.length > 0}
            <ul class="custom-list">
              {#each store.data.ai.customActions as action (action.id)}
                <li class="custom-item">
                  <div class="custom-info">
                    <strong>{action.label}</strong>
                    <span>{action.instruction}</span>
                  </div>
                  <button
                    type="button"
                    class="custom-remove"
                    title={`Remover ${action.label}`}
                    aria-label={`Remover ${action.label}`}
                    onclick={() => store.removeCustomAction(action.id)}
                  >
                    <Trash2 size={12} strokeWidth={1.8} />
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
          <form
            class="custom-form"
            onsubmit={(event) => {
              event.preventDefault();
              addCustomAction();
            }}
          >
            <input
              class="field"
              placeholder="Nome (ex.: Traduzir p/ inglês)"
              bind:value={customLabel}
              maxlength="32"
            />
            <input
              class="field"
              placeholder="Instrução (ex.: Traduza o texto para inglês natural.)"
              bind:value={customInstruction}
            />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={!customLabel.trim() || !customInstruction.trim()}
            >
              <Plus size={12} strokeWidth={2} /> Adicionar comando
            </Button>
          </form>
        </section>
      {/if}

      {#if section === 'dados'}
        <section class="block">
          <header class="block-head">
            <h3>Backup</h3>
            <p class="section-desc">Um único arquivo com seus textos, anexos, quadro e notas.</p>
          </header>
          <div class="actions">
            <Button variant="primary" size="sm" onclick={exportBackup}>
              <Download size={13} strokeWidth={1.8} /> Salvar backup
            </Button>
            <Button variant="outline" size="sm" onclick={pickBackup}>
              <Upload size={13} strokeWidth={1.8} /> Restaurar arquivo
            </Button>
          </div>
          <div class="actions">
            <Button variant="outline" size="sm" onclick={exportBackupWithKeys} disabled={!secrets.count()}>
              <KeyRound size={13} strokeWidth={1.8} /> Backup com as chaves ({secrets.count()})
            </Button>
          </div>
          <p class="hint">
            As chaves de API ficam fora do workspace; o backup com chaves pede uma senha e as guarda
            cifradas.
          </p>
          {#if store.data.backup.lastAt}
            <p class="hint">Último backup: {formatDateTime(store.data.backup.lastAt)}</p>
          {/if}
        </section>
      {/if}

      {#if section === 'atualizacoes'}
        <section class="block">
          <header class="block-head">
            <h3>Atualizações</h3>
            <p class="section-desc">
              O app verifica o GitHub ao abrir e instala apenas atualizações assinadas.
            </p>
          </header>
          <div class="status" data-ok={!updates.error} title={updates.error}>
            <span class="dot"></span>
            <span class="status-text">
              {#if updates.checking}
                Verificando atualizações…
              {:else if updates.installing}
                {updates.progress === null ? 'Instalando atualização…' : `Baixando atualização… ${updates.progress}%`}
              {:else if updates.available}
                Versão {updates.version} disponível.
              {:else if updates.error}
                Não foi possível verificar agora.
              {:else if updates.checked}
                Você está na versão mais recente.
              {:else}
                Verificação automática ao abrir.
              {/if}
            </span>
            {#if !updates.installing}
              <button type="button" class="refresh" title="Verificar de novo" onclick={checkUpdates} disabled={updates.checking}>
                <span class="refresh-icon" data-busy={updates.checking}>
                  <RefreshCw size={12} strokeWidth={1.8} />
                </span>
              </button>
            {/if}
          </div>
          {#if updates.error}
            <p class="hint">Sem conexão com o GitHub? Baixe a versão mais recente manualmente.</p>
          {/if}
          <div class="actions">
            {#if updates.available}
              <Button variant="primary" size="sm" onclick={installUpdate} disabled={updates.installing}>
                <Download size={13} strokeWidth={1.8} /> Atualizar agora
              </Button>
            {:else}
              <Button variant="outline" size="sm" onclick={checkUpdates} disabled={updates.checking || updates.installing}>
                <RefreshCw size={13} strokeWidth={1.8} /> Verificar atualizações
              </Button>
            {/if}
          </div>
          <div class="links">
            <button type="button" class="link" onclick={() => updates.openReleases()}>
              <ExternalLink size={12} strokeWidth={1.7} /> Ver releases no GitHub
            </button>
          </div>
        </section>
      {/if}

      {#if section === 'sobre'}
        <section class="block">
          <header class="block-head">
            <h3>Sobre</h3>
            <p class="section-desc">
              Open Winlin Prompt — interface Svelte 5 com núcleo em Rust (Tauri v2), para Windows e
              Linux.
            </p>
          </header>
          <div class="line">
            <span class="line-label">Versão instalada</span>
            <span class="version">{__APP_VERSION__}</span>
          </div>
          <div class="links">
            <button type="button" class="link" onclick={() => openExternal('https://pedronunes0z.github.io/open-winlin-prompt/')}>
              <ExternalLink size={12} strokeWidth={1.7} /> Site do projeto
            </button>
            <button type="button" class="link" onclick={() => openExternal('https://pedronunes0z.github.io/open-winlin-prompt/privacidade.html')}>
              Privacidade
            </button>
            <button type="button" class="link" onclick={() => openExternal('https://pedronunes0z.github.io/open-winlin-prompt/termos.html')}>
              Termos
            </button>
          </div>
        </section>
      {/if}
    </div>
  </div>
</Sheet>

<style>
  .settings {
    display: grid;
    grid-template-columns: 168px minmax(0, 1fr);
    gap: 24px;
    align-items: start;
  }

  .settings-nav {
    position: sticky;
    top: 0;
    align-self: start;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-right: 8px;
    background: var(--surface);
  }

  .nav-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 7px 9px;
    border-radius: 6px;
    font-size: 12px;
    color: var(--muted-foreground);
    text-align: left;
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .nav-item:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .nav-item[data-active='true'] {
    background: var(--muted);
    color: var(--foreground);
    font-weight: 500;
  }

  /* Ícone vem de um componente lucide, então o seletor precisa ser global. */
  .nav-item[data-active='true'] :global(svg) {
    color: var(--accent);
  }

  .settings-body {
    min-width: 0;
  }

  .block {
    padding-bottom: 20px;
    margin-bottom: 20px;
    border-bottom: 1px solid var(--border);
  }

  .block:last-child {
    padding-bottom: 0;
    margin-bottom: 0;
    border-bottom: 0;
  }

  .block--sub {
    border-bottom: 0;
    margin-bottom: 0;
  }

  .block-head {
    margin-bottom: 14px;
  }

  .block h3 {
    margin: 0 0 4px;
    font-family: var(--font-serif);
    font-size: 17px;
    font-weight: 500;
  }

  .section-desc {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.55;
    color: var(--muted-foreground);
  }

  .version {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--muted-foreground);
    background: var(--muted);
    border-radius: 4px;
    padding: 2px 6px;
  }

  .hint {
    margin: 0 0 12px;
    font-size: 11.5px;
    line-height: 1.55;
    color: var(--muted-foreground);
  }

  .hint code {
    font-family: var(--font-mono);
    font-size: 10.5px;
    background: var(--muted);
    border-radius: 3px;
    padding: 1px 4px;
  }

  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 12px;
  }

  .line--stack {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
  }

  .line-label,
  .field-label {
    font-size: 12px;
    font-weight: 500;
  }

  .field-label {
    display: block;
    margin: 4px 0 5px;
    color: var(--muted-foreground);
    font-weight: 400;
  }

  /* Campo solto na seção (Modelo): sem isto encosta no item seguinte. */
  .block > .field {
    display: block;
    margin-bottom: 12px;
  }

  .swatches {
    display: flex;
    gap: 7px;
  }

  .accent {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    background: var(--swatch);
    border: 1px solid rgb(0 0 0 / 0.14);
  }

  .accent[data-active='true'] {
    outline: 2px solid var(--foreground);
    outline-offset: 2px;
  }

  .status {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 7px 9px;
    margin: 8px 0 12px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface-2);
    font-size: 11px;
    color: var(--muted-foreground);
  }

  .status .dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--danger);
    flex: none;
  }

  .status[data-ok='true'] .dot {
    background: var(--accent);
  }

  .status-text {
    flex: 1;
  }

  .refresh {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 4px;
    color: var(--muted-foreground);
  }

  .refresh:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin-top: 6px;
  }

  .link {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: var(--accent);
  }

  .link:hover {
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .custom-list {
    list-style: none;
    margin: 0 0 10px;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .custom-item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 7px 9px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface-2);
  }

  .custom-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .custom-info strong {
    font-size: 12px;
    font-weight: 500;
    color: var(--foreground);
  }

  .custom-info span {
    font-size: 11px;
    color: var(--muted-foreground);
    line-height: 1.4;
    word-break: break-word;
  }

  .custom-remove {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 4px;
    color: var(--muted-foreground);
    flex: none;
  }

  .custom-remove:hover {
    background: var(--muted);
    color: var(--danger);
  }

  .custom-form {
    display: flex;
    flex-direction: column;
    gap: 7px;
    align-items: flex-start;
  }

  .custom-form .field {
    width: 100%;
  }

  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }

  .refresh-icon {
    display: grid;
    place-items: center;
  }

  .refresh-icon[data-busy='true'] {
    animation: spin 1s linear infinite;
  }

  @media (max-width: 640px) {
    .settings {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }

    .settings-nav {
      position: static;
      flex-direction: row;
      flex-wrap: wrap;
      gap: 4px;
      padding-right: 0;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
    }
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
