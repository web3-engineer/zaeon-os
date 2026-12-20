# Testes — #934: Sala de Estudos na sidebar, sem "Estudos antigos", e o board e o fórum em "Em grupo"

Pedido do Martinez (07/12):
- a lista dos estudos aparece na sidebar do laboratório como as conversas da Aura;
- "Estudos antigos" sai inteiro (os blueprints antigos também; os dados continuam no banco);
- o board e o fórum abrem pela sidebar.

As imagens de referência estão no card #934.

## O que muda

### A lista dos estudos na sidebar, de qualquer tela
1. **Passar o mouse em "Sala de Estudos" mostra a lista de qualquer tela** (Aura, Escritório, Marketplace…), como as conversas.
   - Antes, ela só aparecia com a Sala na tela **e** um estudo aberto.
   - Agora a lista carrega sozinha (`EstudosNaSidebar`, em `SalaEstudos.tsx`) e relê toda vez que a seção abre.
2. **O mesmo visual das conversas:** "+ Novo estudo", os estudos por dia (Hoje, Últimos 7 dias…) e "de Ana" em quem compartilhou.
   - O estudo aberto na Sala fica marcado em âmbar.
   - Os convites pendentes também aparecem.
3. **Clicar num estudo entra na Sala com ele**, de qualquer tela. Se o board estiver aberto, sai do board para o estudo.

### Sem "Estudos antigos"; o board e o fórum em "Em grupo"
4. **"Estudos antigos" saiu** da lista grande e da sidebar. A Sala de antes (os blueprints) não abre mais por aqui.
5. **A seção "Em grupo"** (na lista grande e na sidebar) junta o que é de mais de uma pessoa:
   - as salas coletivas, com a etiqueta "coletivo" e "N pessoas";
   - os boards (o meu e os de convite), com a etiqueta "board" e "de Fulano".
   - Quem ainda não tem board vê "Meu board": abrir cria, como fazia o "Abrir board compartilhado".
6. **Clicar num board abre o board na Sala**; o "Ver como fórum" continua na barra de cima dele.
7. **O "← Blueprint" do board e do fórum virou "← Estudos"** e volta para a lista. Sem a Sala nova (flag desligada), continua "← Blueprint", como antes.
8. Os **links de convite** (`?board=`) continuam abrindo o board direto.

