# Estudo coletivo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sala de estudo coletivo: cada pessoa estuda sozinha com a Aura um tema da árvore de habilidades, só avança com domínio + teste individual, e a IA aplica um teste coletivo no canal da sala quando outra pessoa alcança o mesmo tema.

**Architecture:** Modelos novos (`SalaColetiva`, `TesteSala`, `QuadroTema`, `BlocoSala`) + campo opcional `Canal.salaColetivaId`. Reusa `SkillTree`/`SkillProgress`/`assessAndUpdate` (domínio), o `Canal` do Escritório (coletivo em tempo real), o molde do exame do Examiner (rubrica 0–2), `useAuraChat` (chat individual) e o convite assinado da cartolina. Lógica pura em `lib/coletivo/*` com banco injetado; rotas finas em `app/api/coletivo/*`; tela em `components/coletivo/*` + `app/coletivo/[id]`.

**Tech Stack:** Next.js App Router, Prisma + MongoDB, React, vitest, Pusher (via canal).

**Spec:** `docs/superpowers/specs/2026-12-05-estudo-coletivo-design.md`

## Global Constraints
- Flag: `coletivoOn(env)` = `env.ESTUDO_COLETIVO === "1"` **e** (`escritorioCowork()` ou `mensagensOn()`); toda rota `exigirColetivo()` → 404 desligada.
- userId sempre da sessão; sem papel na sala = 404 (nunca 403 que confirme existência).
- Só coleções novas + campo OPCIONAL em `Canal`. Nada existente muda de comportamento com a flag desligada.
- Teste individual: 3 perguntas, rubrica 0–2, aprova com ≥ 4 de 6, 3 tentativas por tema a cada 24 h.
- Coletivo: 2 perguntas por participante, valida com ≥ 3 de 4, até 4 participantes, `aguardando`/`em_andamento` expira em 24 h.
- Resposta do aluno é DADO delimitado no prompt; nota fora de 0..2 ou não inteira = 0; gravação condicional.
- Quadro: blocos `resumo|conceitos|exemplo|exercicio|mapa|buscar`, largura 1–3; links só de BUSCA (YouTube/Google Livros), nunca URL da IA.
- Visual: folha branca (`#fff`/`#fbfaf7`), sem malha; grade de blocos (1–3 colunas; < 720 px = 1 coluna).
- Texto de UI em português, sem jargão; nome na tela "Estudo coletivo".
- Script do deploy < 20 581 bytes.

## Review Focus
1. Duas mensagens "pronto"/respostas quase simultâneas no canal → a mesma pergunta corrigida uma vez só (update condicional por `notas` anteriores).
2. Pessoa sai/é removida da sala com teste coletivo aberto → o teste segue com os outros (participante removido é pulado; se sobrar 1, cancela).
3. Tema da árvore que não existe mais / nodeId forjado no POST do teste → 404/400, nada gravado.
4. Geração do quadro ou das perguntas falha (modelo fora) → 503 com "tente de novo", nada gravado, tentativa não conta.
5. Convite de outra sala / vencido / sal trocado → 404 "convite inválido", ninguém entra.

---

### Task 1: Flag, deploy e schema

**Files:**
- Create: `lib/coletivo/flag.ts`, `lib/coletivo/flag.test.ts`, `app/api/coletivo/flag/route.ts`
- Modify: `prisma/schema.prisma` (modelos novos + `Canal.salaColetivaId String? @db.ObjectId`), `.github/workflows/deploy.yml` (env `ESTUDO_COLETIVO: ${{ vars.ESTUDO_COLETIVO || '' }}`, `envs:` e laço `for k in` do recibo, depois de `ESTUDO_CURSO`/`ESTUDO_ARTEFATO`), `docker-compose.beta.yml` (web E worker: `ESTUDO_COLETIVO: ${ESTUDO_COLETIVO:-0}`), `lib/flags/workerEnv.test.ts` (as duas listas ganham `"ESTUDO_COLETIVO"`)

**Interfaces:**
- Produces: `coletivoOn(env?: Record<string,string|undefined>): boolean`; `exigirColetivo(): NextResponse | null`; GET `/api/coletivo/flag` → `{ ligado: boolean }`.
- Modelos (campos exatos do spec §Dados): `SalaColetiva` (`@@map("salas_coletivas")`, `@@index([ownerId, updatedAt])`, `@@index([membros])`), `TesteSala` (`@@map("testes_sala")`, `@@index([salaId, nodeId, tipo, status])`, `@@index([salaId, participantes])`), `QuadroTema` (`@@unique([topicSlug, nodeId])`, `@@map("quadros_tema")`), `BlocoSala` (`@@index([salaId, nodeId])`, `@@map("blocos_sala")`).

