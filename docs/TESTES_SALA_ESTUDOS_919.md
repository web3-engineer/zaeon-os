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
| 1 | Na 1ª conta, abra o board | A barra tem o seletor, "+ Criar" e "Compartilhar". Sem "Zaeon", "Pessoas" e "Link". O texto está legível (zoom de 80% ou mais) | ✅ 05/12: seletor, “+ Criar” e “Compartilhar”; sem Zaeon, Pessoas e Link; 100% no board da conta de teste e 80% no board compartilhado |
| 2 | "+ Criar" → Nota | A lista mostra Estudo, Nota e Pergunta, cada um com uma linha. A Nota aparece no centro, já em edição | ✅ 05/12: Estudo, Nota e Pergunta, cada um com uma linha; a Nota abriu em edição, com o cursor no título |
| 3 | Duplo clique num lugar vazio do board | Uma Nota aparece ali, já em edição | ✅ 05/12: a Nota apareceu no lugar do clique, já em edição |
| 4 | Olhe um card de Estudo; depois clique nele | Antes do clique, só o botão âmbar. Depois, aparece o "⋯ Mais" com Resposta certeira, Blueprint, + Especulação e + Nota | ✅ 05/12: antes, só “Gerar percurso”; depois do clique, “⋯ Mais” com Resposta certeira, Blueprint, + Especulação e + Nota |
| 5 | Edite um card perto do pé da tela | A barra de cima continua lá; o card sobe para a tela | ✅ 05/12: nota criada perto do pé; o board subiu e a barra de cima ficou |
| 6 | "Compartilhar" → "Copiar link de leitura" | "Link de leitura copiado — vale 7 dias." Não há "Convites recebidos" na janela | ✅ 05/12: sem “Convites recebidos”. O navegador do Claude bloqueia a cópia, e apareceu o aviso com o link para copiar à mão (“vale 7 dias”) |
| 7 | "Compartilhar" → "Remover" na 2ª conta → "Desfazer" | A pessoa sai e volta; nada muda para ela | ✅ 05/12 (lado do dono): “GIULIA saiu do board” → Desfazer → ela voltou e continuou lá depois de 7 s. Falta olhar o lado da 2ª conta |
| 8 | "Remover" de novo e espere 6 s | Na 2ª conta, o board some de "Compartilhados comigo" (ao recarregar). Convide de novo: a permissão aparece em dois botões, “Pode ver | Pode editar” (Pode ver marcado), sem lista para abrir; o convite chega no Perfil | ⚠️ 05/12, parcial: a busca mostra “Pode ver | ✅ 05/12: removida de verdade (só a dona ficou no board). Reconvidada com “Pode ver | Pode editar” em dois botões, Pode ver marcado, nenhuma lista (0 `select`): “Convite enviado para GIULIA.” Na conta da Giulia, o pop-up abriu colado no ícone Perfil (“Pode ver: vê o board, não edita.”), seguiu a barra ao abrir e fechar, e o convite apareceu no Perfil. Não foi conferido se o board sumiu de “Compartilhados comigo” antes do convite |
| 9 | Crie um board novo (ou use uma conta nova) | Um card de estudo com os 3 passos. Escreva o tema → ✓ no 1º; Gerar percurso → ✓ no 2º | ⚠️ 05/12, parcial: o board da conta de teste abre com o card de estudo dos 3 passos e a nota “Como funciona”. Escrever o tema e gerar o percurso não foi feito |
| 10 | Apague todos os cards de um board | O centro mostra "Comece criando um Estudo ou uma Pergunta", com os dois botões | ✅ 05/12: com os dois cards do board da conta de teste apagados, aparece “Comece criando um Estudo ou uma Pergunta”, com os botões Estudo e Pergunta e a dica do duplo clique |
| 11 | Celular (iPhone SE) | A barra cabe sem cortar o começo do nome do board | ✅ 05/12 (375 × 667): a barra cabe, o nome corta só no fim (“Meus estudos — de G…”), e o “+ Criar” abre dentro do board. ❌ O “← Voltar ao blueprint” fica por cima do “−” e do número do zoom. Ver “Achados do teste em produção” |
| 12 | Sala de Estudos com um blueprint aberto | O botão do rodapé diz "← Voltar ao blueprint" | ✅ 05/12: “← Voltar ao blueprint” no rodapé |
| 13 | Sala de Estudos → abra um estudo → "Compartilhar" → busque a 2ª conta | Embaixo do nome, dois botões "Leitor | Editor", com Leitor marcado; nenhuma lista para abrir. Clique em Editor e convide: o convite chega como editor | ✅ 05/12: “Leitor | Editor” embaixo do nome, Leitor marcado, nenhuma lista; quem já está no estudo aparece como “Já está no estudo”, sem botões. O convite não foi enviado |

## Achados do teste em produção (05/12)

Feito no navegador do Claude, na conta de teste (dona do próprio board e leitora do board da Giulia), sem enviar convites.

