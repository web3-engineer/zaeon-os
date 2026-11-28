# P1 · Mensagens (WhatsApp-style chat) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A WhatsApp-style chat ("Mensagens") in the lab where every agent and every contact is a conversation, built on the existing Escritório channels.

**Architecture:** Agent chats are 1:1 `Canal`s marked with a new `dmAgente`; person chats are the existing `dmCom`
channels; groups are the existing channels. A new list API aggregates them with last message and unread count
(new `CanalLeitura` read cursor). Sending, history, typing and attachments reuse `/api/canal/[id]/*`. A new
client (`components/mensagens/*`) renders list + conversation; it's mounted as a new lab tab behind the runtime
flag `MENSAGENS`.

**Tech Stack:** Next.js App Router (route handlers, `runtime = "nodejs"`), Prisma on MongoDB, Pusher
(`pusher-js` client, `lib/collab/realtime` server), vitest, react-i18next, Tailwind.

**Spec:** `docs/superpowers/specs/2026-11-28-pedidos-de-estudo-mensagens-design.md` (§5 P1). Pieces P2–P5 get their own plans.

## Global Constraints

- Flag `MENSAGENS` is **runtime, server-side**, off by default (`"1"`/`"true"` = on). No new `NEXT_PUBLIC_*`.
- With `MENSAGENS` off, **nothing changes**: `/api/mensagens*` and `/api/canal/[id]/lida` answer 404, the lab shows no new entry, and the Escritório works as before.
- Canal routes accept requests when `escritorioCowork() || mensagensOn()`.
- Schema changes are additive. Run `npx prisma validate` and `npx prisma generate`; **never `npx prisma format`**.
- Every route: session required (`sessaoUsuario`), `isObjectId` on ids, `podeLer`/`podeEscrever` from `lib/canal/gate.ts`. The userId always comes from the session.
- Copy in Portuguese first (`public/locales/pt/common.json`), and add the same keys to `en es fr de ko zh`.
- Typecheck: `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit` must stay at **0 errors** (baseline on main).
- Tests: `npx vitest run <path>`. The local `.env` points at the **production Atlas**: no browser test writes data unless `MONGODB_URI` points at a non-prod database.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Saying "tchau" / "pode ir" in an agent chat** must not make the agent leave. In a 1:1 agent chat the agent always answers (tested in Task 2).
2. **@mentioning another agent inside an agent chat** must not pull a second agent into a 1:1 chat. The chat's agent answers (Task 2).
3. **Opening the same agent chat from two tabs at once** must not show two "Aura" rows. Duplicates collapse to the oldest (Task 4).
4. **My own messages and system lines never count as unread**, and opening a chat clears its badge even when the last message is from an agent (Task 3).
5. **The Escritório must not fill up with agent chats.** `GET /api/canal` and the `primeiro: true` auto-create ignore `dmAgente` channels (Task 2).

---

### Task 1: Flag, schema and the shared gate

**Files:**
- Create: `lib/mensagens/flags.ts`, `lib/mensagens/flags.test.ts`
- Modify: `lib/canal/server.ts` (`exigirFlag`), `prisma/schema.prisma` (model `Canal` at ~line 1283; new model after `CanalMensagem`)

**Interfaces:**
- Produces: `mensagensOn(): boolean`; `exigirMensagens(): NextResponse | null` (404 when off); `exigirFlag()` now passes when `escritorioCowork() || mensagensOn()`.
- Produces (Prisma): `Canal.dmAgente String?` + `@@index([ownerId, dmAgente])`; model `CanalLeitura { id, canalId String @db.ObjectId, userId String @db.ObjectId, lidoAte DateTime, updatedAt DateTime @updatedAt, @@unique([canalId, userId]), @@index([userId]), @@map("canal_leituras") }`.

