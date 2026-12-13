**Assistência inteligente de escrita para Markdown, TXT, JSON, XML, YAML e CSV**

### Assistência na escrita

- **Listas e citações automáticas (Markdown e TXT)**: ao pressionar `Enter` em listas com marcador (`-`, `*`, `+`), numeradas (`1.`), tarefas (`- [ ]`) ou citações (`>`), o editor continua o próximo item automaticamente (incrementando a numeração) e sai da lista em itens vazios.
- **Indentação com `Tab` e `Shift+Tab`**: aninha ou desindenta itens de lista e blocos de várias linhas de uma vez.
- **Fechamento automático de pares e envolvimento**: fecha `()`, `[]`, `{}`, `""`, `''` e `` `` `` automaticamente, envolve o texto selecionado ao digitar delimitadores (incluindo `*`, `_` e `~` em Markdown), pula o caractere de fechamento quando digitado em seguida e remove pares vazios com `Backspace`.
- **JSON**: expande blocos `{}` e `[]` ao pressionar `Enter` e mantém a indentação automática após abertura de objetos e listas.
- **XML**: fecha tags automaticamente ao digitar `>` (ex.: `<item>` gera `</item>`) e indenta o bloco ao pressionar `Enter` entre `<tag>|</tag>` ou após tags de abertura.
- **YAML**: continua listas `- `, aprofunda a indentação após `:`, `|` ou `>` e fecha pares automaticamente.

### Quebra de linha

- **Espaços no fim da linha**: quando um espaço não cabe na largura atual do editor, ele passa automaticamente para a linha de baixo, mantendo cursor, numeração de linhas e pré-formatação alinhados.
