# Fórum de estudos: o board compartilhado vira um feed

Data: 06/12/2026 · Pedido do dono · Branch `claude/forum-estudos`

## Por que

O dono descobriu "a real essência da sala de estudos compartilhada": é um **fórum**. O board principal é um **feed**. Cada
tema/estudo é um *header* em forma de **card**. As conversas e os subtópicos são **subcards** embaixo dele, com a mesma
estética de cards que se interligam, removíveis e apagáveis. O mais recente fica em cima: o feed cresce para cima conforme
as pessoas criam. Várias pessoas comentam e discutem dentro de um tema. Tudo é ação do usuário: um botão **+** cria um
subtópico ou pede um **vídeo de referência**. O vídeo abre num **modal só de vídeo** onde a IA indica vídeos. Se o vídeo não
satisfizer, a pessoa pede outro ali mesmo, e o modal vai virando um feed que cresce e aprende com o que ela pede.

A sala de estudos **individual** (o Blueprint, `SalaBlueprint`, com os estudos na sidebar) **não muda**.

## Decisões do dono (06/12)

- **A**: o individual fica intacto. O que muda é o board que abre em "Abrir board compartilhado" (`BoardEstudos`,
  Cartolina `surface: "meus-estudos"`), onde ele e a Giulia já estão.
- **1**: o board compartilhado abre como **fórum (feed)** por padrão, sobre os **mesmos cards**. Um botão **"Ver como
  board"** mostra o canvas de hoje com os mesmos cards. Nada sai ("nunca tirar, apenas acrescentar"). O que se cria no
  fórum aparece no canvas e vice-versa.
