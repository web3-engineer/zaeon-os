# O estudo como artefato (peça 1) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um `Estudo` compartilhável (árvore módulos → lições → pastas + arquivos), criado e alimentado pelo chat da Aura, que salva sozinho o que a conversa gera e substitui a Sala de Estudos atrás da flag runtime `ESTUDO_ARTEFATO`.

**Architecture:** dados em Prisma/Mongo (`Estudo`, `EstudoArquivo`, `EstudoMembro`, `ConviteEstudo`, `Conversation.estudoId/noId`); lógica pura em `lib/estudo/*` (árvore, extração, intenção) e um repositório com db injetado (`lib/estudo/server.ts`, padrão do `lib/blueprint/server.ts`); rotas novas em `app/api/estudo/*` (singular — `app/api/estudos/*` é do board antigo); dois ganchos de salvar automático: o pós-turno do `runChatTurn` (texto da resposta) e a rota `/api/ai/transcript` (artefatos do Studio, `meta.bloco`); a sala é a `components/estudo/SalaEstudo` da prévia, ligada aos dados, com o chat pelo `useAuraChat`.

**Tech Stack:** Next.js 14 (app router), Prisma 5 (Mongo), TypeScript, vitest + jsdom + Testing Library, lucide-react.

**Spec:** `docs/superpowers/specs/2026-11-29-estudo-artefato-design.md`

## Global Constraints
- Flag runtime `ESTUDO_ARTEFATO` (servidor, `process.env`, ligada só com `"1"`); desligada = nada muda (rotas novas respondem 404, ganchos não rodam, a Sala de hoje aparece).
- Papéis = `dono | editor | leitor` pelas funções PURAS de `lib/cartolina/access.ts` (`papelDe`, `podeLer`, `podeEscrever`, `podeAdministrar`); sem papel = 404 (nunca 403 que revele existência).
- `userId` sempre da sessão (`entrarNoBoard` de `lib/estudos/rota.ts` ou equivalente), nunca do corpo.
- Árvore: lição só dentro de módulo; pasta só dentro de lição ou pasta; ids estáveis; teto 12 módulos × 20 lições × 200 nós no total; títulos ≤ 120.
- Texto vira arquivo só se for DOCUMENTO (tem `#`/`##` título e ≥ 600 caracteres) ou se o pedido do turno pede ("salva isso", "salve", "faz um resumo", "guarda"). Mermaid → `diagrama`; bloco de código → `codigo` (com `lang`).
- Dedupe pela `chave` (única por estudo): artefato do Studio = `studio:<artifactId>`; bloco do texto = `turno:<scopeId>:<sha1 do bloco>`.
- Falha no salvar automático nunca derruba o turno nem a gravação do transcript (try/catch, `.catch(() => null)`).
- Apagar lição/pasta NÃO apaga arquivos: ficam com o `noId` órfão = balde virtual "Sem lugar"; nunca apaga `StudioArtifact`/`ResearchWork`.
- Conversa sem lição (`noId` nulo ou órfão) não salva nada.
- Aditivo no schema (o `db push` do deploy cria); `.env` local = Atlas de PROD: nada de rodar o app logado; testes com db falso.
- `tsc`: `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .` → 0 erros.

## Review Focus
1. Um LEITOR ou alguém de fora chamando PUT/PATCH/DELETE das rotas do estudo → 404/403 e nada gravado (Task 4 testa cada rota com papel `leitor` e `null`).
2. Duas pessoas editando a árvore ao mesmo tempo → a segunda recebe 409 com o estado atual e a sala relê e reaplica (Task 2 `salvarArvore` com `rev` velho; Task 7 teste do hook).
3. O mesmo artefato chegando duas vezes (o transcript reenviado pelo `keepalive`, ou o turno re-tentado) → um arquivo só (Task 5, dedupe pela `chave`).
4. Conversa cuja lição foi apagada → o turno não salva e a sala pede "Escolha onde salvar" (Task 5 e Task 7).
5. Flag desligada com dados já gravados → nenhuma rota nova responde, o gancho não roda, a Sala antiga aparece (Tasks 4, 5, 8).

