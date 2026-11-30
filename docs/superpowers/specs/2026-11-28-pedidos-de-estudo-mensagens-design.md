# Study requests, verified publishing and the agent chat — design

Date: 2026-11-28 · Status: draft for the owner's approval

## 1. Intent

Anyone can tell an AI agent "I want a study on X and I want to publish it", even when that study doesn't exist
yet. **Verified** publishing (with the seal) is earned, not free: it unlocks only after the person has built **verifiable knowledge** of the
topic, by completing a quest (a knowledge tree with proofs). An AI agent, the **Examiner**, reads the person's logs,
confirms the quest was really completed, and unlocks publishing. Once someone finishes a course, an **agent
layer** notices and **invites them to publish or to take open requests**, so one person's ask becomes a
qualified person's next job, and the chat becomes the bridge where people (and their agents) talk to each
other.

All of this happens in a **real chat window, WhatsApp-style** (a conversation list, bubbles, history, unread
counts), not a one-off input box. People talk to their agents and to each other in the same place.

The reference study that proves the path end to end is **Solana Blockchain Basics**.

## 2. Goals, non-goals, anti-goals

**Goals**
- G1. A WhatsApp-style chat ("Mensagens") where every agent and every contact is a conversation.
- G2. Asking an agent in the chat creates a **study request**; open requests show on the marketplace as
  "wanted" cards that others can back.
- G3. A quest-course **Solana Blockchain Basics** whose proofs are **graded on the server**.
- G4. The **Examiner gate**: deterministic eligibility from the logs, then a short oral check in the chat, then
  publishing with a "verified author" seal and a Solana credential.
- G5. The **opportunity layer**: on course completion an agent invites the person to publish or to take matching
  requests, and connects requester ↔ author in a private chat.

**Non-goals (this round)**
- Payment or bounties for fulfilling requests (the SOL support on `PesquisaVitrine` stays "coming soon").
- Quest-courses beyond Solana Basics (the pipeline is generic; more courses come later).
- Replacing the Aura chat, the document editor (PaperOrchestra) or the Escritório screen.
- Group-chat features beyond what channels already do (no new group admin, polls, voice notes).

**Anti-goals (would be failure even if it "works")**
- AI-written studies published under someone who doesn't understand them ("slop with a seal").
- A seal that can be earned by calling an endpoint from the browser (client-asserted progress counting as proof).
- Agents spamming people with opportunities, or exposing a person to a stranger without consent.
- Turning on anything in prod by merging: every piece ships behind a flag that is off.

## 3. Constraints (from the codebase)

- **The channels are already live in prod.** `NEXT_PUBLIC_ESCRITORIO_COWORK=1` (GitHub Variable, since
  2026-10-02), plus `NEXT_PUBLIC_AGENTS_ADMIN` and `NEXT_PUBLIC_AGENT_AVATARS`. `Canal`/`CanalMensagem`/`CanalConvite`/`CanalSino`,
  Pusher realtime (`lib/canal/wire.ts`, `realtime.ts`), the access check (`lib/canal/gate.ts`), agent turns
  (`lib/canal/agent-turn.ts`, same harness as Aura's chat), `quemRespondeSemArroba` (in a 1-agent chat the agent
  answers without @) and attachments (`lib/canal/anexos.ts`) all exist.
- **Course progress is client-asserted today.** `POST /api/studio/forja/progresso` with `op: "concluir" | "definir"`
  writes `skill_progress` (`curso:<id>`, status `concluida`) with no proof check, and the course JSON (with
  `prova[].correta`) is bundled to the client. **`skill_progress` therefore cannot be the proof.** Any proof the
  Examiner trusts must be written by the server after grading.
- `AuraEvent` is server-only and idempotent (`@@unique([userId, source, refId])`), and `Credential` is idempotent
  (`@@unique([userId, type, refId])`). `issueCredential` and the `lib/solana/hooks.ts` hooks exist; without Crossmint
  keys a credential ends in `error` and the achievement stays intact.
- Published studies are `PesquisaVitrine` (folders with `partes`). A user publishes a copy of a `ResearchWork`,
  which lands as `pendente` until the admin approves it (`app/api/estudos/vitrine/pesquisas`).
