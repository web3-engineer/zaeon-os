# Marketplace on devnet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Judges buy courses with SOL on devnet (Zaeon wallet or Phantom/Solflare) and verified authors turn a sealed study into a course they sell for $5–$20; one Cloak private checkout runs on mainnet.

**Architecture:** A new `lib/mercado` holds the pure money math, the on-chain check, the checkout and the author courses; routes under `app/api/mercado`. The Zaeon wallet is the existing per-user devnet keypair (`Cofre`), topped up once by a treasury keypair; transactions are built by `lib/solana/devnetTx` (no SDK) — the server signs for the Zaeon wallet, Phantom signs the same message for an own wallet. Author courses live in the DB as the Solana-Basics JSON shape and are graded by the existing P3 route (`cursoId = "autor:<id>"`).

**Tech Stack:** Next.js app router (node runtime), Prisma on Mongo (additive), vitest, `lib/solana/devnetTx`, CoinGecko quote (`cotarSol`), `geminiJson` via `Gen` (lib/publicacao/exame), `@cloak.dev/sdk` only in Task 8.

**Spec:** `docs/superpowers/specs/2026-11-28-marketplace-devnet-design.md` (+ P1–P4 spec `2026-11-28-pedidos-de-estudo-mensagens-design.md`).

## Global Constraints
- Flags, runtime, off by default: `MARKETPLACE_DEVNET=1` (buy + create), `CLOAK_CHECKOUT=1` (mainnet button). Mercado also requires `QUEST_PROVA=1` (grading) and `PUBLICAR_VERIFICADO=1` (sealed studies).
- Price: `precoUsd` integer-or-decimal in **[5, 20]** USD. SOL = USD ÷ `cotacao.solUsd`, rounded UP to the lamport. Checkout holds the quote **10 minutes**.
- Split: **author 90% / Zaeon 10%**, both transfers + memo `zaeon:compra:<compraId>` in ONE transaction. `zaeon = total − autor` (no lamport lost).
- Treasury: env `ZAEON_TESOURO_SEMENTE` (base58 32-byte seed, 🔒). Top-up **0.5 SOL once per Zaeon wallet** (`Cofre.abastecidoEm`); without the env or on failure → `pedirAirdrop(…, 0.5)`; both fail → wallet works, balance 0, UI says so.
- Network for everything except Task 8: **devnet**; explorer links `linkExplorer(sig, "tx", "devnet")` (lib/cyber/carteira).
- Unlock ONLY after the server read the tx on devnet: `meta.err === null`, fee payer = the checkout's payer, a system transfer ≥ `lamportsAutor` to the author, ≥ `lamportsZaeon` to the treasury, memo contains `zaeon:compra:<id>`, signature not used by another `Compra`.
- Only the owner of a sealed (`seloVerificado`, `publicada`) `PesquisaVitrine` can create a course from it; one course per study. Author can preview but cannot buy or get graded on their own course.
- userId always from the session. Never `npx prisma format` (use `npx prisma validate` + `npx prisma generate`).
- Copy in Portuguese (pt-BR), same voice as P4.

## Review Focus
1. **Quote missing** (CoinGecko down → `cotarSol()` null): checkout answers 503 "cotação indisponível", never a made-up price. → Task 3 test.
2. **Paying twice / two tabs**: second confirmed payment for the same (buyer, course) must not create a second purchase; an already-bought course opens instead of a new checkout. → Task 3 tests.
3. **Expired checkout paid late** (Phantom signed after 10 min): a valid tx after `expiraEm` still confirms (money moved) — status `confirmada`, never lost. → Task 3 test.
4. **Wrong-cluster wallet** (Phantom on mainnet): tx not found on devnet → `nao_encontrada`, UI tells "mude a Phantom para a devnet". → Task 3 test + Task 6 copy.
5. **Draft from the model malformed** (no correct option, 2 modules, empty estudo): rejected by `validarModulos`, the editor shows the error, nothing published. → Task 4 tests.

