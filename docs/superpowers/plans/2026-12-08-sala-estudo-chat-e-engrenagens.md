# Sala de Estudo: chat direto + painéis e engrenagens — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quem divide um estudo conversa por mensagem direta (fotos no alto, bolinha verde, janelinhas estilo Facebook); depois, a sala ganha painéis de 3 tamanhos e a árvore com engrenagens de circuito.

**Architecture:** Duas entregas, nesta ordem (pedido do dono): **PR 1 — chat** (rotas `gente`, `pusher-auth` do estudo, `POST /api/mensagens/pessoa`, componentes `GenteDoEstudo` + `JanelasDeChat` montados na `SalaEstudo`, `MENSAGENS` no deploy); **PR 2 — redesign** (`EngrenagemCircuito` + fios por linha na árvore, painéis com `usePaineisSala`). Reaproveita `Conversa` das Mensagens e o Pusher de sempre.

**Tech Stack:** Next.js 14 App Router, React, Prisma/Mongo, pusher / pusher-js, Vitest + Testing Library (jsdom), Tailwind (`darkMode: 'class'`).

**Spec:** `docs/superpowers/specs/2026-12-08-sala-estudo-paineis-engrenagens-chat-design.md`

## Global Constraints

- Paleta só de `components/estudo/estilo.ts` (`C.fundo #0a2540`, `C.folha #0d3156`, `C.traco #7fe0ff`, `C.ambar #ffd36b`, `C.verde #7dffb0`).
- Rotas do estudo passam por `entrarNoEstudo` (flag `ESTUDO_ARTEFATO`, sessão, rate-limit); estranho = 404.
- Rotas das Mensagens passam por `exigirMensagens()` (flag `MENSAGENS`, 404 desligada).
- Presença: `user_info` só com o nome (limite do Pusher, #468).
- Sem Pusher, nada quebra: sem bolinha verde; a `Conversa` já relê sozinha.
- `prefers-reduced-motion` → sem animação; animação pausa com a aba escondida.
- Testes de componente em `components/**` têm que terminar em `.test.tsx` (o `vitest.config` só inclui esses).
- Conversa privada nova = igual à do convite aceito: `{ ownerId, dmCom, acesso: "privado", membros: [], agentes: [], titulo }`.

## Review Focus

- Estudo com só o dono (ninguém mais): nada aparece no cabeçalho, nada quebra.
- Clicar na foto com `MENSAGENS` desligada: não abre nada, sem erro no console.
- Duas abas abrindo a conversa com a mesma pessoa ao mesmo tempo: uma conversa só (a mais antiga vence).
- Leitor do estudo: vê as fotos e conversa (DM não edita o estudo).
- Janela minimizada com mensagem nova: não marca como lida; o selo sobe.

---

## PR 1 — mensagens no chat

### Task 1: `GET /api/estudo/[id]/gente` + `POST /api/estudo/[id]/pusher-auth`

**Files:**
- Create: `lib/estudo/gente.ts` (puro: `canalDoEstudo(id)`, `estudoDoCanal(nome)`, `montarGente(...)`)
- Create: `app/api/estudo/[id]/gente/route.ts`, `app/api/estudo/[id]/pusher-auth/route.ts`
- Test: `lib/estudo/gente.test.ts`, `app/api/estudo/[id]/gente/route.test.ts`, `app/api/estudo/[id]/pusher-auth/route.test.ts`

**Interfaces:**
- Produces: `type GenteEstudo = { userId: string; nome: string; imagem: string | null; papel: Papel }`;
  `canalDoEstudo(id: string): string` → `presence-estudo-<id>`; `estudoDoCanal(nome: string): string | null`;
  `GET /api/estudo/:id/gente` → `{ gente: GenteEstudo[], eu: string }` (dono primeiro, depois membros por nome).

- [ ] Test `estudoDoCanal`: `"presence-estudo-" + 24hex` → id; outro prefixo / id curto → null.
- [ ] Test rota `gente`: estranho (papelNoEstudo null) → 404; membro → dono + membros com nome/imagem/papel e `eu`.
- [ ] Test `pusher-auth`: canal de outro estudo → 400; estranho → 404; sem Pusher → 503; ok → `authorizeChannel(socket, canal, { user_id, user_info: { nome } })` sem foto.
- [ ] Implement; run `npx vitest run lib/estudo/gente app/api/estudo` → PASS; commit.

### Task 2: `POST /api/mensagens/pessoa { userId, estudoId }`

**Files:**
- Create: `lib/mensagens/dmPessoa.ts` — `abrirDmComPessoa(db, eu, outro, titulo): Promise<string>` (o id da conversa). Quem pode abrir (as duas pessoas com papel no mesmo estudo, `eu !== outro`) a ROTA confere com `papelNoEstudo`, não o helper.
- Create: `app/api/mensagens/pessoa/route.ts` — devolve `{ item: ItemLista }` (montado com `montarLista` para o canal)
- Test: `lib/mensagens/dmPessoa.test.ts`, `app/api/mensagens/pessoa/route.test.ts`

**Interfaces:**
- Consumes: `papelNoEstudo` (lib/estudo/server), `pessoas` + `sessaoUsuario` (lib/canal/server), `montarLista`.
- Produces: `POST /api/mensagens/pessoa` → `200 { item }` | 400 | 404 (flag off ou sem estudo em comum).

- [ ] Tests `abrirDmComPessoa`: já existe canal privado de dois `ownerId=eu,dmCom=outro` **ou** `ownerId=outro,dmCom=eu` → reaproveita o mais antigo (grupo, acesso aberto ou com agente não contam); não existe → cria `{ ownerId: eu, dmCom: outro, acesso: "privado", membros: [], agentes: [], titulo }`; corrida (outro mais antigo apareceu depois de criar) → devolve o mais antigo e apaga o recém-criado. Tests da rota: flag off 404, sem sessão 401, outra origem 403, corpo inválido ou eu mesmo 400, sem estudo em comum 404.
- [ ] Tests rota: flag off → 404; sem sessão → 401; corpo inválido → 400; ok → `{ item: { id, tipo: "pessoa", chave: outro, titulo, avatar, naoLidas } }`.
- [ ] Implement; run; commit.

### Task 3: fotos no cabeçalho + janelinhas

**Files:**
- Create: `lib/estudo/janelas.ts` (puro) — `type Janela = { userId: string; aberta: boolean }`; `abrir(js, userId)`, `minimizar(js, userId)`, `fechar(js, userId)`, `MAX_JANELAS = 3`
- Create: `components/estudo/useGenteDoEstudo.ts` — `useGenteDoEstudo(estudoId: string | null): { gente: GenteEstudo[]; eu: string | null; online: Set<string> }` (GET `gente` + presença Pusher)
- Create: `components/estudo/GenteDoEstudo.tsx` — fotos (até 5 + "+N"), bolinha verde, selo de não lidas, `onAbrir(userId)`
- Create: `components/estudo/JanelasDeChat.tsx` — janelas (barra + `<Conversa semCabecalho>`), estado em `sessionStorage` (`zaeon.sala.janelas`), modo escuro forçado (`<div className="dark">`)
- Modify: `components/mensagens/Conversa.tsx` — prop opcional `semCabecalho?: boolean` (só esconde o cabeçalho)
- Modify: `components/estudo/SalaEstudo.tsx` — monta `GenteDoEstudo` no cabeçalho (antes do Compartilhar) e `JanelasDeChat` (só `ligada`)
- Test: `lib/estudo/janelas.test.ts`, `components/estudo/JanelasDeChat.test.tsx`, `components/estudo/GenteDoEstudo.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`gente`, presença), Task 2 (`POST /api/mensagens/pessoa`), `GET /api/mensagens` (`conversas` com `tipo: "pessoa"`, `chave`, `naoLidas`), `GET /api/mensagens?resumo=2` (`ligado`).
- Produces: nada para o PR 2 além do cabeçalho com as fotos (a tira da conversa minimizada reusa `GenteDoEstudo`).

- [ ] Tests `janelas`: abrir nova → no fim, aberta; abrir existente minimizada → aberta e vai pro fim; 4ª → sai a mais antiga; minimizar/fechar.
- [ ] Tests `GenteDoEstudo`: sem ninguém além de mim → nada; 7 pessoas → 5 + "+2"; online → bolinha; não lidas → selo; clicar → `onAbrir(userId)`; `podeConversar=false` → não chama.
- [ ] Tests `JanelasDeChat` (fetch mockado, `Conversa` mockada): abrir → POST `/api/mensagens/pessoa` e mostra a janela; minimizar → `Conversa` desmonta e a barra fica; mensagem nova (evento do Pusher mockado ou `naoLidas` na releitura) de quem não tem janela → barra minimizada aparece com selo.
- [ ] Implement; `npx vitest run components/estudo lib/estudo components/mensagens` → PASS; commit.

### Task 4: `MENSAGENS` no deploy + entrega

**Files:**
- Modify: `.github/workflows/deploy.yml` (env `MENSAGENS: ${{ vars.MENSAGENS || '' }}`, lista `envs:`, laço do `.env` ~linha 551), `docker-compose.beta.yml` (se lista os runtime flags)

- [ ] Add as `FORUM_ESTUDOS` está; `npx tsc --noEmit` = 0 erros; suíte de estudo/mensagens verde.
- [ ] Commit, push, PR, revisão, merge; `gh variable set MENSAGENS --body 1`; rerun do deploy; conferir `GET /api/mensagens?resumo=2` deixa de dizer `ligado:false` (401 sem login) e `/api/health`.

## PR 2 — redesign da sala

### Task 5: engrenagens de circuito

**Files:**
- Create: `lib/estudo/engrenagens.ts` — `estadoDoModulo(modulo: NoEstudo, estadoDa: (id) => EstadoLicao): EstadoLicao`; `trilhoMini(arvore: NoEstudo[]): { id: string; numero: string; titulo: string; tipo: "modulo" | "licao" }[]`; `caminhoEngrenagem(dentes: number, r: number): string`
- Create: `components/estudo/EngrenagemCircuito.tsx` — `<EngrenagemCircuito estado tipo sentido />` (SVG, metal, halo, giro 9 s / 4 s / parado)
- Modify: `components/estudo/estilo.ts` (CSS dos fios: trecho vertical + cotovelo chanfrado + faíscas; pausa `.z-pausado`; reduced-motion), `components/estudo/SalaEstudo.tsx` (`ramo`: engrenagem no lugar visual da `MarcaLicao`, que vira `sr-only`; módulo também)
- Test: `lib/estudo/engrenagens.test.ts`, `components/estudo/EngrenagemCircuito.test.tsx`

- [ ] Tests: módulo com todas feitas → feita; contém a atual → agora; senão depois; `trilhoMini` ignora pastas e mantém a numeração 1 / 1.1; engrenagem `depois` sem animação; reduced-motion sem `animation`.
- [ ] Os testes atuais da `SalaEstudo` continuam verdes (arrastar, menu, marcas acessíveis). Commit.

### Task 6: painéis de 3 tamanhos

**Files:**
- Create: `lib/estudo/paineis.ts` — `type Tamanho = "mini" | "normal" | "expandido"`; `larguraDe(painel: "arvore" | "conversa", t: Tamanho, sala: number, px?: number): number`; `soltarArraste(painel, px, sala): { tamanho: Tamanho; px: number }`; constantes `MINI_ARVORE = 56`, `NORMAL_ARVORE = 300`, `MINI_CONVERSA = 48`, `NORMAL_CONVERSA = 360`, `MEIO_MIN = 320`, `LIMIAR_MINI = 140`
- Create: `components/estudo/usePaineisSala.ts` (estado + `localStorage` `zaeon.sala.paineis`), `components/estudo/BordaArrastavel.tsx` (`role="separator"`, setas ±16 px, duplo clique → normal), `components/estudo/BotoesTamanho.tsx`, `components/estudo/ArvoreMini.tsx` (coluna de engrenagens, clique escolhe a lição), `components/estudo/ConversaMini.tsx` (✦ Aura, `GenteDoEstudo` vertical, Compartilhar)
- Modify: `components/estudo/SalaEstudo.tsx` (as duas colunas ≥ md usam os tamanhos)
- Test: `lib/estudo/paineis.test.ts`, `components/estudo/BordaArrastavel.test.tsx`, `components/estudo/ArvoreMini.test.tsx`

- [ ] Tests: expandido árvore = max(45% sala, 420); expandido conversa = max(50%, 480); meio nunca < 320 (limita); arrastar < 140 → mini; setas mudam 16 px; duplo clique → normal; mini da árvore escolhe a lição.
- [ ] tsc 0; suíte verde; commit, PR, revisão, merge; conferir em produção.