---

### Task 1: Schema + árvore pura
**Files:** Modify `prisma/schema.prisma`; Modify `lib/estudo/tipos.ts`; Create `lib/estudo/arvore.ts`, `lib/estudo/arvore.test.ts`.

**Interfaces — Produces:**
- Prisma: `Estudo { id, ownerId @db.ObjectId, titulo, arvore Json, rev Int @default(0), status String @default("rascunho"), createdAt, updatedAt; @@index([ownerId, updatedAt]) @@map("estudos") }`; `EstudoArquivo { id, estudoId @db.ObjectId, noId String, nome, tipo, conteudo String?, lang String?, ref Json?, origem String, autorId @db.ObjectId, conversaId String?, chave String?, createdAt; @@index([estudoId, noId]) @@unique([estudoId, chave]) @@map("estudo_arquivos") }`; `EstudoMembro { id, estudoId, userId, papel, createdAt; @@unique([estudoId, userId]) @@index([userId]) }`; `ConviteEstudo { id, estudoId, deId, paraId, papel, status @default("pendente"), createdAt, updatedAt; @@unique([estudoId, paraId]) @@index([paraId, status]) }`; `Conversation` += `estudoId String? @db.ObjectId`, `noId String?`, `@@index([estudoId])`.
- `lib/estudo/tipos.ts`: `TipoArquivo` += `"documento"`; `Arquivo` += `autorId?: string; ref?: { studio?: string; research?: string }; conversaId?: string`; `Estudo` += `rev: number; status: StatusEstudo`; `type StatusEstudo = "rascunho" | "em_revisao" | "revisado" | "publicado"`.
- `lib/estudo/arvore.ts`: `novoIdNo(): string` (12 chars base36); `acharNo(arvore, id): NoEstudo | null`; `adicionarNo(arvore, paiId: string | null, no: { tipo, titulo }): { arvore, id }` (lança `ErroArvore("lugar")` se o tipo não cabe no pai); `renomearNo(arvore, id, titulo)`; `removerNo(arvore, id): { arvore, removidos: string[] }`; `moverNo(arvore, id, novoPaiId, indice)`; `validarArvore(x: unknown): NoEstudo[]` (sanitiza: descarta tipos inválidos, aplica tetos, corta títulos; lança `ErroArvore("invalida")` se não for array); `idsDosNos(arvore): Set<string>`; `primeiraLicao(arvore): string | null`. Todas puras (devolvem cópia).

- [ ] **Step 1: Testes que falham** em `lib/estudo/arvore.test.ts`:
  - `adicionarNo` põe lição em módulo e pasta em lição; lição na raiz, pasta em módulo e módulo em lição lançam `ErroArvore` com `motivo: "lugar"`;
  - `removerNo` de uma lição devolve `removidos` com ela e as pastas de dentro; a árvore original não muda;
  - `moverNo` de uma lição pra outro módulo mantém o id e os filhos; mover módulo pra dentro de lição lança;
  - `validarArvore` corta título em 120, descarta nó `{tipo:"x"}`, aplica o teto de 200 nós, aceita a árvore de `lib/estudo/exemplo.ts`;
  - `primeiraLicao(ESTUDO_EXEMPLO.arvore) === "l11"`.