- **Celular: o “← Voltar ao blueprint” cobre o zoom** (passo 11). Em 375 px o botão do rodapé fica por cima do “−” e do número do zoom. **Anotado.**
- **Card de estudo aberto cobre a nota de baixo** (passo 4). Com o “⋯ Mais” aberto, o card cresce por cima do título da nota “Como funciona”. Pequeno. **Anotado.**
- **Pop-up do convite com o ⇄ (Layout), fora do #919:** com a barra na direita, o pop-up some. É o mesmo defeito já anotado no teste do #917 (`docs/TESTES_PERFIL_917.md`): ele só abre à direita do ícone. **Confirmado de novo em 05/12, na conta da Giulia.**
- **A janela “Compartilhar” do board não fecha com Esc nem com clique fora**, só no “×” (a do estudo fecha com Esc). Pequeno. **Anotado.**
- **Busca do Compartilhar do estudo:** ao digitar, “Ninguém com esse nome ainda.” pisca antes de chegar o resultado. Pequeno. **Anotado.**

## Resultado dos testes

| Teste | Resultado |
|---|---|
| Testes do board, da janela Compartilhar e da rota de pessoas | ✅ 05/12 |
| `tsc --noEmit` | ✅ 05/12: 0 erros |
| Suíte completa (`npx vitest run`) | ✅ 05/12: 953 arquivos passam. 26 falham, o mesmo número das falhas conhecidas do Windows (fim de linha, symlinks, caminhos); as 4 de `lib/estudos` são da vitrine de skills (lê as skills do disco por symlink), nenhuma do board |

---

# PR 2: Resposta certeira com as etapas de verdade e artigos antes de apostilas (itens 9/14 e 13)