- A conversa por mensagem (balões) e a voz ao vivo (#924) continuam valendo no fórum.

## Objetivos

1. Feed de temas, o mais recente em cima, sobre os cards que já existem.
2. Subcards ligados ao tema (linha à esquerda, recuados), apagáveis por quem pode.
3. Comentários com várias pessoas em cada tema e subcard (discussão, respostas de um nível).
4. Botão **+** em cada tema/subcard: **Subtópico**, **Perguntar à IA**, **Vídeo de referência**.
5. Modal de vídeo: a IA indica vídeos do tema; "Pedir outro" (com o motivo opcional) traz um vídeo novo, que nunca repete
   um já visto naquele card, e a busca seguinte leva em conta os motivos. "Fixar no tema" vira um subcard de vídeo.
6. Toggle Fórum ↔ "Ver como board".

## Fora do escopo

- Mudar o Blueprint individual, a sidebar dos estudos, a SalaColetiva (#921) ou o canvas em si.
- Reordenar a mão os temas do feed, votos/curtidas, notificações por e-mail.
- Upload de vídeo próprio.

## Anti-objetivos (falhar mesmo "funcionando")

- Apagar, esconder ou converter os cards que já existem; o canvas deixar de abrir.
- Os cards criados no fórum ficarem empilhados uns em cima dos outros quando alguém abrir "Ver como board".
- O modal sugerir de novo um vídeo que a pessoa recusou.
- O fórum ser outro lugar que a pessoa precisa descobrir: ele é o que abre no "Abrir board compartilhado".

## Abordagens consideradas

- **Fórum como coleção nova** (outro modelo/Cartolina separada, copiando os cards): duplica dados e o canvas e o feed
  divergem. Descartada pela decisão 1 (mesmos cards).
- **Converter o board em feed e tirar o canvas**: viola "nunca tirar". Descartada (opção 2).
- **Escolhida: uma segunda VISÃO sobre os mesmos cards.** O feed é só outra forma de desenhar a lista `cards` da
  Cartolina; tudo que o fórum grava passa pelo mesmo `patchBoardEstudos` (controle otimista, `rev`, Pusher `board-mudou`).
  Comentários e vídeos ficam em coleções próprias, ligadas por `cardId`.

## Como funciona

### Dados

- **Card**: `CardEstudo` (lib/estudos/board.ts) ganha dois campos opcionais e um tipo:
  - `em?: number`: quando foi criado (ms). Os antigos não têm; a ordem do feed usa `em`, e sem `em` cai na posição no
    array (os mais ao fim do array contam como mais novos). `sanitizarCard` aceita e limita.
  - `video?: { id: string; titulo: string; canal?: string; duracao?: string }`: só no tipo novo.
  - tipo novo **`video`** (`TIPOS_CARD`, `LARGURA`, e no canvas `ROTULO`/`COR`/`PREFIXO`: "VÍDEO", vermelho suave, "V").
    O `id` é o id do YouTube validado (`/^[\w-]{11}$/`).
- **Tema** = card sem `pai` (qualquer tipo). **Subcard** = card com `pai`. A árvore aparece inteira, recuada por nível.
- **Comentários**: o modelo `CartolinaComentario` que já existe (`cartolinaId`, `cardId`, `userId`, `texto`, `parentId`).
  **Não** dá para reusar `comentar`/`listarComentarios` do cowork-store: eles leem os cards pelo sanitizador da cartolina
  genérica, que descarta os tipos `estudo`/`percurso`/`confirmacao`/`especulacao` (`lib/caderno/cartolina-tipos.ts:32`), e
  listam o board inteiro (500 mais antigos). Funções novas em `lib/estudos/forum-server.ts`, sobre `boardDoUsuario`/
  `lerCards`: `comentariosDoCard(boardId, cardId)` (os 200 mais novos daquele card, devolvidos em ordem de hora),
  `contagemDeComentarios(boardId)` (agregado por `cardId`, para o 💬 N), `comentarNoCard` (resposta de um nível, como o
  cowork) e `apagarComentario` (autor ou dono do board). Comentário de card apagado fica órfão e não aparece. O purge de
  usuário já apaga por `userId` em toda coleção (`purgeUser.ts:17-18, 46-52`): nada a fazer.
- **Vídeos do modal**: coleção nova `forum_videos` (modelo `VideoSugerido`): `boardId`, `cardId`, `userId` (quem
  pediu), `videoId`, `titulo`, `canal?`, `duracao?`, `status` (`sugerido` | `recusado` | `fixado`), `motivo?`, `createdAt`.
  Índice `[boardId, cardId, userId, createdAt]`. É o "aprendizado": o que a pessoa recusou (e por quê) entra na próxima
  busca dela e nunca volta para ela. **O histórico do modal é de cada pessoa** (filtro por `userId`): a recusa de um não
  esconde o vídeo dos outros. O que é de todos é o vídeo **fixado**, que vira subcard.
- **Limite de cards**: `MAX_CARDS_ESTUDO` sobe de 300 para **500** (o fórum cresce; 500 × 6 KB ≈ 3 MB, longe dos 16 MB do
  Mongo; o PATCH manda só as operações). A resposta da IA em "Perguntar à IA" é cortada em 2.000 caracteres. No limite, o
  fórum mostra o aviso que o canvas já mostra (`rota.ts:16`).

### Servidor (todas as rotas com `entrarNoBoard` + `boardDoUsuario`; ler = qualquer papel, escrever = dono/editor)

- Papéis: **leitor** também comenta e pede vídeos (num fórum, comentar é o básico, e o leitor já fala na conversa do
  board). Criar/apagar cards, "Perguntar à IA" e "Fixar no tema" continuam só dono/editor.
- `GET /api/estudos/board/:id/comentarios?cardId=` (um card) e `GET ...?contagem=1` (o 💬 N de todos);
  `POST /api/estudos/board/:id/comentarios { cardId, texto, parentId? }` → cria (forum-server, **sem** a flag
  `CARTOLINA_COWORK`) e avisa o canal `presence-estudos-<id>` com o evento `comentario` (`{ cardId }`), para os outros recarregarem.
- `DELETE /api/estudos/board/:id/comentarios/:cid` → autor ou dono.
- `POST /api/estudos/board/:id/gerar` ganha `acao: "conversa"` com `{ cardId, pergunta }`: a IA responde a pergunta no
  contexto do tema (título/corpo do card e dos ancestrais), com o mesmo `geminiJson` do harness e `GEMINI_MODEL_FLASH`,
  e grava UM subcard `pergunta` filho (`titulo` = a pergunta, `corpo` = a resposta). Rate limit `ai-heavy`.
- `GET /api/estudos/board/:id/videos?cardId=` → o feed do modal (os já sugeridos daquele card, mais novos em cima).
- `POST /api/estudos/board/:id/videos { cardId, motivo? }` → "pedir um vídeo / pedir outro". Monta a busca a partir do
  tema (título + corpo do card e do pai) e dos motivos das recusas; busca no **SearXNG** (`categories=videos`, só
  resultados do YouTube, extrai o id do link); tira os já vistos naquele card; pega o primeiro; grava `sugerido`. Se o
  pedido traz `motivo`, a sugestão anterior em `sugerido` vira `recusado` com esse motivo. A busca é uma função própria
  (`buscarVideos` em `lib/search/videos.ts`), não o `webSearch`: chama o SearXNG com `categories=videos` e fica só com
  os links do YouTube. Se o SearXNG não trouxer nada do YouTube (o motor padrão dele não foi conferido nesta instância),
  cai no `webSearch` com `site:youtube.com <busca>` e extrai os ids dos links `watch?v=`/`youtu.be/`. Sem resultado novo: `404
  sem_video` e o modal diz "Não achei outro vídeo agora". `ai-light`. Sem `SEARXNG_URL`: `503`.
  A IA entra só para reescrever a busca quando há motivos ("mais curto", "em português", "mais prático"): uma chamada
  `geminiJson` curta que devolve a string de busca; se falhar, usa o tema puro.
- `POST /api/estudos/board/:id/videos/:vid/fixar` → `fixado` e cria o subcard `video` filho do card (via
  `patchBoardEstudos`).

### Cliente

- `components/estudos/ForumEstudos.tsx` (novo): o feed. Recebe o mesmo `B` de `useBoardEstudos` e o `fala` de
  `useFalaNoBoard` (o `BoardEstudos` decide qual visão desenhar; o estado de visão fica em `localStorage`
  `forum-visao:<boardId>`, padrão `forum`).
  - Topo: título do board, avatares de quem está (com o balão de fala e o 🎧, como no canvas), **+ Novo tema**,
    Compartilhar (o `ConvitesBoard` de hoje), **Ver como board**.
  - Feed: coluna central (máx. ~760 px), temas do mais novo para o mais velho, cada um um card no estilo dos cards do
    board (fundo azul técnico, traço ciano, carimbo `E-01`), com os subcards embaixo, recuados por nível e ligados por uma
    linha à esquerda. Cada card: título, corpo, autor, carimbo, ações **+** (menu: Subtópico · Perguntar à IA · Vídeo de
    referência), **💬 N** (abre os comentários embaixo do card), lixeira (quem pode), e no tema de estudo os botões que já
    existem ("Gerar percurso", "Resposta certeira").
  - Apagar no fórum apaga o card **e os subcards dele** (num fórum, apagar um tema leva a discussão junto; no canvas os
    filhos ficariam soltos e pulariam para o feed como temas). O aviso diz quantos ("Tema apagado com 3 subcards") e tem o
    "Desfazer" de `DESFAZER_MS` do canvas; o `remove` só vai ao servidor quando o aviso some. O canvas continua como é
    (apaga só o card; os filhos perdem o `pai`).
  - Card de vídeo: miniatura (`https://i.ytimg.com/vi/<id>/hqdefault.jpg`) e título; clicar abre o modal naquele vídeo.
  - Posição no canvas de quem é criado no fórum: `posicaoDoFilho` para subcards e `lugarLivre` para temas (as funções que
    o canvas já usa), para "Ver como board" nunca empilhar.
- `components/estudos/ModalVideo.tsx` (novo): modal grande. Em cima, o player (`https://www.youtube-nocookie.com/embed/<id>`).
  Embaixo, o feed das sugestões daquele card (mais nova em cima), cada uma com **Fixar no tema** e **Não serviu**. "Não
  serviu" abre um campo curto "O que faltou? (opcional)" e **Pedir outro**. Esc fecha; foco preso dentro.
- `ComentariosDoCard.tsx` (novo): lista com nome, hora, respostas de um nível, campo "Comentar…", apagar o próprio.
  Recarrega quando chega o evento `comentario` com aquele `cardId`.
- `BoardEstudos.tsx`: quando a visão é `forum`, desenha `ForumEstudos` em vez do canvas; no canvas, um botão **"Ver como
  fórum"** na barra de cima. O canvas desenha o tipo `video` como os outros cards (carimbo V, miniatura).
- `ConversaDoBoard` (balões/voz): no fórum fica no mesmo canto; os balões aparecem nos avatares do topo (não há cursor).

### Flag

`FORUM_ESTUDOS=1` (servidor, lida em runtime por `GET /api/estudos/board` e devolvida como `forum: true` no JSON, porque
`NEXT_PUBLIC_*` não existe em runtime). Desligada: tudo como hoje. As rotas novas respondem 404 com a flag desligada.
Plumbing: deploy.yml (env/envs/recibo), `docker-compose.beta.yml` web+worker, `lib/flags/workerEnv.test.ts`. O dono liga
em GitHub Variables + `gh run rerun` (receita da memória).

## Testes

- `lib/estudos/forum.ts` (puro): ordem do feed (`em`, e o fallback pela posição), árvore de subcards, a busca do vídeo a
  partir do card e dos motivos, a extração do id do YouTube, filtrar os já vistos.
- Rotas: comentários (papéis, apagar só autor/dono, evento), vídeos (flag, sem SearXNG, recusa grava motivo, não repete,
  fixar cria subcard), `gerar` conversa (só editor, cria 1 filho).
- Componentes: feed na ordem certa, + cria subtópico com `pai` e `em`, Desfazer, toggle de visão persiste, modal pede outro
  com motivo e fixa.
- tsc 0 erros, vitest inteiro verde, e um olhar no navegador em `/workstation/student` com a flag local.

## Decisões que tomei (o dono pode trocar)

1. Apagar no fórum leva os subcards junto (com Desfazer).
2. Leitor comenta e pede vídeos; não cria cards nem fixa vídeo.
3. Limite do board sobe para 500 cards; a resposta da IA tem no máximo 2.000 caracteres.
4. O histórico de vídeos do modal é de cada pessoa; o vídeo fixado é de todos.
5. "Perguntar à IA" vira um subcard de pergunta com a resposta (não um chat dentro do card).
6. A ordem do feed é pela criação do tema (não sobe quando alguém comenta).

## O que fica para quem constrói

Os textos exatos dos botões e avisos (seguir o tom dos que já existem), o visual fino dos cards do feed dentro do estilo do
board, o limite de sugestões por card (sugestão: 20) e por minuto.
