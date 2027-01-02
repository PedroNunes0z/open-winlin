<p align="center">
  <img src="docs/assets/mark.svg" alt="Open Winlin — editor de Markdown e arquivos de texto offline para Windows e Linux" width="96" height="96">
</p>

<h1 align="center">Open Winlin</h1>

<p align="center">
  <b>Editor de Markdown e arquivos de texto offline, gratuito e open source</b> para Windows e Linux.<br>
  Abra, edite e valide <b>Markdown, TXT, CSV, JSON, XML e YAML</b> com prévia lado a lado,<br>
  biblioteca de APIs, notas, quadro de tarefas e <b>IA local com Ollama</b> — sem nuvem e sem telemetria.
</p>

<p align="center">
  <a href="https://github.com/PedroNunes0z/open-winlin/releases/latest"><img src="https://img.shields.io/github/v/release/PedroNunes0z/open-winlin?style=flat-square&label=release" alt="Última versão do Open Winlin"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-2ea44f?style=flat-square" alt="Licença MIT"></a>
  <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2">
  <img src="https://img.shields.io/badge/Svelte-5-FF3E00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5">
  <img src="https://img.shields.io/badge/Rust-000?style=flat-square&logo=rust&logoColor=white" alt="Rust">
  <img src="https://img.shields.io/badge/Windows%20%7C%20Linux-0078D4?style=flat-square" alt="Editor de texto para Windows e Linux">
  <img src="https://img.shields.io/badge/100%25%20local-2ea44f?style=flat-square" alt="Editor 100% offline">
</p>

> **Palavras-chave:** editor de Markdown offline · editor de texto gratuito para Windows e Linux · visualizador e validador de JSON, XML, YAML e CSV · app de notas local · editor com IA offline (Ollama) · alternativa open source a editores de texto pagos.

---

## O que é o Open Winlin

O **Open Winlin** é um **editor de texto e Markdown local** para quem trabalha com documentação, prompts, dados e anotações. Ele reúne em um só aplicativo desktop: **editor Markdown com prévia em tempo real**, **visualizador de CSV, JSON, XML e YAML com validação**, **organizador de projetos e anexos**, **bloco de notas**, **quadro de tarefas** e **IA local opcional** via Ollama.

Diferente de editores que dependem da internet, tudo fica no seu computador: seus arquivos, backups e histórico de versões não saem da máquina. O app roda em **Tauri v2** — interface em **Svelte 5 + TypeScript** e núcleo em **Rust** — com binário pequeno e baixo consumo de memória. Disponível para **Windows 10/11 e Linux**, distribuído sob **licença MIT**.

**Ideal para:** desenvolvedores e analistas de dados, redatores e criadores de conteúdo, estudantes, pesquisadores e qualquer pessoa que prefira um **editor de texto offline** sem cadastro, sem assinatura e sem sincronização obrigatória.

> O backup em nuvem foi removido. O backup agora é um **`.json` local** exportado por você, além do arquivo do workspace e das cópias automáticas; backups antigos continuam sendo importados.

## Recursos principais