- [ ] **Step 1: Write the failing test** `lib/mensagens/flags.test.ts`: `mensagensOn()` is false with `MENSAGENS` unset or `"0"`, true with `"1"` and `"true"`; `exigirMensagens()` returns a response with status 404 when off and `null` when on (use `vi.stubEnv`).
- [ ] **Step 2: Run** `npx vitest run lib/mensagens/flags.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `lib/mensagens/flags.ts` following `lib/canal/flags.ts` (`on()` helper). Change `exigirFlag()` in `lib/canal/server.ts` to `escritorioCowork() || mensagensOn()`.
- [ ] **Step 4: Edit the schema** (add the field, the index and the model, keeping the file's formatting by hand), then run `npx prisma validate && npx prisma generate`. Expected: "The schema is valid" and the client generated.
- [ ] **Step 5: Run** the flags test and `npx vitest run lib/canal app/api/canal`. Expected: all PASS (existing canal tests unchanged).
- [ ] **Step 6: Commit** `feat(mensagens): flag MENSAGENS + Canal.dmAgente + CanalLeitura`.

### Task 2: Agent chats always answer with their own agent

**Files:**
- Create: `lib/mensagens/dmAgente.ts`, `lib/mensagens/dmAgente.test.ts`
- Modify: `app/api/canal/[id]/mensagem/route.ts` (after `saidasDaMensagem`, ~line 82), `app/api/canal/[id]/route.ts` (PATCH guard, ~line 58), `app/api/canal/route.ts` (GET filter + `primeiro`)
- Test: `app/api/canal/[id]/mensagem/route.dmAgente.test.ts`, `app/api/canal/route.dmAgente.test.ts`

**Interfaces:**
- Produces: `respostaNoDmAgente(dmAgente: string, disponiveis: readonly string[]): { respondem: string[]; dispensadas: string[]; chamados: string[]; voltando: string[] }`. Returns `respondem: [dmAgente]` when it's in `disponiveis`, otherwise `[]`; the other three are always `[]`.
- Produces: `ehDmAgente(c: { dmAgente?: string | null }): boolean`.

- [ ] **Step 1: Write the failing unit tests** (`dmAgente.test.ts`): `respostaNoDmAgente("examiner", ["aura","examiner"])` → `{ respondem: ["examiner"], dispensadas: [], chamados: [], voltando: [] }`; `respostaNoDmAgente("nina", ["aura"])` → `respondem: []`.
- [ ] **Step 2: Write the failing route tests** (mock `@/lib/canal/server` like `app/api/canal/[id]/route.test.ts`; canal `{ ownerId: A, membros: [], agentes: ["examiner"], dmAgente: "examiner", acesso: "privado" }`):
  - `"tchau examiner"` → the response's turns target `examiner`, and no system "saiu da conversa" message is created.
  - `"@aura me ajuda"` → only `examiner` answers; `canal.agentes` stays `["examiner"]`.
  - first message with empty history → `examiner` answers (not the default `aura`).
  - PATCH `{ acesso: "aberto" }` or `{ adicionarEmail }` on a `dmAgente` channel → 400 (same message as the `dmCom` guard).
  - `GET /api/canal` with one normal channel and one `dmAgente` channel → only the normal one; `POST { primeiro: true }` with only a `dmAgente` channel existing → creates a new normal channel.
- [ ] **Step 3: Run** the three test files. Expected: FAIL.
- [ ] **Step 4: Implement.** In the message route, when `canal.dmAgente` is set, override `respondem`/`dispensadas`/`chamados`/`voltando` with `respostaNoDmAgente(canal.dmAgente, disponiveis)` and skip the chore branch. In PATCH, extend the `dmCom` guard to `canal.dmCom || canal.dmAgente`. In `GET /api/canal`, filter `!c.dmAgente` in JS (Mongo `null` vs unset). For `primeiro`, use `findMany({ where: { ownerId }, orderBy: { createdAt: "asc" }, take: 10 })` and pick the first without `dmAgente`.
- [ ] **Step 5: Run** the new tests plus `npx vitest run app/api/canal lib/canal`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat(mensagens): conversa 1:1 com agente sempre responde com o próprio agente`.

### Task 3: Read cursor and read receipts

**Files:**
- Create: `lib/mensagens/leitura.ts`, `lib/mensagens/leitura.test.ts`, `app/api/canal/[id]/lida/route.ts`, `app/api/canal/[id]/lida/route.test.ts`
- Modify: `lib/canal/wire.ts` (new event constant)