---

### Task 1: Flags, price math, schema, tx lookup

**Files:**
- Create: `lib/mercado/ligada.ts`, `lib/mercado/flags.ts`, `lib/mercado/preco.ts`, `lib/mercado/preco.test.ts`
- Modify: `prisma/schema.prisma` (new `CursoAutor`, `Compra`; `Cofre.abastecidoEm DateTime?`), `lib/solana/devnetTx.ts` (+ `buscarTransacao`)
- Test: `lib/mercado/preco.test.ts`, `lib/solana/devnetTx.test.ts`

**Interfaces — Produces:**
- `mercadoOn(): boolean` (MARKETPLACE_DEVNET "1"/"true"), `cloakOn(): boolean` (CLOAK_CHECKOUT) in `ligada.ts`; `exigirMercado(): NextResponse | null` (404 when off, or when `questOn()`/`publicacaoOn()` is off) in `flags.ts`.
- `PRECO_MIN_USD = 5`, `PRECO_MAX_USD = 20`, `PRAZO_CHECKOUT_MS = 600_000`, `FATIA_AUTOR = 0.9`.
- `precoValido(usd: unknown): usd is number`
- `usdEmLamports(usd: number, solUsd: number): bigint` (ceil)
- `dividir(total: bigint): { autor: bigint; zaeon: bigint }` (autor = floor(total*9/10), zaeon = total − autor)
- `memoDaCompra(id: string): string` → `zaeon:compra:<id>`
- `buscarTransacao(url: string, assinatura: string): Promise<TxParseada | null>` — `getTransaction` with `{ encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 }`; `type TxParseada = { meta: { err: unknown } | null; transaction: { message: { accountKeys: { pubkey: string; signer: boolean }[]; instructions: unknown[] } } }`.
- Prisma:
  ```
  model CursoAutor { id ObjectId; autorId ObjectId; pesquisaId ObjectId @unique; slug String @unique; titulo; resumo @default("");
    cursoId String /* the trilha of the seal */; precoUsd Float; modulos Json /* {modulos:[{titulo,estudo,prova[]}]} */;
    status String @default("rascunho") /* rascunho | publicado */; criadoEm; atualizadoEm; @@index([status]) @@map("cursos_autor") }
  model Compra { id ObjectId; userId ObjectId; cursoAutorId ObjectId; status String /* pendente|confirmada|expirada */;
    carteira String /* zaeon|externa */; pagador String; autorEndereco String; tesouro String;
    lamportsTotal BigInt; lamportsAutor BigInt; lamportsZaeon BigInt; solUsd Float; precoUsd Float;
    assinatura String?; expiraEm DateTime; confirmadaEm DateTime?; criadoEm;
    @@index([userId, cursoAutorId, status]) @@index([assinatura]) @@map("compras") }
  ```

- [ ] **Step 1: failing tests** — `preco.test.ts`: `precoValido(5)`, `(20)`, `(12.5)` true; `(4.99)`, `(21)`, `("10")`, `(NaN)` false. `usdEmLamports(10, 80)` → `125_000_000n`; `usdEmLamports(5, 3)` → `1_666_666_667n` (ceil). `dividir(125_000_000n)` → `{ autor: 112_500_000n, zaeon: 12_500_000n }`; `dividir(101n)` sums to `101n`. `memoDaCompra("abc")` = `"zaeon:compra:abc"`. `devnetTx.test.ts`: `buscarTransacao` with a fake `fetch` returning `{result:null}` → `null`; with a result → that object; RPC error → throws.
- [ ] **Step 2:** `npx vitest run lib/mercado/preco.test.ts lib/solana/devnetTx.test.ts` → FAIL (missing exports).
- [ ] **Step 3:** implement; add the schema blocks; `npx prisma validate && npx prisma generate`.
- [ ] **Step 4:** tests PASS.
- [ ] **Step 5:** commit `feat(mercado): flags, preço em USD→lamports 90/10, CursoAutor + Compra`.

