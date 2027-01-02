<script lang="ts">
  import { tick } from 'svelte';
  import {
    Bell,
    Bold,
    FileDown,
    Heading2,
    Italic,
    List,
    ListChecks,
    ListOrdered,
    Plus,
    Printer,
    Quote,
    Redo2,
    RemoveFormatting,
    Search,
    StickyNote,
    Strikethrough,
    Trash2,
    Underline,
    Undo2,
    X,
  } from '@lucide/svelte';
  import { printNotePdf } from '$lib/export';
  import { modals } from '$lib/modals.svelte';
  import { isTauri, saveTextAs } from '$lib/native';
  import {
    formatNoteForDisk,
    isNoteHtmlEmpty,
    noteMatchesQuery,
    noteTextToHtml,
    noteTitleLabel,
    pushNoteSnapshot,
    sanitizeNoteHtml,
    type NoteSnapshot,
  } from '$lib/notes';
  import { store } from '$lib/workspace.svelte';
  import type { PaperColor } from '$lib/types';
  import { formatDateTime } from '$lib/utils';
  import Button from './ui/Button.svelte';

  const papers: { value: PaperColor; label: string; swatch: string }[] = [
    { value: 'cream', label: 'Papel', swatch: '#f3ecd8' },
    { value: 'rose', label: 'Rosa', swatch: '#f2e0e2' },
    { value: 'mint', label: 'Verde', swatch: '#dfeee1' },
    { value: 'sky', label: 'Azul', swatch: '#dfe9f2' },
    { value: 'lilac', label: 'Lilás', swatch: '#e8e2f1' },
    { value: 'sand', label: 'Areia', swatch: '#eee2cd' },
  ];

  const project = $derived(store.project);
  const note = $derived(store.activeNote);

  let noteQuery = $state('');
  const filteredNotes = $derived(project.notes.filter((item) => noteMatchesQuery(item, noteQuery)));

  let titleInput = $state<HTMLInputElement | null>(null);
  let editorEl = $state<HTMLDivElement | null>(null);
  let loadedNoteId: string | null = null;
  let editorEmpty = $state(true);

  let historyVersion = $state(0);
  const undoByNote = new Map<string, NoteSnapshot[]>();
  const redoByNote = new Map<string, NoteSnapshot[]>();
  let lastSnapshotAt = 0;

  const canUndo = $derived.by(() => {
    void historyVersion;
    return note ? (undoByNote.get(note.id)?.length ?? 0) > 0 : false;
  });
  const canRedo = $derived.by(() => {
    void historyVersion;
    return note ? (redoByNote.get(note.id)?.length ?? 0) > 0 : false;
  });

  let activeFormats = $state({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    heading: false,
    bullet: false,
    ordered: false,
    checklist: false,
    quote: false,
  });

  const isOverdue = (iso: string) => {
    if (!iso) return false;
    const time = new Date(iso).getTime();
    return Number.isFinite(time) && time < Date.now();
  };

  /* Carrega o HTML apenas ao trocar de nota, sem resetar o cursor durante a digitação. */
  $effect(() => {
    const current = note;
    const el = editorEl;
    if (!current || !el) {
      loadedNoteId = null;
      return;
    }
    if (loadedNoteId === current.id) return;
    loadedNoteId = current.id;
    const html = noteTextToHtml(current.text);
    el.innerHTML = html;
    editorEmpty = isNoteHtmlEmpty(html);
    updateActiveFormats();
  });

  $effect(() => {
    const onSelectionChange = () => updateActiveFormats();
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  });

  function recordHistory(force = false) {
    const current = note;
    if (!current) return;
    const now = Date.now();
    if (!force && now - lastSnapshotAt < 650) return;
    lastSnapshotAt = now;
    const currentStack = undoByNote.get(current.id) ?? [];
    const nextStack = pushNoteSnapshot(currentStack, { title: current.title, text: current.text });
    if (nextStack === currentStack) return;
    undoByNote.set(current.id, nextStack);
    redoByNote.set(current.id, []);
    historyVersion += 1;
  }

  function applySnapshot(snapshot: NoteSnapshot) {
    const current = note;
    if (!current) return;
    store.updateNote(current.id, { title: snapshot.title, text: snapshot.text });
    const el = editorEl;
    if (el) {
      const html = noteTextToHtml(snapshot.text);
      el.innerHTML = html;
      editorEmpty = isNoteHtmlEmpty(html);
    }
    updateActiveFormats();
  }

  function undoNote() {
    const current = note;
    if (!current) return;
    const undoStack = undoByNote.get(current.id) ?? [];
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return;
    undoByNote.set(current.id, undoStack.slice(0, -1));
    redoByNote.set(
      current.id,
      pushNoteSnapshot(redoByNote.get(current.id) ?? [], {
        title: current.title,
        text: current.text,
      }),
    );
    lastSnapshotAt = 0;
    historyVersion += 1;
    applySnapshot(previous);
  }

  function redoNote() {
    const current = note;
    if (!current) return;
    const redoStack = redoByNote.get(current.id) ?? [];
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    redoByNote.set(current.id, redoStack.slice(0, -1));
    undoByNote.set(
      current.id,
      pushNoteSnapshot(undoByNote.get(current.id) ?? [], {
        title: current.title,
        text: current.text,
      }),
    );
    lastSnapshotAt = 0;
    historyVersion += 1;
    applySnapshot(next);
  }

  async function exportNoteMarkdown() {
    const current = note;
    if (!current) return;
    const content = formatNoteForDisk(current);
    const base =
      noteTitleLabel(current.title)
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '') || 'nota';
    const fileName = `${base}.md`;
    if (isTauri) {
      const saved = await saveTextAs(content, fileName);
      if (saved) store.notify('Nota exportada em Markdown.');
      return;
    }
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    store.notify('Nota exportada em Markdown.');
  }

  async function exportNotePdf() {
    const current = note;
    if (!current) return;
    await printNotePdf({
      title: current.title,
      bodyHtml: noteTextToHtml(current.text),
      paper: current.paper,
      remindLabel: current.remindAt
        ? `${isOverdue(current.remindAt) ? 'Venceu em' : 'Lembrete para'} ${formatDateTime(current.remindAt)}`
        : undefined,
    });
  }

  function createNote() {
    noteQuery = '';
    store.addNote();
    void tick().then(() => titleInput?.focus());
  }

  function selectionAnchor(): HTMLElement | null {
    const el = editorEl;
    const sel = document.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return null;
    const node = sel.anchorNode;
    if (!node || !el.contains(node)) return null;
    return node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
  }

  function updateActiveFormats() {
    const el = editorEl;
    const anchor = selectionAnchor();
    if (!el || !anchor) {
      activeFormats = {
        bold: false,
        italic: false,
        underline: false,
        strike: false,
        heading: false,
        bullet: false,
        ordered: false,
        checklist: false,
        quote: false,
      };
      return;
    }
    const inChecklist = Boolean(anchor.closest('ul.note-checklist'));
    const cmd = (name: string) => {
      try {
        return document.queryCommandState(name);
      } catch {
        return false;
      }
    };
    activeFormats = {
      bold: cmd('bold'),
      italic: cmd('italic'),
      underline: cmd('underline'),
      strike: cmd('strikeThrough'),
      heading: Boolean(anchor.closest('h1, h2, h3')),
      bullet: !inChecklist && cmd('insertUnorderedList'),
      ordered: cmd('insertOrderedList'),
      checklist: inChecklist,
      quote: Boolean(anchor.closest('blockquote')),
    };
  }

  function syncFromEditor(record = false, force = false) {
    const current = note;
    const el = editorEl;
    if (!current || !el) return;
    const raw = el.innerHTML;
    const empty = isNoteHtmlEmpty(raw);
    editorEmpty = empty;
    const next = empty ? '' : raw;
    if (next !== current.text) {
      if (record) recordHistory(force);
      store.updateNote(current.id, { text: next });
    }
  }

  function placeCaretAtStart(node: Node) {
    const sel = document.getSelection();
    if (!sel) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function focusEditor() {
    editorEl?.focus();
    updateActiveFormats();
  }

  function execCommand(command: string, value?: string) {
    const el = editorEl;
    if (!el) return;
    recordHistory(true);
    el.focus();
    document.execCommand(command, false, value);
    syncFromEditor(false);
    updateActiveFormats();
  }

  function toggleHeading() {
    const el = editorEl;
    if (!el) return;
    recordHistory(true);
    el.focus();
    const anchor = selectionAnchor();
    const heading = anchor?.closest('h1, h2, h3');
    document.execCommand('formatBlock', false, heading ? 'p' : 'h2');
    syncFromEditor(false);
    updateActiveFormats();
  }

  function toggleQuote() {
    const el = editorEl;
    if (!el) return;
    recordHistory(true);
    el.focus();
    const anchor = selectionAnchor();
    const quote = anchor?.closest('blockquote');
    if (quote && el.contains(quote)) {
      const p = document.createElement('p');
      p.innerHTML = quote.innerHTML || '<br>';
      quote.replaceWith(p);
      placeCaretAtStart(p);
    } else {
      document.execCommand('formatBlock', false, 'blockquote');
    }
    syncFromEditor(false);
    updateActiveFormats();
  }

  function toggleList(kind: 'ul' | 'ol') {
    const el = editorEl;
    if (!el) return;
    recordHistory(true);
    el.focus();
    const anchor = selectionAnchor();
    const checklist = anchor?.closest('ul.note-checklist');
    if (kind === 'ul' && checklist && el.contains(checklist)) {
      checklist.classList.remove('note-checklist');
      for (const li of checklist.querySelectorAll('li')) li.removeAttribute('data-checked');
    } else {
      document.execCommand(kind === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
      const nextList = selectionAnchor()?.closest('ul');
      if (nextList?.classList.contains('note-checklist')) {
        nextList.classList.remove('note-checklist');
        for (const li of nextList.querySelectorAll('li')) li.removeAttribute('data-checked');
      }
    }
    syncFromEditor(false);
    updateActiveFormats();
  }

  function toggleChecklist() {
    const el = editorEl;
    if (!el) return;
    recordHistory(true);
    el.focus();
    const anchor = selectionAnchor();
    const existingChecklist = anchor?.closest('ul.note-checklist');
    if (existingChecklist && el.contains(existingChecklist)) {
      const fragment = document.createDocumentFragment();
      let firstParagraph: HTMLParagraphElement | null = null;
      for (const li of existingChecklist.querySelectorAll('li')) {
        const p = document.createElement('p');
        p.innerHTML = li.innerHTML || '<br>';
        if (!firstParagraph) firstParagraph = p;
        fragment.appendChild(p);
      }
      existingChecklist.replaceWith(fragment);
      if (firstParagraph) placeCaretAtStart(firstParagraph);
      syncFromEditor(false);
      updateActiveFormats();
      return;
    }

    const existingList = anchor?.closest('ul, ol');
    if (existingList && el.contains(existingList)) {
      if (existingList.tagName === 'OL') {
        const ul = document.createElement('ul');
        ul.className = 'note-checklist';
        ul.innerHTML = existingList.innerHTML;
        for (const li of ul.querySelectorAll('li')) li.setAttribute('data-checked', 'false');
        existingList.replaceWith(ul);
        const first = ul.querySelector('li');
        if (first) placeCaretAtStart(first);
      } else {
        existingList.classList.add('note-checklist');
        for (const li of existingList.querySelectorAll('li')) {
          if (!li.hasAttribute('data-checked')) li.setAttribute('data-checked', 'false');
        }
      }
      syncFromEditor(false);
      updateActiveFormats();
      return;
    }

    document.execCommand('insertUnorderedList');
    const created = selectionAnchor()?.closest('ul');
    if (created && el.contains(created)) {
      created.classList.add('note-checklist');
      for (const li of created.querySelectorAll('li')) li.setAttribute('data-checked', 'false');
    }
    syncFromEditor(false);
    updateActiveFormats();
  }

  function clearFormatting() {
    const el = editorEl;
    if (!el) return;
    recordHistory(true);
    el.focus();
    document.execCommand('removeFormat');
    const anchor = selectionAnchor();
    const heading = anchor?.closest('h1, h2, h3');
    if (heading && el.contains(heading)) document.execCommand('formatBlock', false, 'p');
    const quote = anchor?.closest('blockquote');
    if (quote && el.contains(quote)) {
      const p = document.createElement('p');
      p.innerHTML = quote.innerHTML || '<br>';
      quote.replaceWith(p);
      placeCaretAtStart(p);
    }
    syncFromEditor(false);
    updateActiveFormats();
  }

  function onEditorClick(event: MouseEvent) {
    const target = event.target as HTMLElement | null;
    const li = target?.closest('ul.note-checklist > li') as HTMLElement | null;
    if (!li || !editorEl?.contains(li)) return;
    const rect = li.getBoundingClientRect();
    if (event.clientX >= rect.left && event.clientX <= rect.left + 24) {
      event.preventDefault();
      recordHistory(true);
      li.dataset.checked = li.dataset.checked === 'true' ? 'false' : 'true';
      syncFromEditor(false);
    }
  }

  function onEditorKeyDown(event: KeyboardEvent) {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && key === 'z') {
      event.preventDefault();
      event.stopPropagation();
      if (event.shiftKey) redoNote();
      else undoNote();
      return;
    }
    if (mod && key === 'y') {
      event.preventDefault();
      event.stopPropagation();
      redoNote();
      return;
    }
    if (mod && key === 'b') {
      event.preventDefault();
      event.stopPropagation();
      execCommand('bold');
      return;
    }
    if (mod && key === 'i') {
      event.preventDefault();
      event.stopPropagation();
      execCommand('italic');
      return;
    }
    if (mod && key === 'u') {
      event.preventDefault();
      event.stopPropagation();
      execCommand('underline');
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      const prevLi = selectionAnchor()?.closest('ul.note-checklist > li') as HTMLElement | null;
      if (prevLi) {
        queueMicrotask(() => {
          const nextLi = selectionAnchor()?.closest('ul.note-checklist > li') as HTMLElement | null;
          if (nextLi && nextLi !== prevLi) {
            nextLi.dataset.checked = 'false';
            syncFromEditor(false);
          }
        });
      }
    }
  }

  function onEditorPaste(event: ClipboardEvent) {
    event.preventDefault();
    recordHistory(true);
    const html = event.clipboardData?.getData('text/html');
    const plain = event.clipboardData?.getData('text/plain') ?? '';
    if (html) {
      document.execCommand('insertHTML', false, sanitizeNoteHtml(html));
    } else if (plain) {
      document.execCommand('insertText', false, plain);
    }
    syncFromEditor(false);
    updateActiveFormats();
  }
</script>

<div class="view">
  <header class="view-head">
    <div>
      <h2>Notas e lembretes</h2>
      <p>{project.notes.length} {project.notes.length === 1 ? 'nota' : 'notas'} neste projeto</p>
    </div>
    <Button variant="primary" size="sm" onclick={createNote}>
      <Plus size={14} strokeWidth={2} /> Nova nota
    </Button>
  </header>

  {#if project.notes.length === 0}
    <div class="empty">
      <div class="empty-mark"><StickyNote size={22} strokeWidth={1.4} /></div>
      <h3>Sem notas por aqui</h3>
      <p>Guarde uma ideia solta, um lembrete ou um rascunho que ainda não virou arquivo.</p>
      <Button variant="primary" onclick={createNote}>Criar a primeira nota</Button>
    </div>
  {:else}
    <div class="layout">
      <aside class="list" aria-label="Notas">
        <div class="note-search">
          <Search size={12} strokeWidth={1.9} />
          <input
            type="search"
            class="note-search-input"
            placeholder="Buscar notas…"
            aria-label="Buscar notas por título ou conteúdo"
            bind:value={noteQuery}
          />
          {#if noteQuery}
            <button
              type="button"
              class="note-search-clear"
              aria-label="Limpar busca"
              onclick={() => (noteQuery = '')}
            >
              <X size={11} strokeWidth={2} />
            </button>
          {/if}
        </div>
        {#if filteredNotes.length === 0}
          <p class="list-empty">Nenhuma nota encontrada.</p>
        {:else}
          {#each filteredNotes as item (item.id)}
            <button
              type="button"
              class="list-row"
              data-paper={item.paper}
              data-active={note?.id === item.id}
              onclick={() => store.selectNote(item.id)}
            >
              <span class="list-title">{noteTitleLabel(item.title)}</span>
              {#if item.remindAt}
                <span
                  class="list-remind-dot"
                  data-overdue={isOverdue(item.remindAt)}
                  title={`Lembrete: ${formatDateTime(item.remindAt)}`}
                  aria-label={`Lembrete para ${formatDateTime(item.remindAt)}`}
                >
                  <Bell size={11} strokeWidth={1.9} />
                </span>
              {/if}
            </button>
          {/each}
        {/if}
      </aside>

      {#if note}
        <section class="sheet-wrap">
          <div class="sheet-tools">
            <div class="formats" role="toolbar" aria-label="Formatação da nota">
              <button
                type="button"
                title="Desfazer (Ctrl+Z)"
                aria-label="Desfazer"
                disabled={!canUndo}
                onmousedown={(event) => event.preventDefault()}
                onclick={undoNote}
              >
                <Undo2 size={13} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                title="Refazer (Ctrl+Shift+Z)"
                aria-label="Refazer"
                disabled={!canRedo}
                onmousedown={(event) => event.preventDefault()}
                onclick={redoNote}
              >
                <Redo2 size={13} strokeWidth={1.9} />
              </button>
              <span class="tool-sep tool-sep--inner" aria-hidden="true"></span>
              <button
                type="button"
                title="Negrito (Ctrl+B)"
                aria-label="Negrito"
                aria-pressed={activeFormats.bold}
                data-active={activeFormats.bold}
                onmousedown={(event) => event.preventDefault()}
                onclick={() => execCommand('bold')}
              >
                <Bold size={13} strokeWidth={2} />
              </button>
              <button
                type="button"
                title="Itálico (Ctrl+I)"
                aria-label="Itálico"
                aria-pressed={activeFormats.italic}
                data-active={activeFormats.italic}
                onmousedown={(event) => event.preventDefault()}
                onclick={() => execCommand('italic')}
              >
                <Italic size={13} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                title="Sublinhado (Ctrl+U)"
                aria-label="Sublinhado"
                aria-pressed={activeFormats.underline}
                data-active={activeFormats.underline}
                onmousedown={(event) => event.preventDefault()}
                onclick={() => execCommand('underline')}
              >
                <Underline size={13} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                title="Tachado"
                aria-label="Tachado"
                aria-pressed={activeFormats.strike}
                data-active={activeFormats.strike}
                onmousedown={(event) => event.preventDefault()}
                onclick={() => execCommand('strikeThrough')}
              >
                <Strikethrough size={13} strokeWidth={1.9} />
              </button>
              <span class="tool-sep tool-sep--inner" aria-hidden="true"></span>
              <button
                type="button"
                title="Título de seção"
                aria-label="Título de seção"
                aria-pressed={activeFormats.heading}
                data-active={activeFormats.heading}
                onmousedown={(event) => event.preventDefault()}
                onclick={toggleHeading}
              >
                <Heading2 size={13} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                title="Lista com marcadores"
                aria-label="Lista com marcadores"
                aria-pressed={activeFormats.bullet}
                data-active={activeFormats.bullet}
                onmousedown={(event) => event.preventDefault()}
                onclick={() => toggleList('ul')}
              >
                <List size={13} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                title="Lista numerada"
                aria-label="Lista numerada"
                aria-pressed={activeFormats.ordered}
                data-active={activeFormats.ordered}
                onmousedown={(event) => event.preventDefault()}
                onclick={() => toggleList('ol')}
              >
                <ListOrdered size={13} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                title="Lista de tarefas"
                aria-label="Lista de tarefas"
                aria-pressed={activeFormats.checklist}
                data-active={activeFormats.checklist}
                onmousedown={(event) => event.preventDefault()}
                onclick={toggleChecklist}
              >
                <ListChecks size={13} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                title="Citação"
                aria-label="Citação"
                aria-pressed={activeFormats.quote}
                data-active={activeFormats.quote}
                onmousedown={(event) => event.preventDefault()}
                onclick={toggleQuote}
              >
                <Quote size={13} strokeWidth={1.8} />
              </button>
              <span class="tool-sep tool-sep--inner" aria-hidden="true"></span>
              <button
                type="button"
                title="Limpar formatação"
                aria-label="Limpar formatação"
                onmousedown={(event) => event.preventDefault()}
                onclick={clearFormatting}
              >
                <RemoveFormatting size={13} strokeWidth={1.8} />
              </button>
            </div>
            <span class="tool-sep" aria-hidden="true"></span>
            <div class="papers" role="group" aria-label="Cor do papel">
              {#each papers as paper (paper.value)}
                <button
                  type="button"
                  class="paper-swatch"
                  style:--swatch={paper.swatch}
                  data-active={note.paper === paper.value}
                  title={paper.label}
                  aria-label={paper.label}
                  onclick={() => store.updateNote(note.id, { paper: paper.value })}
                ></button>
              {/each}
            </div>
            <span class="tool-sep" aria-hidden="true"></span>
            <label class="remind">
              <Bell size={12} strokeWidth={1.7} />
              <input
                type="datetime-local"
                value={note.remindAt}
                aria-label="Lembrete"
                onchange={(event) => {
                  const input = event.currentTarget as HTMLInputElement;
                  store.updateNote(note.id, { remindAt: input.value });
                }}
              />
            </label>
            <div class="tool-end">
              <button
                type="button"
                class="tool-action"
                title="Exportar nota como Markdown (.md)"
                aria-label="Exportar nota como Markdown"
                onclick={() => void exportNoteMarkdown()}
              >
                <FileDown size={13} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                class="tool-action"
                title="Imprimir ou salvar nota em PDF"
                aria-label="Imprimir ou salvar nota em PDF"
                onclick={() => void exportNotePdf()}
              >
                <Printer size={13} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                class="delete"
                title="Excluir nota"
                aria-label="Excluir nota"
                onclick={() =>
                  modals.ask({
                    title: 'Excluir nota?',
                    message: 'O texto desta nota será perdido.',
                    confirmLabel: 'Excluir nota',
                    action: () => store.deleteNote(note.id),
                  })}
              >
                <Trash2 size={13} strokeWidth={1.7} />
              </button>
            </div>
          </div>

          <div class="paper" data-paper={note.paper}>
            <div class="paper-gutter" aria-hidden="true"></div>
            <div class="paper-content">
              <div class="paper-head">
                <input
                  bind:this={titleInput}
                  class="note-title-input"
                  type="text"
                  placeholder="Título da nota"
                  aria-label="Título da nota"
                  value={note.title}
                  oninput={(event) => {
                    const value = (event.currentTarget as HTMLInputElement).value;
                    recordHistory(false);
                    store.updateNote(note.id, { title: value });
                  }}
                  onkeydown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      focusEditor();
                    }
                  }}
                />
              </div>
              <div class="paper-body">
                <div
                  bind:this={editorEl}
                  class="note-editor selectable"
                  contenteditable="true"
                  role="textbox"
                  tabindex="0"
                  aria-multiline="true"
                  aria-label="Conteúdo da nota"
                  data-empty={editorEmpty}
                  data-placeholder="Escreva sua nota aqui…"
                  oninput={() => syncFromEditor(true, false)}
                  onclick={onEditorClick}
                  onkeydown={onEditorKeyDown}
                  onpaste={onEditorPaste}
                  onfocus={updateActiveFormats}
                ></div>
              </div>
            </div>
          </div>

          {#if note.remindAt}
            <p class="remind-note" data-overdue={isOverdue(note.remindAt)}>
              {isOverdue(note.remindAt) ? 'Venceu em' : 'Lembrete para'} {formatDateTime(note.remindAt)}
            </p>
          {/if}
        </section>
      {/if}
    </div>
  {/if}
</div>

<style>
  .view {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    background: var(--surface);
  }

  .view-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    padding: 18px 24px 14px;
    border-bottom: 1px solid var(--border);
    flex: none;
  }

  .view-head h2 {
    margin: 0;
    font-family: var(--font-serif);
    font-size: 21px;
    font-weight: 500;
    letter-spacing: -0.015em;
  }

  .view-head p {
    margin: 2px 0 0;
    font-size: 11.5px;
    color: var(--muted-foreground);
  }

  .layout {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  /* Paleta compartilhada entre os cartões da lista e a folha aberta. */
  [data-paper='cream'] {
    --paper-bg: #f6f0dd;
    --paper-ink: #2b2a20;
    --paper-margin: rgb(190 70 60 / 0.34);
  }

  [data-paper='rose'] {
    --paper-bg: #f5e3e4;
    --paper-ink: #332527;
    --paper-margin: rgb(185 68 82 / 0.3);
  }

  [data-paper='mint'] {
    --paper-bg: #e3f0e5;
    --paper-ink: #1f2f25;
    --paper-margin: rgb(180 72 64 / 0.28);
  }

  [data-paper='sky'] {
    --paper-bg: #e3edf5;
    --paper-ink: #1e2c36;
    --paper-margin: rgb(185 72 66 / 0.28);
  }

  [data-paper='lilac'] {
    --paper-bg: #ebe5f3;
    --paper-ink: #292434;
    --paper-margin: rgb(185 70 84 / 0.28);
  }

  [data-paper='sand'] {
    --paper-bg: #f0e4cf;
    --paper-ink: #31291d;
    --paper-margin: rgb(188 70 58 / 0.32);
  }

  :global([data-theme='dark']) [data-paper='cream'] {
    --paper-bg: #2f2c22;
    --paper-ink: #eee8d5;
    --paper-margin: rgb(232 130 118 / 0.32);
  }

  :global([data-theme='dark']) [data-paper='rose'] {
    --paper-bg: #3a2629;
    --paper-ink: #f2e1e3;
    --paper-margin: rgb(232 130 138 / 0.3);
  }

  :global([data-theme='dark']) [data-paper='mint'] {
    --paper-bg: #223328;
    --paper-ink: #dfeee2;
    --paper-margin: rgb(224 128 118 / 0.28);
  }

  :global([data-theme='dark']) [data-paper='sky'] {
    --paper-bg: #22303b;
    --paper-ink: #deeaf3;
    --paper-margin: rgb(226 128 118 / 0.28);
  }

  :global([data-theme='dark']) [data-paper='lilac'] {
    --paper-bg: #2f283c;
    --paper-ink: #ebe4f4;
    --paper-margin: rgb(228 128 140 / 0.28);
  }

  :global([data-theme='dark']) [data-paper='sand'] {
    --paper-bg: #362c20;
    --paper-ink: #f0e4d2;
    --paper-margin: rgb(232 130 118 / 0.3);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 7px;
    width: 244px;
    flex: none;
    border-right: 1px solid var(--border);
    overflow-y: auto;
    padding: 10px;
    background: var(--surface-2);
  }

  .note-search {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 7px;
    margin-bottom: 4px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    color: var(--muted-foreground);
    flex: none;
  }

  .note-search:focus-within {
    border-color: var(--accent);
  }

  .note-search-input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--foreground);
    font-size: 11.5px;
  }

  .note-search-clear {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    color: var(--muted-foreground);
  }

  .note-search-clear:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .list-empty {
    margin: 10px 4px;
    font-size: 11.5px;
    color: var(--muted-foreground);
    text-align: center;
  }

  /* Cartão estilizado como miniatura do próprio papel, exibindo só o título. */
  .list-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    padding: 10px 12px 10px 22px;
    border-radius: 5px;
    border: 1px solid color-mix(in srgb, var(--paper-ink) 15%, transparent);
    background-color: var(--paper-bg);
    background-image:
      linear-gradient(
        to right,
        transparent 13px,
        var(--paper-margin) 13px,
        var(--paper-margin) 14px,
        transparent 14px
      ),
      repeating-linear-gradient(
        to bottom,
        transparent 0 21px,
        color-mix(in srgb, var(--paper-ink) 14%, transparent) 21px 22px
      );
    color: var(--paper-ink);
    text-align: left;
    box-shadow: 0 1px 2px rgb(20 24 20 / 0.08);
    transition:
      transform 120ms ease,
      border-color 120ms ease,
      box-shadow 120ms ease;
  }

  .list-row:hover {
    transform: translateY(-1px);
    border-color: color-mix(in srgb, var(--paper-ink) 28%, transparent);
  }

  .list-row[data-active='true'] {
    border-color: var(--accent);
    box-shadow:
      0 0 0 1px var(--accent),
      0 8px 18px -14px rgb(20 24 20 / 0.45);
  }

  .list-title {
    flex: 1;
    min-width: 0;
    font-family: var(--font-serif);
    font-size: 13.5px;
    font-weight: 500;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .list-remind-dot {
    display: grid;
    place-items: center;
    flex: none;
    color: color-mix(in srgb, var(--paper-ink) 62%, transparent);
  }

  .list-remind-dot[data-overdue='true'] {
    color: var(--danger);
  }

  .sheet-wrap {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 14px 24px 28px;
    overflow-y: auto;
  }

  .sheet-tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    width: 100%;
    max-width: 760px;
    margin-bottom: 12px;
    flex: none;
  }

  .formats {
    display: flex;
    align-items: center;
    gap: 1px;
    padding: 2px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface-2);
  }

  .formats button {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 4px;
    color: var(--muted-foreground);
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .formats button:hover:not(:disabled) {
    background: var(--muted);
    color: var(--foreground);
  }

  .formats button[data-active='true'] {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .tool-sep {
    width: 1px;
    height: 16px;
    background: var(--border);
    flex: none;
  }

  .tool-sep--inner {
    height: 14px;
    margin: 0 2px;
  }

  .papers {
    display: flex;
    gap: 5px;
  }

  .paper-swatch {
    width: 16px;
    height: 16px;
    border-radius: 4px;
    background: var(--swatch);
    border: 1px solid rgb(0 0 0 / 0.14);
  }

  .paper-swatch[data-active='true'] {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .remind {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted-foreground);
  }

  .remind input {
    height: 26px;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: 5px;
    background: var(--surface);
    color: var(--foreground);
    font-family: var(--font-mono);
    font-size: 10.5px;
  }

  .tool-end {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
  }

  .formats button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .tool-action {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 5px;
    color: var(--muted-foreground);
  }

  .tool-action:hover {
    background: var(--muted);
    color: var(--foreground);
  }

  .delete {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 5px;
    color: var(--muted-foreground);
  }

  .delete:hover {
    background: var(--danger-soft);
    color: var(--danger);
  }

  /* Papel pautado: entrelinha fixa de 30px alinhada tanto no claro quanto no escuro. */
  .paper {
    --line: 30px;
    --rule-color: color-mix(in srgb, var(--paper-ink) 20%, transparent);
    position: relative;
    display: flex;
    width: 100%;
    max-width: 760px;
    min-height: 420px;
    margin-bottom: 12px;
    border-radius: 5px;
    border: 1px solid color-mix(in srgb, var(--paper-ink) 16%, transparent);
    background-color: var(--paper-bg);
    color: var(--paper-ink);
    box-shadow:
      0 1px 2px rgb(20 24 20 / 0.1),
      0 24px 40px -30px rgb(20 24 20 / 0.55);
    overflow: hidden;
  }

  .paper-gutter {
    position: relative;
    z-index: 1;
    flex: none;
    width: 38px;
    background: linear-gradient(
      to right,
      transparent 31px,
      var(--paper-margin) 31px,
      var(--paper-margin) 32px,
      transparent 32px
    );
  }

  .paper-content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .paper-head {
    display: flex;
    align-items: center;
    padding: 16px 26px 10px 16px;
    border-bottom: 1.5px solid color-mix(in srgb, var(--paper-ink) 24%, transparent);
  }

  .note-title-input {
    width: 100%;
    padding: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--paper-ink);
    font-family: var(--font-serif);
    font-size: 21px;
    font-weight: 500;
    line-height: 1.25;
    letter-spacing: -0.01em;
    caret-color: var(--accent);
  }

  .note-title-input::placeholder {
    color: color-mix(in srgb, var(--paper-ink) 40%, transparent);
  }

  .paper-body {
    position: relative;
    flex: 1;
    min-height: 330px;
    background-image: repeating-linear-gradient(
      to bottom,
      transparent 0 calc(var(--line) - 1px),
      var(--rule-color) calc(var(--line) - 1px) var(--line)
    );
  }

  .note-editor {
    position: relative;
    z-index: 1;
    min-height: 330px;
    padding: 0 26px 30px 16px;
    color: var(--paper-ink);
    font-family: var(--font-serif);
    font-size: 16px;
    line-height: var(--line);
    outline: none;
    caret-color: var(--accent);
    overflow-wrap: break-word;
  }

  .note-editor[data-empty='true']::before {
    content: attr(data-placeholder);
    position: absolute;
    left: 16px;
    top: 0;
    color: color-mix(in srgb, var(--paper-ink) 42%, transparent);
    pointer-events: none;
  }

  .note-editor :global(p),
  .note-editor :global(div) {
    margin: 0;
    min-height: var(--line);
    line-height: var(--line);
  }

  .note-editor :global(h1),
  .note-editor :global(h2),
  .note-editor :global(h3) {
    margin: 0;
    font-family: var(--font-serif);
    font-size: 19px;
    font-weight: 600;
    line-height: var(--line);
    color: var(--paper-ink);
  }

  .note-editor :global(blockquote) {
    margin: 0;
    padding-left: 12px;
    border-left: 2.5px solid var(--paper-margin);
    font-style: italic;
    opacity: 0.88;
    line-height: var(--line);
  }

  .note-editor :global(ul),
  .note-editor :global(ol) {
    margin: 0;
    padding-left: 22px;
  }

  .note-editor :global(ul) {
    list-style: disc outside;
  }

  .note-editor :global(ol) {
    list-style: decimal outside;
  }

  .note-editor :global(li) {
    margin: 0;
    line-height: var(--line);
  }

  .note-editor :global(ul.note-checklist) {
    list-style: none;
    padding-left: 0;
  }

  .note-editor :global(ul.note-checklist > li) {
    position: relative;
    padding-left: 24px;
  }

  .note-editor :global(ul.note-checklist > li::before) {
    content: '';
    position: absolute;
    left: 1px;
    top: 7.5px;
    width: 14px;
    height: 14px;
    border-radius: 3.5px;
    border: 1.5px solid color-mix(in srgb, var(--paper-ink) 45%, transparent);
    background-color: color-mix(in srgb, var(--paper-bg) 75%, #fff);
    cursor: pointer;
    transition:
      background-color 120ms ease,
      border-color 120ms ease;
  }

  :global([data-theme='dark']) .note-editor :global(ul.note-checklist > li::before) {
    background-color: rgb(0 0 0 / 0.18);
  }

  .note-editor :global(ul.note-checklist > li[data-checked='true']) {
    text-decoration: line-through;
    opacity: 0.6;
  }

  .note-editor :global(ul.note-checklist > li[data-checked='true']::before) {
    border-color: var(--accent);
    background-color: var(--accent);
    background-image: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2016%2016'%3E%3Cpath%20d='M3.6%208.4l2.9%202.9%205.9-6.4'%20fill='none'%20stroke='%23f7fbf4'%20stroke-width='2.2'%20stroke-linecap='round'%20stroke-linejoin='round'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: center;
    background-size: 10px 10px;
  }

  :global([data-theme='dark']) .note-editor :global(ul.note-checklist > li[data-checked='true']::before) {
    background-image: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2016%2016'%3E%3Cpath%20d='M3.6%208.4l2.9%202.9%205.9-6.4'%20fill='none'%20stroke='%230e1a13'%20stroke-width='2.2'%20stroke-linecap='round'%20stroke-linejoin='round'/%3E%3C/svg%3E");
  }

  .remind-note {
    width: 100%;
    max-width: 760px;
    margin: 0;
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--muted-foreground);
  }

  .remind-note[data-overdue='true'] {
    color: var(--danger);
  }

  .empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 40px;
    text-align: center;
  }

  .empty-mark {
    display: grid;
    place-items: center;
    width: 46px;
    height: 46px;
    border-radius: 12px;
    background: var(--accent-soft);
    color: var(--accent);
  }

  .empty h3 {
    margin: 4px 0 0;
    font-family: var(--font-serif);
    font-size: 20px;
    font-weight: 500;
  }

  .empty p {
    margin: 0 0 6px;
    max-width: 40ch;
    font-size: 12.5px;
    color: var(--muted-foreground);
  }

  @media (max-width: 720px) {
    .layout {
      flex-direction: column;
    }

    .list {
      width: 100%;
      max-height: 150px;
      border-right: 0;
      border-bottom: 1px solid var(--border);
    }

    .sheet-wrap {
      padding: 12px 14px 20px;
    }
  }
</style>
