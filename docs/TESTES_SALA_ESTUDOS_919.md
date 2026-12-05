# Testes — #919: board compartilhado mais simples (PR 1)

O board tinha botões demais: 6 na barra de cima e até 5 dentro de cada card de Estudo. Este é o **PR 1** do card: a tela do board (itens 1 a 8 e 10 a 12). O **PR 2** (itens 9/14 e 13, a Resposta certeira) mexe na rota de IA e na busca, e o merge dele fica com o Martinez.

## O que muda

### Grupo 1: a barra de cima

1. **Um botão "Compartilhar"** (`ConvitesBoard.tsx`):
   - **Antes:** "Pessoas" (convidar) e "Link" (`MenuLink.tsx`) separados.
   - **Agora:** um botão só, com "Convidar pessoa" (a busca de antes, com foto e a permissão em **dois botões**, "Pode ver | Pode editar", no lugar da lista do navegador, que abria com as cores do Windows e fugia do design da Zaeon), "Copiar link de leitura" (só o dono; com "Gerando link…" e o campo para copiar à mão se o navegador recusar, como o `MenuLink`) e "Quem está no board". O `MenuLink.tsx` saiu.
   - O link **de edição** saiu da barra: convidar pela busca já dá "Pode editar" a quem precisa.
2. **"+ Criar"** no lugar de "+ Estudo", "Nota" e "Pergunta": abre a lista, cada um com uma linha do que é (`OPCOES_CRIAR`). Fecha ao clicar fora e com Esc.
3. **Sem o "Zaeon"** na barra do board (o topo do site já mostra).
11. **Os convites recebidos saíram da janela** (era o 3º nome do papel, "(editar)/(visualizar)", e sem hora). Eles já estão no Perfil e no pop-up (#914, #917). A janela também parou de consultar `/api/estudos/convites` a cada 30 s.
12. **Celular:** com a barra de 6 para 3 botões, o seletor de boards cabe. O nome continua encolhendo com "…" no fim.

### Grupo 2: o board e os cards

4. **Botões do card só quando ele está selecionado:**
   - O card mostra só o botão principal (âmbar): "Gerar percurso" no estudo, "Resposta certeira" no passo e na pergunta.
   - Clicar, tocar ou focar (teclado) o card mostra o **"⋯ Mais"**, com o resto (Resposta certeira no estudo, Blueprint, + Especulação, + Nota). Clicar no fundo tira a seleção.
5. **Abrir legível** (`camAoAbrir`):
   - **Antes:** celular entre 55% e 85%; computador até 35% com muitos cards (no teste, 59%).
   - **Agora:** nunca abaixo de **80%**. No computador, se tudo não cabe a 80%, abre no card principal. O "Ver tudo" continua mostrando tudo.
5b. **A barra não some ao editar um card:**
   - **Antes:** o `autoFocus` do editor fazia o navegador rolar a área do board (que é `overflow-hidden`), a barra sumia e não dava para voltar.
   - **Agora:** o editor foca com `preventScroll`, a área volta ao lugar se rolar (`naoRolar`) e a **câmera** traz o card em edição para entre a barra e o zoom (`deslocarParaVer`).
5c. **Tirar uma pessoa do board:**
   - "Remover" ao lado de cada pessoa (só o dono vê; não aparece no dono). A pessoa sai da lista na hora, com **"Desfazer" por 6 s**; o pedido só vai quando o aviso some, ou ao fechar a janela. Se o servidor recusar, a pessoa volta com o aviso.
   - Rota nova: `DELETE /api/estudos/board/:id/pessoas?userId=`. Só o dono (outro papel = 403); o dono não se tira (400). Apaga o `CartolinaMembro`; **sem tabela nova**.
6. **Duplo clique no fundo cria uma Nota** ali, já em edição. Num card, o duplo clique continua editando. Quem só vê não cria.

### Grupo 3: primeiro uso

7. **Primeiro board guiado** (`boardInicial`, `passosDoGuia` em `lib/estudos/board.ts`):
   - **Antes:** 2 cards de texto longo ("Qual é o seu estudo?" e "Como funciona").
   - **Agora:** um card de estudo com 3 passos que ganham ✓: **Escreva o tema** (o título deixou de ser o padrão), **Gerar percurso** (tem um passo) e **Resposta certeira** (tem confirmação, ou especulação criada pela resposta; a feita à mão não conta). Com os três feitos, o guia some e fica a profundidade. Vale para todo card de estudo, no lugar do "Comece por “Gerar percurso”".
8. **Board vazio:** o centro mostra "Comece criando um Estudo ou uma Pergunta", com os dois botões (e a dica do duplo clique). Quem só vê lê "Este board ainda está vazio."
10. **"← blueprints" vira "← Voltar ao blueprint"** (`StudyRoomContent.tsx`).

### Grupo 4: escolher o papel sem lista do navegador

13. **Dois botões no lugar da lista** (achado do teste do #917 em produção, 05/12):
   - **Antes:** a permissão era um `<select>`. A lista aberta é desenhada pelo navegador, com as cores do sistema: no Compartilhar do estudo (`bg-transparent`), o "Leitor" quase sumia em fundo preto.
   - **Agora:** dois botões lado a lado, embaixo do nome: **Leitor | Editor** no Compartilhar do estudo (`components/estudo/Compartilhar.tsx`) e **Pode ver | Pode editar** no do board. O menor poder já vem marcado. Depois de "Convite enviado", ou se a pessoa já está, os botões somem.

## Ajustes da revisão do PR (#920)

- **Quem foi tirado do board sai dele:** antes, quem estava com o board aberto continuava vendo os cards até recarregar. Agora, na próxima leitura (tempo real ou a cada 30 s), o board fecha com "Você não tem mais acesso a este board" e o canal em tempo real é desligado (`useBoardEstudos.reler`, 403/404). Erro de rede não tira ninguém.
- **A lista não traz de volta quem saiu:** uma leitura de "Quem está no board" feita enquanto o DELETE ainda estava em voo não mostra mais a pessoa.
- **Pedidos que travam:** gerar o link e tirar alguém têm prazo de 15 s (`PRAZO_PEDIDO_MS`). Depois disso, o link vira erro (sem ficar preso em "Gerando link…") e a pessoa volta para a lista com o aviso.
- **"⋯ Mais" não reabre sozinho** quando a seleção vai para outro card ou o board muda.
- **"+ Criar" no celular:** a lista desliza para caber no board quando o botão fica à direita.
- **Testes mais firmes:** o seletor de boards na barra; o board abre de verdade a 80%; a nota do duplo clique fica no ponto clicado e abre em edição.

**Fica para depois (anotado):** quem saiu ainda pode voltar com um **link de leitura** antigo, se tiver um (o link vale 7 dias; para cortar, o dono precisaria gerar outro e invalidar os antigos — decisão de produto). E uma gravação de quem acabou de sair pode passar se já estava em voo no momento exato da remoção.

## Para o Martinez

- **Rota nova (5c):** `DELETE /api/estudos/board/:id/pessoas?userId=` — só o dono tira alguém, o dono não se tira. Apaga só o `CartolinaMembro` daquele board. **Sem tabela nova, sem `prisma db push`.** Aviso, sem precisar esperar a revisão.
- Nada de cota, provedor ou Google neste PR.

## Testes automáticos

- `app/api/estudos/board/[id]/pessoas/route.test.ts` (novo): o dono tira; editor e leitor recebem 403; o dono não se tira; 404, id inválido e sem login.
- `components/estudos/ConvitesBoard.919.test.tsx` (novo): botão Compartilhar (sem Pessoas e Link); link de leitura (Gerando link…, um pedido só, aviso que some, campo manual, erro); quem não é dono não vê link nem busca; Remover só para o dono e nunca no dono; o DELETE só vai depois do Desfazer; Desfazer devolve; fechar a janela confirma; recusa do servidor devolve a pessoa. A permissão em dois botões (Pode ver marcado, o clique troca o que vai no convite, sem lista; quem já está no board não tem os botões).
- `components/estudos/BoardEstudos.919.test.tsx` (novo): a barra com + Criar e Compartilhar, sem Zaeon; o menu + Criar (as 3 linhas, cria, Esc, leitor sem); "⋯ Mais" só no card selecionado (clique, teclado, fundo tira); `camAoAbrir` (80% no computador e no celular); a área volta ao lugar se rolar; foco com `preventScroll`; `deslocarParaVer`; duplo clique no fundo (e não no card, nem para o leitor); `boardInicial` com 1 card; `passosDoGuia`; o guia com ✓ e sumindo; board vazio; "Voltar ao blueprint".
- `components/estudo/Compartilhar.test.tsx`: Leitor | Editor em dois botões (Leitor marcado, o clique troca o papel enviado, sem lista; somem depois de enviado).
- Ajustados: `ConvitesBoard.test.tsx` (os convites recebidos saíram), `ConvitesBoard.901/909.test.tsx` (o botão agora é "Compartilhar"), `BoardEstudos.901.test.tsx` e `BoardEstudos.visual.test.tsx` (+ Criar, ⋯ Mais, zoom de 80% e o guia). `MenuLink.test.tsx` saiu com o `MenuLink.tsx` (os casos foram para o `ConvitesBoard.919.test.tsx`).

## Verificado na prévia

- Não foi aberto no navegador (sem prévia local). As imagens de antes e depois estão nos prints do card.

## Como testar em produção

Precisa de duas contas: a 1ª é dona de um board, a 2ª está nele.

| # | Passo | Resultado esperado | Resultado |
|---|---|---|---|
| 1 | Na 1ª conta, abra o board | A barra tem o seletor, "+ Criar" e "Compartilhar". Sem "Zaeon", "Pessoas" e "Link". O texto está legível (zoom de 80% ou mais) | |
| 2 | "+ Criar" → Nota | A lista mostra Estudo, Nota e Pergunta, cada um com uma linha. A Nota aparece no centro, já em edição | |
| 3 | Duplo clique num lugar vazio do board | Uma Nota aparece ali, já em edição | |
| 4 | Olhe um card de Estudo; depois clique nele | Antes do clique, só o botão âmbar. Depois, aparece o "⋯ Mais" com Resposta certeira, Blueprint, + Especulação e + Nota | |
| 5 | Edite um card perto do pé da tela | A barra de cima continua lá; o card sobe para a tela | |
| 6 | "Compartilhar" → "Copiar link de leitura" | "Link de leitura copiado — vale 7 dias." Não há "Convites recebidos" na janela | |
| 7 | "Compartilhar" → "Remover" na 2ª conta → "Desfazer" | A pessoa sai e volta; nada muda para ela | |
| 8 | "Remover" de novo e espere 6 s | Na 2ª conta, o board some de "Compartilhados comigo" (ao recarregar). Convide de novo: a permissão aparece em dois botões, “Pode ver | Pode editar” (Pode ver marcado), sem lista para abrir; o convite chega no Perfil | |
| 9 | Crie um board novo (ou use uma conta nova) | Um card de estudo com os 3 passos. Escreva o tema → ✓ no 1º; Gerar percurso → ✓ no 2º | |
| 10 | Apague todos os cards de um board | O centro mostra "Comece criando um Estudo ou uma Pergunta", com os dois botões | |
| 11 | Celular (iPhone SE) | A barra cabe sem cortar o começo do nome do board | |
| 12 | Sala de Estudos com um blueprint aberto | O botão do rodapé diz "← Voltar ao blueprint" | |
| 13 | Sala de Estudos → abra um estudo → "Compartilhar" → busque a 2ª conta | Embaixo do nome, dois botões "Leitor | Editor", com Leitor marcado; nenhuma lista para abrir. Clique em Editor e convide: o convite chega como editor | |

## Resultado dos testes

| Teste | Resultado |
|---|---|
| Testes do board, da janela Compartilhar e da rota de pessoas | ✅ 05/12 |
| `tsc --noEmit` | ✅ 05/12: 0 erros |
| Suíte completa (`npx vitest run`) | ✅ 05/12: 953 arquivos passam. 26 falham, o mesmo número das falhas conhecidas do Windows (fim de linha, symlinks, caminhos); as 4 de `lib/estudos` são da vitrine de skills (lê as skills do disco por symlink), nenhuma do board |