### Task 2: Zaeon wallet with the treasury top-up

**Files:**
- Create: `lib/mercado/carteira.ts`, `lib/mercado/carteira.test.ts`, `app/api/mercado/carteira/route.ts`
- Test: `lib/mercado/carteira.test.ts`

**Interfaces:**
- Consumes: `criarCofre`, `lerCofre` shape (`{ id, userId, endereco, sementeCifrada, abastecidoEm }`), `enviar`, `pedirAirdrop`, `saldoSol`, `deBase58`, `publicaDe`, `base58` (devnetTx).
- Produces:
  - `TOPUP_SOL = 0.5`
  - `tesouro(env = process.env): { semente: Uint8Array; endereco: string } | null`
  - `type DepsCarteira = { rpcUrl: string; enviar: typeof enviar; airdrop: (endereco: string, sol: number) => Promise<string>; saldo: (endereco: string) => Promise<number>; tesouro: ReturnType<typeof tesouro> }`
  - `garantirCarteira(db: DbCarteira, userId: string, deps: DepsCarteira, agora?: Date): Promise<{ endereco: string; saldoSol: number; abastecida: "tesouro" | "airdrop" | "ja" | "falhou"; assinatura?: string }>` — creates the cofre if missing; top-up only when `abastecidoEm` is null, marked with a conditional `updateMany({ where: { id, abastecidoEm: null } })` BEFORE sending (two tabs → one top-up); send failure → try airdrop; both fail → clear `abastecidoEm` back to null, `abastecida: "falhou"`.
  - `sementeDaCarteira(c): Uint8Array` (decrypt, server only).
  - Route `GET /api/mercado/carteira` → `{ endereco, saldoSol, abastecida, explorer }` (session via `studioUid`, `guard(req, "mercado-carteira", "ai-light")`).

