# Fórum de estudos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O board compartilhado (`BoardEstudos`) abre como fórum em feed sobre os mesmos cards, com subcards, comentários, "Perguntar à IA" e um modal de vídeo que aprende; "Ver como board" mantém o canvas.

**Architecture:** Uma segunda visão (`ForumEstudos`) sobre a mesma Cartolina `meus-estudos`; tudo que cria card passa por `B.mudar`/`patchBoardEstudos`. Comentários (`CartolinaComentario`) e vídeos (`forum_videos`) em coleções ligadas por `cardId`, com funções próprias sobre `boardDoUsuario`. Flag de runtime `FORUM_ESTUDOS`, devolvida pelo `GET /api/estudos/board`.

**Tech Stack:** Next.js App Router, Prisma + MongoDB, Pusher (`triggerSafe`), vitest + Testing Library, SearXNG.

**Spec:** `docs/superpowers/specs/2026-12-06-forum-estudos-design.md`

## Global Constraints

- Nada do canvas sai: `BoardEstudos` continua desenhando o canvas quando a visão é `board` ou a flag está desligada.
- Flag desligada (`FORUM_ESTUDOS` ≠ `"1"`): rotas novas → 404; `GET /api/estudos/board` → `forum: false`; UI igual a hoje.
- `MAX_CARDS_ESTUDO = 500`; resposta da IA ≤ 2000 caracteres; id de vídeo `/^[\w-]{11}$/`.
- Ler = qualquer papel; comentar e pedir vídeo = qualquer papel; criar/apagar card, "Perguntar à IA", fixar vídeo = dono/editor.
- Histórico de vídeos filtrado por `userId`; vídeo recusado nunca volta para aquela pessoa naquele card.
- Textos em pt-BR no tom dos que já existem. Prisma: acrescentar o modelo no fim do schema sem `prisma format`.
- tsc com `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit`; testes `npx vitest run --root . <arquivo>`.

## Review Focus

1. Cards antigos sem `em` (todo o board atual da Giulia): o feed precisa sair numa ordem estável, não embaralhada → teste em Task 1.
2. Card com `pai` apontando para um card que não existe / ciclo de `pai`: vira tema, sem laço infinito → teste em Task 1.
3. SearXNG sem resultado do YouTube ou fora do ar: o fallback `site:youtube.com` e o 404 `sem_video` → testes em Task 3.
4. Pedir outro vídeo em sequência quando todos os resultados já foram vistos → `sem_video`, não repete → Task 3.
5. Apagar um tema e o "Desfazer" antes do tempo: nenhum subcard some do servidor → teste em Task 5.

---

### Task 1: Dados, ordem do feed e a flag

**Files:**
- Modify: `lib/estudos/board.ts` (tipo `video`, campos `em`/`video`, `MAX_CARDS_ESTUDO = 500`)
- Modify: `lib/estudos/rota.ts:16` (texto do limite: 500)
- Modify: `components/estudos/BoardEstudos.tsx` (`ROTULO`/`COR`/`PREFIXO` ganham `video: "VÍDEO"`, `"#ff8a8a"`, `"V"`)
- Create: `lib/estudos/forum.ts`, `lib/estudos/forum.test.ts`
- Modify: `prisma/schema.prisma` (modelo `VideoSugerido`, `@@map("forum_videos")`, índice `[boardId, cardId, userId, createdAt]`)
- Modify: `.github/workflows/deploy.yml` (env, `envs`, laço do recibo), `docker-compose.beta.yml` (web e worker `FORUM_ESTUDOS: ${FORUM_ESTUDOS:-0}`), `lib/flags/workerEnv.test.ts` (as duas listas)

**Interfaces:**
- Produces:
  - `CardEstudo.em?: number`, `CardEstudo.video?: { id: string; titulo: string; canal?: string; duracao?: string }`, `TipoCard` inclui `"video"`, `LARGURA.video = 300`.
  - `forumOn(env = process.env): boolean` e `exigirForum(): NextResponse | null` em `lib/estudos/forum.ts`.
  - `type NoFeed = { card: CardEstudo; nivel: number }`; `temasDoFeed(cards): CardEstudo[]` (sem pai válido, mais novo primeiro); `arvoreDoTema(cards, temaId): NoFeed[]` (pré-ordem, filhos na ordem de criação, nível ≥ 1, sem laço); `subarvore(cards, id): string[]` (o id e todos os descendentes); `idDoYoutube(url): string | null`; `buscaDoVideo(card, pai?, motivos: string[]): string`.

