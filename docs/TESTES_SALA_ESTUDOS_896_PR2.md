# Testes do #896 (PR 2) — usabilidade da sala nova do estudo

Itens 01 a 12 do card #896, na sala do estudo como artefato (#895, `components/estudo/`). Os itens 13 a 18 (board atual) foram no PR 1 (#897).

**Só aparece para os alunos com a flag `ESTUDO_ARTEFATO` ligada** (com o `prisma db push` do #895 na VPS). Com a flag desligada, nada muda.

## O que muda

### Celular e acessibilidade
- **01. Mover para…:** o menu "…" do arquivo aberto ganhou "Mover para…", com as lições ("1.2 Coluna") e as pastas da árvore; o lugar atual aparece como "aqui". É o jeito de mover sem arrastar (toque e teclado; WCAG 2.2, 2.5.7). No computador, arrastar continua. As dicas "Arraste…" só aparecem em aparelho com mouse.
- **02. Texto cinza legível:** `C.apagado` (dicas, autor, vazios) passou de 38% para 55%: de 3,2:1 para 5,2:1 no fundo e de 3,0:1 para 4,7:1 no papel (WCAG 1.4.3 pede 4,5:1). Fios e linhas continuam finos.
- **03. Alvos de toque:** em tela de toque (`pointer: coarse`), as linhas da árvore, os itens de menu e os botões de ícone (abrir lição, "…", fechar aba) ficam com 40 px. No mouse, os ícones têm no mínimo 24 px (a setinha era 20×24 e o fechar aba cerca de 20×20; WCAG 2.2, 2.5.8).
- **04. Letra mínima:** nada abaixo de 12 px (havia 10, 10,5, 11 e 11,5). Em tela de toque, o texto de 12 e 12,5 px sobe para 13 px.

### Evitar perda e confusão
- **05. Desfazer:**
  - **Apagar arquivo** não pergunta mais: o arquivo some na hora e aparece "Arquivo “X” apagado · **Desfazer**" por 6 segundos. O `DELETE` só sai depois; desfazer não precisa recriar nada. Trocar de estudo ou sair da sala confirma na hora. Apagar um segundo arquivo confirma o primeiro.
  - **Remover pessoa** no Compartilhar: a pessoa sai da lista e aparece "Bia saiu do estudo · Desfazer" por 6 segundos. O `DELETE` só sai depois, ou ao fechar a janela. Se o servidor recusar, a lista relê e a pessoa volta.
- **06. Abrir a conversa:** com a conversa fechada (no celular ela começa fechada), o vazio do meio mostra o botão "Abrir a conversa".
- **07. O que outra pessoa mudou:** quando a leitura periódica traz um arquivo novo de outra pessoa, a linha dele ganha "Ana · agora" (com o contorno âmbar) e aparece no topo "Ana adicionou “X” em Crânio", por 8 segundos.

### Acabamento
- **08. Progresso:** com mais de 12 lições, os tracinhos viram uma barra contínua; o texto "N de M lições revisadas" continua.
- **09. Título longo:** no máximo 2 linhas com "…"; tocar ou clicar mostra o nome inteiro. No celular, a letra do título é 19 px (era 22).
- **10. Convite:** a busca mostra a foto da conta (ou as iniciais) ao lado do nome, para diferenciar pessoas com o mesmo nome. O papel padrão passou a ser **Leitor**. A instituição não aparece porque a conta não tem esse campo; só o curso.
- **11. Abas pelo teclado:** ← e → trocam de aba, **Delete** fecha a aba. O Tab entra na aba aberta e vai direto para o conteúdo; os "×" continuam clicáveis com o mouse.
- **12. Apagar o estudo:** a confirmação diz quem perde o acesso ("2 pessoas vão perder o acesso: Ana e Bruno."), lido da lista de membros.

## Para o Martinez

- **Área:** Sala de Estudos, só o front da sala nova (`components/estudo/`). **Nenhuma rota nem o banco mudaram.**
- **Não precisa de `prisma db push`** além do que o #895 já pede.
- **Limite conhecido:** fechar a aba (ou o navegador) nos 6 segundos do "Desfazer" **não** apaga o arquivo nem remove a pessoa. É o lado seguro: nada se perde.

## Testes automáticos

- `components/estudo/SalaEstudo.test.tsx`:
  - apagar arquivo some na hora e só manda o `DELETE` depois de `DESFAZER_MS`, sem tocar no Studio;
  - Desfazer devolve o arquivo sem `DELETE`;
  - "Mover para…" manda o `PATCH` com a lição nova e mostra o lugar atual como "aqui";
  - ← troca de aba e Delete fecha a aba;
  - com a conversa fechada, "Abrir a conversa" abre;
  - arquivo novo de outra pessoa aparece com "Ana · agora" e o aviso;
  - título com 2 linhas e mostra inteiro ao tocar;
  - a confirmação de apagar o estudo com o texto novo;
  - `destinosDaArvore`, `avisoQuemPerde` e `listaDeNomes`.
- `components/estudo/Compartilhar.test.tsx`:
  - remover sai da lista e manda o `DELETE` depois de `REMOVER_MS`;
  - Desfazer devolve a pessoa sem `DELETE`;
  - fechar a janela confirma a remoção;
  - convite sem escolher vai como leitor, com as iniciais.
- `components/estudo/`: 96/96.

## Verificado na prévia

- Não foi aberto no navegador. As telas de antes e depois estão nas imagens 01 a 12 do card #896.

## Como testar em produção

Precisa da flag `ESTUDO_ARTEFATO` ligada. Com ela, abra um estudo na Sala de Estudos.

1. **01:** abra um arquivo, "…" → **Mover para…** → escolha outra lição. O arquivo muda de lugar na árvore. No celular, as dicas de arrastar não aparecem.
2. **02 e 04:** as dicas cinzas ("Vazia…", "Sem lugar", autor) estão legíveis; nada com letra miúda.
3. **03:** no celular, toque nas setinhas, no "…" e nas linhas da árvore sem errar o alvo.
4. **05:** apague um arquivo: aparece "Desfazer". Clique: ele volta. Apague de novo e espere 6 segundos; recarregue: continua apagado. No Compartilhar, remova alguém e teste o "Desfazer" do mesmo jeito.
5. **06:** feche a conversa: aparece "Abrir a conversa" no meio.
6. **07:** com duas contas no mesmo estudo, salve um arquivo por uma. Na outra, em até 5 segundos, aparece "Fulano adicionou…" e a marca "· agora".
7. **08:** num estudo com mais de 12 lições, o topo mostra uma barra contínua.
8. **09:** dê um nome longo ao estudo: no celular fica em 2 linhas; tocar mostra inteiro.
9. **10:** no Compartilhar, busque alguém: aparece a foto ou as iniciais, e o papel já vem "Leitor".
10. **11:** abra dois arquivos, clique numa aba e use ← → e Delete.
11. **12:** como dono de um estudo com membros, "…" do estudo → Apagar: aparece quem perde o acesso. Cancele.

## Resultado dos testes

| Teste | Resultado |
|---|---|
| Testes automáticos da sala | ✅ 30/11: 96/96 em `components/estudo/` |
| 01. Mover para… | ✅ 03/12, produção: "…" → Mover para… lista "1.1 Fase clara · aqui" e "1.2 Fase escura"; o arquivo foi para a Fase escura e continuou lá depois de recarregar. No celular (375 px), a dica de arrastar não aparece |
| 02 e 04. Contraste e letras | ✅ 03/12, produção (375 px): a menor letra do estudo é 13 px ("0 de 0 lições revisadas", abas); nada miúdo |
| 03. Toque no celular | ✅ 03/12, produção (375 px): setinha, linha do módulo e "…" com 40 px de altura. Obs.: "Mostrar a árvore" e "+ Novo módulo" ficam com 28 px |
| 05. Desfazer (arquivo e pessoa) | ✅ 03/12 e 04/12, produção. **Arquivo ✅:** some na hora, sem pergunta, com "Arquivo “resumo-2.md” apagado · Desfazer"; Desfazer devolve e ele continua lá depois de 7 s; apagado de novo, depois de 9 s e recarregar, continua apagado. **Pessoa ✅ 04/12:** "Remover" tira da lista com "GIULIA saiu do estudo · Desfazer"; Desfazer devolve e ela continua depois de 8 s; removida de novo, depois de 9 s e recarregar, aparece "Só você, por enquanto" |
| 06. Abrir a conversa | ✅ 03/12, produção (computador e celular): ao fechar a conversa aparece "Abrir a conversa" no meio, e o botão reabre |
| 07. Mudança de outra pessoa | ✅ 04/12, produção, duas contas (dona e GIULIA como Editor): a GIULIA pediu um resumo na conversa e, na conta da dona, sem recarregar, apareceu "GIULIA adicionou “resumo-2.md” em Fase clara" e "GIULIA · agora" na linha do arquivo. Fora do aviso, o arquivo fica com o nome "GIULIA" ao lado |
| 08. Progresso com muitas lições | ✅ 03/12, produção: o estudo "biologia vegetal", criado pelo chat, tem 15 lições; o topo mostra uma barra contínua e "0 de 15 lições revisadas". Obs.: no celular a árvore começa fechada e o botão "Mostrar a árvore" é só um ícone, então ao abrir o estudo parece que nada aconteceu |
| 09. Título longo | ✅ 03/12, produção: nome de 84 letras numa linha no computador; no celular, 2 linhas com "…", e o toque mostra o nome inteiro |
| 10. Convite | ✅ 03/12, produção: a busca mostra a foto e o papel já vem "Leitor"; o convite sai com "Convite enviado" |
| 11. Abas pelo teclado | ✅ 03/12, produção: com duas abas, ← foi para a da esquerda e → voltou; Delete fechou a aba, e o arquivo continuou na árvore |
| 12. Apagar o estudo | ✅ 04/12, produção, com a GIULIA como membro: a confirmação mostra "1 pessoa vai perder o acesso: GIULIA." em vermelho; Cancelar mantém o estudo. (03/12, sem membro, a frase não aparece, como esperado) |

### Achados (04/12, para cards futuros)

1. **Menu "…" do estudo cortado à esquerda** (tela de 1024 px): aparece "enomear o estudo" e "pagar o estudo", e a confirmação de apagar também sai cortada. O menu abre para a esquerda do botão e passa da borda do painel.
2. **Pedido de resumo que não vira arquivo:** "Faz um resumo curto do fotossistema II" respondeu em balões e não salvou nada (a frase "faz um resumo" está em `GATILHOS`). O salvar lê só `nucleo` e `desenvolvimento` (`lib/estudo/salvar.ts`); quando a resposta vem nesse formato, não sobra texto. Os pedidos seguintes, com resposta em texto corrido, salvaram.
3. **Papel não muda depois de entrar:** no Compartilhar o papel do membro é só texto; para passar de Leitor a Editor é preciso remover e convidar de novo.
4. **Estudo criado pelo chat parece parado no celular:** a árvore começa fechada e "Mostrar a árvore" é só um ícone.
