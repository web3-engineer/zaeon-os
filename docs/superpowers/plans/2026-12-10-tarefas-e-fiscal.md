# Fatia 3a — Tarefas + Fiscal + pontos (estudo do grupo) — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** o grupo pega as tarefas do projeto final que o gerador traçou, entrega com prova por link + texto, o Fiscal (agente) julga a prova, quem tem tarefa provada ganha pontos no estudo e AURA no perfil, e o mapa/painel "Grupo" mostram quem fez o quê.

**Architecture:** as tarefas já existem em `Estudo.mapa.tarefas` (fatia 2); viram linhas `EstudoTarefa` na 1ª leitura (idempotente por `(estudoId, indice)`). Regras de estado PURAS em `lib/estudo/tarefas/regras.ts`; repositório com db injetado em `lib/estudo/tarefas/server.ts`; o Fiscal em `lib/estudo/fiscal/*` roda na fila `estudo-fiscal` (BullMQ no worker, inline sem fila — molde de `lib/queue/estudoGerar.ts`). Pontos em `EstudoPonto` (idempotente) + `grantAura`.

**Tech Stack:** Next.js App Router, Prisma/Mongo, BullMQ, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-09-estudo-generativo-coletivo-design.md` (§6, §7, §9, §10, §11).

## Divisão da fatia 3 (chamada minha, o dono pode trocar)

- **3a (este PR):** tarefas, entrega, Fiscal por entrega, aprovação manual do dono, pontos + AURA, Entrega final + selo, painel "Grupo", tarefas no mapa vivo, prévia `/zz-grupo`.
- **3b (próximo PR):** varredura diária + consequências (aviso 3 d / perde 5 d / travado / sem selo) + desfazer, quiz ≥ 70 % por pessoa (`EstudoQuizResposta`), fórum do estudo, GitHub (commit casa com `githubUserLogin`), avisos do Fiscal no chat do estudo, post útil do fórum.

## Global Constraints

- Tudo atrás de `estudoGeradorOn()` (ESTUDO_GERADOR=1 + ESTUDO_ARTEFATO=1): rota desligada → 404 (`entrarNoGerador`). Nada novo em env de build.
- Só estudo com `coletivo === true` tem tarefas; os outros → 404 nas rotas novas.
- Só **editor/dono** pega/entrega; leitor só lê. Máx. **2 tarefas pegas** por pessoa por estudo (a Entrega final não conta).
- Estados: `aberta → pega → entregue → provada | aguardando` ; recusada = volta pra `pega` com `veredito.decisao = "recusada"` e motivo.
- Pontos: tarefa provada **10 × peso**; Entrega final provada → **30** pra cada pessoa com ≥ 1 tarefa provada (a final conta). Idempotente por `@@unique([estudoId, userId, fonte, refId])`.
- AURA: `estudo_entrega` (amount 10 × peso, refId `<estudoId>:<tarefaId>`) e `estudo_projeto` (30, refId `<estudoId>`).
- Prova = 1 a 3 links `http(s)` + texto (≤ 2 000 chars). Sem upload. Links checados no servidor com `vivo()` de `lib/estudos/linkVivo.ts` (anti-SSRF com DNS).
- Falha nossa (modelo fora, link que deu erro de rede) **nunca recusa**: vai pra `aguardando` (dono decide).
- PT-BR em tudo que o usuário vê; nada de dado de aluno em URL.
- `db push` antes de ligar (o deploy já roda sozinho).

## Review Focus

1. Dois cliques em "Pegar" ao mesmo tempo (duas pessoas) → só uma fica com a tarefa (updateMany condicional `estado: "aberta"`). Teste em `server.test.ts`.
2. Job do Fiscal repetido (retry do BullMQ) → não paga ponto duas vezes nem rejulga tarefa já provada. Teste em `fiscal/julgar.test.ts`.
3. Link para rede interna (`http://10.0.0.5`, `http://redis:6379`) → não é chamado; a entrega é recusada por "link inválido" na própria rota (400) — `vivo()` também barra no DNS. Teste em `regras.test.ts` (`validarProva`).
4. Estudo gerado ANTES deste PR (tarefas só no `mapa`) → a 1ª leitura materializa; leituras simultâneas não duplicam (P2002 engolido). Teste em `server.test.ts`.
5. Modelo fora do ar / JSON ruim → `aguardando`, nunca `recusada`. Teste em `fiscal/julgar.test.ts`.

