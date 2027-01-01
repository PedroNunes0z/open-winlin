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
  import Select from './ui/Select.svelte';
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
          <div class="setting-card">
            <div class="setting-row">
              <div class="setting-copy">
                <span class="line-label">Tema</span>
                <span class="setting-sub">Alterna entre o modo claro e o modo escuro.</span>
              </div>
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
            <div class="setting-row setting-row--stack">
              <div class="setting-copy">
                <span class="line-label">Cor de destaque</span>
                <span class="setting-sub">Usada em seleções, botões principais e indicadores ativos.</span>
              </div>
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
          </div>
        </section>
      {/if}

      {#if section === 'editor'}
        <section class="block">
          <header class="block-head">
            <h3>Editor</h3>
            <p class="section-desc">Como o editor ajuda enquanto você escreve.</p>
          </header>
          <div class="setting-card">
            <div class="setting-row">
              <div class="setting-copy">
                <span class="line-label">Sugestões de palavras frequentes</span>
                <span class="setting-sub">
                  Sugere automaticamente palavras que você usa com frequência nos seus textos,
                  aprendidas localmente sem depender da IA.
                </span>
              </div>
              <Switch
                checked={store.data.wordSuggestions}
                label="Sugestões de palavras frequentes"
                onchange={(value) => {
                  store.data.wordSuggestions = value;
                  store.save();
                }}
              />
            </div>
          </div>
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
          <div class="setting-card">
            <div class="setting-row">
              <div class="setting-copy">
                <span class="line-label">Sugestões da IA ativas</span>
                <span class="setting-sub">Completa trechos e habilita ações rápidas sobre o texto selecionado.</span>
              </div>
              <Switch checked={store.data.ai.enabled} label="Sugestões da IA ativas" onchange={(value) => setAiEnabled(value)} />
            </div>

            <div class="setting-row setting-row--stack">
              <div class="status" data-ok={ai.available}>
                <span class="dot"></span>
                <span class="status-text">{modelsLabel}</span>
                <button type="button" class="refresh" title="Verificar conexão com o Ollama" onclick={() => ai.refresh()}>
                  <span class="refresh-icon" data-busy={ai.checking}>
                    <RefreshCw size={12} strokeWidth={1.8} />
                  </span>
                </button>
              </div>

              <div class="field-group">
                <label class="line-label" for="ai-model">Modelo</label>
                <input id="ai-model" class="field" bind:value={store.data.ai.model} onchange={() => store.save()} list="ai-models" />
                <datalist id="ai-models">
                  {#each [...new Set(ai.status?.models ?? [])] as model (model)}
                    <option value={model}></option>
                  {/each}
                </datalist>
              </div>

              <div class="field-grid">
                <div class="field-group">
                  <label class="line-label" for="ai-when">Quando sugerir</label>
                  <Select
                    id="ai-when"
                    label="Quando sugerir"
                    bind:value={store.data.ai.when}
                    options={[
                      { value: 'pause', label: 'Quando eu pausar digitando' },
                      { value: 'typing', label: 'Enquanto eu digito' },
                      { value: 'manual', label: 'Só quando eu pedir (Ctrl+Espaço)' },
                    ]}
                    onchange={() => store.save()}
                  />
                </div>

                <div class="field-group">
                  <label class="line-label" for="ai-size">Tamanho da sugestão</label>
                  <Select
                    id="ai-size"
                    label="Tamanho da sugestão"
                    bind:value={store.data.ai.size}
                    options={[
                      { value: 'auto', label: 'Automático' },
                      { value: 'short', label: 'Curta — 1 linha' },
                      { value: 'medium', label: 'Média — 2 linhas' },
                      { value: 'long', label: 'Longa — até 6 linhas' },
                    ]}
                    onchange={() => store.save()}
                  />
                </div>
              </div>
            </div>
          </div>

          <div class="links links--spaced">
            <button type="button" class="link" onclick={() => openExternal('https://ollama.com/download')}>
              <ExternalLink size={12} strokeWidth={1.7} /> Instalar o Ollama
            </button>
            <span class="hint hint--inline">Depois rode <code>ollama pull {store.data.ai.model}</code> no terminal.</span>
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
          <div class="setting-card">
            <div class="setting-row setting-row--stack">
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
            </div>
          </div>
        </section>
      {/if}

      {#if section === 'dados'}
        <section class="block">
          <header class="block-head">
            <h3>Dados e backup</h3>
            <p class="section-desc">Um único arquivo com seus textos, anexos, quadro e notas.</p>
          </header>
          <div class="setting-card">
            <div class="setting-row setting-row--stack">
              <div class="setting-copy">
                <span class="line-label">Backup do workspace</span>
                <span class="setting-sub">
                  {#if store.data.backup.lastAt}
                    Último backup salvo em {formatDateTime(store.data.backup.lastAt)}.
                  {:else}
                    Exporte ou restaure todo o seu workspace em formato JSON.
                  {/if}
                </span>
              </div>
              <div class="actions">
                <Button variant="primary" size="sm" onclick={exportBackup}>
                  <Download size={13} strokeWidth={1.8} /> Salvar backup
                </Button>
                <Button variant="outline" size="sm" onclick={pickBackup}>
                  <Upload size={13} strokeWidth={1.8} /> Restaurar arquivo
                </Button>
              </div>
            </div>
            <div class="setting-row setting-row--stack">
              <div class="setting-copy">
                <span class="line-label">Backup com chaves de API</span>
                <span class="setting-sub">
                  As chaves de API ficam fora do workspace; este backup pede uma senha e as guarda
                  cifradas.
                </span>
              </div>
              <div class="actions">
                <Button variant="outline" size="sm" onclick={exportBackupWithKeys} disabled={!secrets.count()}>
                  <KeyRound size={13} strokeWidth={1.8} /> Backup com as chaves ({secrets.count()})
                </Button>
              </div>
            </div>
          </div>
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
          <div class="setting-card">
            <div class="setting-row setting-row--stack">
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
                <span class="version">v{__APP_VERSION__}</span>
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
                    <span class="refresh-icon" data-busy={updates.checking}>
                      <RefreshCw size={13} strokeWidth={1.8} />
                    </span>
                    {updates.checking ? 'Verificando…' : 'Verificar atualizações'}
                  </Button>
                {/if}
              </div>
            </div>
          </div>
          <div class="links links--spaced">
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
              Open Winlin — interface Svelte 5 com núcleo em Rust (Tauri v2), para Windows e
              Linux.
            </p>
          </header>
          <div class="setting-card">
            <div class="setting-row">
              <div class="setting-copy">
                <span class="line-label">Versão instalada</span>
                <span class="setting-sub">Aplicativo local, sem telemetria e com arquivos no seu disco.</span>
              </div>
              <span class="version">v{__APP_VERSION__}</span>
            </div>
          </div>
          <div class="links links--spaced">
            <button type="button" class="link" onclick={() => openExternal('https://pedronunes0z.github.io/open-winlin/')}>
              <ExternalLink size={12} strokeWidth={1.7} /> Site do projeto
            </button>
            <button type="button" class="link" onclick={() => openExternal('https://pedronunes0z.github.io/open-winlin/privacidade.html')}>
              Privacidade
            </button>
            <button type="button" class="link" onclick={() => openExternal('https://pedronunes0z.github.io/open-winlin/termos.html')}>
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
    color: var(--foreground);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 2px 7px;
    flex: none;
  }

  .setting-card {
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface-2);
    overflow: hidden;
  }

  .setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 13px 14px;
    border-bottom: 1px solid var(--border);
  }

  .setting-row:last-child {
    border-bottom: 0;
  }

  .setting-row--stack {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .setting-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .setting-sub {
    font-size: 11.5px;
    line-height: 1.45;
    color: var(--muted-foreground);
  }

  .field-group {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .field-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  @media (max-width: 560px) {
    .field-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .hint {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--muted-foreground);
  }

  .hint--inline {
    margin: 0;
  }

  .hint code {
    font-family: var(--font-mono);
    font-size: 10.5px;
    background: var(--muted);
    border-radius: 3px;
    padding: 1px 4px;
  }

  .line-label {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--foreground);
  }

  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .accent {
    width: 24px;
    height: 24px;
    border-radius: 6px;
    background: var(--swatch);
    border: 1px solid rgb(0 0 0 / 0.14);
    transition: transform 120ms ease;
  }

  .accent:hover {
    transform: scale(1.06);
  }

  .accent[data-active='true'] {
    outline: 2px solid var(--foreground);
    outline-offset: 2px;
  }

  .status {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    font-size: 11.5px;
    color: var(--muted-foreground);
  }

  .status .dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: var(--danger);
    flex: none;
  }

  .status[data-ok='true'] .dot {
    background: var(--accent);
  }

  .status-text {
    flex: 1;
    min-width: 0;
  }

  .refresh {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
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
    gap: 6px 14px;
    margin-top: 6px;
  }

  .links--spaced {
    margin-top: 12px;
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
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .custom-item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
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
    gap: 8px;
    align-items: flex-start;
  }

  .custom-form .field {
    width: 100%;
  }

  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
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