- [ ] **Step 2:** `npx vitest run lib/estudo/arvore.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** schema + tipos + `arvore.ts`; `npx prisma generate`.
- [ ] **Step 4:** `npx vitest run lib/estudo` → PASS; tsc → 0.
- [ ] **Step 5:** commit `feat(estudo): modelos Estudo/EstudoArquivo/EstudoMembro/ConviteEstudo + árvore pura`.

### Task 2: Repositório `lib/estudo/server.ts` (com papéis)
**Files:** Create `lib/estudo/server.ts`, `lib/estudo/flag.ts`, `lib/estudo/server.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:**
- `lib/estudo/flag.ts`: `estudoArtefatoOn(env = process.env): boolean` (`env.ESTUDO_ARTEFATO === "1"`).
- `lib/estudo/server.ts` (db injetado: `type EstudoDb` = o recorte do Prisma usado; `const prismaDb = async () => (await import("@/src/lib/prisma")).prisma as unknown as EstudoDb`):
  - `papelNoEstudo(db, estudoId, userId): Promise<{ estudo: EstudoRow; papel: Papel } | null>` — null se não existe ou sem papel;
  - `criarEstudo(db, { ownerId, titulo, arvore }): Promise<EstudoRow>` (valida a árvore);
  - `listarEstudos(db, userId): Promise<ResumoEstudo[]>` — os meus + os em que sou membro, `{ id, titulo, ownerId, donoNome?, papel, updatedAt }`, ordem `updatedAt desc`, teto 100;
  - `lerEstudo(db, estudoId, userId): Promise<{ estudo, arquivos, papel } | null>` — cada arquivo leva `autorNome` (o primeiro nome de `User.name`, uma consulta só por estudo);
  - `salvarArvore(db, estudoId, userId, { arvore, rev }): Promise<{ ok: true; rev: number } | { ok: false; motivo: "nao_existe" | "sem_permissao" | "conflito"; atual?: { arvore; rev } }>` — `updateMany where {id, rev}` com `rev+1`; 0 linhas = conflito com o atual;
  - `criarArquivo(db, { estudoId, noId, nome, tipo, conteudo?, lang?, ref?, origem, autorId, conversaId?, chave? }): Promise<{ ok: true; id; novo: boolean }>` — com `chave` já existente devolve o existente (`novo: false`); nome repetido no mesmo nó ganha `-2`, `-3`;
  - `moverArquivo(db, estudoId, userId, arquivoId, noId)`, `renomearArquivo(...)`, `apagarArquivo(...)` — exigem `podeEscrever`; `noId` tem que existir na árvore.
- [ ] **Step 1: Testes que falham** (db falso em memória no próprio teste):
  - leitor lê (`lerEstudo` ok) mas `salvarArvore`/`moverArquivo` → `sem_permissao`; estranho → `lerEstudo` null;
  - `salvarArvore` com `rev` velho → `{ ok:false, motivo:"conflito", atual:{ rev: 1 } }`; com o certo → `rev` sobe;
  - `criarArquivo` 2× com a mesma `chave` → um registro, a 2ª `novo:false`; dois "resumo.md" no mesmo nó → "resumo-2.md";
  - `moverArquivo` pra `noId` inexistente → `{ ok:false, motivo:"no_invalido" }`;
  - `listarEstudos` traz o meu e o de outro em que sou editor, com `papel`;
  - `estudoArtefatoOn({})` false; `{ESTUDO_ARTEFATO:"1"}` true.
- [ ] **Step 2:** `npx vitest run lib/estudo/server.test.ts` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npx vitest run lib/estudo` → PASS.
- [ ] **Step 5:** commit `feat(estudo): repositório com papéis, rev e dedupe por chave`.

### Task 3: Convites e membros
**Files:** Create `lib/estudo/convites.ts`, `lib/estudo/convites.test.ts`.
**Interfaces — Produces:** `criarConviteEstudo(estudoId, deId, paraId, papel)`, `responderConviteEstudo(conviteId, userId, aceitar)`, `removerMembro(estudoId, donoId, userId)`, `conviteDoUsuario(userId)` (pendentes, com título do estudo e nome de quem convidou) — mesmas regras e retorno `{ ok:true } | { ok:false; reason: "not_found"|"forbidden"|"invalid"|"conflict" }` de `lib/estudos/convites-board.ts` (prisma importado e mockado em teste como lá).
- [ ] **Step 1: Testes que falham** (espelham `lib/estudos/convites-board.test.ts`): só o dono convida; convite não dá acesso antes de aceito; outro usuário não aceita convite alheio; aceitar cria o `EstudoMembro` numa transação e não rebaixa membro existente; recusar marca `recusado`; `removerMembro` só pelo dono e nunca remove o dono.
- [ ] **Step 2:** `npx vitest run lib/estudo/convites.test.ts` → FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(estudo): convites nominais e membros`.