- Courses are authored JSON (`lib/forja/cursos/*.json`, `modulos[{titulo, estudo, prova[]}]`), registered in
  `lib/forja/cursosCatalogo.ts` plus a skeleton in `catalogoIniciantes/Avancado`, and shown on the Árvore
  Neuronal (`components/knowledge-tree/ArvoreNeuronal.tsx`).
- `Examiner` already exists as a persona (`lib/ai/personas.ts`: "tests the user's knowledge, one question at
  a time").
- Proactive agents: `AgentChore` (queue, `jobId` idempotent per day, `destino.canalId`) and Zaeon's
  proactive cadence on WhatsApp (3×/day). LLM primary = HF, Google as fallback (`hf-primario`).
- A new `NEXT_PUBLIC_*` flag requires build-arg plumbing (Dockerfile + compose + deploy.yml). **Prefer runtime
  flags read on the server** (the `ARVORE_NEURONAL` pattern) and surfaced through an API.
- Prisma on Mongo: schema changes are additive and the deploy runs `db push`. Never run `npx prisma format`
  (it reformats the whole file); use `prisma validate`.
- One PR per piece against `main`; stacked PRs get checked against `origin/main` after merge
  (`pilha-de-prs-merge`).

## 4. Approaches (decided)

| | Approach | Trade-off |
|---|---|---|
| **A, picked** | **Whole chat on the Escritório channels.** Each agent chat and each person chat is a 1:1 `Canal`; the list is the user's channels. | Realtime, typing, bell, access rules, agent turns and tests are reused. The study draft is still written in the existing document editor, which the chat links to with a card. Needs its own flag, separate from the Escritório. |
| B | Agent chats on Aura's `Conversation`, person chats on channels | One list, two backends: unread, live updates and history differ; agent-introduces-people crosses backends. |
| C | New messaging backend | Rebuilds what channels already do. Ruled out. |

The owner picked **A** on 2026-11-28.

## 5. The design, in five pieces (one PR each, in this order)

### P1. Mensagens: the WhatsApp-style chat (flag `MENSAGENS`, runtime)

**Layout (desktop)**
```
┌ Mensagens ───────────────┬───────────────────────────────────────────┐
│ 🔍 Search                 │ (avatar) Examiner · online / typing…      │
│ ── Your agents ──         │───────────────────────────────────────────│
│ (A) Aura      14:02   •2  │            ── Today ──                    │
│ (E) Examiner  13:40       │ ┌──────────────────────┐                  │
│ ── Conversations ──       │ │ agent bubble + avatar │ 13:40           │
│ (G) Giulia    yesterday   │ └──────────────────────┘                  │
│ (#) TCC group  Mon        │                  ┌────────────────┐      │
│                           │                  │ my bubble  ✓✓  │      │
│ [ + New chat ]            │                  └────────────────┘      │
│                           │ [📎] [ type a message…        ] [➤]       │
└───────────────────────────┴───────────────────────────────────────────┘
```
Mobile: list full screen → tap → conversation full screen with back (reuse `useFecharNoVoltar`/`useIsMobile`).

**Data**
- Agent chat = `Canal { acesso: "privado", ownerId: me, membros: [me], agentes: [key], dmAgente: key }`.
  New optional field **`Canal.dmAgente String?`** (+ non-unique index `[ownerId, dmAgente]`: a Mongo unique index
  would collide on the many channels without it), get-or-create, one per (user, agent); a duplicate from a race
  is resolved on read (the oldest wins). In it every message goes to that agent (`quemRespondeSemArroba` already resolves this).
- Person chat = the existing `Canal.dmCom` (created when a `CanalConvite` is accepted).
- Groups = existing channels (turma/aberto) where I'm owner or member.
- **Read state:** new model **`CanalLeitura { canalId, userId, lidoAte DateTime }`** (`@@unique([canalId, userId])`).
  Unread = messages after `lidoAte` not written by me. Ticks: ✓ sent (persisted), ✓✓ read (the other human's
  `lidoAte` ≥ message time; in agent chats ✓✓ = the agent answered). Read receipts only in 1:1 chats.
- "Your agents" = native agents (Aura, Zenita, Nina, Examiner) + agents plugged from the marketplace
  (`agentesDisponiveis`), shown even before a chat exists (the first message creates it).

**API (all behind `gate.ts` + flag)**
- `GET /api/mensagens` → the list: `{ id, tipo: "agente"|"pessoa"|"grupo", titulo, avatar, ultima: {texto, em, autor},
  naoLidas }`, sorted by last activity. Capped at 50 chats, per-chat lookups run in parallel on the existing
  `[canalId, createdAt]` index. Moving to one `aggregateRaw` only if it proves slow.
- `POST /api/mensagens/agente { agentKey }` → get-or-create the agent chat.
- `POST /api/canal/[id]/lida` → upserts `CanalLeitura` (debounced from the client when the chat is open and at
  the bottom).
- Sending, history, typing and attachments reuse the `/api/canal/[id]/*` routes.

**UI**: new `components/mensagens/*` (list, conversation, bubble, composer), reusing `ChatMarkdown`,
`AgentAvatar`, `lib/canal/wire` and Pusher subscriptions, `lib/canal/vidro` tokens and the sending/error states
from `lib/canal/conexao`. Entry point: a "Mensagens" item in the lab sidebar with the total unread badge,
shown when the flag is on. The Escritório screen stays as it is.

### P2. Study requests (flag `PEDIDOS_ESTUDO`, runtime)

**Model** **`PedidoEstudo`**:
`{ id, slug @unique, autorId (requester), titulo, descricao, nicho, tags[], cursoId? (the qualifying quest),
status: "aberto"|"assumido"|"publicado"|"cancelado", apoiadores String[] (userIds), responsavelId?, assumidoAte DateTime? (14-day hold, see §7.8),
pesquisaId? (the PesquisaVitrine that fulfilled it), origem: "chat"|"vitrine", criadoEm, updatedAt }`,
indexes `[status, criadoEm]`, `[cursoId, status]`, `[autorId]`.

**How a request is made**
- In any agent chat: a new harness tool **`pedir_estudo { titulo, descricao, nicho?, tags? }`**. The agent asks a
  follow-up if the topic is too vague, then calls it. The server maps the topic to a quest-course
  (`cursoId`) with a small pure matcher over catalog titles and tags; when none matches, `cursoId` stays null
  and the card says "waiting for a trail" (still a demand signal). The agent answers with a request card in
  the chat (title, status, "view on the marketplace").
- On the marketplace: a "Request a study" button opens the agent chat with Aura and a prefilled message
  (one path, not a second form).

**Marketplace**: a "Requests" section in `VitrineEstudos` with "wanted" cards (title, requester, backers,
qualifying quest, status). Actions: **Back (+1)** (idempotent per user), **Take it**, enabled only for people
eligible under P4's check, otherwise "Complete <course> to take it". Duplicate guard: a new request whose
normalized title matches an open one becomes +1 on it (the agent says so).

**API**: `GET /api/estudos/pedidos` (open + mine), `POST /api/estudos/pedidos` (server-only, used by the tool;
rate limit 5/day per user), `POST /api/estudos/pedidos/[id]/apoiar`, `POST /api/estudos/pedidos/[id]/assumir`.

### P3. Quest-course: Solana Blockchain Basics, with server-graded proofs (flag `QUEST_PROVA`, runtime)

**Content**: `lib/forja/cursos/solana-basico.json` + a skeleton in the catalog, about 10 modules, each with
`estudo` and 3–5 proof questions: (1) what a blockchain solves; (2) the Solana account model; (3) keys,
wallets and seed phrases; (4) transactions, signatures and fees; (5) programs (smart contracts) and the
runtime; (6) SPL tokens and Token-2022; (7) NFTs and compressed NFTs; (8) consensus, PoH and validators;
(9) devnet, faucet and explorer, hands-on; (10) security: scams, approvals, phishing. Written in Portuguese
like the other courses, with sources checked (Solana docs). The authoring workflow of the field notebooks
(`cadernos-de-campo`) can be reused.

**Guardrail: proofs graded on the server**
- For courses marked `quest: true`, the client payload **drops `correta`** (and any explanation that reveals
  it) from `prova`.
- New `POST /api/studio/forja/prova { cursoId, noId, respostas }` grades on the server against the bundled
  JSON and writes **`QuestProva { userId, cursoId, noId, acertos, total, aprovado, tentativa, createdAt }`**.
  Passing = ≥ 80% correct. Limit 5 attempts per node per day. A pass also writes `AuraEvent`
  (`source: "quest_node"`, `refId: "<cursoId>:<noId>"`, idempotent).
- The tree UI keeps using `skill_progress` for display; **only `QuestProva` counts as proof**.
- **Quest completed** = every node has a passing `QuestProva`. That writes `AuraEvent`
  (`source: "quest_completed"`, `refId: cursoId`), calls `onCourseCompleted`, which issues the course
  `Credential`, and fires the P5 hook.

### P4. The Examiner gate and verified publishing (flag `PUBLICAR_VERIFICADO`, runtime)

**Eligibility** (pure function `lib/pedidos/elegibilidade.ts`, unit-tested):
`elegivel(userId, cursoId) = quest completed (all QuestProva passed) ∧ account not flagged`.
Output: `{ ok, faltam: noId[], motivo }`, so the agent can say exactly what's missing.

**Flow** (in the Examiner chat):
1. The user says "publish my study" (or clicks Publish on a `ResearchWork` tied to a request). If no request
   exists, the Examiner creates one (`pedir_estudo`) so every verified study has a request behind it.
2. The Examiner runs `elegivel`. Not eligible → it lists the missing nodes with a link that opens the course.
3. Eligible → **oral check**: 4 questions, one at a time, generated from **the person's own draft** (the
   `ResearchWork` text) and the course. Each answer is scored against a rubric (0–2) by the LLM; pass ≥ 6/8.
   Transcript and scores are stored in **`ExameAutor { userId, pedidoId, workId, cursoId, perguntas Json,
   respostas Json, notas Int[], aprovado, modelo, createdAt }`**. Limit 3 attempts per day per request.
   The draft and the answers are the user's data, so the check uses the same providers as Aura's chat.