- [ ] **Step 1: failing tests** (fake db + deps): new user → cofre created, `enviar` called once with `[{ transferir: { para: endereco, lamports: 500_000_000n } }, { memo: "zaeon:abastecer" }]` from the treasury seed, `abastecida: "tesouro"`; second call → `"ja"`, no send; no treasury → airdrop 0.5, `"airdrop"`; treasury send throws → airdrop; both throw → `"falhou"` and `abastecidoEm` back to null; two concurrent calls → `enviar` called once.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement lib + route.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(mercado): carteira Zaeon na devnet abastecida pelo tesouro (uma vez)`.

### Task 3: Checkout, on-chain check, purchase

**Files:**
- Create: `lib/mercado/verificar.ts` (+test), `lib/mercado/compra.ts` (+test), `app/api/mercado/checkout/route.ts`, `app/api/mercado/checkout/[id]/pagar/route.ts`, `app/api/mercado/checkout/[id]/confirmar/route.ts`, route test `app/api/mercado/checkout/route.test.ts`

**Interfaces:**
- Consumes: Task 1 (`usdEmLamports`, `dividir`, `memoDaCompra`, `PRAZO_CHECKOUT_MS`, `buscarTransacao`), Task 2 (`garantirCarteira`, `sementeDaCarteira`, `tesouro`), `cotarSol`, `montarMensagem`, `enviar`, `base58`.
- Produces:
  - `verificarPagamento(tx: TxParseada | null, e: { pagador; autor; tesouro; lamportsAutor: bigint; lamportsZaeon: bigint; memo: string }): "ok" | "nao_encontrada" | "falhou_na_rede" | "pagador_errado" | "valor_errado" | "memo_errado"` — PURE; reads parsed `system/transfer` instructions (`parsed.info.{source,destination,lamports}`) and `spl-memo` (`parsed` string); sums transfers per destination.
  - `abrirCheckout(db, e: { userId; slug; carteira: "zaeon" | "externa"; enderecoExterno?: string; agora?: Date }, deps: { cotar: () => Promise<{ solUsd: number } | null>; carteiraDe: (userId) => Promise<{ endereco: string }>; tesouro: string; blockhash: () => Promise<string> }): Promise<{ ok: true; compraId; usd; sol: number; lamports: string; expiraEm: string; mensagem?: string } | { ok: false; code: "nao_existe" | "ja_comprado" | "proprio" | "sem_cotacao" | "endereco_invalido" }>` — author's payout address = the author's Zaeon wallet (`carteiraDe(autorId)`); reuses an open (pendente, not expired) checkout of the same buyer/course/wallet; `mensagem` = base58 of `montarMensagem(enderecoExterno, blockhash, [autor, tesouro, memo])` only for `externa`.
  - `pagarComZaeon(db, e: { userId; compraId }, deps: { semente: (userId) => Promise<Uint8Array>; enviar }): Promise<{ ok: true; assinatura } | { ok: false; code: "nao_existe" | "nao_e_zaeon" | "saldo" | "rede" }>`
  - `confirmarCompra(db, e: { userId; compraId; assinatura; agora?: Date }, deps: { buscar: (sig) => Promise<TxParseada | null> }): Promise<{ ok: true; status: "confirmada" } | { ok: false; code: VerificacaoRuim | "nao_existe" | "assinatura_usada" }>` — conditional `updateMany({ where: { id, status: { in: ["pendente","expirada"] } } })`; a second confirmed purchase for the same (userId, cursoAutorId) is refused (`ja_comprado`).
  - `comprou(db, userId, cursoAutorId): Promise<boolean>`
  - Routes: POST `/api/mercado/checkout` `{ slug, carteira, endereco? }` → 201 | 404 | 409 ja_comprado/proprio | 400 endereco_invalido | 503 sem_cotacao; POST `…/[id]/pagar` → `{ assinatura }` then the client calls confirmar; POST `…/[id]/confirmar` `{ assinatura }` → 200 | 409 | 422 (`nao_encontrada` → 422 "Não achei esse pagamento na devnet — a sua carteira está na devnet?"). All: `exigirMercado`, `studioUid`, `guard(…, "ai-light")`.

- [ ] **Step 1: failing tests** — `verificar.test.ts`: a fixture parsed tx paying 112_500_000 to author + 12_500_000 to treasury + memo → `"ok"`; null → `nao_encontrada`; `meta.err` set → `falhou_na_rede`; payer differs → `pagador_errado`; author short by 1 lamport → `valor_errado`; memo of another compra → `memo_errado`. `compra.test.ts`: checkout with quote 80 & $10 → lamports `"125000000"`, `expiraEm` = agora+10 min; quote null → `sem_cotacao` (Review Focus 1); buyer = author → `proprio`; already confirmed → `ja_comprado` (RF 2); two confirms of the same compra → second is a no-op ok, same signature on another compra → `assinatura_usada`; confirm after `expiraEm` with a valid tx → `confirmada` (RF 3); `buscar` → null → `nao_encontrada` (RF 4); `externa` returns a base58 `mensagem` whose first account is the external address.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement lib + routes.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(mercado): checkout na devnet (carteira Zaeon ou Phantom), conferência on-chain 90/10 e compra`.

### Task 4: Turn a sealed study into a course

**Files:**
- Create: `lib/mercado/cursoAutor.ts` (+test), `lib/mercado/cursoAutorServer.ts` (+test), `app/api/mercado/cursos/route.ts` (GET `?pesquisa=`, POST), `app/api/mercado/cursos/[slug]/route.ts` (GET, PATCH)