- [ ] **Step 1: testes em `lib/estudos/forum.test.ts`**
  - `temasDoFeed`: regra = chave `em ?? 0`, desempate pela posição na lista (maior índice = mais novo). Cards `[a{em:1}, b{em:3}, c{sem em}, d{pai:b}]` → `["b","a","c"]`; `[x{sem em}, y{sem em}]` → `["y","x"]`. Card com `pai: "z"` inexistente aparece como tema.
  - `arvoreDoTema(cards, "b")` com `d{pai:b}`, `e{pai:d}`, `f{pai:b}` → `[[d,1],[e,2],[f,1]]`; ciclo `g{pai:h}`, `h{pai:g}` não trava.
  - `subarvore(cards, "b")` → `["b","d","e","f"]`.
  - `idDoYoutube`: `https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1` → `"dQw4w9WgXcQ"`; `https://youtu.be/dQw4w9WgXcQ` → idem; `https://vimeo.com/1` → `null`; `javascript:alert(1)` → `null`.
  - `buscaDoVideo({titulo:"Fotossíntese",corpo:"…"}, undefined, ["mais curto"])` contém `"Fotossíntese"` e `"mais curto"`; sem título usa o corpo cortado em 120.
  - `sanitizarCard` aceita `{tipo:"video", video:{id:"dQw4w9WgXcQ", titulo:"t"}}`, descarta `video.id` inválido (o card de vídeo sem id válido → `null`), e guarda `em` inteiro.
  - `forumOn({FORUM_ESTUDOS:"1"})` true; `forumOn({})` false.
- [ ] **Step 2:** `npx vitest run --root . lib/estudos/forum.test.ts` → FAIL.
- [ ] **Step 3:** implementar em `lib/estudos/forum.ts` e `board.ts` (`sanitizarCard`: `em = num(c.em, 0, 9e15)`; no tipo `video`, sem `video.id` válido → `null`; título ≤ 200).
- [ ] **Step 4:** teste PASS; `lib/estudos/board.test.ts` e `lib/flags/workerEnv.test.ts` PASS.
- [ ] **Step 5:** commit `feat(forum): dados do fórum (tipo vídeo, em, ordem do feed) + flag FORUM_ESTUDOS`.

### Task 2: Comentários

**Files:**
- Create: `lib/estudos/forum-server.ts`, `app/api/estudos/board/[id]/comentarios/route.ts`, `app/api/estudos/board/[id]/comentarios/[cid]/route.ts`, `app/api/estudos/board/[id]/comentarios/route.test.ts`

**Interfaces:**
- Consumes: `boardDoUsuario`, `canalBoard` (board-server), `entrarNoBoard`/`falhaBoard` (rota), `exigirForum`, `triggerSafe`.
- Produces: `type ComentarioForum = { id; cardId; userId; nome; imagem: string | null; texto; parentId: string | null; em: string }`; `comentariosDoCard(boardId, userId, cardId)`, `contagemDeComentarios(boardId, userId): Record<string, number>`, `comentarNoCard(boardId, userId, {cardId, texto, parentId?})`, `apagarComentario(boardId, userId, cid)`; evento Pusher `EV_COMENTARIO = "comentario"` com `{ cardId }`.

- [ ] **Step 1: testes da rota** (mock de prisma/resolveUserId/triggerSafe como em `app/api/estudos/board/[id]/fala/route.test.ts`): flag off → 404; leitor comenta → 201 e `triggerSafe(canal, "comentario", {cardId})`; card inexistente → 400; texto vazio → 400; `GET ?cardId=` devolve em ordem de hora; `GET ?contagem=1` → `{contagem:{c1:2}}`; resposta a resposta pendura na raiz; `DELETE` por outro (não dono) → 403; pelo dono do board → 200.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (texto ≤ 2000; `findMany` por `{cartolinaId, cardId}` `orderBy createdAt desc take 200` e inverte; contagem via `groupBy` por `cardId`). **Step 4:** PASS. **Step 5:** commit `feat(forum): comentários por card`.

### Task 3: Vídeos que aprendem

**Files:**
- Create: `lib/search/videos.ts` (+ `.test.ts`), `app/api/estudos/board/[id]/videos/route.ts`, `app/api/estudos/board/[id]/videos/[vid]/fixar/route.ts`, `app/api/estudos/board/[id]/videos/route.test.ts`
- Modify: `lib/estudos/forum-server.ts`

**Interfaces:**
- Produces: `type VideoAchado = { id: string; titulo: string; canal?: string; duracao?: string }`; `buscarVideos(q, {env?, fetchImpl?}): Promise<VideoAchado[]>` (SearXNG `categories=videos`, só YouTube; vazio → `webSearch("site:youtube.com " + q)` e `idDoYoutube` nos links); `type VideoView = VideoAchado & { vid: string; status: "sugerido"|"recusado"|"fixado"; motivo?: string; em: string }`; `videosDoCard(boardId, userId, cardId)`; `pedirVideo(boardId, userId, {cardId, motivo?}) → {ok:true, video} | {ok:false, reason:"sem_video"|"sem_busca"|...}`; `fixarVideo(boardId, userId, vid) → {ok:true, board}`.