### Task 4: Rotas `app/api/estudo/*`
**Files:** Create `app/api/estudo/route.ts` (GET lista, POST cria), `app/api/estudo/[id]/route.ts` (GET, PUT árvore, DELETE só dono), `app/api/estudo/[id]/arquivos/route.ts` (POST criar arquivo manual `origem:"voce"`, PATCH `{ arquivoId, noId? , nome? }`, DELETE `?arquivoId=`), `app/api/estudo/[id]/pessoas/route.ts` (GET `?q=` busca como `app/api/estudos/board/[id]/pessoas`, POST convida, DELETE remove membro), `app/api/estudo/convites/route.ts` (GET meus pendentes), `app/api/estudo/convites/[id]/route.ts` (POST `{aceitar}`), `app/api/estudo/flag/route.ts` (GET `{ ligado }`, sem sessão); testes `*.test.ts` ao lado (mock de `@/lib/estudo/server`, `@/lib/estudo/convites` e da sessão, como `app/api/ai/conversas/route.test.ts`).
**Interfaces — Consumes:** Tasks 2–3. **Produces:** JSON `{ estudos }`, `{ estudo, arquivos, papel }`, `{ ok, rev }` / 409 `{ error, atual }`.
- [ ] **Step 1: Testes que falham:** flag off → toda rota (menos `/flag`) 404; sem sessão → 401; leitor em PUT/PATCH/DELETE → 403 e o repositório de escrita não é chamado; estranho em GET → 404; PUT com conflito → 409 com `atual`; POST `/api/estudo` com `deConversa` liga a conversa (ver Task 6) — aqui só que repassa o campo.
- [ ] **Step 2:** `npx vitest run app/api/estudo` → FAIL. **Step 3:** implementar (rate-limit + sessão por `entrarNoBoard(req, "estudo-…")`). **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(estudo): rotas /api/estudo (lista, árvore, arquivos, pessoas, convites, flag)`.

### Task 5: Salvar automático (texto do turno + artefatos do Studio)
**Files:** Create `lib/estudo/extrair.ts`, `lib/estudo/extrair.test.ts`, `lib/estudo/salvar.ts`, `lib/estudo/salvar.test.ts`; Modify `lib/agent/runChatTurn.ts` (pós-turno, junto do gatekeeper ~L540), `app/api/ai/transcript/route.ts` (POST, depois do `appendMessages`).
**Interfaces — Consumes:** Task 2. **Produces:**
- `arquivosDoTexto(texto: string, pedido: string): Array<{ tipo: "diagrama"|"codigo"|"texto"; nome: string; conteudo: string; lang?: string; hash: string }>` — mermaid em bloco ```mermaid → diagrama (conteúdo = o bloco inteiro com as cercas, pra o `ChatMarkdown` desenhar); outros blocos ``` com linguagem → código (nome `<slug do 1º comentário ou "codigo">.<ext da lang>`); o texto SEM os blocos vira `texto` só pela regra dos Global Constraints (nome = slug do 1º título `.md`); `hash` = sha1 do conteúdo.
- `pedeSalvar(pedido: string): boolean`.
- `salvarDoTurno(db, { userId, scopeId, prompt, answer }): Promise<{ temEstudo: boolean; salvos: number }>` — acha a `Conversation` (`userId`, `scopeId`), sem `estudoId`/`noId` válido → `{ temEstudo: !!estudoId, salvos: 0 }`; senão `criarArquivo` por item com `chave: turno:<scopeId>:<hash>`, `autorId: userId`, `conversaId: scopeId`; `answer.tcc?.workId` → `documento` com `ref.research` e `chave: research:<workId>`. Usa `textoDaResposta` de `lib/blueprint/patch.ts` pro texto.
- `anexarArtefato(db, { userId, surface, scopeId, bloco: { studioKind, artifactId, title? } }): Promise<boolean>` — conversa com estudo e lição → `criarArquivo({ tipo: tipoDoKind(studioKind), nome: title, ref: { studio: artifactId }, chave: "studio:" + artifactId })`; `tipoDoKind`: diagram→diagrama, aula→aula, image/anatomia→imagem, outros→documento.
- runChatTurn: no `.then` do gatekeeper, ANTES do blueprint: `if (estudoArtefatoOn()) { const r = await salvarDoTurno(...).catch(() => null); if (r?.temEstudo) return; }` (conversa de estudo não gera blueprint).
- transcript POST: `if (estudoArtefatoOn()) for (const m of messages) { const b = blocoDaMensagem(m); if (b) await anexarArtefato(...).catch(() => null); }` (`blocoDaMensagem` de `lib/chat/conversasServidor.ts`).
- [ ] **Step 1: Testes que falham:**
  - `extrair.test.ts`: resposta com 1 mermaid + 1 python + 300 caracteres de texto → 2 arquivos (sem texto); a mesma com 700 caracteres e `## Título` → 3; pedido "salva isso" com 100 caracteres → inclui texto; bloco ``` sem linguagem não vira arquivo;
  - `salvar.test.ts`: conversa sem estudo → nada gravado e `temEstudo:false`; com estudo mas `noId` órfão → `salvos:0`; com tudo certo → arquivos no `noId` com a `chave`; chamar 2× → sem duplicar (mesmas `chave`s); `anexarArtefato` com `studioKind:"diagram"` → `tipo:"diagrama"`, `ref.studio`; 2× o mesmo artifactId → 1 arquivo; flag off no gancho do transcript → `anexarArtefato` não é chamado (teste da rota com mock).