**Interfaces:**
- Produces: `EV_LIDA = "lida"` in `lib/canal/wire.ts`, payload `{ userId: string; lidoAte: string /* ISO */ }`.
- Produces: `contaNaoLida(m: { autorTipo: string; autorId: string; createdAt: Date }, eu: string, lidoAte: Date | null): boolean` (true only when `autorTipo !== "sistema"`, `autorId !== eu`, and `createdAt > lidoAte` or `lidoAte` is null).
- Produces: `tique(m: { autorId: string; createdAt: string }, eu: string, outro: { tipo: "pessoa" | "agente" | "grupo"; lidoAte: string | null; agenteRespondeuEm: string | null }): "enviada" | "lida" | null` (null for messages not mine and in groups; "lida" when the other person's `lidoAte >= createdAt`, or in agent chats when the agent answered after it).
- Produces: `POST /api/canal/[id]/lida` → `{ ok: true, lidoAte }`; upserts `CanalLeitura` with `lidoAte = max(existing, now)`; publishes `EV_LIDA` **only for `dmCom` channels**. 404 when `MENSAGENS` is off (`exigirMensagens`), 403 without `podeLer`.

- [ ] **Step 1: Write the failing tests:** `contaNaoLida` (own message → false; system line → false; agent message after `lidoAte` → true; `lidoAte` null → true); `tique` (others' message → null; group → null; person read → "lida"; agent answered → "lida"; otherwise "enviada"); route: flag off → 404, not a reader → 403, an older `lidoAte` never overwrites a newer one, `EV_LIDA` published for `dmCom` and not for a group or `dmAgente`.
- [ ] **Step 2: Run** `npx vitest run lib/mensagens/leitura.test.ts "app/api/canal/[id]/lida"`. Expected: FAIL.
- [ ] **Step 3: Implement** the two pure functions and the route (`prisma.canalLeitura.upsert` on `canalId_userId`; `publicarPusher(canal.id, EV_LIDA, …)`).
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mensagens): cursor de leitura + recibo de leitura nas conversas 1:1`.

### Task 4: The conversation list and agent-chat creation

**Files:**
- Create: `lib/mensagens/lista.ts`, `lib/mensagens/lista.test.ts`, `app/api/mensagens/route.ts`, `app/api/mensagens/agente/route.ts`, `app/api/mensagens/route.test.ts`

**Interfaces:**
- Consumes: `contaNaoLida` (Task 3), `ehDmAgente` (Task 2), `agentesDoCanal`, `pessoas` (`lib/canal/server`), `podeLer`.
- Produces type `ItemLista = { id: string | null /* null = agent with no chat yet */; tipo: "agente" | "pessoa" | "grupo"; chave: string /* agentKey | userId | canalId */; titulo: string; avatar: string | null; ultima: { texto: string; em: string; autorNome: string } | null; naoLidas: number }`.
- Produces: `montarLista(e: { eu: string; canais: CanalLinha[]; ultimas: Map<string, UltimaLinha>; naoLidas: Map<string, number>; agentes: AgentView[]; pessoas: Map<string, { nome: string; avatar: string | null }> }): { agentes: ItemLista[]; conversas: ItemLista[] }`. `agentes` = every available agent (its `dmAgente` chat if one exists, the **oldest** when duplicated, else `id: null`), Aura first, then the rest ordered by the last message; `conversas` = `dmCom` (title = the other person) + groups, ordered by `ultima.em` desc then `updatedAt`.
- Produces: `GET /api/mensagens` → `{ agentes: ItemLista[]; conversas: ItemLista[] }`; `GET /api/mensagens?resumo=1` → `{ naoLidas: number }` (the sidebar badge; also how the client learns the flag is on). Up to 50 channels; per-channel `findFirst` (last) and `count` (unread after the reader's `lidoAte`, `autorId != me`, `autorTipo != "sistema"`) in `Promise.all`.
- Produces: `POST /api/mensagens/agente { agentKey }` → `{ canalId }`. 400 when `agentKey` is not in `agentesDoCanal(me)`; finds the oldest `{ ownerId: me, dmAgente: agentKey }` or creates `{ ownerId: me, titulo: <agent name>, acesso: "privado", membros: [], agentes: [agentKey], dmAgente: agentKey }`.

- [ ] **Step 1: Write the failing tests:** `montarLista` (agent without a chat → `id: null`; two `dmAgente` chats for "aura" → one row with the older id; `dmCom` row titled with the other person's name whether I'm `ownerId` or `dmCom`; conversations sorted by last message; Aura first among agents). Routes: flag off → 404; anonymous → 401; `resumo=1` sums `naoLidas`; `POST agente` twice → same `canalId`; unknown `agentKey` → 400.
- [ ] **Step 2: Run** `npx vitest run lib/mensagens/lista.test.ts app/api/mensagens`. Expected: FAIL.
- [ ] **Step 3: Implement** `montarLista` and the two routes (`exigirMensagens()` first in each).
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mensagens): lista de conversas (agentes + pessoas + grupos) com não lidas`.

### Task 5: The Mensagens client

**Files:**
- Create: `components/mensagens/Mensagens.tsx` (container), `components/mensagens/ListaConversas.tsx`, `components/mensagens/Conversa.tsx`, `components/mensagens/Bolha.tsx`, `lib/mensagens/agrupar.ts` + `lib/mensagens/agrupar.test.ts`
- Test: `components/mensagens/Mensagens.test.tsx`

**Interfaces:**
- Consumes: `GET /api/mensagens`, `POST /api/mensagens/agente`, `GET /api/canal/[id]` (+ `?desde=`), `POST /api/canal/[id]/mensagem`, `POST /api/canal/[id]/digitando`, `POST /api/canal/[id]/lida`, Pusher `canalChannel(id)` with `EV_MENSAGEM`, `EV_DIGITANDO`, `EV_HUMANO_DIGITANDO`, `EV_LIDA`; `tique` (Task 3).
- Produces: `<Mensagens inicial?: { agentKey?: string; canalId?: string; texto?: string } />` (P2 opens it with a prefilled message); `agruparPorDia(msgs: MensagemWire[], hoje: Date): { dia: string /* "Hoje" | "Ontem" | dd/mm/aaaa */; msgs: MensagemWire[] }[]`.

Behavior the tests pin:
- Desktop (≥768px): list (320px) + conversation side by side. Mobile: list full screen; tapping a row opens the conversation full screen with a back button (`useFecharNoVoltar` so the phone's back gesture returns to the list).
- The search box at the top filters both sections locally by title (case- and accent-insensitive). "+ Nova conversa" opens the existing `ConvidarForm` (invite by e-mail); once the invite is accepted, the person chat shows up in the list.
- Tapping an agent row with `id: null` calls `POST /api/mensagens/agente` and opens the returned chat.
- Bubbles: mine on the right (`VIDRO_BOLHA_MINHA`), others on the left with avatar on the first bubble of a run; agent text through `ChatMarkdown`; time on every bubble; ticks from `tique()` (✓ / ✓✓ in cyan when read); day separators from `agruparPorDia`; system lines centered small (reuse `LinhaSistema`).
- Header: avatar, name, and "digitando…" from the typing events (else "online" for agents).
- Composer: textarea (Enter sends, Shift+Enter breaks the line), 📎 using `separarArquivos`/`mensagemComAnexos`, send button; optimistic bubble with the `lib/canal/conexao` sending/error states.
- Read: while the chat is open and scrolled to the bottom, `POST lida` debounced 1.5 s after the last message arrives; the row's badge clears locally right away.
- List refresh: on any `EV_MENSAGEM` of the open chat, plus a poll of `GET /api/mensagens` every 20 s while Mensagens is visible (no per-user Pusher channel in this round).

- [ ] **Step 1: Write the failing tests:** `agruparPorDia` (Hoje / Ontem / date, order kept); `Mensagens.test.tsx` with `fetch` mocked: renders "Seus agentes" and "Conversas" sections; typing "exam" in the search leaves only Examiner; clicking an `id: null` agent posts to `/api/mensagens/agente` and shows the conversation; mobile (`useIsMobile` → true) shows only the list, then only the conversation with a back button.
- [ ] **Step 2: Run** `npx vitest run lib/mensagens/agrupar.test.ts components/mensagens`. Expected: FAIL.
- [ ] **Step 3: Implement** the four components and `agruparPorDia`. Reuse `lib/canal/vidro` tokens, `AgentAvatar`, `ChatMarkdown`, `ChatZoom` font scale; no new colors outside those tokens.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mensagens): tela estilo WhatsApp (lista + conversa + bolhas + tiques)`.

### Task 6: Mount it in the lab

**Files:**
- Modify: `lib/research/unifiedRoom.ts` (`LabTab` + `LAB_TABS` gain `"mensagens"`), `app/research-lab/page.tsx` (sidebar button after Escritório ~line 2955; tab render near ~line 3441; header title switch ~line 2716; mobile bottom bar ~line 3044), `public/locales/{pt,en,es,fr,de,ko,zh}/common.json` (`labSidebar.messages`, `mensagens.*`)
- Create: `lib/mensagens/useMensagensResumo.ts` + test

**Interfaces:**
- Consumes: `GET /api/mensagens?resumo=1`.
- Produces: `useMensagensResumo(): { ligado: boolean; naoLidas: number }`. `ligado` = the endpoint answered 200, so the flag is on. It polls every 60 s and on window focus, and stops polling after a 404.

- [ ] **Step 1: Write the failing test** for `useMensagensResumo`: 404 → `{ ligado: false, naoLidas: 0 }` and no second request; 200 `{ naoLidas: 3 }` → `{ ligado: true, naoLidas: 3 }`.
- [ ] **Step 2: Run** `npx vitest run lib/mensagens/useMensagensResumo`. Expected: FAIL.
- [ ] **Step 3: Implement the hook and wire the lab.** Sidebar "Mensagens" (lucide `MessageCircle`) with a badge (count capped at "99+") only when `ligado`. `activeTab === "mensagens"` renders `<Mensagens />` full height. Header title "Mensagens" with subtitle "Converse com seus agentes e com quem você conhece". On mobile with `ligado`, the bottom bar's Escritório slot becomes Mensagens (Escritório remains in the ☰ drawer). `resolveLabTab("mensagens")` stays valid; deep link `?tab=mensagens` works.
- [ ] **Step 4: Add locale keys** in all 7 files (insert by text: these files mix indentation, so don't reformat them).
- [ ] **Step 5: Run** `npx vitest run lib/mensagens lib/research components/mensagens` and `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit`. Expected: PASS, 0 errors.
- [ ] **Step 6: Commit** `feat(mensagens): aba Mensagens no lab (sidebar, barra do celular, badge)`.

### Task 7: Verify end to end

- [ ] **Step 1:** `npx vitest run` (whole suite). Expected: all green (main baseline: 815+ tests).
- [ ] **Step 2:** `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit`. Expected: 0 errors.
- [ ] **Step 3: Flag off.** With `MENSAGENS` unset, start the dev server (`.claude/launch.json` via preview_start). No "Mensagens" entry; `GET /api/mensagens` → 404; Escritório unchanged.
- [ ] **Step 4: Flag on, against a non-prod database only** (`MONGODB_URI` → a local or atlas-local deployment, `MENSAGENS=1`, dev e-mail login). Open Aura → send → bubble + reply; open Examiner → "tchau" → it stays and answers; two browser profiles as two test users with an accepted invite → person chat, ✓✓ after the other opens it; unread badge goes up and clears. Screenshot desktop and mobile (375×812). If no non-prod database is available, skip this step and say so in the PR.
- [ ] **Step 5:** Open the PR against `main` titled `feat(mensagens): conversas estilo WhatsApp com agentes e pessoas (P1, flag MENSAGENS)`. The body lists the flag, the schema changes (deploy runs `db push`), what was and wasn't verified, and the turn-on step (`MENSAGENS=1` in the VPS `.env` + `gh run rerun` of the deploy).