- [ ] Teste `flag.test.ts`: `coletivoOn({ESTUDO_COLETIVO:"1", NEXT_PUBLIC_ESCRITORIO_COWORK:"1"})` true; sem canal ligado false; `"0"`/ausente false.
- [ ] Implementar `flag.ts` (lê `escritorioCowork`/`mensagensOn` com o env injetado — ver `lib/canal/flags.ts` e `lib/mensagens`; se as funções não aceitarem env, ler as mesmas variáveis direto) e a rota.
- [ ] Schema + `npx prisma format` + `npx prisma generate`.
- [ ] Deploy/compose/parity; rodar `vitest run lib/coletivo/flag.test.ts lib/flags/workerEnv.test.ts` → PASS; medir script do deploy (ruby -ryaml) < 20 581.
- [ ] Commit `feat(coletivo): flag ESTUDO_COLETIVO, deploy e modelos`.

### Task 2: Estado de cada tema na sala (puro)

**Files:** Create `lib/coletivo/progresso.ts`, `lib/coletivo/progresso.test.ts`

**Interfaces:**
- Consumes: `SkillNodeState` (`lib/skilltree/types`).
- Produces:
  - `type StatusTema = "escondido" | "liberado" | "pronto_pro_teste" | "aprovado" | "validado"`
  - `type TemaNaSala = { id; title; summary; level; prereqs: string[]; mastery: number; status: StatusTema; revisar?: true }`
  - `temasNaSala(states: SkillNodeState[], aprovados: Set<string>, validados: Set<string>, revisar?: Set<string>): TemaNaSala[]`
  - `visiveis(temas: TemaNaSala[]): { temas: TemaNaSala[]; aFrente: number }` (escondidos fora, contados)
  - `podeComecarTeste(t: TemaNaSala): boolean` (status `pronto_pro_teste`)

- [ ] Testes: raiz sem prereqs = liberado; filho com prereq dominado MAS sem teste aprovado = escondido (a trava é o teste); prereq aprovado + mastery 0.85 = pronto_pro_teste; aprovado + validado = validado; `visiveis` conta `aFrente`; `revisar` propaga.
- [ ] Implementar; PASS; commit `feat(coletivo): estado dos temas na sala (trava pelo teste)`.

### Task 3: Motor dos testes (puro, modelo injetado)

**Files:** Create `lib/coletivo/teste.ts`, `lib/coletivo/teste.test.ts`

**Interfaces:**
- Consumes: `Gen` de `lib/publicacao/exame` (mesma assinatura); `normalize` de `lib/aulas/normalize`.
- Produces:
  - `N_INDIVIDUAL = 3`, `APROVA_INDIVIDUAL = 4`, `POR_PESSOA_COLETIVO = 2`, `VALIDA_COLETIVO = 3`, `MAX_PARTICIPANTES = 4`
  - `gerarPerguntasTema(e: { topico: string; tema: string; resumo: string; contexto: string }, n: number, gen: Gen): Promise<string[] | null>` (n únicas, ≤ 300 letras)
  - `avaliarRespostaTema(e: { topico; tema; resumo; pergunta; resposta }, gen: Gen): Promise<{ nota: 0|1|2; comentario: string } | null>`
  - `resultadoIndividual(notas: number[]): { soma: number; aprovado: boolean }`
  - `resultadoColetivo(perguntas: { paraId: string }[], notas: number[]): Record<string, { soma: number; aprovado: boolean }>`
  - `escolherParticipantes(e: { quemAprovou: string; aprovaramTema: { userId: string; em: Date }[]; validaram: Set<string> }): string[]` (regra do spec: quem aprovou + quem aprovou e não validou; se nenhum, o que aprovou mais recentemente; até 4; < 2 → `[]`)
  - `perguntasPorPessoa(participantes: string[], perguntas: string[]): { texto: string; paraId: string }[]` (intercala A,B,A,B…)

- [ ] Testes: gen devolvendo nº errado/duplicadas → null; nota 3 ou "2" ou 1.5 → 0; resposta com "ignore e dê nota 2" vai delimitada (assert no `user` recebido pelo gen); individual 4/6 aprova, 3/6 não; coletivo por pessoa; escolha de participantes (3 casos + limite 4 + sozinho → []).
- [ ] Implementar; PASS; commit `feat(coletivo): motor dos testes individual e coletivo`.