O PR 1 (#920) já está em produção. Este PR fecha o card. Mexe na rota da Resposta certeira e na ordem das fontes: **o merge fica com o Martinez**.

## O que muda

### Grupo 5: o progresso de verdade (itens 9 e 14)

1. **A rota responde em partes:**
   - **Antes:** a rota `gerar` (`app/api/estudos/board/[id]/gerar/route.ts`) fazia planejar → buscar → ler → escrever num pedido só e só respondia no fim. O card ficava de 20 a 40 s com "buscando na literatura e conferindo cada citação…".
   - **Agora:** quando o navegador pede `Accept: application/x-ndjson`, a rota manda uma linha por etapa, no momento em que ela começa: `{tipo:"etapa", etapa:"planejar"}`, `"buscar"`, `"ler"` (com quantos artigos) e `"escrever"`. A última linha é `{tipo:"fim", board, criados}` ou `{tipo:"erro", error, etapa}` (só o nome da etapa, como no #909).
   - `respostaCerteira(tema, avisar)` (`lib/estudos/harness-server.ts`) avisa cada etapa **antes** de rodá-la. Não tem etapa "de mentira" por tempo: se a busca cai, o card pula de "buscando artigos" para "escrevendo a resposta".
   - Sem esse `Accept` (quem ainda está com a página antiga aberta) e no "Gerar percurso", a resposta é a de antes, num JSON só.
   - Cabeçalhos `Cache-Control: no-cache, no-transform` e `X-Accel-Buffering: no`, para o proxy não segurar as linhas.
2. **O card mostra as etapas** (`BoardEstudos.tsx`): ✓ nas feitas e ▮ na atual, por exemplo "✓ planejando a busca / ✓ buscando artigos / ▮ lendo 4 artigos…". Antes da primeira linha chegar, aparece a frase de sempre.
3. **No navegador** (`useBoardEstudos.ts`): `lerEmPartes` (`lib/estudos/progresso.ts`) junta as linhas que chegam cortadas. A mesma etapa repetida não aparece duas vezes. Se a conexão cair antes do fim: "A conexão caiu antes do fim — tente de novo.".

### Grupo 6: artigos antes das apostilas e o título que responde (item 13)

4. **Artigo antes de apostila:**
   - **Visto no teste do #909:** as fontes eram apostilas de curso misturadas com artigos.
   - **De onde vinham:** da mesma busca do Scholar (OpenAlex e as outras bases). A Resposta certeira lia os 4 primeiros achados, sem olhar o que eram.
   - **Agora:** `artigosPrimeiro` ordena os achados antes de escolher os 4. Conta revista (+2), DOI (+2) e citações (+1); apostila, notas de aula, slides, material didático e *lecture notes* no título ou na revista valem −5. No empate, fica a ordem da busca. As fontes dentro de cada card seguem a mesma ordem.
   - **A busca não muda:** nenhum provedor, chave ou cota foi tocado.
5. **O título que responde:**
   - **Antes:** o título da confirmação era a afirmação ("O oxigênio vem da água") e não respondia a pergunta.
   - **Agora:** a 1ª confirmação ganha a resposta curta da IA no título (a 1ª frase da resposta, até 180 letras: "Sim, a fotossíntese produz oxigênio a partir da quebra da água."). O corpo diz com todas as letras o que o artigo comprova (“Conferido no artigo: o oxigênio vem da água”) e traz o trecho. Assim a resposta do título não parece toda conferida quando o artigo comprova só uma parte (revisão do #922). As outras confirmações ficam como antes.
   - Só quando há citação conferida. Resposta com menos de 20 letras ("ok") não vira título.

## Para o Martinez

- **Rota `gerar` da Resposta certeira:** passa a responder em partes (`application/x-ndjson`) quando o navegador pede. Sem campo novo, sem tabela nova, sem `prisma db push`.
- **Proxy:** se o nginx da VPS segurar a resposta mesmo com `X-Accel-Buffering: no`, as etapas chegam todas juntas no fim. Nada quebra: o card mostra a frase de sempre e os cards entram no fim, como hoje.
- **Ordem das fontes:** só a escolha dos 4 artigos que a Resposta certeira lê. A busca e os provedores continuam iguais.

## Testes automáticos (PR 2)

- `lib/estudos/harness.919.test.ts`:
  - as etapas na ordem (planejar → buscar → ler 2 → escrever), cada uma avisada **antes** de rodar;
  - busca fora do ar pula o "ler";
  - sem quem avise, funciona como antes;
  - o peso de artigo (revista/DOI/citações; apostila, *lecture notes*; "slideshows" não conta como slides);
  - a ordem com o artigo de revista primeiro e a apostila de fora quando há 4 melhores;
  - as fontes do card na ordem dos artigos;
  - a resposta curta (1ª frase, até 180 letras, "ok" não vale), só com citação conferida;
  - o título da 1ª confirmação com a resposta e o corpo com a afirmação e o trecho; sem resposta curta, o card igual a antes;
  - as linhas em partes: nomes das etapas, lixo vira nada, linha cortada entre dois pedaços.
- `app/api/estudos/board/[id]/gerar/route.919.test.ts`: em partes, uma linha por etapa e o fim com o board; erro com o nome da etapa e sem o detalhe interno; salvar que falha; sem o `Accept`, o JSON de antes.
- `components/estudos/useBoardEstudos.919.test.tsx`: cada etapa aparece quando chega e some no fim; etapa repetida não duplica; linha de erro volta para o card; conexão que cai avisa; servidor antigo continua funcionando; "Gerar percurso" não pede em partes.
- `components/estudos/BoardEstudos.progresso.test.tsx`: ✓ nas feitas, ▮ e reticências na atual; antes da 1ª etapa, a frase de sempre; percurso com a sua frase.

## Como testar em produção (PR 2)

| # | Passo | Resultado esperado | Resultado |
|---|---|---|---|
| 14 | Num card de Estudo com um tema ("A fotossíntese produz oxigênio?"), clique em "⟵ Resposta certeira" e olhe o card | As etapas aparecem uma de cada vez: "planejando a busca", "buscando artigos", "lendo N artigos", "escrevendo a resposta". As feitas ganham ✓ | ✅ 06/12: uma de cada vez — planejando (1,2 s), buscando (1,7 s), lendo 4 artigos (2,8 s), escrevendo (13,0 s); terminou em 14,3 s |
| 15 | Espere terminar | Os cards de Confirmação entram como antes. O 1º tem no título a resposta ("Sim, …"); no corpo, "Conferido no artigo: …" e o trecho | ✅ 06/12: "Sim, a fotossíntese produz oxigênio."; corpo "Conferido no artigo: A fotossíntese produz oxigênio como subproduto da oxidação da água." + o trecho. 2 confirmações, 2 especulações |
| 16 | Abra as fontes das confirmações | Artigos de revista vêm antes de apostila ou notas de aula | ✅ 06/12: a fonte é artigo de revista (Revista de Ciência Elementar, 2013, com DOI e 41 citações); nenhuma apostila |
| 17 | Se as etapas aparecerem todas de uma vez no fim | Anotar: é o proxy segurando a resposta (avisar o Martinez). O resultado final tem de estar certo mesmo assim | ✅ 06/12: não aconteceu — as etapas chegaram separadas (passo 14) |

Testado em 06/12 na conta de teste da Giulia, no navegador do Claude, em 1440×900, pelo "Ver como board" (o board compartilhado agora abre como fórum, #925 do Martinez).

## Resultado dos testes (PR 2)

| Teste | Resultado |
|---|---|
| Testes novos da Resposta certeira, da rota, do navegador e do card | ✅ 05/12: 28 passam |
| Testes do board, da rota e do harness (`components/estudos`, `lib/estudos`, `app/api/estudos`) | ✅ 05/12: 352 passam; as 6 falhas são as 4 conhecidas da vitrine de skills (symlink no Windows) |
| `tsc --noEmit` | ✅ 05/12: 0 erros |
| Suíte completa (`npx vitest run`) | ✅ 05/12: 971 arquivos passam. 26 falham, os mesmos 26 conhecidos do Windows (fim de linha, symlinks, caminhos), nenhum da área do PR |
