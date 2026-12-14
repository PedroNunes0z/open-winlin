**Histórico de versões com diff, modelos de prompt, filtro na barra lateral e carregamento sob demanda**

### Novidades

- **Histórico de versões e comparação visual (Diff)**: salve snapshots nomeados por arquivo (até 30 versões), compare diferenças linha a linha com o texto atual e restaure em um clique com backup automático (`Antes de restaurar`).
- **Modelos de prompt (Templates)**: salve qualquer arquivo como modelo pelo menu de contexto e reutilize-o entre projetos diretamente no modal **Novo arquivo**.
- **Filtro e ordenação na barra lateral**: novo campo de filtro rápido por nome/extensão e alternância entre ordem alfabética (A–Z) e mais recentes no cabeçalho de **Arquivos**, além de **Abrir ao lado** no menu de contexto de arquivo.

### Melhorias e Manutenção

- **Carregamento sob demanda**: `jszip` e os visualizadores pesados de anexos (PDF, DOCX, XLSX, EPUB e ZIP) agora são carregados em chunks separados apenas quando necessários.
- **Mais cobertura de testes**: novos testes unitários cobrindo o motor de diff linha a linha, tokenização de Markdown, helpers de Markdown e exportação.
- **Editor mais modular**: extraídos os componentes `EditorMentionMenu` (menções `@` e palavras frequentes) e `EditorAiOverlay` (sugestões, barra de seleção e resultado de IA) do `EditorPane`.