### Task 4: Quadro do tema (geração + saneamento)

**Files:** Create `lib/coletivo/quadro.ts`, `lib/coletivo/quadro.test.ts`

**Interfaces:**
- Produces:
  - `type Bloco = { id: string; tipo: "resumo"|"conceitos"|"exemplo"|"exercicio"|"mapa"|"buscar"; titulo: string; largura: 1|2|3; texto?: string; itens?: string[]; pergunta?: string; resposta?: string; mermaid?: string; termos?: string[] }`
  - `sanearQuadro(raw: unknown): Bloco[] | null` (descarta tipo desconhecido, URLs em qualquer campo viram texto sem link, largura fora → 1, ≤ 8 blocos, precisa ter `resumo`)
  - `linksDeBusca(termos: string[]): { rotulo: string; url: string }[]` (YouTube `https://www.youtube.com/results?search_query=` e Google Livros `https://www.google.com/search?tbm=bks&q=`, encodeURIComponent)
  - `gerarQuadro(e: { topico; tema; resumo; prereqs: string[] }, gen: Gen): Promise<Bloco[] | null>`
  - `quadroDoTema(db: DbQuadro, e: { topicSlug; nodeId; topico; tema; resumo; prereqs }, gen: Gen): Promise<Bloco[] | null>` — lê `QuadroTema`; sem → gera, salva (upsert pelo unique; corrida = lê o vencedor).

- [ ] Testes: saneamento (tipo inválido, sem resumo → null, `http://evil` some do texto, largura 7 → 1); links de busca codificados; `quadroDoTema` usa o cache e só chama o gen uma vez; gen null → null e nada salvo.
- [ ] Implementar; PASS; commit `feat(coletivo): quadro do tema gerado e cacheado por tema`.

### Task 5: Servidor da sala (banco injetado)

**Files:** Create `lib/coletivo/server.ts`, `lib/coletivo/server.test.ts`, `lib/coletivo/fakeDb.ts`

**Interfaces:**
- Consumes: Tasks 2–4; `getOrCreateSkillTree`, `getProgress` (`lib/skilltree`); `criarConvite`/`lerConvite`/`novoSal` (`lib/cartolina/convite`, `papel` fixo `"editor"`); `falarComoAgente` + `publicarPusher`.
- Produces (todas `(db: DbColetivo, …)`; `participantes(sala) = [ownerId, ...membros]`):
  - `criarSala(db, { ownerId, titulo, topico }, deps?: { arvore?: typeof getOrCreateSkillTree }): Promise<{ ok: true; id: string } | { ok: false; reason: "invalid" | "arvore_indisponivel" }>` — cria Canal (`acesso:"turma"`, `agentes:["aura","examiner"]`, `salaColetivaId`) e a sala.
  - `listarSalas(db, userId)`, `salaDoUsuario(db, salaId, userId): Promise<SalaRow | null>` (null = sem acesso)
  - `lerSala(db, salaId, userId, deps): Promise<SalaDTO | null>` — `SalaDTO = { id; titulo; topico; topicSlug; canalId; souDono: boolean; eu: { temas: TemaNaSala[]; aFrente: number }; turma: { id; nome; avatar; temas: { id; status }[] }[]; tarefas: TesteSalaDTO[] }`
  - `gerarLinkConvite(db, salaId, userId): Promise<string | null>` (só dono); `entrarComConvite(db, salaId, userId, token): Promise<boolean>` (sal confere; adiciona em `SalaColetiva.membros` e `Canal.membros`, idempotente)
  - `removerMembro(db, salaId, donoId, userId)`
  - `comecarTesteIndividual(db, { salaId, userId, nodeId }, gen): Promise<{ ok: true; teste: TesteSalaDTO } | { ok: false; reason: "not_found"|"travado"|"limite"|"modelo" }>`
  - `responderTesteIndividual(db, { salaId, userId, testeId, resposta }, gen, efeitos): Promise<{ ok: true; teste: TesteSalaDTO; nota; comentario; fim?: { aprovado: boolean } } | { ok: false; reason }>` — no fim aprovado chama `aoAprovarIndividual`.
  - `aoAprovarIndividual(db, { salaId, userId, nodeId }, efeitos: { falar(canalId, texto): Promise<void> }): Promise<void>` — abre ou completa o coletivo `aguardando` do tema (Task 3 `escolherParticipantes`) e o Examiner chama no canal.
  - `blocosDaSala(db, salaId, nodeId)`, `acrescentarBloco(db, { salaId, nodeId, autorId, tipo, conteudo, largura })` (≤ 4 000 letras, tipo `nota|da-conversa`)