---

### Task 1: Modelos + regras puras

**Files:**
- Modify: `prisma/schema.prisma` (depois de `EstudoGeracaoUso`), `lib/aura/rules.ts` (AuraSource + AURA)
- Create: `lib/estudo/tarefas/regras.ts`, `lib/estudo/tarefas/regras.test.ts`

**Interfaces — Produces:**
- Prisma `EstudoTarefa { id, estudoId, indice Int, titulo, descricao, criterio, tipoProva, peso Int, parte String?, final Boolean @default(false), estado String @default("aberta"), donoId String? @db.ObjectId, pegaEm DateTime?, ultimaAtividadeEm DateTime?, prova Json?, veredito Json?, perdas Int @default(0), createdAt, updatedAt; @@unique([estudoId, indice]); @@index([estudoId, estado]); @@map("estudo_tarefas") }`
- Prisma `EstudoPonto { id, estudoId, userId, fonte, refId, pontos Int, motivo String, createdAt; @@unique([estudoId, userId, fonte, refId]); @@index([estudoId]); @@map("estudo_pontos") }`
- `Estudo.concluidoEm DateTime?`
- `type EstadoTarefa = "aberta" | "pega" | "entregue" | "aguardando" | "provada"`
- `type Prova = { links: string[]; texto: string; em: number }`
- `type Veredito = { decisao: "provada" | "recusada" | "aguardando"; motivo: string; por: "fiscal" | "dono"; em: number; links?: { url: string; vivo: boolean }[] }`
- `validarProva(raw: unknown): Prova | null` — 1–3 links únicos, `isSafePublicHttpUrl`, ≤ 500 chars cada; texto trim ≤ 2000; precisa de ≥ 1 link OU texto ≥ 20 chars.
- `podePegar(t, userId, pegasDaPessoa: number, papel): "ok" | "ocupada" | "limite" | "sem_permissao"`
- `pontosDaTarefa(peso: number): number` (= 10 × clamp(peso,1,3)); `PONTOS_PROJETO = 30`
- `estadoNoMapa(t): EstadoNo` — provada→feito; pega/entregue/aguardando→agora (pega recusada→falhou); aberta→falta.
- AuraSource += `"estudo_entrega" | "estudo_projeto"`; `AURA.estudo_entrega = 10`, `AURA.estudo_projeto = 30`.

- [ ] Testes de `validarProva` (link interno recusado, 4 links → null, duplicado colapsa, só texto curto → null), `podePegar` (leitor, já pega, limite 2, final não conta no limite), `pontosDaTarefa(0|2|9)` = 10/20/30, `estadoNoMapa` em cada estado.
- [ ] Rodar: `npx vitest run lib/estudo/tarefas/regras.test.ts` → FAIL; implementar; → PASS.
- [ ] `npx prisma validate` → ok. Commit.

### Task 2: Repositório das tarefas

**Files:** Create `lib/estudo/tarefas/server.ts`, `lib/estudo/tarefas/server.test.ts` (db falso em memória, como `lib/estudo/server.test.ts`).

