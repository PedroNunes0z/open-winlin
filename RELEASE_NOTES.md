**Pastas na lateral, configurações em seções e espelhamento no disco**

### Novidades

- **Pastas na lateral**: a lista de arquivos agora é uma árvore, no estilo do VS Code. Crie pastas, coloque pastas dentro de pastas, arraste arquivos e pastas para reorganizar, e recolha um ramo clicando nele. Os nomes aparecem em ordem alfabética, com acentos no lugar certo.
- **Pastas de verdade no disco**: ao sincronizar um projeto, a árvore da lateral vira subpastas dentro de `prompts/` — `Marketing/Posts/roteiro.md` é um caminho real no sistema de arquivos. Pastas que ficam vazias são removidas do disco.
- **Configurações por seção**: o painel cresceu e agora é dividido em Aparência, Editor, Assistente, Dados, Atualizações e Sobre, com navegação fixa à esquerda em vez de uma lista longa de rolagem.
- **Ações de arquivo no menu de contexto**: renomear, duplicar, mover e excluir saíram dos botões que apareciam ao passar o mouse e ficaram só no clique com o botão direito (ou no menu pelo teclado), junto com as ações de pasta.

### Correções

- **Mesmo nome em pastas diferentes**: dois arquivos chamados `post.md`, um em `Marketing` e outro em `Blog`, agora convivem no disco. Antes o segundo virava `post-<id>.md`.
- **Pasta em ciclo**: um `parentId` que voltava para a própria pasta fazia o ramo inteiro desaparecer da lateral. Agora a pasta aparece na raiz.
- **Excluir pasta não apaga texto**: os arquivos que estavam dentro sobem para a pasta pai (ou para a raiz), com um aviso dizendo para onde foram.

### Por dentro

- A árvore de pastas saiu de dois lugares diferentes e virou um módulo único, usado pela lateral, pelo disco e pelos seletores de destino.
- Nomes de pasta e de arquivo são únicos por nível, estáveis entre sincronizações — o arquivo não muda de lugar a cada gravação.