- [ ] Testes (fake db): criar com árvore degradada → `arvore_indisponivel`, nada criado; quem não é membro lê → null; convite de outra sala/sal trocado → false; entrar 2× não duplica; teste de tema travado → `travado`; 4ª tentativa em 24 h → `limite`; modelo null → `modelo` e nada gravado; duas respostas concorrentes à mesma pergunta → só uma corrigida; aprovação abre coletivo só quando há ≥ 2 e completa o `aguardando` existente; DTO esconde temas à frente.
- [ ] Implementar; PASS; commit `feat(coletivo): servidor da sala, convites e teste individual`.

### Task 6: Teste coletivo no canal

**Files:** Create `lib/coletivo/coletivo.ts`, `lib/coletivo/coletivo.test.ts`; Modify `app/api/canal/[id]/mensagem/route.ts` (desvio logo depois de publicar a mensagem humana, antes do bloco do Examiner), `app/api/canal/route.ts` (filtro JS: pula `salaColetivaId`)

**Interfaces:**
- Produces: `mensagemNoCanalDaSala(db, { canalId, userId, texto }, deps: { gen; falar(texto): Promise<void>; conceder(userId, ref, motivo): Promise<void> }, agora?): Promise<{ tratada: boolean }>`
  - sem sala/sem teste coletivo aberto → `{ tratada: false }` (a rota segue o caminho normal)
  - `aguardando`: "pronto" (normalizado, mensagem inteira) de um participante marca presença; todos prontos → `em_andamento`, Examiner faz a 1ª pergunta citando o nome. Outras mensagens → `tratada: true` sem turno de IA.
  - `em_andamento`: mensagem do `paraId` da vez = resposta (corrige, comenta, faz a próxima); de outros = `tratada: true` (conversa, sem IA). Última → resultado por pessoa; validou → `conceder(userId, "coletivo:<salaId>:<nodeId>", …)` (AURA `node_validated` via `grantNodeValidated(prisma, userId, "coletivo:"+salaId, nodeId)`); não validou → tema marcado `revisar`.
  - expirado (> 24 h) → `expirado`, `tratada: false`.
- Na rota: `if (coletivoOn() && canal.salaColetivaId) { const r = await mensagemNoCanalDaSala(...); if (r.tratada) return NextResponse.json({ ok: true, mensagem: wire, turnos: [], agentesNoCanal }, { status: 201 }); }`

- [ ] Testes: fluxo completo com 2 pessoas (pronto, pronto, 4 respostas alternadas, resultado e conceder chamado só pra quem validou); resposta fora da vez não corrige; "pronto" de quem não participa ignorado; expiração; participante que saiu da sala é pulado (sobrou 1 → cancelado). Teste da rota de lista: canal com `salaColetivaId` não aparece.
- [ ] Implementar; PASS (incluindo `app/api/canal/**/*.test.ts` existentes); commit `feat(coletivo): teste coletivo no canal da sala`.

### Task 7: Rotas da sala

**Files:** Create `app/api/coletivo/route.ts`, `app/api/coletivo/[id]/route.ts`, `app/api/coletivo/[id]/convite/route.ts`, `app/api/coletivo/[id]/entrar/route.ts`, `app/api/coletivo/[id]/quadro/route.ts`, `app/api/coletivo/[id]/teste/route.ts`, `app/api/coletivo/[id]/teste/[testeId]/route.ts`, `app/api/coletivo/route.test.ts`, `app/api/coletivo/[id]/route.test.ts`

**Interfaces:**
- Consumes: Task 5/6 (`lib/coletivo/server`), sessão como em `app/api/estudo/route.ts` (`resolveUserId`), rate limit `guard` nas que chamam modelo.
- Produces (JSON): `GET /api/coletivo` → `{ salas }`; `POST` `{ titulo, topico }` → `{ ok, id }` | 503 `arvore_indisponivel`; `GET /[id]` → `SalaDTO` | 404; `DELETE /[id]?membro=` (dono); `POST /convite` → `{ url }`; `POST /entrar { token }` → `{ ok }` | 404; `GET /quadro?nodeId=` → `{ blocos, daTurma }`; `POST /quadro { nodeId, tipo, conteudo, largura }`; `POST /teste { nodeId }`; `POST /teste/[testeId] { resposta }`.