**Interfaces:**
- Consumes: `Gen`, `genReal` (lib/publicacao/exame), `arvoreELicoesDeCurso` (lib/forja/licaoCurada), `provaPublica` (lib/quest/prova), `slugLivre`-style helper (write `slugDoCurso(db, titulo)` locally), `precoValido`, `tituloDaTrilha` (lib/publicacao/server).
- Produces:
  - `validarModulos(cru: unknown): { ok: true; modulos: ModuloCru[] } | { ok: false; erro: string }` — 3–6 modules; `titulo` ≤ 120; `estudo` 200–6000 chars; `prova` 3–5 items; `q-choice`: 3–4 options, exactly one `isCorrect`; `q-written`: `accepted` 1–6 non-empty strings.
  - `gerarCurso(e: { titulo; texto; trilha }, gen: Gen): Promise<ModuloCru[] | null>` — system prompt: course from the author's own study, study delimited `<<<ESTUDO … ESTUDO>>>` and declared data (same clause as P4 `ESTUDO_E_DADO`), JSON `{"modulos":[…]}` in the Solana-Basics shape; invalid → null.
  - `licoesDoCursoAutor(c: { titulo; resumo; modulos }): Record<string, LicaoCurada>` via `arvoreELicoesDeCurso`.
  - `CURSO_AUTOR_PREFIXO = "autor:"`; `cursoIdDoAutor(id) = "autor:" + id`.
  - Server: `estadoParaPesquisa(db, userId, pesquisaSlug): Promise<{ podeCriar: boolean; curso: { slug; status } | null }>`; `criarRascunho(db, userId, pesquisaSlug, deps: { gen }): Promise<{ ok: true; slug } | { ok: false; code: "nao_existe" | "sem_selo" | "nao_e_autor" | "llm" }>` (idempotent per pesquisa: existing → its slug); `salvarCurso(db, userId, slug, b: { titulo?; resumo?; precoUsd?; modulos?; publicar?: boolean }): Promise<{ ok: true } | { ok: false; code: "nao_existe" | "nao_e_autor" | "invalido"; erro?: string }>` — publishing requires `precoValido` and `validarModulos`.
  - GET `/api/mercado/cursos/[slug]` → `{ curso: { slug, titulo, resumo, precoUsd, autor, trilha, cursoId, modulos: { id, titulo, estudo, prova: QuestaoPublica[] }[] }, souAutor, comprado, aprovados: string[] }` — modules' `estudo`/`prova` only for the author or a buyer; others get titles only. Author view (`souAutor`) includes the raw `modulos` for the editor.

- [ ] **Step 1: failing tests** — `validarModulos`: Solana-Basics-shaped 3 modules → ok; 2 modules → erro; q-choice with 0 or 2 correct → erro; `estudo` of 50 chars → erro (RF 5). `gerarCurso`: gen returns junk → null; valid → modules; the user prompt contains `<<<ESTUDO`. Server: not author → `nao_e_autor`; study without seal → `sem_selo`; second `criarRascunho` → same slug, gen not called; `salvarCurso` with `publicar` and `precoUsd: 25` → `invalido`; valid → status `publicado`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(mercado): autor verificado transforma o estudo com selo em curso (rascunho do agente, edição, preço)`.

### Task 5: Grade bought courses, list them on the marketplace, Examiner nudge

**Files:**
- Modify: `app/api/studio/forja/prova/route.ts` (`trilha(cursoId)` → `autor:` branch), `app/api/estudos/vitrine/route.ts` (+ published `CursoAutor` items when `mercadoOn()`), `lib/estudos/vitrine.ts` (`ItemVitrine.precoUsd?: number`, `ItemVitrine.cursoAutor?: { slug: string }`), `lib/quest/server.ts` (`efeitosReais.aoConcluir` → also the nudge)
- Create: `lib/mercado/vitrine.ts` (`cursoAutorParaUI(c, autorNome): ItemVitrine`) (+test), `lib/mercado/convite.ts` (+test)
- Test: `app/api/studio/forja/route.quest.test.ts` (add autor cases), `lib/mercado/vitrine.test.ts`, `lib/mercado/convite.test.ts`

**Interfaces:**
- Consumes: Task 3 `comprou`, Task 4 `licoesDoCursoAutor`, `CURSO_AUTOR_PREFIXO`; P4 `abrirDmAgente`, `falarComoAgente`, `EXAMINER`; `publicarPusher`.
- Produces:
  - Prova route: `cursoId` starting with `autor:` → load `CursoAutor` (publicado) → licoes; allowed only if `comprou` (author → 403 "o autor não faz a prova do próprio curso"); not bought → 403 `nao_comprado`; then the same `corrigirProva` + `registrarTentativa` (completion → `quest_completed` AURA + `course` credential via the existing `aoConcluir`).
  - `cursoAutorParaUI(c, autorNome): ItemVitrine` — `id: "curso-autor-" + slug`, `tipo: "curso"`, `preco: 0` (SOL shown live by the checkout), `precoUsd`, `cursoAutor: { slug }`, `selos.autorVerificado: tituloDaTrilha(c.cursoId)`, `modelo: "livro"`, `raridade: "rara"`, `entrega: [`${n} módulos com prova`, "credencial na Solana (devnet)"]`.
  - `convidarAposTrilha(userId: string, cursoId: string, deps: { falar: (canalId, texto) => Promise<unknown>; abrirDm: typeof abrirDmAgente }): Promise<void>` — only for Zaeon trilhas (not `autor:`), only when `mercadoOn()`: one Examiner message: `Você concluiu ${trilha} 🎉 Agora você pode publicar um estudo com selo (Publicar → Publicar com selo) e depois transformá-lo em curso à venda no Marketplace.` Idempotent: call site is the `completou` transition only (fires once per course by construction).

- [ ] **Step 1: failing tests** — prova route: `autor:<id>` bought → graded 200; not bought → 403; author → 403; unknown → 404. `cursoAutorParaUI` shape incl. `selos.autorVerificado`. `convidarAposTrilha`: flag off → no message; `autor:x` → none; trilha → one message with the trilha title.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement; wire `convidarAposTrilha` into `efeitosReais.aoConcluir` (fire-and-forget, `.catch`).
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(mercado): curso comprado com prova no servidor + vitrine + convite do Examiner ao concluir`.