- [ ] **Step 2:** `npx vitest run lib/estudo app/api/ai/transcript` → FAIL. **Step 3:** implementar + ganchos. **Step 4:** PASS (e `npx vitest run lib/agent` continua verde).
- [ ] **Step 5:** commit `feat(estudo): salvar automático — texto do turno e artefatos do Studio na lição`.

### Task 6: Criar e mover pelo chat (cartão "Abrir o estudo")
**Files:** Create `lib/estudo/intencao.ts`, `lib/estudo/intencao.test.ts`, `lib/estudo/propor.ts`, `lib/estudo/propor.test.ts`, `lib/estudo/chat-server.ts`, `lib/estudo/chat-server.test.ts`, `components/estudo/CardEstudoChat.tsx`; Modify `lib/agent/contracts.ts` (`StructuredAnswer.estudo?: { estudoId: string; titulo: string; licao?: string; acao: "criado" | "movido"; motivo?: string }`), `lib/agent/runChatTurn.ts` (bloco AGUARDADO igual ao do `videoDoc`, ~L486), `components/study/StructuredAnswerView.tsx` (renderiza o cartão quando `answer.estudo`), `lib/chat/conversasNav.ts` (`abrirEstudo(estudoId)`: evento `zaeon:estudo:abrir` + `irPraAbaEstudos("feed")`).
**Interfaces — Produces:**
- `pedeCriarEstudo(texto): string | null` — devolve o TEMA ("cria um estudo de anatomia" → "anatomia"; "monta um estudo sobre redes neurais" → "redes neurais"; "estuda comigo" → null);
- `pedeMoverPara(texto): string | null` — "põe isso em Sistema Nervoso" / "salva na lição X" → "Sistema Nervoso";
- `proporArvore(tema, gen?: GenJson): Promise<NoEstudo[]>` — papel `"curto"` de `lib/llm/papeis` (`gerarPapelJson`), pede `{ modulos: [{ titulo, licoes: string[] }] }`, 3–6 × 2–5; JSON inválido/erro → árvore padrão de 3 módulos genéricos ("Fundamentos", "Aprofundando", "Aplicações") com 2 lições cada; sempre passa por `validarArvore`;
- `estudoDoChat({ userId, scopeId, prompt }, deps): Promise<StructuredAnswer["estudo"] | null>` — criar: `criarEstudo` + `conversation.update({ estudoId, noId: primeiraLicao })` (cria a conversa com `ensureConversation` se faltar); mover: acha a lição por título (normalizado, sem acento) no estudo da conversa → `noId`; não achou → `{ acao: "movido", motivo: "licao_nao_encontrada" }`;
- `POST /api/estudo` com `{ deConversa: scopeId }` ("Virar estudo"): cria pelo título da conversa, liga, e importa os `meta.bloco` já gravados nela via `anexarArtefato`.
- [ ] **Step 1: Testes que falham:** as frases acima de `pedeCriarEstudo`/`pedeMoverPara` (e 3 negativos: "o que é um estudo de caso?", "estudar pra prova", "põe açúcar"); `proporArvore` com gen que lança → árvore padrão válida; com JSON de 8 módulos → corta em 6; `estudoDoChat` cria e liga à 1ª lição; mover acha "sistema nervoso" ignorando caixa/acento; `CardEstudoChat` (jsdom) mostra o título e o botão "Abrir o estudo" chama `abrirEstudo(id)`.
- [ ] **Step 2:** `npx vitest run lib/estudo components/estudo` → FAIL. **Step 3:** implementar (runChatTurn: só com `estudoArtefatoOn()` e `out.mode === "structured"`; `.catch(() => null)`). **Step 4:** PASS + `npx vitest run lib/agent components/study` verde.
- [ ] **Step 5:** commit `feat(estudo): criar e mover pelo chat, cartão Abrir o estudo, Virar estudo`.