- **Editor de Markdown completo** — prévia formatada lado a lado (GFM, tabelas, tarefas, realce de código e KaTeX), sumário lateral clicável, tarefas que gravam `[x]`/`[ ]` no documento, diagramas Mermaid e exportação para **HTML ou PDF**;
- **Pré-formatação ao digitar** — títulos, ênfase, código, links, listas e citações já aparecem formatados no Markdown, sem esconder os marcadores nem trocar a prévia;
- **Barra de formatação Markdown** — negrito, itálico, títulos (H1–H3), código inline e em bloco, link, lista e citação, com atalhos; o botão acende no formato em que o cursor está e clicar de novo desfaz;
- **Suporte a múltiplos formatos** — `.md`, `.txt`, `.csv`, `.json`, `.xml` e `.yaml`, com numeração de linhas;
- **Visualizador e validador de dados** — CSV em tabela com ordenação, filtro, edição de células e exportação da visão; JSON/XML/YAML com validação de sintaxe, realce, árvore recolhível, formatar/minificar, consultas (**JSONPath/XPath**) e validação por **JSON Schema ou XSD**;
- **Projetos e arquivos** — árvore por projeto, abas de trabalho, renomear, excluir, mover e buscar;
- **Anexos** — texto, imagem, PDF, áudio e vídeo (até 50 MB), além de **DOCX, XLSX, EPUB e ZIP** com prévia legível; arraste, solte ou cole arquivos, com miniatura na barra lateral e referência por `@`;
- **Busca e substituição** — localizar e substituir (`Ctrl+F` / `Ctrl+H`) com contagem de ocorrências e diferença entre maiúsculas, busca em todos os arquivos do projeto (`Ctrl+Shift+F`), ir para linha (`Ctrl+G`), formatar documento (`Alt+Shift+F`) e duplicar/mover linhas;
- **Bibliotecas** — anexos, pastas de referência, APIs, IDEs e sites reunidos em uma seção com grupos que podem ser recolhidos e expandidos;
- **Organização por pastas** — selecione uma pasta na barra lateral e os botões de nova pasta e novo arquivo (`Ctrl+N`) criam dentro dela;
- **Quadro de tarefas (kanban)** — post-its arrastáveis entre colunas configuráveis (criar, renomear e excluir), com reordenação por arraste, teclado (`Alt+setas`) ou menu de contexto;
- **Quadro livre (tela infinita)** — rascunhos à mão livre com lápis, caneta, marcador, marca-texto e borracha, formas geométricas e blocos de diagrama com cores de borda e preenchimento separadas, textos editáveis (fonte, tamanho, negrito e alinhamento), setas ligadas aos blocos, imagens por arquivo, arraste ou colagem, seleção em área com mover, duplicar, copiar/colar entre projetos, ordenar e excluir vários itens, grade de linhas e colunas, ímã de alinhamento, redimensionamento proporcional com `Shift`, pan/zoom, divisão de traços longos, culling por área visível, exportação em PNG e SVG, atalhos, desfazer/refazer e menu de contexto;
- **Notas e lembretes** — editor visual de notas com título próprio, busca por título e conteúdo, folha pautada na cor do papel, desfazer/refazer, negrito, itálico, sublinhado, tachado, títulos de seção, listas (marcadores, numerada e de tarefas), citação, exportação em Markdown/PDF e data/hora de lembrete;
- **Sugestões de palavras** — o editor aprende as palavras mais usadas em `word-frequency.json` e autocompleta enquanto você digita (`↑`/`↓` navegam, `Tab` aceita, `Esc` fecha);
- **Arquivos por projeto** — cada projeto ganha uma pasta em `projects/` com os arquivos de texto, notas em Markdown, `projeto.json` e versões anteriores em `historico/`;
- **IA local opcional (Ollama)** — sugestões de continuação (`Ctrl+Espaço`) e ações de *Reduzir*, *Aumentar* e *Gramática* sobre o texto selecionado, sem enviar nada para servidores externos;
- **Skills do `.agents`** — gerencia as skills de `~/.agents/skills`: adiciona por `.md`, pasta ou `.zip`, abre o `SKILL.md`, mostra a pasta e remove; e descobre novas no índice do skills.sh;
- **Tema claro e escuro** com seis cores de destaque, layout responsivo e desempenho estável em WebKitGTK/Wayland;
- **Workspace salvo automaticamente** em arquivo no desktop, com exportar/restaurar em `.json`.

## Por que escolher o Open Winlin

- **100% offline e privado** — funciona sem internet; nenhum texto, anexo ou chave de API é enviado para a nuvem;
- **Gratuito e open source** — licença MIT, código aberto para estudar, modificar e redistribuir;
- **Leve e nativo em aparência** — Tauri v2 usa a WebView do sistema (WebView2 no Windows, WebKitGTK no Linux), sem embutir um navegador inteiro;
- **Tudo em um só lugar** — editor Markdown, validador de JSON/XML/YAML/CSV, notas, kanban, anexos e IA local no mesmo app;
- **Sem cadastro, sem assinatura e sem telemetria** — você instala e usa;
- **Feito para desktop** — atalhos de teclado, múltiplos projetos e organização em pastas locais.

## Tecnologias