### Task 6: The screens

**Files:**
- Create: `components/mercado/Checkout.tsx`, `components/mercado/CursoComprado.tsx`, `components/mercado/EditorCurso.tsx`, `components/mercado/phantom.ts` (`provedorSolana()`, `assinarEEnviar(mensagemBase58): Promise<string>` via `provider.request({ method: "signAndSendTransaction", params: { message } })`), tests `components/mercado/Checkout.test.tsx`, `components/mercado/EditorCurso.test.tsx`
- Modify: `components/estudos/VitrineEstudos.tsx` (items with `cursoAutor`: the card button → "comprar · US$ X" opens `Checkout`; when bought → "abrir" opens `CursoComprado`), `components/estudos/PastaPesquisa.tsx` + `PesquisaAberta.tsx` (header button "Transformar em curso" / "Editar curso" when `GET /api/mercado/cursos?pesquisa=<slug>` says `podeCriar` or returns the course)

**Interfaces:** Consumes the routes of Tasks 2–5 exactly as declared.
- `Checkout({ slug, titulo, precoUsd, onComprado, onFechar })`: shows `US$ X ≈ Y SOL · devnet`, the Zaeon wallet (address shortened, balance, explorer) from `GET /api/mercado/carteira`; buttons **"Pagar com a carteira Zaeon"** (checkout → pagar → confirmar) and **"Pagar com Phantom/Solflare"** (checkout with `endereco` from `provider.connect()` → `assinarEEnviar(mensagem)` → confirmar, retry confirmar 5× every 2 s while `nao_encontrada`); success shows "Pago na devnet ✓" + explorer link + "Abrir curso". Error copy for `sem_cotacao`, `saldo` ("Sua carteira Zaeon está sem SOL de teste"), `nao_encontrada` ("mude a Phantom para a devnet").
- `CursoComprado({ slug, onFechar })`: modules list; each module `ChatMarkdown` of `estudo` + `provaQuestHtml(prova, id)` + `CSS_PROVA_QUEST`; submit → `POST /api/studio/forja/prova { cursoId, noId, respostas }`; shows per-module ✓ and, on `completou`, "Curso concluído — credencial a caminho na Solana".
- `EditorCurso({ pesquisaSlug, onFechar })`: "Gerar rascunho" (POST) → modules editable (titulo, estudo textarea, questions as JSON textarea per module), price input 5–20, "Salvar" / "Publicar no Marketplace" (PATCH); shows `erro` from the server.