4. Passed → publish: `PesquisaVitrine` from the `ResearchWork` (existing `partesDoTrabalho`) with
   **`status: "publicada"`, new fields `pedidoId`, `exameId`, `seloVerificado: true`**. The request becomes
   `publicado` (+ `pesquisaId`). `issueCredential(type: "study-published", refId: pesquisaId)` (extend
   `CredentialType`) and `AuraEvent` (`source: "study_published"`). The requester (if different) gets a chat
   message from the Examiner: "Your study is published".
5. Admin keeps **Unpublish** (existing curation; sets `status: "recusada"` + `motivo`, and the seal is
   reverted with a reversal AuraEvent).

**Seal on the card**: "✓ Verified author · Solana Blockchain Basics", linking to a public proof page that shows
the quest completion date, the exam pass date, and the credential (no transcript, which stays private).

### P5. The opportunity layer (flag `OPORTUNIDADES`, runtime)

**Trigger**: the `quest_completed` hook (P3) and, later, any `Credential` issued with `type: "course"`.

**What happens** (pure matcher `lib/pedidos/oportunidades.ts` + a chore of type `oportunidade`):
- Find open requests whose `cursoId` matches the completed course (top 3 by backers), excluding the person's own.
- The person's **Examiner chat** gets one message with a card:
  "You're verified in Solana Blockchain Basics 🎉 · [Publish your own study] · [Take: 'X' (3 backers)] …".