### Task 7: A sala ligada aos dados
**Files:** Create `components/estudo/useEstudo.ts`, `components/estudo/useEstudo.test.tsx`, `components/estudo/ConversaDaLicao.tsx`, `components/estudo/MenuNo.tsx`, `components/estudo/Compartilhar.tsx`, `components/estudo/SalaEstudo.test.tsx`; Modify `components/estudo/SalaEstudo.tsx` (prévia → dados), `lib/estudo/exemplo.ts` (só a prévia continua usando).
**Interfaces — Produces:**
- `useEstudo(estudoId): { estudo, arquivos, papel, carregando, erro, salvarArvore(f: (a) => a), moverArquivo, renomearArquivo, apagarArquivo, recarregar }` — GET ao abrir, a cada 5 s com a aba visível e no `focus`; `salvarArvore` otimista: aplica, PUT com `rev`; 409 → troca pelo `atual` e reaplica `f` uma vez (2º 409 → recarrega e avisa "Outra pessoa mudou a árvore; recarreguei.");
- `SalaEstudo({ estudoId, slotSidebar?, outros? })` — a prévia com: a linha do arquivo mostra `autorNome` quando o autor não sou eu; arrastar → `moverArquivo`; `MenuNo` (renomear, nova lição/pasta, apagar com confirmação que diz quantos arquivos vão pra "Sem lugar"); balde "Sem lugar" no pé (arquivos com `noId` fora de `idsDosNos`), oculto se vazio; visor: `texto/diagrama/codigo` pelo `ChatMarkdown`, `aula` pela `Aula`, `imagem` com `ref.studio` pela URL do artefato, `ref.studio`/`documento` com botão "Abrir" → `abrirDocumento` (`lib/chat/documentos.ts`) e `ref.research` → editor do TCC; leitor não vê menus nem arrasta; "Compartilhar" (só dono) → `Compartilhar` (busca `GET /api/estudo/[id]/pessoas?q=`, convida editor/leitor, lista membros, remove);
- `ConversaDaLicao({ estudoId, noId, papel })` — lista as MINHAS conversas do estudo nesta lição (GET `/api/ai/conversas` filtrado por `estudoId`/`noId` — acrescentar esses filtros na rota) + "Nova conversa nesta lição" (cria scopeId e liga via `PUT /api/estudo/[id]` campo `conversa: { scopeId, noId }` → `conversation.upsert`); o chat é o `useAuraChat({ scopeId, surface: "estudos", onAcao })` com as respostas no `StructuredAnswerView`; `onAcao` → `gerarArtefato` (`lib/studio/studioClient.ts`) + `gravarArtefato("estudos", …)` (a Task 5 anexa); "Salvando em Módulo › Lição"; `noId` órfão → "Escolha onde salvar" e o envio fica travado até escolher.
- [ ] **Step 1: Testes que falham** (jsdom, fetch mockado): `useEstudo` com 409 relê e reaplica; 2º 409 mostra o aviso; leitor: sem botão de menu e `draggable=false`; apagar lição com 2 arquivos → confirmação "2 arquivos vão para Sem lugar" e depois eles aparecem no balde; `ConversaDaLicao` com `noId` órfão desabilita o envio; o `Visor` de `ref.studio` mostra "Abrir".
- [ ] **Step 2:** `npx vitest run components/estudo` → FAIL. **Step 3:** implementar. **Step 4:** PASS; `/zz-estudo` continua abrindo com o exemplo (prop `estudo` de mentira mantida pra prévia).
- [ ] **Step 5:** commit `feat(estudo): a sala ligada aos dados — árvore editável, arquivos, conversa da lição, compartilhar`.