- [ ] **Step 1: failing tests** — Checkout: Zaeon path calls checkout → pagar → confirmar in order and shows the explorer link; 503 shows "cotação indisponível". EditorCurso: publish with price 25 is blocked client-side; server `erro` is shown.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement and wire.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(mercado): checkout, editor do curso e curso comprado na vitrine`.

### Task 7: Real devnet proof

**Files:** Create `scripts/mercado-devnet-prova.ts` (tsx).
- [ ] **Step 1:** script: new buyer + author keypairs (devnetTx `novaChave`), treasury from `ZAEON_TESOURO_SEMENTE` (or a fresh one funded by `pedirAirdrop` 1 SOL), fund the buyer, build the real 90/10 + memo tx with `enviar`, wait for confirmation, run `buscarTransacao` + `verificarPagamento` → print `ok` and the explorer link.
- [ ] **Step 2:** run `npx tsx scripts/mercado-devnet-prova.ts`; expected: `verificarPagamento: ok` + `https://explorer.solana.com/tx/…?cluster=devnet`. If the public faucet refuses, say so and retry with Helius devnet RPC (`HELIUS_API_KEY`).
- [ ] **Step 3:** commit `chore(mercado): prova real na devnet (pagamento 90/10 + conferência)`.

### Task 8: Cloak private checkout (mainnet)

**Files:** `package.json`/lock (`@cloak.dev/sdk@0.2.14`, `@solana/kit@8.3.0`), `config/vetting/install-scripts.json` (only if a dependency has an install script, after reading it), `components/mercado/CheckoutCloak.tsx`, `app/api/mercado/cloak/route.ts` (GET config: `{ ativo: cloakOn(), destino: env CLOAK_DESTINO, valorSol }`, POST `{ assinatura }` → checks on **mainnet** RPC (`heliusRpcUrl("mainnet")`) that `CLOAK_DESTINO` received ≥ 99% of `valorSol` − Cloak fee → records a `Compra` with `carteira: "cloak"`).
- [ ] **Step 1:** install; `node scripts/vet-deps.mjs` → must pass (or allowlist after reading the script); `npx tsc --noEmit`.
- [ ] **Step 2:** `CheckoutCloak`: dynamic `import("@cloak.dev/sdk")`, Phantom on mainnet as signer (`signerFromWalletAdapter`), `transact` (deposit $5 in SOL) → `fullWithdraw` to `CLOAK_DESTINO` with `relayUrl: CLOAK_PRODUCTION_RELAY_URL`; persist `outputUtxos` to localStorage before anything else; show both signatures (Solscan mainnet). Button only when `cloakOn()`; label "Checkout privado (Cloak · mainnet · dinheiro real)".
- [ ] **Step 3:** test the route's check with a fixture tx (pure part); the real $5 run is the owner's.
- [ ] **Step 4:** commit `feat(mercado): checkout privado com a Cloak (mainnet, atrás de CLOAK_CHECKOUT)`.
- If the SDK can't install/vet/build today: ship without it, say so; the rest does not depend on it.

### Task 9: Whole-branch check and PR
- [ ] `npx vitest run` all green; `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .` = 0.
- [ ] Fresh reviewer (most capable model) on the branch diff vs `claude/examiner-publicacao-p4`; fix findings with failing tests first.
- [ ] Push `claude/marketplace-devnet`, PR stacked on #891, body: flags, envs (`ZAEON_TESOURO_SEMENTE`, `CLOAK_CHECKOUT`, `CLOAK_DESTINO`), `db push`, the devnet proof link, what was not tested.