**Interfaces — Produces** (todas recebem `db: TarefasDb` injetado; `papelNoEstudo` de `lib/estudo/server` decide o acesso):
- `garantirTarefas(db, estudo): Promise<TarefaRow[]>` — cria a partir de `estudo.mapa.tarefas` as que faltam (indice = posição; `final = titulo === ENTREGA_FINAL`), engole P2002, devolve todas ordenadas por indice.
- `listarTarefas(db, estudoId, userId): Promise<{ tarefas: TarefaRow[]; papel: Papel; eu: string } | null>` (null = sem papel ou não coletivo)
- `pegarTarefa / largarTarefa (db, estudoId, tarefaId, userId): Promise<{ ok: true; tarefa } | { ok: false; motivo: "nao_existe" | "sem_permissao" | "ocupada" | "limite" | "conflito" }>` — pegar = `updateMany({ id, estudoId, estado: "aberta" } → pega, donoId, pegaEm, ultimaAtividadeEm)`; largar só o dono da tarefa em `pega` → `aberta`, `donoId: null`, `veredito: null`.
- `entregarTarefa(db, estudoId, tarefaId, userId, prova: Prova)` — `updateMany({ id, donoId: userId, estado: "pega" } → entregue, prova, ultimaAtividadeEm)`; ok → o chamador enfileira o Fiscal. Entrega final: qualquer editor/dono, se estiver `aberta` ou `pega` por ele.
- `julgarPeloDono(db, estudoId, tarefaId, userId, decisao: "provada" | "recusada", motivo)` — só papel `dono`, só tarefa em `aguardando` ou `entregue`; chama `aplicarVeredito`.
- `aplicarVeredito(db, tarefa, v: Veredito, deps: { grant })` — `updateMany({ id, estado: { in: ["entregue","aguardando"] } })`: provada → `provada`; recusada → `pega`; aguardando → `aguardando`. Se mudou e provada: `EstudoPonto` (fonte `tarefa`, refId tarefaId) + `grant(estudo_entrega)`; se final: `Estudo.concluidoEm = agora` (só se null) + para cada pessoa com tarefa provada: `EstudoPonto` (fonte `projeto`, refId estudoId, 30) + `grant(estudo_projeto)`. P2002 de ponto engolido.
- `placar(db, estudoId): Promise<{ userId; nome?; pontos; provadas; pegas }[]>` ordenado por pontos desc.

- [ ] Testes: Review Focus 1 e 4; largar por outra pessoa → sem_permissao; entregar sem ter pego → conflito; aplicarVeredito 2× não duplica ponto nem grant; final provada paga 30 só pra quem tem provada; leitor não pega; estudo não coletivo → null.
- [ ] `npx vitest run lib/estudo/tarefas` → PASS. Commit.

### Task 3: O Fiscal + fila `estudo-fiscal`

**Files:** Create `lib/estudo/fiscal/julgar.ts` (+ test), `lib/queue/estudoFiscal.ts` (+ test); Modify `instrumentation-node.ts` (iniciar o worker junto do `estudo-gerar`, mesmo `ESTUDO_WORKER=1`).

**Interfaces:**
- `julgarEntrega(t: TarefaRow & { estudoTitulo: string; dominio: string }, deps: { vivo(url): Promise<boolean>; gen: GenJson }): Promise<Veredito>`:
  1. checa cada link com `vivo`; algum morto → `recusada` ("o link X não abriu") — erro de rede/timeout conta como morto só se TODOS os outros também falharem? Não: `vivo` já devolve false pra 4xx/5xx/DNS; erro lançado → `aguardando`.
  2. tipo `commit`: link precisa casar `github.com/<o>/<r>/(commit|pull)/…`, senão `recusada`.
  3. modelo (`gerarForte`, fase `fiscal`, timeout 30 s) com título, critério, tipo de prova, links e texto → `{ decisao: "provada"|"recusada"|"incerto", motivo }`. `incerto`/erro/JSON ruim → `aguardando` ("o Fiscal não conseguiu decidir sozinho; o dono do estudo confere"). Tipos que o modelo não vê (foto_video, log) com decisão "provada" valem; "recusada" vale com motivo.
- `processarEntrega(db, tarefaId, deps?)` — lê tarefa; se não está `entregue` → no-op (`"ja_julgada"`); julga; `aplicarVeredito`; Pusher `tarefas` no `canalDoEstudo`.
- `enfileirarFiscal(tarefaId): Promise<"fila" | "inline">` / `iniciarWorkerFiscal(env)` — jobId `estfis_<tarefaId>_<prova.em>`, 3 tentativas; esgotou → veredito `aguardando`.

- [ ] Testes de `julgarEntrega`: link morto → recusada; commit com link que não é do GitHub → recusada; modelo "provada" → provada; modelo lança → aguardando; "incerto" → aguardando. `processarEntrega` em tarefa `provada` → no-op (Review Focus 2).
- [ ] Testes da fila no molde de `lib/queue/estudoGerar.test.ts` (sem fila → inline; id sem ":").
- [ ] PASS. Commit.

