**Colunas configuráveis e acessibilidade no kanban; busca, desfazer/refazer e exportação nas notas; SVG e desempenho no quadro livre**

### Novidades

- **Colunas do kanban configuráveis** — crie novas colunas (`+ Coluna` ou o bloco **Nova coluna** ao fim do quadro), renomeie por duplo clique, `F2` ou menu e exclua colunas mantendo ao menos uma (as tarefas são movidas automaticamente para a primeira coluna restante).
- **Reordenação por teclado e menu no kanban** — mova tarefas focadas com `Alt+↑/↓` (na coluna) e `Alt+←/→` (entre colunas), mova colunas com `Alt+←/→` e use o menu de contexto (`Shift+F10` ou clique direito) com anúncios em `aria-live`.
- **Busca nas notas** — campo de filtro na lista lateral para localizar notas por título e conteúdo limpo (sem casar tags HTML).
- **Desfazer e refazer nas notas** — botões explícitos na barra de formatação e atalhos `Ctrl+Z`, `Ctrl+Shift+Z` e `Ctrl+Y`, com histórico próprio por nota (até 50 passos).
- **Exportar e imprimir notas** — salve a nota em **Markdown (`.md`)** ou imprima/salve em **PDF** preservando a folha pautada, a cor do papel, o título e o checklist.
- **Exportar SVG e copiar/colar entre projetos no quadro livre** — exporte o desenho como vetor `.svg` (cabeçalho ou menu de contexto) e copie/cole objetos entre projetos e após trocar de tela.

### Melhorias

- **Desempenho e histórico do quadro livre** — limite explícito de 50 passos nas pilhas de desfazer/refazer, divisão automática de traços muito longos e culling de itens fora da área visível durante a renderização.
- **Testes automatizados** — novos testes unitários para as regras do kanban, seleção de pasta, normalização de notas antigas, busca/escape/histórico de notas, divisão de traços, viewport culling e exportação SVG (60 testes passando).