| Camada | O que é usado |
| --- | --- |
| Shell nativo | [Tauri v2](https://v2.tauri.app/) (WebView2 / WebKitGTK) |
| Lógica de sistema | Rust (`src-tauri/src/lib.rs`) — arquivos, diálogos, Ollama |
| Interface | Svelte 5 (runes) + TypeScript |
| Estilo | Tailwind CSS v4 com tokens no padrão shadcn (CSS variables) e primitivas próprias em `src/lib/components/ui` |
| Markdown | `marked`, `highlight.js`, `katex`, `dompurify` |
| Formatos e validação | `papaparse` (CSV), `fast-xml-parser` (XML), `js-yaml` (YAML), `jsonc-parser` (JSON), `ajv` (JSON Schema), `libxml2-wasm` (XSD) |
| Anexos e exportação | `mammoth` (DOCX), `@e965/xlsx` (XLSX), `epubjs` (EPUB), `jszip` (ZIP), `pdfjs-dist` (PDF), `mermaid` (diagramas) |
| IA local | [Ollama](https://ollama.com/) — modelo padrão `qwen2.5-coder:1.5b` |

## Desenvolvimento

Requer **Node.js 20+**.

```bash
npm install
npm run check        # svelte-check (tipos e acessibilidade)
npm run build        # gera dist/
```

Os comandos do Vite (`npm run dev`, `npm run preview`) servem só para inspecionar a interface: sem o shell do Tauri não há acesso ao sistema, e o aplicativo não funciona no navegador.

## Como instalar e rodar o aplicativo (desktop)

Requisitos:

1. **Node.js 20+** e **Rust estável** (1.77+);
2. **Windows:** WebView2 (já vem no Windows 10/11) e *Build Tools* do Visual Studio (C++);
3. **Linux:** `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf` e o *build-essential*.

```bash
npm install
npm run tauri:dev     # abre a janela do app com recarregamento
npm run tauri:build   # gera instaladores em src-tauri/target/release/bundle
```

O build produz instaladores `.msi`/`.exe` (NSIS) no **Windows** e `.deb`/`.AppImage` no **Linux**. Os ícones são gerados por `npm run icons` (`scripts/make-icons.mjs`), sem dependências externas.

Para baixar a versão pronta, acesse a página de [releases do Open Winlin](https://github.com/PedroNunes0z/open-winlin/releases/latest).

## Atalhos de teclado

| Atalho | Ação |
| --- | --- |
| `Ctrl+N` | Novo arquivo |
| `Ctrl+Shift+N` | Novo projeto |
| `Ctrl+K` | Buscar arquivos, anexos, biblioteca e ações |
| `Ctrl+F` / `Ctrl+H` | Localizar / localizar e substituir |
| `Ctrl+Shift+F` | Buscar (e substituir) em todos os arquivos do projeto |
| `Ctrl+G` | Ir para uma linha |
| `Alt+Shift+F` | Formatar o documento (Markdown, JSON, XML e YAML) |
| `Alt+Shift+↑` / `Alt+Shift+↓` | Duplicar a linha atual (ou o texto selecionado) para cima/baixo |
| `Alt+↑` / `Alt+↓` | Mover a linha atual (ou o texto selecionado) para cima/baixo |
| `↑` / `↓` com sugestão aberta | Navegar entre as sugestões de palavra e de `@referência` |
| `Ctrl+S` | Salvar o workspace agora |
| `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` | Desfazer / refazer a edição |
| `Ctrl+B` / `Ctrl+I` | Negrito / itálico (Markdown) |
| `Ctrl+Shift+C` | Copiar o conteúdo do arquivo |
| `Ctrl+Espaço` | Pedir sugestão à IA local |
| `Tab` / `Esc` | Aceitar / fechar sugestão de palavra ou IA |
| `@` | Referenciar arquivo ou anexo |

- Selecione um trecho no editor para usar **Reduzir**, **Aumentar** ou **Corrigir gramática**.
- **Configurações** (engrenagem) reúnem tema, cor de destaque, IA local e backup.
- A barra de título é própria (`data-tauri-drag-region`), com minimizar, maximizar e fechar.

## IA local com Ollama (offline)

1. Instale o [Ollama](https://ollama.com/download);
2. Baixe o modelo: `ollama pull qwen2.5-coder:1.5b`;
3. Em **Configurações → Sugestões com IA**, ligue as sugestões e escolha o modelo.

No desktop, a conversa com o Ollama passa pelo Rust (`ai_status` e `ai_generate`), então não há CORS nem configuração de `OLLAMA_ORIGINS`. Nada do seu texto sai da máquina.

## Onde ficam os dados

No desktop, o workspace é gravado de forma atômica em `workspace.json` dentro da pasta de dados do aplicativo:

- **Windows:** `%APPDATA%\com.pedronunes.openwinlin\workspace.json`
- **Linux:** `~/.local/share/com.pedronunes.openwinlin/workspace.json`

Na mesma pasta ficam `word-frequency.json` (palavras aprendidas), `secrets.json` (chaves de API, fora do workspace) e `projects/`, com uma pasta por projeto:

```text
projects/Meu-projeto-1a2b3c4d/
├── prompts/*.{md,txt,csv,json,xml,yaml}
├── notas/*.md
├── anexos/<id>.<ext>          # imagens, PDFs, áudio, vídeo…
├── historico/<arquivo>-<id>/<data>.<ext>
├── projeto.json
└── LEIA-ME.txt
```

Os backups do workspace ficam ao lado dele (`workspace.json.bak` e `.bak.2` até `.bak.5`, um a cada cinco minutos); se o arquivo principal não abrir, o app restaura o backup mais recente válido.

Os anexos moram em arquivo, não dentro do `workspace.json`: o workspace guarda só nome, tipo, tamanho, hash e o caminho do anexo. O backup em `.json` traz os anexos embutidos de novo, e **Backup com as chaves** cifra as chaves de API com uma senha.

O botão **Pasta do projeto** (barra lateral) abre a pasta do projeto ativo; **Pasta de dados** abre a raiz.

## Estrutura do projeto

```text
open-winlin/
├── index.html                      # entrada do Vite
├── src/
│   ├── main.ts                     # monta o Svelte
│   ├── app.css                     # tokens, base e estilos da prévia
│   ├── App.svelte                  # layout, atalhos e avisos
│   └── lib/
│       ├── workspace.svelte.ts     # estado reativo + persistência
│       ├── wordbook.svelte.ts      # palavras frequentes e sugestões
│       ├── native.ts               # ponte com o Tauri (comandos do Rust)
│       ├── markdown.ts             # GFM, realce, KaTeX e sanitização
│       ├── formats.ts              # tipos de arquivo, validação e parsers
│       ├── highlight.ts            # instância compartilhada do highlight.js
│       ├── normalize.ts            # importa backups novos e antigos
│       ├── editor.svelte.ts        # comandos de formatação
│       ├── ai-state.svelte.ts      # status do Ollama
│       └── components/             # TitleBar, Sidebar, EditorPane, PreviewPane, BoardView, NotesView…
│           └── ui/                 # Button, Dialog, Sheet, Switch, Segmented
├── src-tauri/
│   ├── Cargo.toml
│   ├── tauri.conf.json             # janela sem decoração, CSP, bundle
│   ├── capabilities/default.json   # permissões (janela, diálogo, opener)
│   ├── icons/                      # gerados por npm run icons
│   └── src/
│       ├── main.rs
│       └── lib.rs                  # comandos: workspace, arquivos e Ollama
├── scripts/make-icons.mjs
└── docs/                           # site de apresentação (GitHub Pages) e marca do projeto
```

## Decisões de interface (Windows + Linux)

- **Sem glassmorphism:** superfícies sólidas e transparências simples; nada de `backdrop-filter` em série, que derruba o FPS no WebKitGTK em Wayland/NVIDIA.
- **Cara de aplicativo, não de página:** `user-select: none` em botões e menus, ícones e links sem arrasto, seleção de texto apenas em campos; o menu de contexto padrão é bloqueado fora de inputs/textarea/editáveis.
- **Barra de título customizada** com `data-tauri-drag-region` em uma camada de arraste atrás dos controles, para nenhum botão roubar o clique.
- **Movimento discreto:** uma transição curta na abertura e nos painéis, respeitando `prefers-reduced-motion`.

## Perguntas frequentes (FAQ)

**O Open Winlin é gratuito?**
Sim. É um software de código aberto sob licença MIT — gratuito para usar, estudar, modificar e redistribuir, mantendo o aviso de copyright.

**Funciona sem internet?**
Sim. O editor, os formatos, as notas, o quadro e os backups funcionam 100% offline. A IA é opcional e usa o Ollama instalado na própria máquina.

**Quais sistemas operacionais são suportados?**
Windows (10/11) e Linux. O projeto não tem versão para navegador nem para macOS.

**Quais formatos de arquivo o editor abre?**
Markdown (`.md`), texto (`.txt`), CSV, JSON, XML e YAML, com prévia e validação específicas. Anexos como PDF, DOCX, XLSX, EPUB e ZIP podem ser visualizados dentro do app.

**O Open Winlin envia meus dados para algum servidor?**
Não. Não há conta, nuvem, telemetria ou servidor do projeto. O único acesso externo opcional é a verificação de atualizações no GitHub e, se você acionar, links da biblioteca e o índice do skills.sh.

**Como faço backup dos meus arquivos?**
O workspace é salvo automaticamente com cópias rotativas locais, e você pode exportar/restaurar um arquivo `.json` em Configurações — com opção de cifrar as chaves de API com uma senha.

## Site e documentos

- **Site de apresentação:** https://pedronunes0z.github.io/open-winlin/ (pasta [`docs/`](docs))
- **Privacidade:** https://pedronunes0z.github.io/open-winlin/privacidade.html
- **Termos:** https://pedronunes0z.github.io/open-winlin/termos.html
- **Sitemap:** https://pedronunes0z.github.io/open-winlin/sitemap.xml
- **Robots:** https://pedronunes0z.github.io/open-winlin/robots.txt
- **Guia para LLMs:** https://pedronunes0z.github.io/open-winlin/llms.txt

## Licença

Distribuído sob a licença **MIT** — veja [LICENSE](LICENSE).

Feito por [Pedro Nunes](https://github.com/PedroNunes0z).