### Task 4: Rotas

**Files:** Create `app/api/estudo/[id]/tarefas/route.ts` (+ test), `app/api/estudo/[id]/score/route.ts` (+ test); Modify `app/api/estudo/[id]/mapa/route.ts` (anexa `tarefas: TarefaMapa[]` quando o estudo é coletivo e o gerador está ligado).

- `GET /tarefas` → `{ tarefas, papel, eu }` (garante as tarefas). Porta: `entrarNoGerador(req, "tarefas")`.
- `POST /tarefas` body `{ acao: "pegar"|"largar"|"entregar"|"julgar", tarefaId, prova?, decisao?, motivo? }` → `mesmaOrigem` senão 403; erros via `falhaEstudo`; "entregar" valida com `validarProva` (null → 400) e chama `enfileirarFiscal`; responde a tarefa nova; Pusher `tarefas`.
- `GET /score` → `{ placar, concluidoEm }`.
- `TarefaMapa = { indice; titulo; parte?; final; estado: EstadoTarefa; donoId?; recusada: boolean }`.

- [ ] Testes de rota (flag off → 404; sem sessão → 401; leitor pegar → 403; prova com link interno → 400; entregar enfileira). PASS. Commit.

### Task 5: Mapa vivo com as tarefas

**Files:** Modify `lib/estudo/mapa/mapa.ts` (+ test), `components/estudo/mapa/MapaDoEstudo.tsx`.

- `mapaComTarefas(base: MapaEstudo, arvore: NoEstudo[], tarefas: TarefaMapa[], partes: PartesDoMapa): MapaEstudo` — cada tarefa vira nó `tarefa-<indice>` (tipo `tarefa`, estado `estadoNoMapa`, `autorId = donoId`) pendurado na parte de mesmo nome (`parte-<i>`, comparação sem caixa/acentos) ou, sem parte, no módulo "Final" (4º); a parte, a fase e a raiz reagregam.
- MapaDoEstudoAberto passa `tarefas` da resposta; a ficha do nó `tarefa` mostra quem pegou.

- [ ] Teste: tarefa provada pendura na parte certa e a parte vira "feito" se era a única; tarefa sem parte vai pro Final; nome com acento casa. PASS. Commit.

### Task 6: Painel "Grupo"

**Files:** Create `components/estudo/grupo/PainelGrupo.tsx` (+ test), `components/estudo/grupo/useTarefas.ts`, `app/zz-grupo/page.tsx` (prévia sem login, dados de exemplo); Modify `components/estudo/SalaEstudos.tsx` (botão "Grupo" ao lado de "Mapa vivo", só em estudo coletivo; vista `grupo`).

- Topo: placar (posição, nome, pontos, provadas); faixa "Projeto concluído" quando `concluidoEm`.
- Lista de tarefas por fase da prova (abertas · em andamento · aguardando o dono · provadas): título, peso (●), critério, tipo de prova, dono; botões Pegar / Largar / Entregar (abre formulário: até 3 links + texto) / (dono) Aprovar · Recusar com motivo em `aguardando`; motivo da recusa em coral.
- Recarrega no evento Pusher `tarefas` do canal do estudo (mesma assinatura que a sala já usa) e depois de cada ação.
- Estilo da sala (`components/estudo/estilo.ts`), foco visível, `aria-live` no aviso.

- [ ] Testes: leitor não vê botões; "Entregar" com link inválido mostra o erro do servidor; aprovar aparece só pro dono em `aguardando`. PASS.
- [ ] Prévia `/zz-grupo` no navegador → screenshot pro dono. Commit.

### Task 7: Fechamento

- [ ] `npx tsc --noEmit` = 0 erros; `npx vitest run lib/estudo components/estudo app/api/estudo lib/queue` verde.
- [ ] Revisão do branch inteiro (subagente), correções, push, PR contra `main` com: o que faz, como ligar (nada novo: vale com ESTUDO_GERADOR=1; db push automático), o que não foi verificado, o que fica pra 3b.
