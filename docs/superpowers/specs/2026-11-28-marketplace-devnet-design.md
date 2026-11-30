# Marketplace on devnet: buy and create courses, one Cloak checkout — design

Date: 2026-11-28 · For: hackathon judges, **delivered today** · Builds on P1–P4 (#888–#891).

## Intent
Judges must see the whole loop working **on Solana devnet**, with our own wallets and with the easiest wallet
possible: learn → prove → publish a sealed study → turn it into a course → someone buys it on-chain → takes it →
gets a credential. One **private payment through Cloak** is shown live on mainnet (Cloak has no devnet:
"Cloak runs on Solana mainnet only, and there is no test network", docs.cloak.ag/sdk/quickstart).

## Goals / non-goals / anti-goals
- **Goals:** buy a course on devnet (Zaeon wallet or Phantom/Solflare); verified authors create courses from their
  sealed study; prices $5–$20 in SOL at the live quote; every on-chain step shows an explorer link; one Cloak
  mainnet checkout behind a switch; a slim opportunity nudge (P5) so the path is guided.
- **Non-goals today:** refunds, fractions, resale, USDC, Cloak on devnet, mainnet for anything but the one Cloak
  checkout, full P5 (matching requests ↔ people, contact invites, daily caps).
- **Anti-goals:** a course unlocked without a confirmed on-chain payment; a seller who isn't verified in the topic;
  a fake "devnet" that doesn't touch the chain; any real money moved without the owner's switch.

## Approaches (decided with the owner)
- Payments: **A, picked** — devnet everywhere + one mainnet Cloak checkout. (B: devnet with a Zaeon pool instead of
  ZK, weaker privacy. C: mainnet for everything, real money for every test.)
- Course creation: **1, picked** — a verified author turns their sealed study into a course (agent drafts, author
  edits). (2: anyone, from scratch — no proof of knowledge. 3: only Zaeon courses — drops "creating them".)

## The design
**Wallets.** The Zaeon wallet = the existing per-user devnet keypair (`Cofre`, seed encrypted with TOKEN_ENC_KEY,
`lib/solana/devnetTx` signs, no SDK). Created on first use and topped up by a **platform treasury** wallet
(env seed, 🔒) with a fallback to `requestAirdrop`. Own wallets: a **Solana Pay** transfer request (link + QR,
`reference` key, memo) — no wallet SDK; the server finds the tx by `reference` and verifies it.

**Price.** `precoUsd` 5–20 on the course; SOL = USD ÷ live quote (CoinGecko, already in `lib/solana/cotacao`),
locked in a checkout for 10 minutes.

**Checkout → purchase.** `Compra` row (`pendente → confirmada | expirada`) with `reference`, `lamports`, recipients.
One transaction, two transfers: **90% author / 10% Zaeon treasury** + memo `zaeon:compra:<id>`. Zaeon wallet: the
server signs and sends. Own wallet: the person signs in their wallet. Confirmation = the server reads the tx on
devnet and checks recipients, amounts and reference; only then `confirmada` and the course unlocks. Idempotent per
(buyer, course). Receipt shows the explorer link.

**Courses from sealed studies.** On a sealed `PesquisaVitrine` the author clicks "Turn into a course". The agent
(`geminiJson`, study = data) drafts 3–6 modules, each `{ titulo, estudo, prova[] }` in the Solana Basics format
(`q-choice`/`q-written`). The author edits and sets the price; publish → `CursoAutor` (in the DB, `cursoId =
"autor:<id>"`) listed on the marketplace with the "verified author" badge. Only the seal's owner, only on that
study. Taking a bought course reuses P3 grading (`corrigirProva` + `registrarTentativa`, by `cursoId`); finishing
issues a devnet credential (`course`) + AURA.

**Cloak.** One "Private checkout (Cloak · mainnet)" button, only when `CLOAK_CHECKOUT=1`; the buyer's browser wallet
signs; `@cloak.dev/sdk` + `@solana/kit` loaded on that page only. Tested with $5 of real SOL by the owner. If the
dependency check blocks the SDK, this ships as the last task or is shown from a script.

**P5 slim.** When a quest is completed, the Examiner chat gets one message: "you're verified in X · publish a
sealed study · turn it into a course".

## Flags
`MARKETPLACE_DEVNET` (runtime, off) for buy + create; `CLOAK_CHECKOUT` (off) for the mainnet button. Both need the
P1–P4 flags on.

## Left to the builder
Exact copy, the course editor's layout, the agent prompt, polling vs. button for confirmation, how the treasury
tops up (amount per user: enough for 2 purchases + fees).

## Calls I made (owner, please check)
1. 90/10 split, in one transaction. 2. Zaeon wallet = the existing vault keypair (one wallet per person on devnet).
3. Solana Pay for own wallets (no wallet SDK). 4. Treasury tops up each Zaeon wallet with 0.5 devnet SOL once.
5. No builder check by a fresh reviewer (time); I read it as the builder myself.
