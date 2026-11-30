# P2 · Study requests (pedidos de estudo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone can ask an agent in Mensagens for a study that doesn't exist yet. The agent records a study request, and open requests show on the marketplace as "wanted" cards that others can back.

**Architecture:** A new `PedidoEstudo` model and a server library (`lib/pedidos/*`) own creation, de-duplication, the daily limit and backing. The agent gets a write tool `pedir_estudo`, registered only with the flag on. Like `buscar_livro`, its result is appended by **code** (not the model) to the answer as a fenced `pedido-estudo` block, which `ChatMarkdown` renders as a card. The marketplace gets a "Pedidos" tab with the same card, a "Back" button, and a "Request a study" button that opens Mensagens with Aura and a prefilled message.

**Tech Stack:** Next.js App Router, Prisma on MongoDB, the agent runtime registry (`lib/agent/runtime.ts`), the harness (`lib/agent/aura-harness.ts`), vitest, react-i18next.

**Spec:** `docs/superpowers/specs/2026-11-28-pedidos-de-estudo-mensagens-design.md` (§5 P2 and §7). Builds on P1 (PR #888, `components/mensagens/*`).

## Global Constraints

- Flag `PEDIDOS_ESTUDO`: **runtime, server-side**, off by default (`"1"`/`"true"` = on), the same pattern as `lib/mensagens/flags.ts`. Off = the tool is not registered (the agent neither has it nor announces it), `/api/estudos/pedidos*` answer 404, and the marketplace shows no "Pedidos" tab.
- "Request a study" in the marketplace needs **both** flags (`PEDIDOS_ESTUDO` and `MENSAGENS`), because it opens Mensagens. The GET route says so in `podePedirNoChat`.
- Limits copied from the spec: **5 requests per user per rolling 24 h**. Text caps: `titulo` 3–120 chars, `descricao` ≤ 1000, `nicho` ≤ 60, `tags` ≤ 6 × 30 chars.
- **Duplicate guard:** a new request whose normalized title equals an **open** one becomes a +1 on it, and the agent says so.
- Status values: `"aberto" | "assumido" | "publicado" | "cancelado"`. P2 only creates `aberto`. The other fields (`responsavelId`, `assumidoAte`, `pesquisaId`) are in the schema now for P4, unused here.
- **"Take it" is not in P2.** It needs P4's eligibility check. Cards show the qualifying quest, or "aguardando trilha" when there is none.
- Schema changes are additive. `DATABASE_URL=mongodb://localhost:27017/x npx prisma validate && … generate`. **Never `prisma format`.**
- All routes: session from `sessaoUsuario`, `isObjectId` on ids. The userId always comes from the session or the tool context, never the client body.
- Copy in Portuguese, inline (as in P1). Only the marketplace tab label goes into the 7 locales (`vitrine.filtroPedidos`).
- `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit` = 0 errors. Full `npx vitest run` is green.
- Branch `claude/pedidos-estudo-p2`, cut from the P1 branch tip. The PR targets `main` if #888 is merged by then; otherwise it targets the P1 branch and is retargeted after #888 merges (check the result is an ancestor of `origin/main` after merging — see memory `pilha-de-prs-merge`).
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Two people ask for "Solana básico" and "solana  BÁSICO!"** → one request with two backers, not two requests (Task 2).
2. **A 6th request within 24 h** → refused with a message the agent can relay ("você já fez 5 pedidos hoje"), and nothing is written (Task 2).
3. **Backing:** the requester backing their own request is a no-op, and backing twice counts once (Task 2).
4. **Flag off:** the agent's tool list has no `pedir_estudo`, and the capabilities prompt doesn't mention it (Task 3).
5. **A forged card:** a `pedido-estudo` block with a bad slug or extra HTML renders as a plain code block, and the card's link is only ever `/research-lab?…&pedido=<slug>` with `slug` matching `^[a-z0-9-]{1,60}$` (Task 4).

---

### Task 1: Flag, schema and the pure core

**Files:**
- Create: `lib/pedidos/flags.ts`, `lib/pedidos/pedidos.ts`, `lib/pedidos/pedidos.test.ts`, `lib/pedidos/quests.ts`
- Modify: `prisma/schema.prisma` (new model after `PesquisaVitrine`)

**Interfaces:**
- Produces: `pedidosOn(): boolean`; `exigirPedidos(): NextResponse | null` (404 when off).
- Produces (Prisma): model `PedidoEstudo { id, slug String @unique, chave String /* normalized title */, autorId String @db.ObjectId, titulo, descricao String @default(""), nicho String @default(""), tags String[] @default([]), cursoId String?, status String @default("aberto"), apoiadores String[] @default([]) /* userIds */, responsavelId String? @db.ObjectId, assumidoAte DateTime?, pesquisaId String? @db.ObjectId, origem String @default("chat"), canalId String? @db.ObjectId, criadoEm DateTime @default(now()), updatedAt DateTime @updatedAt, @@index([status, criadoEm]), @@index([chave, status]), @@index([cursoId, status]), @@index([autorId, criadoEm]), @@map("pedidos_estudo") }`.
- Produces: `chaveDoTitulo(titulo: string): string` (lowercase, no accents, punctuation → space, collapsed spaces, trimmed).
- Produces: `normalizarPedido(entrada: unknown): { ok: true; pedido: { titulo: string; descricao: string; nicho: string; tags: string[] } } | { ok: false; erro: string }` (trims, applies the caps; `titulo` < 3 chars → error "Diga em poucas palavras o tema do estudo."; tags deduped, lowercased, at most 6).
- Produces: `type Quest = { cursoId: string; titulo: string; termos: string[] }` and `QUESTS: readonly Quest[] = []` in `lib/pedidos/quests.ts` (P3 adds Solana Blockchain Basics).
- Produces: `cursoDoTema(texto: string, quests: readonly Quest[]): string | null`. Token match: the quest whose `termos` (normalized with `chaveDoTitulo`) overlap most with the tokens of `texto`. At least 2 overlapping tokens, or 1 when the quest has a single term; ties go to list order; no overlap → null.
- Produces: `paraCartao(p: PedidoLinha, nomes: { autor: string; quest: string | null }): CartaoPedido` where `CartaoPedido = { slug: string; titulo: string; descricao: string; nicho: string; status: string; apoios: number; autor: string; quest: string | null }`, and `apoios = apoiadores.length + 1` (the requester counts).

- [ ] **Step 1: Write the failing tests** (`pedidos.test.ts`):
  - `chaveDoTitulo("  Solana  BÁSICO!! ")` → `"solana basico"`.
  - `normalizarPedido({ titulo: "ab" })` → error. `normalizarPedido({ titulo: "x".repeat(200), tags: ["A","a","b","c","d","e","f","g"] })` → titulo of 120 chars and `tags` `["a","b","c","d","e","f"]`.
  - `cursoDoTema("quero estudar o básico de blockchain Solana", [{ cursoId:"solana-basico", titulo:"Solana Blockchain Basics", termos:["solana","blockchain"] }])` → `"solana-basico"`.
  - `cursoDoTema("receitas de bolo", sameList)` → `null`. With `QUESTS` (empty) → `null`.
  - `paraCartao` counts the requester (`apoiadores: []` → `apoios: 1`).
  - `pedidosOn`/`exigirPedidos` as in `lib/mensagens/flags.test.ts`.
- [ ] **Step 2: Run** `npx vitest run lib/pedidos`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** the four files and add the schema model by hand; then `DATABASE_URL=mongodb://localhost:27017/x npx prisma validate && DATABASE_URL=mongodb://localhost:27017/x npx prisma generate`. Expected: "valid", client generated.
- [ ] **Step 4: Run** `npx vitest run lib/pedidos`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(pedidos): flag PEDIDOS_ESTUDO + PedidoEstudo + núcleo puro`.

### Task 2: Server library — create, de-duplicate, limit, back

**Files:**
- Create: `lib/pedidos/server.ts`, `lib/pedidos/server.test.ts`

**Interfaces:**
- Consumes: Task 1 (`chaveDoTitulo`, `normalizarPedido`, `cursoDoTema`, `QUESTS`).
- Produces: `type DbPedidos` (the minimal Prisma surface: `pedidoEstudo.{findFirst, findUnique, count, create, update}`), so tests pass a fake.
- Produces: `LIMITE_DIA = 5`.
- Produces: `criarPedido(db: DbPedidos, e: { userId: string; canalId?: string | null; entrada: unknown; quests?: readonly Quest[]; agora?: Date }): Promise<{ ok: true; pedido: PedidoLinha; resultado: "criado" | "juntou" | "ja_era_seu" } | { ok: false; erro: string; code: "invalido" | "limite" }>`.
  - Invalid → `invalido` with the message from `normalizarPedido`.
  - An open request with the same `chave` exists: if the user is its author or already a backer → `ja_era_seu`; else push the user into `apoiadores` → `juntou`. Neither path counts toward the limit.
  - Else count the user's requests with `criadoEm` in the last 24 h. If ≥ 5 → `limite`, with the error "Você já fez 5 pedidos hoje. Amanhã dá pra pedir mais." Else create with `cursoId = cursoDoTema(titulo + " " + tags.join(" "), quests ?? QUESTS)`, a unique `slug` (`slugify` from `lib/estudos/vitrineAdmin`, with a `-<5 base36>` suffix when it's taken in `pedidoEstudo`), `origem: canalId ? "chat" : "vitrine"` → `criado`.
- Produces: `apoiar(db: DbPedidos, slug: string, userId: string): Promise<{ ok: true; apoios: number; apoiando: boolean } | { ok: false; code: "nao_existe" | "fechado" }>`. Only `aberto` requests can be backed. The author → `apoiando: true` with no write. Already a backer → no write. Otherwise push.

- [ ] **Step 1: Write the failing tests** with an in-memory fake `DbPedidos`:
  - First request → `criado`, `status: "aberto"`, `apoiadores: []`.
  - A second user with "solana  BÁSICO!" against the open "Solana básico" → `juntou`, and the same row now has `apoiadores` containing that user.
  - The author asking again → `ja_era_seu`, no write.
  - 5 creations in 24 h, then a 6th with a new title → `limite`, and the row count stays 5. A creation 25 h later succeeds.
  - Slug collision → the second slug ends with `-` plus 5 chars.
  - `apoiar`: the author → `apoiando: true`, no update call; a second user → `apoios` 2; the same user again → `apoios` 2; a `publicado` request → `fechado`; an unknown slug → `nao_existe`.
- [ ] **Step 2: Run** `npx vitest run lib/pedidos/server.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `lib/pedidos/server.ts`.
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `feat(pedidos): criar (com duplicata e limite de 5/dia) e apoiar`.

### Task 3: The agent tool `pedir_estudo`

**Files:**
- Create: `lib/pedidos/tool.ts`, `lib/pedidos/tool.test.ts`
- Modify: `lib/agent/runtime.ts` (`ToolContext` gains `canalId?: string`; `ToolResult` gains `pedido?: CartaoPedido`; call `registrarPedirEstudo()` next to `registrarAbrirUrl()` ~line 443), `lib/agent/aura-harness.ts` (capture `res.pedido` next to `livrosAchados` ~line 754; append the block next to `anexarLivros` ~line 1056)
- Test: `lib/agent/aura-harness.pedido.test.ts`

**Interfaces:**
- Consumes: `criarPedido` (Task 2), `paraCartao` (Task 1).
- Produces: `pedirEstudoDef: ToolDef` (`name: "pedir_estudo"`, `risk: "write"`, `minPlan: "free"`, `timeoutMs: 8000`). Schema: `titulo` (STRING, required), `descricao`, `nicho`, `tags` (ARRAY of STRING). The description, verbatim: "Registra um PEDIDO de estudo que ainda não existe no Marketplace, em nome da pessoa. Use quando ela pedir um estudo/pesquisa/material novo sobre um tema. Antes, se o tema estiver vago, pergunte o que ela quer estudar."
  - `run` reads `ctx.userId` (missing → `falha("Entre na sua conta para pedir um estudo.", "denied")`) and `ctx.canalId`, and calls `criarPedido(prisma, …)`.
  - It returns `findings` with one claim per outcome: `criado` "Pedido registrado: «<titulo>». Aparece no Marketplace, aba Pedidos."; `juntou` "Já existia um pedido igual — entrei com o seu apoio (<n> pessoas pedindo)."; `ja_era_seu` "Você já pediu esse estudo."; `limite` the limit message.
  - It sets `pedido: paraCartao(...)` on success. `nomes.autor` comes from `prisma.user.findUnique({ where: { id: pedido.autorId }, select: { name: true } })` ("Alguém" when null); `nomes.quest` is the `titulo` of the `QUESTS` entry whose `cursoId` matches, or null.
- Produces: `registrarPedirEstudo(env = process.env): boolean` — registers only when `PEDIDOS_ESTUDO` is on.
- Produces: `anexarPedido(a: StructuredAnswer, pedido: CartaoPedido | null): StructuredAnswer` — appends ``"```pedido-estudo\n" + JSON.stringify(pedido) + "\n```"`` to `nucleo` (after the model's text, like `anexarLivros`).
- In `agent-turn.ts` no change is needed beyond `hctx` already carrying `canalId` (the `ToolContext` type now declares it).

- [ ] **Step 1: Write the failing tests:**
  - `registrarPedirEstudo({})` → false and `getTool("pedir_estudo")` undefined; `registrarPedirEstudo({ PEDIDOS_ESTUDO: "1" })` → true.
  - `pedirEstudoDef.run` with no `userId` → `ok: false, code: "denied"`.
  - With a fake db injected through a module mock of `@/src/lib/prisma` → `findings[0].claim` starts with "Pedido registrado", and `pedido.slug` is set.
  - `anexarPedido` appends exactly one fenced `pedido-estudo` block and keeps the model text before it; `null` → unchanged.
  - Harness (`aura-harness.pedido.test.ts`): a `runTool` result carrying `pedido` makes the final structured answer's `nucleo` end with the block. Follow the setup of `lib/agent/aura-harness.test.ts` and the `livros` path.
- [ ] **Step 2: Run** `npx vitest run lib/pedidos/tool.test.ts lib/agent/aura-harness.pedido.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the tool, the registration, the two harness hooks and the type fields.
- [ ] **Step 4: Run** the same plus `npx vitest run lib/agent`. Expected: PASS (no existing harness test changes).
- [ ] **Step 5: Commit** `feat(pedidos): ferramenta pedir_estudo do agente (só com a flag)`.

### Task 4: The request card in chat

**Files:**
- Create: `components/pedidos/CartaoPedido.tsx`, `components/pedidos/CartaoPedido.test.tsx`, `lib/pedidos/bloco.ts`, `lib/pedidos/bloco.test.ts`
- Modify: `components/study/ChatMarkdown.tsx` (the fenced-block branch near line 91: `pedido-estudo` → `<CartaoPedido>` before the `figuraDoBloco` / `BlocoCodigo` branches)

**Interfaces:**
- Produces: `cartaoDoBloco(lang: string, conteudo: string): CartaoPedido | null`. Returns null unless `lang === "pedido-estudo"`, the JSON parses, `slug` matches `^[a-z0-9-]{1,60}$`, and `titulo` is a string. String fields are cut to the caps; `apoios` must be a non-negative integer.
- Produces: `<CartaoPedido c={CartaoPedido} onApoiar?={() => void} apoiando?={boolean} />`. It shows the title, the description (3 lines max), the requester, "<n> pedindo", and the quest name or "aguardando trilha". The link "Ver no Marketplace" goes to `/research-lab?tab=sala-de-estudos&aba=marketplace&pedido=<slug>`. The "Apoiar" button appears only when `onApoiar` is given (the marketplace passes it; the chat doesn't).

- [ ] **Step 1: Write the failing tests:**
  - `cartaoDoBloco("pedido-estudo", valid)` → card. A bad slug (`"../x"`), broken JSON, or `lang` `"json"` → null.
  - `CartaoPedido` (jsdom) renders the title, "3 pedindo", "aguardando trilha" when `quest` is null, and the link href exactly as above. No "Apoiar" without `onApoiar`.
  - `ChatMarkdown` with the block renders the card's title; with a bad slug it renders a code block (`BlocoCodigo`).
- [ ] **Step 2: Run** `npx vitest run lib/pedidos/bloco.test.ts components/pedidos`. Expected: FAIL.
- [ ] **Step 3: Implement** the parser, the card (using `lib/canal/vidro` tokens, like P1's bubbles) and the `ChatMarkdown` branch.
- [ ] **Step 4: Run** the same plus `npx vitest run components/study lib/chat`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(pedidos): cartão do pedido no chat (bloco pedido-estudo)`.

### Task 5: The requests API

**Files:**
- Create: `app/api/estudos/pedidos/route.ts`, `app/api/estudos/pedidos/[slug]/apoiar/route.ts`, `app/api/estudos/pedidos/route.test.ts`

**Interfaces:**
- Consumes: `exigirPedidos`, `apoiar`, `paraCartao`, `QUESTS` (for quest names), `mensagensOn` (P1), `pessoas` (`lib/canal/server`) for requester names.
- Produces: `GET /api/estudos/pedidos` → `{ pedidos: (CartaoPedido & { apoiando: boolean })[]; podePedirNoChat: boolean }`. Open requests, at most 60, ordered by backers (desc) and then `criadoEm` (desc). The sort happens in JS after `findMany({ where: { status: "aberto" }, take: 200, orderBy: { criadoEm: "desc" } })`. `apoiando` is false when logged out. `podePedirNoChat = mensagensOn() && logged in`. Anonymous users can read; 404 when off.
- Produces: `POST /api/estudos/pedidos/[slug]/apoiar` → `{ apoios, apoiando }`. 401 anonymous, 404 unknown or off, 409 `fechado`. Rate limit: `guard(req, "pedidos-apoiar", "ai-light")`.
- No public POST to create: requests are created only by the tool, by design.

- [ ] **Step 1: Write the failing tests:** off → 404 on both; GET anonymous → `apoiando: false` everywhere and `podePedirNoChat: false`; ordering (3 backers before 1); POST anonymous → 401; POST twice → `apoios` unchanged; a `publicado` request → 409.
- [ ] **Step 2: Run** `npx vitest run app/api/estudos/pedidos`. Expected: FAIL.
- [ ] **Step 3: Implement** both routes.
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `feat(pedidos): API de pedidos abertos + apoiar`.

### Task 6: Marketplace "Pedidos" tab and "Request a study"

**Files:**
- Create: `components/pedidos/PedidosVitrine.tsx`, `components/pedidos/PedidosVitrine.test.tsx`, `lib/mensagens/abrirConversa.ts`, `lib/mensagens/abrirConversa.test.ts`
- Modify: `components/estudos/VitrineEstudos.tsx` (a "Pedidos" pill after the existing `abas` ~line 216; when selected, render `<PedidosVitrine>` instead of the grid), `components/mensagens/Mensagens.tsx` (consume a pending open on mount; clear `textoInicial` when another chat opens — P1's deferred minor), `public/locales/*/common.json` (`vitrine.filtroPedidos`: pt "Pedidos", en "Requests", es "Solicitudes", fr "Demandes", de "Anfragen", ko "요청", zh "求助")

**Interfaces:**
- Consumes: `GET /api/estudos/pedidos`, `POST …/apoiar`, `CartaoPedido` (Task 4).
- Produces: `pedirAberturaDeConversa(p: { agentKey: string; texto?: string }): void`. It writes `sessionStorage["zaeon.mensagens.abrir"] = JSON.stringify(p)` and dispatches `window` event `"zaeon:set-tab"` with `detail: "mensagens"`. It also produces `consumirAberturaPendente(): { agentKey: string; texto?: string } | null`, which reads, removes, and returns null on bad JSON or a missing `agentKey`.
- `Mensagens` on mount: when `inicial` is absent, use `consumirAberturaPendente()` as `inicial`.
- `PedidosVitrine`:
  - The "Pedidos" pill shows only when the GET answered 200, so the tab is hidden when the flag is off.
  - A header has a "Pedir um estudo" button, shown only when `podePedirNoChat`. It calls `pedirAberturaDeConversa({ agentKey: "aura", texto: "Quero pedir um estudo sobre " })`.
  - A grid of `CartaoPedido` with `onApoiar`; backing is optimistic and reverts on error.
  - Empty state: "Nenhum pedido aberto ainda. Peça o primeiro."
  - `?pedido=<slug>` in the URL scrolls to and highlights that card.

- [ ] **Step 1: Write the failing tests:**
  - `abrirConversa`: round trip; consuming twice → the second call returns null; bad JSON → null.
  - `PedidosVitrine` (fetch mocked): renders cards ordered as the API returns; "Apoiar" posts to `/api/estudos/pedidos/<slug>/apoiar` and updates the count; "Pedir um estudo" is hidden when `podePedirNoChat` is false; clicking it dispatches `zaeon:set-tab` with `"mensagens"` and leaves the pending open in sessionStorage.
  - `Mensagens` (extend `Mensagens.test.tsx`): with a pending open for `aura`, after mount it posts to `/api/mensagens/agente` and the composer contains "Quero pedir um estudo sobre "; opening a different chat afterwards leaves the composer empty.
- [ ] **Step 2: Run** `npx vitest run lib/mensagens/abrirConversa.test.ts components/pedidos components/mensagens`. Expected: FAIL.
- [ ] **Step 3: Implement** the component, the helpers, the `VitrineEstudos` pill and the `Mensagens` changes; add the locale key (insert by text, no reformatting).
- [ ] **Step 4: Run** the same plus `npx vitest run components/estudos lib/estudos`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(pedidos): aba Pedidos no Marketplace + "Pedir um estudo" abre a conversa com a Aura`.

### Task 7: Verify and open the PR

- [ ] **Step 1:** `npx vitest run` (whole suite) → green. `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit` → 0 errors.
- [ ] **Step 2: Flag off check.** Dev server with placeholders (P1's `mensagens-previa` launch config pattern, **not committed**): `GET /api/estudos/pedidos` → 404, and the marketplace has no "Pedidos" pill.
- [ ] **Step 3: Flag on, UI only.** A throwaway `/dev` preview with fetch mocked, **deleted before commit**: the Pedidos tab with 3 cards, backing, the "Pedir um estudo" handoff into Mensagens with the prefilled composer, and a chat bubble that holds a `pedido-estudo` block rendering as a card. Screenshots at desktop and 375×812. Real routes with the flag on and no session → GET 200 `podePedirNoChat: false`, apoiar 401.
- [ ] **Step 4:** The PR is titled `feat(pedidos): pedidos de estudo pelo agente + aba Pedidos no Marketplace (P2, flag PEDIDOS_ESTUDO)`. The body covers the flags (both needed for the chat path), the new collection (`db push`), what was and wasn't verified (no logged-in e2e without a non-prod DB), and "Take it" left for P4.
