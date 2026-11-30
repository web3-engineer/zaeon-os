# P3 · Quest-course "Solana Blockchain Basics" with server-graded proofs — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 10-module course, **Solana Blockchain Basics**, whose quizzes are graded **on the server** (the answer key never reaches the browser). Each passed module is recorded as a `QuestProva`. Finishing all ten is the verifiable proof that P4's Examiner will read.

**Architecture:** The course is authored JSON in the existing format (`CursoJsonCru`) and is registered as a new **quest** kind of catalog course, with no code repository. The course API strips the answer key for quest courses. A new route grades answers against the bundled JSON, writes `QuestProva`, grants Aura, and on completion issues the course credential. The course screen gets a submit-and-grade flow for quest lessons, and "Concluir" stays locked until the module's proof passes. P2's quest list gains Solana, so matching requests now show the quest.

**Tech Stack:** Next.js App Router, Prisma on MongoDB, the Forja course pipeline (`lib/forja/*`, `components/studio/CursoArvore*`, `components/knowledge-tree/ArvoreNeuronal.tsx`), the Aura ledger (`lib/aura/ledger.ts`), Solana credential hooks (`lib/solana/hooks.ts`), vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-pedidos-de-estudo-mensagens-design.md` §5 P3 and §7.10/§7.12. Builds on P2 (PR #889, `lib/pedidos/quests.ts`).

## Global Constraints

- Flag `QUEST_PROVA`: **runtime, server-side**, off by default (`"1"`/`"true"`). Off means:
  - The Solana course doesn't appear in the marketplace and doesn't resolve (`/api/studio/forja` → 404 "curso_inexistente").
  - `/api/studio/forja/prova` → 404.
  - `questsAtivas()` returns `[]`, so P2 behaves exactly as today.
- **The answer key never leaves the server for a quest course:** no `correta`, `explicacao` or `aceitas` in any response before grading. After grading, the response returns per question only `certa: boolean` and the `explicacao` for the option(s) involved. It never returns the full key or the other `aceitas`.
- Values from the spec:
  - 10 modules.
  - **Pass = ≥ 80 %** of a module's points.
  - **At most 5 attempts per module per user per rolling 24 h.**
  - Only `QuestProva` counts as proof; `skill_progress` stays display-only.
- Aura (`lib/aura/rules.ts`): new sources `quest_node` = **15** and `quest_completed` = **100**, granted idempotently via `grantAura` (refIds `"<cursoId>:<noId>"` and `"<cursoId>"`).
- Course credential: `onCourseCompleted(userId, "quest:<cursoId>", "Solana Blockchain Basics", { source: "quest", cursoId })`, fired once, on the completing pass.
- Content is in Portuguese, like the other courses, and every factual claim is checked against the official Solana docs (solana.com/docs) during authoring. Each module's `estudo` ends with a "Fontes" line listing the doc pages used.
- Schema changes are additive (`DATABASE_URL=mongodb://localhost:27017/x npx prisma validate && … generate`); **never `prisma format`**.
- Gates: `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit` = 0 errors; full `npx vitest run` green.
- Branch `claude/quest-solana-p3`, cut from the P2 branch tip (`claude/pedidos-estudo-p2`). The PR targets that branch until #888/#889 merge, then is retargeted to `main` and checked to be an ancestor of `origin/main`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Reading the key from the network tab:** for the quest course, `/api/studio/forja`'s JSON contains no `correta`, `explicacao` or `aceitas` anywhere (Task 4).
2. **A 6th attempt on the same module within 24 h:** refused (429, message "Você já tentou 5 vezes hoje. Revise o estudo e volte amanhã."), and nothing is recorded (Task 5).
3. **Passing the same module twice, or two tabs passing the last module at once:** Aura and the credential are granted once (idempotent `grantAura` + `Credential` unique) (Task 5).
4. **Written answers:** accents, case and extra spaces don't matter ("Proof of History" = "proof of history"), but an empty answer never counts as correct (Task 3).
5. **"Concluir" on a quest lesson before passing** is disabled, with the hint "Passe na prova para concluir" (Task 6).

