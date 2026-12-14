**Lixeira por projeto, busca e substituição com Regex, divisão de tela e suíte de testes**

### Novidades

- **Lixeira por projeto**: ao excluir um arquivo, ele agora vai para a seção **Lixeira** na barra lateral (salva no workspace e nos backups), com restauração em um clique, exclusão definitiva individual ou esvaziamento completo.
- **Buscar e substituir com Regex (`.*`)**: tanto a busca no arquivo (`Ctrl+F` / `Ctrl+H`) quanto a busca no projeto agora suportam expressões regulares com grupos de captura (`$1`, `$&`), validação inline de erro e substituição literal segura quando o modo regex está desativado.
- **Divisão de tela (dois arquivos lado a lado)**: novo botão na barra de ferramentas e opção **Abrir ao lado** no menu de contexto das abas, com seletor de arquivo, edição sincronizada, alternância de prévia em Markdown e troca rápida com o arquivo principal.

### Melhorias e Manutenção

- Removido o botão **Restaurar exemplo** e sua lógica do rodapé da barra lateral.
- Impedida a movimentação de uma pasta por arrastar e soltar para um destino que já contenha outra pasta com o mesmo nome.
- Adicionada suíte de testes automatizados com Vitest (`npm test`) cobrindo árvore de pastas, normalização, lixeira, criptografia, formatos, edição inteligente e busca/substituição.
- Extraídos os subcomponentes `EditorFindBar`, `SidebarReferenceFolders`, `SidebarTrash` e `SplitPromptPane`.