- **Take** → `PedidoEstudo.responsavelId = me`, `status: "assumido"`, and the agent sends the requester a
  **contact invite** (`CanalConvite`) from the author with a short context line. Accepted → the existing person
  chat opens between them. No chat is created without consent.
- When an open request is created later for a course someone already completed, the same matcher runs in the
  other direction: invite up to 3 eligible people.

**Anti-spam rules**: at most 1 opportunity message per person per day; never the same request twice to the
same person (`jobId = chore:oportunidade:<userId>:<pedidoId>`); "stop suggesting" in the card turns it off
(`User` preference). Messages go only to the person's own agent chat, never to the external WhatsApp in
this round.

### Two publishing paths, side by side (owner's decision, 2026-11-28)

- **Unverified (exists today, unchanged):** `POST /api/estudos/vitrine/pesquisas` → `pendente` → admin approves.
  Cards show **no seal**.
- **Verified (P4):** Examiner pass → `publicada` directly, with `seloVerificado: true`.
- Re-sending a work through the unverified route **never touches a verified copy**. If the work already has a
  verified `PesquisaVitrine`, the old route answers `409 ja_verificada`, and updating it means taking the
  oral check again. In "Minhas", each entry shows "verified" or "awaiting review".

### Requests on topics with no quest (owner's call, 2026-11-28; changeable)