---

### Task 1: Flag, `QuestProva`, Aura sources, the quest list

**Files:**
- Create: `lib/quest/flags.ts`, `lib/quest/flags.test.ts`
- Modify: `prisma/schema.prisma` (new model after `PedidoEstudo`), `lib/aura/rules.ts` (`AuraSource` + `AURA`), `lib/pedidos/quests.ts`, `lib/pedidos/server.ts` + `lib/pedidos/tool.ts` + `app/api/estudos/pedidos/route.ts` (use `questsAtivas()` instead of `QUESTS`)
- Test: `lib/pedidos/quests.test.ts`

**Interfaces:**
- Produces: `questOn(): boolean`; `exigirQuest(): NextResponse | null` (404 when off).
- Produces (Prisma): `QuestProva { id, userId String @db.ObjectId, cursoId String, noId String, acertos Int, total Int, aprovado Boolean, createdAt DateTime @default(now()), @@index([userId, cursoId, noId, createdAt]), @@index([userId, cursoId, aprovado]), @@map("quest_provas") }`.
- Produces: `AuraSource` gains `"quest_node" | "quest_completed"`, and `AURA.quest_node = 15`, `AURA.quest_completed = 100`.
- Produces: `QUESTS = [{ cursoId: "solana-basico", titulo: "Solana Blockchain Basics", termos: ["solana"] }]`, and `questsAtivas(): readonly Quest[]` (`QUESTS` when `questOn()`, else `[]`). `nomeDaQuest`'s default argument becomes `questsAtivas()`.

- [ ] **Step 1: Write the failing tests:**
  - flags as in `lib/mensagens/flags.test.ts`;
  - `questsAtivas()` → `[]` with `QUEST_PROVA` unset, and the Solana entry with `"1"`;
  - `cursoDoTema("Solana do zero", questsAtivas())` → `"solana-basico"` with the flag on;
  - `AURA.quest_node === 15 && AURA.quest_completed === 100`.