## Para o Martinez (`@web3-engineer`)
- **`boardsCompartilhados`:** o limite de 50 agora vale para os boards de **estudos** (antes cortava as participações de qualquer superfície primeiro, e um board de estudos podia sumir).
- **Fica com você (já era assim antes deste PR):** abrir um board de convite passa pelo `GET /api/estudos/board`, que cria o meu board se eu não tiver; e duas abas abrindo "Meu board" ao mesmo tempo podem criar dois. Corrigir pede mexer no `useBoardEstudos` e no schema (único por dono e superfície).
- **Rota (leitura, sem cota):** `GET /api/estudos/board?lista=1` → `{ meu, compartilhados }`. Só id e título para a sidebar, e **não cria** o meu board (o `GET` sem `?lista=1` continua igual). A função nova é `listaDeBoards` em `lib/estudos/board-server.ts`.
- **A barra do laboratório** (`app/research-lab/page.tsx`): com a flag `ESTUDO_ARTEFATO` ligada, embaixo de "Sala de Estudos" entra a `EstudosNaSidebar`. Sem a flag, continua o portal dos blueprints (`BlueprintsSlot`), como antes.
- **Board e fórum** (#925): só a prop nova `rotuloVoltar` ("Estudos" ou "Blueprint") no botão "←".
- **Pedido de board pela sidebar:** `abrirBoard(id)` em `lib/chat/conversasNav.ts`, igual ao `abrirEstudo` (evento + pedido guardado). `StudyRoomContent.tsx` atende.
- **Coletivos:** o hook novo `useSalasColetivas` em `ListaColetivos.tsx`. A `ListaColetivos` em si não mudou.
- Sem schema, sem cota.

## Testes automáticos
- `components/estudo/SalaEstudos.test.tsx` (35 testes):
  - **novos:** sem "Estudos antigos"; "Em grupo" com o meu board e os de convite (abrir pede o board certo); "Meu board" para quem não tem; a sala coletiva com a etiqueta;
  - **`EstudosNaSidebar`:** carrega sozinha, sem a Sala montada; clicar num estudo entra na Sala; o board também entra; relê quando a seção abre; o estudo aberto fica marcado e, clicado de outra tela, leva de volta à Sala; se a lista de boards não vier, "Em grupo" continua com o "Meu board"; uma resposta velha não pisa na lista nova; o pedido mais novo vence (board × estudo); os avisos de erro (novo estudo, convite).
- `app/workstation/student/StudyRoomContent.test.tsx` (7 testes): a Sala nova sem a de antes; o board pedido por "Em grupo" abre (também se foi pedido antes de a Sala montar) e o "← Estudos" volta; pedir um estudo sai do board; com a flag desligada, continua "← Blueprint".
- `components/estudos/VoltarEstudos.934.test.tsx` (novo, 3 testes): "← Estudos" no fórum e no board; sem o rótulo, "← Blueprint".
- `app/api/estudos/board/lista.934.test.ts` (novo, 3 testes): `?lista=1` devolve o meu e os de convite (só id e título), e a consulta filtra pelo usuário e pelos boards de estudos (no máximo 50); quem não tem board recebe `meu: null` e **nada é criado**; sem `?lista=1`, continua igual.
- `npx tsc --noEmit` limpo; `eslint` sem erro nos arquivos mexidos (só avisos que já existiam).
- **Suíte inteira (`npx vitest run`, no Windows, 07/12):**
  - 996 arquivos passam, 31 falham e 3 são pulados. Em testes: 9.718 passam, 73 falham e 129 são pulados.
  - 27 das falhas são as conhecidas do Windows (fim de linha, symlinks, caminhos): `lib/agent/*`, `agentic-skill/runner`, `agents/noether`, `chat/figuras` e `chat/geometria`, `estudos/vitrine*` e `VitrineEstudos.mercado`, `desbloqueioEstudo` e `moduloDoItem`, `flags/*`, `forja`, `leitor`, `octa/*`, `pentest`, `studio/storage` e `whatsapp`.
  - As outras 4 são tempo (passam do limite de 5 s com a máquina cheia): `orquestra/conversa`, `orquestra/hermesApp`, `ai/proNasPesadas` e `blueprint/busca`. Nenhuma usa arquivo deste PR.
  - Nenhuma falha na Sala de Estudos, no board, no fórum, nos coletivos nem na rota do board.

## Verificado na prévia
Numa prévia local com dados de mentira (1366), comparando com a imagem do card:
- a sidebar com "+ Novo estudo", os estudos por dia, "de Ana" e "Em grupo" (coletivo, "Meus estudos" e "MBA em Data Science · de Martinez", com as etiquetas);
- a lista grande sem "Estudos antigos", com "Em grupo" embaixo de "Seus estudos".

A barra do laboratório de verdade, o board e o fórum precisam de login: ficam para o teste em produção, abaixo.

## Como testar em produção

| # | Passo | Esperado | Resultado |
|---|---|---|---|
| 1 | No chat da Aura, passar o mouse em "Sala de Estudos" | A lista dos estudos abre embaixo: "+ Novo estudo", os estudos por dia e "Em grupo" | |
| 2 | Clicar num estudo dessa lista | Entra na Sala com o estudo aberto; na lista, ele fica em âmbar | |
| 3 | Na tela "Estudos" (sem estudo aberto), passar o mouse em "Sala de Estudos" | A lista aparece também | |
| 4 | Olhar a lista grande | Sem "Estudos antigos"; "Em grupo" embaixo de "Seus estudos" | |
| 5 | Em "Em grupo", clicar num board | Abre o board; "Ver como fórum" na barra de cima | |
| 6 | No board e no fórum, clicar em "← Estudos" | Volta à lista de estudos | |
| 7 | Com o board aberto, clicar num estudo da sidebar | Sai do board e abre o estudo | |
| 8 | "+ Novo estudo" na sidebar, de outra tela (Escritório) | Pede o nome, cria e abre o estudo na Sala | |
| 9 | Um link de convite `?board=` | Abre o board direto | |
| 10 | Celular (375): Menu → Sala de Estudos | A lista e "Em grupo" aparecem, como as conversas | |

## Resultado dos testes
Produção, conta de teste.

| # | Resultado |
|---|---|
| 1–7, 10 | ✅ 07/12 (prints em prints-teste-934/01–08). No celular, a lista ficava abaixo da dobra — corrigido no #938 (uma lista por vez pela aba) |
| 8 | ✅ 09/12: do Escritório, "+ Novo estudo" na barra abriu "Nome do estudo" no visual da Zaeon; "Teste 934" foi criado e abriu na Sala, com "Crie a 1ª lição para começar" |
| 9 | ✅ 09/12: o link de leitura do board (copiado pelo dono) abriu direto no board, com "Só leitura" e "Meus estudos — de GIULIA" em cima |