They stay `aberto` with `cursoId: null` ("waiting for a trail"): visible and backable, but not takeable.
Nobody can verified-publish them until a quest exists, though the unverified path stays open. The marketplace
sorts these by backers, which tells the owner which quest to write next. Generating quests on the fly from
`lib/skilltree` (generator + AI judge) is a later option, deliberately not in this round (slop risk).

## 6. Flags and rollout

All runtime and off by default: `MENSAGENS`, `PEDIDOS_ESTUDO`, `QUEST_PROVA`, `PUBLICAR_VERIFICADO`, `OPORTUNIDADES`,
read on the server and surfaced through a single `GET /api/recursos` (or added to an existing capabilities
response) so the client needs no build args. Each PR passes tsc + vitest with the flag off (nothing changes)
and on. Turn on in order P1→P5 in prod via the VPS `.env` + `gh run rerun` of the deploy.

## 7. Calls I made (owner, please check)

1. **Examiner pass publishes directly** (no admin queue), and the admin can unpublish. That's your "an AI agent
   does that". The alternative is "Examiner pass → admin queue with priority".
2. **Proof = server-graded QuestProva + oral check on the person's own draft.** Finishing the tree alone isn't proof.
3. **Every verified study has a request behind it** (the Examiner creates one when needed), so the loop is uniform.
4. **Requests without a matching quest stay open as demand** ("waiting for a trail") instead of being refused.
   They aren't takeable, and no quest is generated on the fly this round (see §5, "Requests on topics with no quest").
5. **Requester ↔ author connection goes through a contact invite**, not an automatic chat.
6. **No money in this round.**
7. Pass marks: 80% per node, 6/8 on the oral check, limits 5/day per node and 3/day per exam.
8. **One taker per request, with a 14-day hold.** "Take it" reserves the request (`responsavelId`, `assumidoAte`).
   If the hold expires without a publish, or the taker releases it, it goes back to `aberto`. Any eligible
   person may still publish a study for an `assumido` request; the first verified publish fulfils it.
   P5 only offers `aberto` requests.
9. **"Account not flagged" is dropped this round.** There is no ban field and moderation was removed (#535).
   `elegivel` = quest completed.
10. **Solana Basics is a new non-repo course kind (`quest: true`)**, not a Forja repo course with a placeholder
    repo. The quest pipeline (QuestProva, eligibility) is keyed by `cursoId` and doesn't depend on Forja's
    repo shape. Module 9 (devnet hands-on) is proved by questions this round. A practical check (paste a
    devnet tx signature, verified by RPC) is a later addition.
11. **Agent chats in Mensagens keep the Escritório memory scope** (the agent's own thread), like the
    Escritório today. Reading the main Aura chat's memory is a later step.
12. **Server grading covers both question types**: `q-choice` (`options[].isCorrect`) and `q-written`
    (`accepted[]`, normalized like `licaoCurada`). The client payload drops `isCorrect`, `accepted` and
    `explanation` for quest courses (the explanation comes back with the grading result).

## 8. Left to the builder

Component breakdown and file names under `components/mensagens`, query shapes and indexes beyond those named,
exact copy and i18n keys (pt first, the other locales via the existing pipeline), Pusher event names for read
receipts (follow `lib/canal/wire.ts`), the topic→course matcher's exact scoring, the exam prompt wording and
rubric text, Solana course writing and source checking, and test strategy per piece (pure libs unit-tested
with the `fakeCanalDb` pattern; one logged-in browser e2e per piece).