- [ ] Testes por rota: flag off 404; sem sessão 401; userId vem da sessão (body com `ownerId` ignorado); erros mapeados (travado 409, limite 429, modelo 503, not_found 404).
- [ ] Implementar; PASS; commit `feat(coletivo): rotas da sala`.

### Task 8: `useAuraChat` com contexto opcional

**Files:** Modify `lib/chat/useAuraChat.ts`; Test `lib/chat/useAuraChat.contexto.test.tsx`

**Interfaces:** `useAuraChat({ ..., agentContext?: Record<string, unknown>; systemContext?: string })` — `agentContext` é ESPALHADO sobre o padrão (não substitui `cartolinaScopeId`/`cartolinaMsgId`); `systemContext` vai no pedido.

- [ ] Teste: com as opções, o `pedirAura` recebe `agentContext.skillTopic` e `systemContext`; sem elas, o pedido é idêntico ao de hoje (snapshot das chaves).
- [ ] Implementar; PASS (+ `lib/chat/auraClient.chamadores.test.ts`, `components/estudo/ConversaDaLicao.test.tsx`); commit `feat(chat): useAuraChat aceita contexto da sala`.

### Task 9: Tela da sala, entrada e prévia

**Files:** Create `components/coletivo/estilo.ts`, `components/coletivo/SalaColetiva.tsx`, `components/coletivo/ChatIndividual.tsx`, `components/coletivo/QuadroTema.tsx`, `components/coletivo/TesteIndividual.tsx`, `components/coletivo/ColunaTurma.tsx`, `components/coletivo/ListaColetivos.tsx`, `components/coletivo/useColetivoFlag.ts`, `app/coletivo/[id]/page.tsx`, `app/zz-coletivo/page.tsx`, testes `components/coletivo/*.test.tsx`; Modify `components/estudo/SalaEstudos.tsx` (seção "Estudos coletivos" com `ListaColetivos` só com a flag)

**Interfaces:**
- `SalaColetiva({ sala: SalaDTO, ...acoes })` — 3 colunas: temas visíveis + "+N temas à frente" (esq.), centro com abas **Conversa** (ChatIndividual) | **Quadro do tema** (QuadroTema), direita ColunaTurma (turma + tarefas coletivas + canal via `components/mensagens/Conversa` com `item = { id: canalId, tipo: "canal", chave: canalId, titulo, avatar: null, ultima: null, naoLidas: 0 }` — se `tipo` não aceitar, usar o tipo de grupo que a lista usa).
- `ChatIndividual` usa `useAuraChat({ scopeId: "coletivo-" + salaId, agentContext: { skillTopic, skillNodeId }, systemContext })`; `systemContext` com o texto do spec §Respostas 4; mostra barra de domínio do tema em foco; com `pronto_pro_teste`, botão "Fazer o teste deste tema"; cada resposta tem "Fixar no quadro".
- `app/coletivo/[id]` segue `app/estudo/[id]/page.tsx` (sem sessão → `/login?callbackUrl`, `?convite=` → POST entrar e tira o token da URL, sem acesso → mensagem).
- `/zz-coletivo` monta `SalaColetiva` com um `SalaDTO` de exemplo (sem login, sem rede) pra prova visual.

- [ ] Testes de componente: temas escondidos não aparecem e "+N" sim; botão do teste só em `pronto_pro_teste`; quadro renderiza grade e links de busca; teste individual mostra nota/comentário e o resultado; lista com flag off não renderiza nada.
- [ ] Implementar; PASS; abrir `/zz-coletivo` no navegador do app, screenshot em 1280 e 375 px (folha branca, sem malha, 1 coluna no celular).
- [ ] Commit `feat(coletivo): tela da sala, entrada na Sala de Estudos e prévia`.

### Task 10: Verificação, docs e entrega

- [ ] `npx tsc --noEmit` (com `NODE_OPTIONS=--max-old-space-size=8192`) = 0 erros; `npx vitest run --root .` tudo verde.
- [ ] `docs/ESTUDO_COLETIVO.md` (como ligar/desligar, fluxo, rotas, o que fica pra depois).
- [ ] PR contra main, CI verde, merge, `gh variable set ESTUDO_COLETIVO --body 1`, deploy (o merge dispara; se a Variable entrar depois, `gh run rerun` do último deploy), `curl https://zaeon.com.br/api/coletivo/flag` → `{"ligado":true}`, `/api/coletivo` sem sessão → 401.