- [ ] **Step 1: testes** — `buscarVideos`: JSON do SearXNG com um YouTube e um Vimeo → só o YouTube; SearXNG vazio → cai no `webSearch` e extrai o id; sem `SEARXNG_URL` e sem provedor → `[]`. Rota: flag off 404; sem nenhum provedor → 503; 1º pedido grava `sugerido`; pedido com `motivo` marca o anterior `recusado` com o motivo e a busca recebe o motivo; resultado só com ids já vistos por aquela pessoa → 404 `sem_video`; histórico de outra pessoa não filtra; `fixar` por leitor → 403; por editor → cria card `video` filho com `em` e status `fixado`; o `GET` devolve só os da pessoa, mais novos em cima; limite 20 por card/pessoa → 429.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. A busca reescrita pela IA (`geminiJson`, `GEMINI_MODEL_FLASH`, 8 s) só quando há motivos; erro → `buscaDoVideo`. **Step 4:** PASS. **Step 5:** commit `feat(forum): modal de vídeo — sugere, recusa com motivo, fixa no tema`.

### Task 4: Perguntar à IA

**Files:**
- Modify: `app/api/estudos/board/[id]/gerar/route.ts`, `lib/estudos/harness-server.ts` (`responderNoTema(contexto: string, pergunta: string): Promise<string>`), teste novo `app/api/estudos/board/[id]/gerar/route.conversa.test.ts`

- [ ] **Step 1: testes** — `acao:"conversa"` com flag off → 400 (como hoje); com flag on e editor → cria 1 card `pergunta` com `pai = cardId`, `titulo = pergunta` (≤ 200), `corpo` ≤ 2000, `em` e `autor`; leitor → 403; pergunta vazia → 400; IA falha → 502 "A IA não respondeu agora — tente de novo."
- [ ] **Step 2–5:** FAIL → implementar (contexto = título/corpo do card e dos ancestrais, ≤ 3000 chars; posição `posicaoDoFilho`) → PASS → commit `feat(forum): perguntar à IA vira subcard`.

### Task 5: A tela do fórum

**Files:**
- Modify: `app/api/estudos/board/route.ts` (`forum: forumOn()`), `components/estudos/useBoardEstudos.ts` (`forum: boolean`, `ouvir(evento, fn): () => void` que liga no canal, `conversar(cardId, pergunta): Promise<string|null>`), `components/estudos/BoardEstudos.tsx` (visão por `localStorage` `forum-visao:<boardId>`; antes do `if (B.erro && !board)`: `if (B.forum && visao === "forum" && board) return <ForumEstudos …/>`; botão "Ver como fórum" na barra quando `B.forum`)
- Create: `components/estudos/ForumEstudos.tsx`, `ComentariosDoCard.tsx`, `ModalVideo.tsx`, `ForumEstudos.test.tsx`

**Interfaces:**
- `ForumEstudos({ B, fala, euId, onVerBoard })`; `ComentariosDoCard({ boardId, cardId, euId, podeApagarTudo, ouvir })`; `ModalVideo({ boardId, card, podeFixar, onFechar })`.

- [ ] **Step 1: testes** (mock de `useBoardEstudos` como `BoardEstudos.919.test.tsx`): feed na ordem de `temasDoFeed`; subcards recuados abaixo do tema; "+ Novo tema" chama `mudar` com card `nota` com `em` e posição de `lugarLivre`; "+" → Subtópico cria filho com `pai`; apagar tema mostra "Tema apagado com 2 subcards", "Desfazer" antes de `DESFAZER_MS` não chama `mudar`, depois do tempo chama `mudar([], subarvore)`; leitor não vê lixeira nem "+"; "Ver como board" grava `forum-visao:<id> = board`; o modal: abre, "Não serviu" + motivo + "Pedir outro" faz POST com `motivo`, "Fixar no tema" faz POST em `/fixar`; ComentariosDoCard envia e lista.
- [ ] **Step 2–4:** FAIL → implementar (estética: fundo `#051c32`, cards `bg-[#03182d]` com borda ciano e carimbo como o canvas; feed `max-w-[760px] mx-auto overflow-y-auto`; `ConversaDoBoard` no canto; balões nos avatares do topo) → PASS; testes antigos do BoardEstudos PASS.
- [ ] **Step 5:** commit `feat(forum): o board compartilhado abre como fórum (feed, +, comentários, vídeo)`.

### Task 6: Documentar, verificar e entregar

- [ ] `docs/FORUM_ESTUDOS.md` (o que é, flag, como ligar, rotas); cabeçalho do `BoardEstudos.tsx` menciona o fórum.
- [ ] tsc 0 erros; `npx vitest run --root .` inteiro verde.
- [ ] Navegador: `/workstation/student` com `FORUM_ESTUDOS=1` local (Atlas é prod: não gravar; usar a prévia com dados de mentira se não houver login local).
- [ ] PR contra main, CI verde, merge com o OK do dono, deploy, o dono liga `FORUM_ESTUDOS=1`.