- [ ] **Step 2: Run** `npx vitest run lib/quest lib/pedidos lib/aura`. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the model by hand, validate and generate, then switch P2's three call sites to `questsAtivas()`.
- [ ] **Step 4: Run** the same. Expected: PASS (P2's tests unchanged — they pass `quests` explicitly or expect `null` with the flag off).
- [ ] **Step 5: Commit** `feat(quest): flag QUEST_PROVA + QuestProva + Aura quest_node/quest_completed + Solana na lista de trilhas`.

### Task 2: The course content and its catalog entry

**Files:**
- Create: `lib/forja/cursos/solana-basico.json`, `lib/forja/catalogoQuests.ts`, `lib/forja/catalogoQuests.test.ts`
- Modify: `lib/forja/tipos.ts` (`EsqueletoRepo` gains `quest?: boolean`), `lib/forja/cursosCatalogo.ts` (register `"solana-basico"`), `lib/forja/cursoRepo.ts` (`ESQUELETOS` includes `QUESTS_ESQUELETOS` only when `questOn()` — make `ESQUELETOS` a function `esqueletos()` if needed, and update its callers), `app/api/estudos/vitrine/route.ts` (when `questOn()`, append the quest's vitrine item server-side)

**Interfaces:**
- Produces: `QUESTS_ESQUELETOS: readonly EsqueletoRepo[] = [{ id: "solana-basico", repo: "", titulo: "Solana Blockchain Basics", resumo: "Do zero ao primeiro programa na devnet: contas, transações, programas, tokens e segurança — com provas corrigidas pelo servidor.", modo: "curso", quest: true }]`.
- Produces: `itemVitrineDaQuest(e: EsqueletoRepo): ItemVitrine` with `id "forja:solana-basico"`, `tipo "curso"`, `preco 0`, `autor "Zaeon"`, `tags ["solana","blockchain","trilha"]`, `entrega ["Trilha verificada: provas corrigidas no servidor"]`, `raridade "rara"`.
- Content, 10 modules in this order. Each has an `estudo` (≈ 300–600 words of markdown ending with "Fontes: …") and a `prova` of **4 questions: 3 `q-choice`** (exactly one `isCorrect`, every option with an `explanation`) **and 1 `q-written`** (`accepted` with 3–6 short forms). `marks`: 1 per choice, 2 for the written one.
  1. O que uma blockchain resolve
  2. O modelo de contas da Solana
  3. Chaves, carteiras e frase-semente
  4. Transações, assinaturas e taxas
  5. Programas (contratos) e o runtime
  6. Tokens SPL e Token-2022
  7. NFTs e NFTs comprimidos
  8. Consenso: Proof of History, Tower BFT e validadores
  9. Devnet, faucet e explorer na prática
  10. Segurança: golpes, aprovações e phishing

- [ ] **Step 1: Write the failing test** `catalogoQuests.test.ts`:
  - The JSON normalizes through `arvoreELicoesDeCurso` into exactly 10 nodes `mod:0`…`mod:9`.
  - Every lesson has 4 questions (3 `escolha` with exactly one `correta` and an `explicacao` on every option; 1 `escrita` with 3–6 `aceitas`).
  - Every `estudo` contains "Fontes:".
  - `resolverEsqueleto("solana-basico")` → null with the flag off and the entry with it on.
  - `itemVitrineDaQuest` → the fields above.
- [ ] **Step 2: Run** `npx vitest run lib/forja/catalogoQuests.test.ts`. Expected: FAIL.
- [ ] **Step 3: Author the content.** Write the JSON module by module, checking each claim against solana.com/docs (use web search or fetch; cite the page in "Fontes"). Then wire the catalog entry, the registry and the vitrine item.
- [ ] **Step 4: Run** the same plus `npx vitest run lib/forja lib/estudos`. Expected: PASS (the `INICIANTES` repo test is untouched because the quest lives in its own list).
- [ ] **Step 5: Commit** `feat(quest): curso Solana Blockchain Basics (10 módulos, fontes nos docs oficiais)`.

### Task 3: The grader (pure)

**Files:**
- Create: `lib/quest/prova.ts`, `lib/quest/prova.test.ts`

**Interfaces:**
- Consumes: `LicaoCurada`/`QuestaoProva` (`lib/forja/licaoCurada.ts`), `normalize` (`lib/aulas/normalize.ts`).
- Produces: `type QuestaoPublica = { tipo: "escolha"; enunciado: string; opcoes: string[]; pontos?: number } | { tipo: "escrita"; enunciado: string; pontos?: number }`.
- Produces: `provaPublica(l: LicaoCurada): LicaoCurada & { prova: QuestaoPublica[] }` — same lesson, questions without the key. For quest lessons, `desafio` and `sandbox` are dropped (P3 proves with questions only, per spec §7.10).
- Produces: `type Resposta = { i: number; opcao?: number; texto?: string }`.
- Produces: `corrigirProva(l: LicaoCurada, respostas: unknown): { acertos: number; total: number; aprovado: boolean; porQuestao: { i: number; certa: boolean; explicacao?: string }[] }`:
  - Points are weighted by `pontos` (default 1); `aprovado = acertos / total >= 0.8`.
  - Choice is correct when `opcao` is the correct index. Its `explicacao` is that of the **chosen** option.
  - Written is correct when the normalized `texto` is non-empty and equals a normalized `aceitas` entry, or contains one of at least 4 characters. No `explicacao` is returned for written answers.
  - Malformed or missing answers count as wrong. Extra or duplicate `i` are ignored (the first one wins).

- [ ] **Step 1: Write the failing tests:**
  - All right → `aprovado: true`. 3 choice right with the written one wrong → 3/5 = 60 % → `aprovado: false`.
  - "  PROOF of history " vs `aceitas` `["proof of history"]` → certa. `""` → errada.
  - Option index out of range → errada.
  - `provaPublica` has no `correta`, `explicacao`, `aceitas`, `desafio` or `sandbox` anywhere (`JSON.stringify` check).
  - `porQuestao` never contains another option's explanation.
- [ ] **Step 2: Run** `npx vitest run lib/quest/prova.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quest): correção da prova no servidor (pura) + prova sem gabarito`.

### Task 4: Strip the key from the course API

**Files:**
- Modify: `app/api/studio/forja/route.ts` (~line 40, where `licoesPorNo` is set)
- Test: `app/api/studio/forja/route.quest.test.ts`

**Interfaces:**
- Consumes: `provaPublica` (Task 3), `EsqueletoRepo.quest`.
- Produces: for a quest course, `meta.licoesPorNo[no]` is `provaPublica(licao)`, and `meta.quest = true`. Other courses are unchanged.

- [ ] **Step 1: Write the failing test** (mock session, prisma `studioArtifact` and the cache like the route's other tests):
  - POST `{ cursoId: "solana-basico" }` with the flag on → the serialized JSON contains no `"correta"`, `"explicacao"`, `"aceitas"`, `"desafio"` or `"sandbox"`, and `meta.quest === true`.
  - With the flag off → 404.
  - A normal course (`"quiz"`) still contains `"correta"` (unchanged).
- [ ] **Step 2: Run** `npx vitest run app/api/studio/forja`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quest): curso-trilha sai sem gabarito na API`.

### Task 5: The proof route

**Files:**
- Create: `app/api/studio/forja/prova/route.ts`, `app/api/studio/forja/prova/route.test.ts`, `lib/quest/server.ts`, `lib/quest/server.test.ts`

**Interfaces:**
- Consumes: `corrigirProva` (Task 3), `conteudoCuradoDoCurso`/`resolverEsqueleto`, `grantAura` (`lib/aura/ledger.ts`), `onCourseCompleted`, `studioUid` (same auth as `/progresso`), `guard`.
- Produces: `LIMITE_TENTATIVAS = 5`; `type DbQuest` (`questProva.{count, create, findMany}`, and what `grantAura` needs).
- Produces: `registrarTentativa(db: DbQuest, e: { userId; cursoId; noId; resultado: { acertos; total; aprovado }; nos: string[]; agora?: Date }): Promise<{ ok: true; aprovado: boolean; aprovados: string[]; completou: boolean } | { ok: false; code: "limite" }>`:
  - Counts the attempts for (user, course, node) in the last 24 h; ≥ 5 → `limite` with nothing written. Otherwise it writes the row.
  - On a pass: `grantAura(quest_node, "<cursoId>:<noId>")`.
  - Then it reads the user's passed nodes. If every node in `nos` is passed **and** this attempt passed: `grantAura(quest_completed, cursoId)` and `onCourseCompleted(...)` (both idempotent), and `completou: true`.
- Produces routes:
  - `POST /api/studio/forja/prova { cursoId, noId, respostas }` → `{ resultado: { acertos, total, aprovado, porQuestao }, aprovados: string[], completou: boolean }`.
    - 401 anonymous; 404 when the flag is off, the course isn't a quest, or the node is unknown; 429 limit, with the message "Você já tentou 5 vezes hoje. Revise o estudo e volte amanhã.".
    - Plus `guard(req, "quest-prova", "ai-light")`.
  - `GET /api/studio/forja/prova?cursoId=` → `{ aprovados: string[], total: number, completo: boolean }`.

- [ ] **Step 1: Write the failing tests** (`lib/quest/server.test.ts` with an in-memory fake, and the route test with mocks):
  - A failed attempt writes `aprovado: false` and grants nothing.
  - A 6th attempt in 24 h → `limite`, with no row written.
  - Passing the last of 10 → `completou: true`, and `grantAura` called for `quest_completed` once and `onCourseCompleted` once. Passing it again → `completou: true`, but the idempotent grant reports already granted (no second `onCourseCompleted` — guard with "this attempt is the first passing row for this node").
  - Route: wrong answers → `aprovado: false` and no key in the response; the body's `respostas` can't name another user (userId comes from the session only).
  - GET returns the passed nodes.
- [ ] **Step 2: Run** `npx vitest run lib/quest app/api/studio/forja/prova`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quest): rota da prova (corrige no servidor, 5 tentativas/24h, AURA, credencial ao concluir)`.

### Task 6: The course screen for quest lessons

**Files:**
- Create: `lib/quest/html.ts`, `lib/quest/html.test.ts`
- Modify:
  - `components/studio/CursoArvoreNeuronal.tsx` (`interagir` ~line 64; the `onConcluir` wiring ~line 51; a progress banner).
  - `components/knowledge-tree/ArvoreNeuronal.tsx` (new optional prop `podeConcluir?: (noId: string) => boolean`, applied to "Concluir"/"Próxima" ~lines 274–291 and 505–506).
  - `components/studio/CursoArvoreView.tsx` (`montarConteudoLicaoHtml` ~line 102: use `provaQuestHtml` when `meta.quest`).
- Test: `components/studio/CursoArvoreNeuronal.quest.test.tsx`

**Interfaces:**
- Consumes: `QuestaoPublica` (Task 3), the routes from Task 5.
- Produces `provaQuestHtml(prova: QuestaoPublica[], noId: string): string`:
  - Choices render as `<button class="qv-opt" data-q="<i>" data-op="<j>">` (no key attributes).
  - Written questions render as `<input class="qv-txt" data-q="<i>">`.
  - One `<button class="qv-enviar" data-no="<noId>">Enviar respostas</button>`.
  - A `<div class="qv-resultado" aria-live="polite">`.
  - All text is escaped.
- Behavior:
  - Clicking an option marks it `sel` (one per question).
  - "Enviar respostas" collects the answers, POSTs to `/api/studio/forja/prova`, then marks each question `ok`/`no` and shows the returned `explicacao`.
  - The result line reads "Aprovado: 4/5" or "Faltou pouco: 3/5 — precisa de 80 %". A 429 shows the server's message.
  - On a pass, the lesson is added to the passed set and `onConcluir([noId])` runs.
  - A banner above the tree reads "Provas aprovadas: N/10". When complete: "Trilha concluída ✓ — você pode publicar estudos sobre Solana com selo (em breve)." On load it calls `GET /prova`.
  - For quest courses, `podeConcluir(no)` is true only when `no` is in the passed set. The disabled button's title is "Passe na prova para concluir".

- [ ] **Step 1: Write the failing tests:**
  - `provaQuestHtml` contains no `data-ok`, `data-exp` or `data-resp`, and escapes `<script>` in an `enunciado`.
  - Component (fetch mocked): select options, fill the input, click "Enviar respostas" → POST body `{ cursoId, noId, respostas: [{ i:0, opcao:1 }, …, { i:3, texto:"…" }] }`. Then classes `ok`/`no` and the result line appear.
  - "Concluir" is disabled before a pass and enabled after.
  - The banner shows "Provas aprovadas: 1/10".
- [ ] **Step 2: Run** `npx vitest run lib/quest/html.test.ts components/studio components/knowledge-tree`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same. Expected: PASS (non-quest courses unchanged — the existing tests stay green).
- [ ] **Step 5: Commit** `feat(quest): tela do curso-trilha (enviar respostas, corrigir, Concluir só depois da prova)`.

### Task 7: Verify, review, PR

- [ ] **Step 1:** Full `npx vitest run` → green; `tsc` → 0 errors.
- [ ] **Step 2:** Throwaway `/dev` preview, **never committed**, with fetch mocked:
  - The course tree, a module's study text and quiz, and submit → graded result with explanations.
  - "Concluir" locked, then unlocked after a pass; the banner counting up.
  - Desktop and 375×812 screenshots.
  - The real course API with `QUEST_PROVA=1` (no session): the forja POST returns 401, the prova GET returns 401.
- [ ] **Step 3:** A fresh whole-branch review (most capable model) with this plan's Review Focus. Then one fix pass, each fix proven RED→GREEN.
- [ ] **Step 4:** Push and open the PR `feat(quest): trilha Solana Blockchain Basics com provas corrigidas no servidor (P3, flag QUEST_PROVA)`, stacked on #889. The body lists:
  - the flag;
  - the new collection (`db push`);
  - the content sources;
  - what was and wasn't verified (no logged-in end to end without a non-prod DB);
  - "P4 reads `QuestProva`".