### Task 8: No laboratório (substitui a Sala de Estudos com a flag)
**Files:** Create `components/estudo/SalaEstudos.tsx` (lista + sala), `components/estudo/useEstudoFlag.ts`; Modify `app/workstation/student/StudyRoomContent.tsx` (aba `feed`), `components/chat/ConversasSidebar.tsx` (item "Virar estudo" no menu da conversa e a etiqueta com o nome do estudo nas conversas que têm `estudoId`, só com a flag), `app/api/ai/conversas/route.ts` + `lib/chat/conversasServidor.ts` (a lista devolve `estudoId` e `estudoTitulo`), `components/study/StructuredAnswerView.tsx` se ainda faltar.
**Interfaces — Produces:** `useEstudoFlag(): boolean | null` (GET `/api/estudo/flag`, cache em módulo); `SalaEstudos()` — escuta `zaeon:estudo:abrir`; sem estudo aberto: lista (vazia = "Nenhum estudo ainda. Peça no chat: \"cria um estudo de …\"" + "Novo estudo"); com estudo: `SalaEstudo` com a lista no `slotSidebar` do `BlueprintsSlotContext` (`useBlueprintsSlot`), abas "Arquivos" | "Blueprint" (a `PranchaBlueprint` da conversa aberta) e a entrada "Estudos antigos" → a `SalaBlueprint` de hoje (e o "Abrir board compartilhado" continua lá); convites pendentes no topo da lista (aceitar/recusar), lidos de `GET /api/estudo/convites`.
- [ ] **Step 1: Testes que falham:** `StudyRoomContent` com flag false renderiza `SalaBlueprint` (como hoje); com true renderiza `SalaEstudos`; `SalaEstudos` abre o estudo do evento `zaeon:estudo:abrir`; o menu "Virar estudo" só aparece com a flag; a conversa com `estudoTitulo` mostra a etiqueta com o nome do estudo.
- [ ] **Step 2:** `npx vitest run components/estudo app/workstation` → FAIL. **Step 3:** implementar. **Step 4:** PASS; suíte inteira `npx vitest run` verde; tsc 0.
- [ ] **Step 5:** abrir `/zz-estudo` no navegador (prévia intacta) e conferir o layout A; commit `feat(estudo): Sala de Estudos nova atrás de ESTUDO_ARTEFATO (lista, convites, Estudos antigos)`.
