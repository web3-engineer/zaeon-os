# Gerador do estudo (fatia 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um grupo digita um tema no Cartão de missão e recebe um estudo inteiro: esqueleto em 4 fases na hora, conteúdo de cada lição gerado em fila, e o mapa com as partes do projeto.

**Architecture:** `lib/estudo/gerador` em três camadas puras e testáveis (detector de domínio → adaptador do domínio → esqueleto validado), com o modelo injetável (`GenJson`). A rota `POST /api/estudo/gerar` cria o `Estudo` com `coletivo/dominio/mapa/geracao`; a fila `estudo-gerar` (BullMQ, padrão de `lib/queue/rag.ts`; sem fila = inline em segundo plano) escreve os arquivos `origem: "ia"` de cada lição e avisa a sala pelo Pusher. Tudo atrás da flag de runtime `ESTUDO_GERADOR` (só vale com `ESTUDO_ARTEFATO`).

**Tech Stack:** Next.js App Router, Prisma/Mongo, BullMQ (worker na instrumentation), Pusher (`lib/collab/realtime.triggerSafe`), gateway LiteLLM (`lib/llm/envelope.gerarJsonRes`), vitest + @testing-library/react.

**Spec:** `docs/superpowers/specs/2026-12-09-estudo-generativo-coletivo-design.md` (seções 1, 2, 3, 5, 9, 10, 11; fatia 2). Fatia 1 (mapa): PR #945, base desta branch.

## Global Constraints

- Texto visível em PT-BR. Estilo da sala: `components/estudo/estilo.ts` (`C`, `LETRA`, `MONO`, `CSS`).
- Flag: `estudoGeradorOn(env) = env.ESTUDO_GERADOR === "1" && estudoArtefatoOn(env)`. Desligada → toda rota nova dá 404 e a sala usa o "Novo estudo" de hoje (`pedirTexto`).
- Domínios: `"codigo" | "hardware" | "saude" | "pesquisa" | "projeto" | "geral"`; rótulos "Código", "Hardware", "Saúde", "Pesquisa", "Projeto", "Geral".
- As 4 fases, nesta ordem e com estes títulos: "Fundamento", "Prova de conceito", "Produto", "Final". Cada fase com 2–5 lições.
- Modelo do esqueleto e das lições: grupo `env.ESTUDO_GERADOR_MODELO || "claude-opus"` (rota gateway) → `"zaeon-hf-pro"` (gateway) → Google (`gerarJsonRes` sem `model`). Falhou tudo → erro claro; NUNCA o `PADRAO` de `lib/estudo/propor.ts`.
- Limite: `ESTUDO_GERADOR_POR_DIA` (padrão 2; inválido → 2) estudos gerados por pessoa em 24 h; super-admin (`isSuperAdmin` de `lib/auth/roles.ts`) sem limite.
- Arquivos gerados: `origem: "ia"`, `chave = "ia:<noId>:<tipo>"` (tipo ∈ `texto | diagrama | quiz | codigo`), autor = o dono do estudo. Idempotente: a chave única do `EstudoArquivo` segura repetição.
- Fila: `ESTUDO_QUEUE=1` + `REDIS_URL` liga o BullMQ; o worker sobe com `ESTUDO_WORKER=1`. Sem fila → as lições são geradas inline, uma por vez, na ordem, em segundo plano.
- jobId sem ":" (o BullMQ recusa): `estgen_<estudoId>_<noId>`. Prioridade = posição da lição na trilha (1, 2, 3…); lição aberta → `changePriority({ priority: 0 })` (no BullMQ, sem prioridade sai antes de qualquer job com prioridade).
- Pusher: canal `canalDoEstudo(id)` (`lib/estudo/gente.ts`), evento `licao-pronta` com `{ noId }`; e `geracao` com o `Geracao` novo.
- Nada de dado de aluno em URL. Rotas exigem sessão e papel (porta `entrarNoEstudo`).
- Estudos antigos (sem `coletivo`) não mudam em nada.

## Review Focus

- O modelo devolve JSON fora do formato (fase faltando, 1 lição, 9 lições, títulos vazios) → o esqueleto é normalizado (fases fixas, 2–5 lições) ou recusado; nunca grava árvore inválida. Teste em Task 3.
- Duas abas clicam "Gerar" ao mesmo tempo / clique duplo → no máx. 1 estudo por clique (o botão trava) e o limite diário conta cada criação. Teste em Task 4 (limite) e Task 7 (botão travado).
- O worker cai no meio de uma lição (attempts esgotadas) → `geracao` não fica "gerando" pra sempre: a lição falha é contada e o estado vira `pronto` com `falhas > 0`, e a sala mostra "Não deu para gerar esta lição". Teste em Task 5.
- Lição já tem arquivo `ia` (job repetido) → não duplica nem regrava o contador `feitas` duas vezes. Teste em Task 5.
- Pessoa sem papel de dono/editor chama `priorizar` ou lê `geracao` de estudo alheio → 404 (estranho) / 403. Teste em Task 5.

---

### Task 1: Flag, dados e deploy

**Files:**
- Modify: `lib/estudo/flag.ts`, `lib/estudo/flag.test.ts`, `lib/estudo/rota.ts`, `app/api/estudo/flag/route.ts` (+ teste), `prisma/schema.prisma`, `lib/estudo/server.ts` (tipo `EstudoRow`), `lib/estudo/tipos.ts` (`Arquivo.origem` aceita `"ia"`), `.github/workflows/deploy.yml`.

**Interfaces:**
- Produces:
  - `estudoGeradorOn(env?): boolean`.
  - `entrarNoGerador(req, balde, limite?)` em `lib/estudo/rota.ts`: 404 antes de tudo com a flag desligada, senão `entrarNoEstudo`.
  - `/api/estudo/flag` devolve também `gerador: boolean`.
  - Prisma `Estudo` + `coletivo Boolean?`, `dominio String?`, `mapa Json?`, `geracao Json?`; model `EstudoGeracaoUso { id, userId @db.ObjectId, estudoId @db.ObjectId, createdAt; @@index([userId, createdAt]); @@map("estudo_geracao_usos") }`.
  - `EstudoRow` ganha `coletivo?: boolean | null; dominio?: string | null; mapa?: unknown; geracao?: unknown`.
- [ ] **Step 1:** Testes: `estudoGeradorOn({ESTUDO_GERADOR:"1", ESTUDO_ARTEFATO:"1"})` true; só um dos dois → false; rota da flag com as duas → `{ gerador: true }`.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar; `npx prisma format` e `npx prisma generate`; no `deploy.yml`, acrescentar `ESTUDO_GERADOR`, `ESTUDO_GERADOR_POR_DIA`, `ESTUDO_GERADOR_MODELO`, `ESTUDO_QUEUE`, `ESTUDO_WORKER` nos mesmos três lugares onde `ESTUDO_ARTEFATO` aparece (env do job, lista `envs:` e o laço `for k in …`), com o comentário "web E worker; precisa db push antes de ligar".
- [ ] **Step 4:** `npx vitest run lib/estudo/flag.test.ts app/api/estudo/flag` → PASS; `npx tsc --noEmit` sem erros.
- [ ] **Step 5:** Commit `feat(estudo): flag ESTUDO_GERADOR e campos do estudo gerado`.

### Task 2: Detector de domínio e adaptadores

**Files:**
- Create: `lib/estudo/gerador/tipos.ts`, `lib/estudo/gerador/dominio.ts`, `lib/estudo/gerador/adaptadores/{codigo,hardware,saude,pesquisa,projeto,geral}.ts`, `lib/estudo/gerador/adaptadores/index.ts`
- Test: `lib/estudo/gerador/dominio.test.ts`, `lib/estudo/gerador/adaptadores/index.test.ts`

**Interfaces:**
- Produces (`tipos.ts`):
  - `type Dominio = "codigo" | "hardware" | "saude" | "pesquisa" | "projeto" | "geral"`; `DOMINIOS: Dominio[]` nessa ordem.
  - `type TipoProva = "commit" | "link" | "foto_video" | "log" | "quiz" | "caso" | "fonte" | "post_forum" | "texto"`.
  - `type Adaptador = { dominio: Dominio; rotulo: string; promptEsqueleto: string; promptLicao: string; tiposDeProva: TipoProva[]; provaFinal: TipoProva; tiposDeParte: string[]; codigoRoda: boolean }` (`tiposDeParte`: código `["pasta","arquivo"]`, hardware `["subsistema","peca","teste"]`, saúde `["sistema","estrutura","caso"]`, pesquisa `["pergunta","hipotese","evidencia","metodo","resultado"]`, projeto `["objetivo","entrega"]`, geral `["objetivo","entrega"]`; `codigoRoda` só em código). Provas e prova final pela tabela da seção 1 da spec.
- Produces (`dominio.ts`):
  - `dominioPorPalavras(tema: string): Dominio` — PURA, também usada no cliente (chips do cartão). Palavras (sem acento, minúsculas, palavra inteira): código = api, app, site, react, next, python, javascript, typescript, backend, frontend, banco de dados, programa, software, código, solana, smart contract; hardware = arduino, esp32, raspberry, circuito, sensor, robô, drone, impressora 3d, solda, placa; saúde = anatomia, medicina, fisiologia, clínica, enfermagem, farmacologia, doença, crânio, coração, paciente; pesquisa = pesquisa, artigo, tcc, revisão sistemática, hipótese, experimento, estatística, dissertação; projeto = comunidade, evento, ong, campanha, horta, mutirão, coletivo. Empate/nada → `"geral"`.
  - `detectarDominio(tema: string, gen?: GenJson): Promise<Dominio>` — 1 chamada JSON curta (`gerarPapelJson("curto")`, `{ "dominio": "<um dos 6>" }`, timeout 8 s); resposta fora dos 6 ou erro → `dominioPorPalavras(tema)`.
  - `adaptadorDe(d: Dominio): Adaptador` (`adaptadores/index.ts`).
- [ ] **Step 1: Failing tests:** `dominioPorPalavras("API de pagamentos com Next.js")` = `"codigo"`; `"Estação meteorológica com ESP32"` = `"hardware"`; `"Anatomia do crânio"` = `"saude"`; `"Revisão sistemática sobre sono"` = `"pesquisa"`; `"Horta comunitária no bairro"` = `"projeto"`; `"Origami"` = `"geral"`. `detectarDominio` com gen → `{dominio:"saude"}` = `"saude"`; gen → `{dominio:"xyz"}` cai nas palavras; gen que lança cai nas palavras. Cada um dos 6 adaptadores tem `promptEsqueleto` e `promptLicao` não vazios, `provaFinal` dentro de `tiposDeProva`, e `codigoRoda` só no de código.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. Prompts em PT-BR, cada um dizendo o que vai em cada fase daquele domínio (ex. código: Fundamento = conceitos e ferramentas; Prova de conceito = protótipo mínimo rodando; Produto = o app de verdade com testes; Final = no ar com CI). **Step 4:** rodar → PASS.
- [ ] **Step 5:** Commit `feat(estudo): detector de domínio e adaptadores do gerador`.

### Task 3: O esqueleto gerado

**Files:**
- Create: `lib/estudo/gerador/modelo.ts`, `lib/estudo/gerador/esqueleto.ts`
- Test: `lib/estudo/gerador/modelo.test.ts`, `lib/estudo/gerador/esqueleto.test.ts`

**Interfaces:**
- Consumes: `Adaptador`, `Dominio`, `TipoProva` (Task 2); `GenJson` (`lib/map/gatekeeper`).
- Produces:
  - `modelo.ts`: `gerarForte<T>(system: string, user: string, a: { timeoutMs: number; userId: string; fase: string }, deps?: { gerar?: typeof gerarJsonRes; env?: Env }): Promise<T>` — tenta `[env.ESTUDO_GERADOR_MODELO || "claude-opus", "zaeon-hf-pro"]` com `rota: "gateway"`, depois Google (sem `model`); o primeiro que devolver JSON vence; todos falharam → lança `ErroGerador("modelo")`. `ctx: { agentKey: "aura", surface: "estudos", userId, phase: "estudo-gerar-" + fase }`.
  - `esqueleto.ts`:
    - `type LicaoGerada = { titulo: string; objetivo: string }`; `type ParteGerada = { nome: string; tipo: string; fase: 1|2|3; filhos: { nome: string; tipo: string }[] }` (fase 1 = Prova de conceito, 2 = Produto, 3 = Final); `type TarefaGerada = { titulo: string; descricao: string; criterio: string; tipoProva: TipoProva; peso: 1|2|3; parte?: string }`; `type Esqueleto = { titulo: string; fases: { titulo: string; licoes: LicaoGerada[] }[]; partes: ParteGerada[]; tarefas: TarefaGerada[] }`.
    - `normalizarEsqueleto(raw: unknown, ad: Adaptador, tema: string): Esqueleto | null` — PURA: força os 4 títulos de fase na ordem; corta lições em 5 e títulos em 120; fase com < 2 lições → `null`; partes: `tipo` fora de `ad.tiposDeParte` vira o 1º; no máx. 12 partes × 8 filhos; tarefas: no máx. 12, `tipoProva` fora de `ad.tiposDeProva` vira `ad.tiposDeProva[0]`, peso fora de 1–3 vira 1; acrescenta SEMPRE a tarefa "Entrega final" (`tipoProva = ad.provaFinal`, peso 3); `titulo` vazio → o tema.
    - `gerarEsqueleto(tema: string, dominio: Dominio, a: { userId: string; gen?: GenJson }): Promise<Esqueleto>` — 1 chamada `gerarForte` (ou `gen` no teste) com `ad.promptEsqueleto` + o esquema JSON; `normalizarEsqueleto` null → 1 nova tentativa; null de novo → `ErroGerador("formato")`.
- [ ] **Step 1: Failing tests:** `gerarForte` com `gerar` falso que lança no 1º modelo e responde no 2º → chamado com `model:"claude-opus"` e depois `"zaeon-hf-pro"`, devolve o valor; com `ESTUDO_GERADOR_MODELO:"claude-sonnet"` o 1º é `"claude-sonnet"`; os 3 lançam → `ErroGerador` com `motivo "modelo"`. `normalizarEsqueleto`: fases com títulos trocados saem "Fundamento", "Prova de conceito", "Produto", "Final"; fase com 9 lições fica com 5; fase com 1 lição → `null`; tarefa com `tipoProva:"xyz"` vira a 1ª do adaptador; sempre existe exatamente 1 tarefa "Entrega final" com peso 3; parte com nome de 300 caracteres sai com 120. `gerarEsqueleto` com gen que devolve lixo duas vezes → `ErroGerador("formato")`; lixo e depois válido → esqueleto.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** rodar → PASS.
- [ ] **Step 5:** Commit `feat(estudo): esqueleto do estudo gerado (4 fases, partes, tarefas)`.

### Task 4: Criar o estudo gerado + rota `POST /api/estudo/gerar`

**Files:**
- Create: `lib/estudo/gerador/criar.ts`, `app/api/estudo/gerar/route.ts`
- Test: `lib/estudo/gerador/criar.test.ts`, `app/api/estudo/gerar/route.test.ts`

**Interfaces:**
- Consumes: `Esqueleto`, `gerarEsqueleto`, `detectarDominio`, `estudoGeradorOn`, `entrarNoGerador`; `validarArvore`/`novoIdNo` (`lib/estudo/arvore`).
- Produces:
  - `type Geracao = { estado: "gerando" | "pronto" | "erro"; total: number; feitas: number; falhas: number; ordem: string[] /* ids das lições na trilha */; objetivos: Record<string, string> }`.
  - `type MapaGerado = { partes: ParteGerada[]; tarefas: TarefaGerada[] }` (o que vai em `Estudo.mapa`; a fatia 3 transforma tarefas em `EstudoTarefa`).
  - `limiteDiario(env?): number`; `podeGerar(db, userId, superAdmin: boolean, agora?: Date): Promise<boolean>` (conta `EstudoGeracaoUso` das últimas 24 h < limite).
  - `criarEstudoGerado(db, a: { userId: string; tema: string; dominio: Dominio; esqueleto: Esqueleto }): Promise<{ id: string; ordem: string[] }>` — árvore = 4 módulos (as fases) com as lições (ids novos), `coletivo: true`, `dominio`, `mapa: MapaGerado`, `geracao: { estado: "gerando", total, feitas: 0, falhas: 0, ordem, objetivos }`; grava 1 `EstudoGeracaoUso`.
  - Rota `POST /api/estudo/gerar` body `{ tema: string (3–200), dominio?: Dominio }` → `{ ok, id, dominio, titulo }`; `mesmaOrigem` falso → 403; limite → 429 `{ error: "Você já gerou 2 estudos hoje." }` (número do env); `ErroGerador` → 503 `{ error: "Não deu para gerar o estudo agora. Tente de novo." }`; depois de criar, chama `enfileirarGeracao(id, ordem)` (Task 5). Balde `estudo-gerar`, limite `"ai-heavy"`.
- [ ] **Step 1: Failing tests:** `criarEstudoGerado` com db falso: árvore com 4 módulos nos títulos fixos e lições com ids únicos; `geracao.total` = nº de lições; `ordem` na ordem da trilha; 1 uso gravado. `podeGerar`: 2 usos nas últimas 24 h e limite 2 → false; 2 usos há 25 h → true; superAdmin com 10 usos → true; `ESTUDO_GERADOR_POR_DIA:"abc"` → limite 2. Rota: flag desligada → 404; tema de 2 caracteres → 400; limite → 429 com a mensagem; gerador lança `ErroGerador` → 503 e nada criado; ok → 200 com `id` e `enfileirarGeracao` chamado com a `ordem`.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar (deps da rota por `vi.mock` dos módulos, no padrão dos testes de `app/api/estudo/route.test.ts`). **Step 4:** rodar → PASS.
- [ ] **Step 5:** Commit `feat(estudo): rota que gera o estudo do grupo (esqueleto síncrono + limite diário)`.

### Task 5: A fila `estudo-gerar` (conteúdo das lições)

**Files:**
- Create: `lib/estudo/gerador/licao.ts`, `lib/queue/estudoGerar.ts`, `app/api/estudo/[id]/gerar/priorizar/route.ts`
- Modify: `instrumentation.ts`, `instrumentation-node.ts` (worker com `ESTUDO_WORKER=1`, no molde do RAG)
- Test: `lib/estudo/gerador/licao.test.ts`, `lib/queue/estudoGerar.test.ts`, `app/api/estudo/[id]/gerar/priorizar/route.test.ts`

**Interfaces:**
- Consumes: `Geracao`, `MapaGerado` (Task 4); `adaptadorDe`, `gerarForte`; `criarArquivo` (`lib/estudo/server`); `triggerSafe` (`lib/collab/realtime`); `canalDoEstudo` (`lib/estudo/gente`).
- Produces:
  - `licao.ts`: `type ConteudoLicao = { texto: string; diagrama?: string; quiz: { pergunta: string; opcoes: string[]; certa: number }[]; codigo?: { lang: "tsx" | "python"; fonte: string } }`; `normalizarConteudo(raw: unknown): ConteudoLicao | null` (texto ≥ 200 caracteres; quiz exatamente 5, cada um com 2–5 opções e `certa` válida; diagrama só se começar por um tipo mermaid válido); `quizEmMarkdown(q): string` (perguntas numeradas, opções a) b) c), gabarito num `<details><summary>Gabarito</summary>`); `gerarLicao(deps: { db; gen?: GenJson; avisar?: (evento: string, dados: object) => Promise<void> }, estudoId: string, noId: string): Promise<"feita" | "ja_tinha">` — lê o estudo, monta o contexto (tema, domínio, a trilha inteira com os objetivos, o resumo de até 6 lições já prontas = 1ª linha do texto), chama o modelo com `ad.promptLicao`, grava `ia:<noId>:texto` ("Lição.md"), `ia:<noId>:diagrama` ("Diagrama.md", bloco ```mermaid), `ia:<noId>:quiz` ("Quiz.md"), e `ia:<noId>:codigo` ("Exemplo.tsx"/"exemplo.py", tipo "codigo") só se `ad.codigoRoda` e a fase for Prova de conceito ou Produto; se `ia:<noId>:texto` já existia → `"ja_tinha"` sem chamar o modelo; ao fim soma 1 em `geracao.feitas` (update condicional: só se o texto foi criado agora) e, com `feitas + falhas === total`, `estado: "pronto"`; avisa `licao-pronta {noId}` e `geracao {…}`.
  - `contarFalha(db, estudoId, noId): Promise<void>` — `falhas + 1` e fecha o estado como acima.
  - `estudoGerar.ts`: `ESTUDO_GERAR_QUEUE = "estudo-gerar"`; `filaEstudoLigada(env)`; `enfileirarGeracao(estudoId: string, ordem: string[]): Promise<"fila" | "inline">` (jobs com prioridade = índice + 1, `attempts: 3`, backoff exponencial 20 s; inline = loop sequencial em segundo plano que chama `gerarLicao` e, no erro, `contarFalha`); `enfileirarNaFilaEstudo(q, estudoId, noId, prioridade)` no padrão de `enfileirarNaFila` do RAG; `priorizarLicao(q, estudoId, noId): Promise<boolean>` (`changePriority({ priority: 0 })` se esperando/priorizado); `iniciarWorkerEstudo(env)` (concurrency 2; `failed` com tentativas esgotadas → `contarFalha`).
  - Rota `POST /api/estudo/[id]/gerar/priorizar` body `{ noId }` → 204; sem papel → 404; flag desligada → 404; `noId` fora de `geracao.ordem` → 400.
- [ ] **Step 1: Failing tests:** `normalizarConteudo`: quiz com 4 perguntas → null; texto curto → null; `certa` 7 com 3 opções → null; diagrama "olá" é descartado mas o resto passa. `gerarLicao` com db/gen falsos: grava 3 arquivos (texto, diagrama, quiz) com as chaves `ia:<noId>:…`, `origem: "ia"`; no domínio código numa lição de "Produto" grava também o `codigo`; chamado de novo → `"ja_tinha"`, gen não é chamado e `feitas` não muda; última lição → `estado: "pronto"`; `avisar` recebe `licao-pronta` com o `noId`. `contarFalha` na última → `pronto` com `falhas: 1`. Fila: `enfileirarNaFilaEstudo` usa jobId `estgen_<e>_<n>` sem ":"; job existente esperando não é re-adicionado; `priorizarLicao` chama `changePriority({priority:0})` num job `prioritized`. Rota: sem papel → 404; `noId` estranho → 400; ok → 204.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** rodar → PASS.
- [ ] **Step 5:** Commit `feat(estudo): fila estudo-gerar escreve o conteúdo das lições`.

### Task 6: O estudo gerado na sala (mapa com partes, lições "gerando")

**Files:**
- Modify: `lib/estudo/mapa/mapa.ts` (+ teste), `app/api/estudo/[id]/route.ts` e `app/api/estudo/[id]/mapa/route.ts` (+ testes), `components/estudo/mapa/MapaDoEstudo.tsx` (+ teste), `components/estudo/SalaEstudos.tsx`, `components/estudo/SalaEstudo.tsx` (+ teste)

**Interfaces:**
- Consumes: `MapaGerado`, `Geracao` (Task 4); `mapaDaArvore` (fatia 1).
- Produces:
  - `mapaComPartes(base: MapaEstudo, arvore: NoEstudo[], gerado: MapaGerado): MapaEstudo` — PURA: pendura cada `ParteGerada` (e seus filhos) sob o nó da fase dela (fase 1/2/3 = 2º/3º/4º módulo da árvore), ids `parte-<i>` e `parte-<i>-<j>`, `estado: "falta"`, `tipo` = o da parte; recalcula o estado das fases com `estadoAgregado`.
  - `GET /api/estudo/[id]` (a sala) e `GET /api/estudo/[id]/mapa` (a rota leve do mapa, da revisão do #945) devolvem também `coletivo`, `dominio`, `geracao`, `mapa` quando existirem (estudo antigo: campos ausentes).
  - `MapaDoEstudoAberto` usa `mapaComPartes` quando a resposta tem `mapa`.
  - Estudo com `coletivo: true` abre na vista "Mapa vivo" (`SalaEstudos`); os outros continuam em "Arquivos".
  - Na `SalaEstudo`, com `geracao.estado === "gerando"`: lição sem arquivos mostra "Gerando esta lição…" (e chama `POST …/gerar/priorizar` uma vez ao abrir); lição contada como falha mostra "Não deu para gerar esta lição."; nas engrenagens a lição ainda sem conteúdo aparece apagada e girando (classe `z-gerando`, parada sob `.z-pausado` e sem `prefers-reduced-motion: no-preference`) Assina `licao-pronta`/`geracao` no canal de presença que a sala já abre e relê o estudo ao receber.
- [ ] **Step 1: Failing tests:** `mapaComPartes`: parte de fase 2 fica com `pai` = id do 3º módulo; ids únicos mesmo com nomes repetidos; fase com uma lição "agora" e partes "falta" continua "agora". As duas rotas `GET`, com estudo coletivo, devolvem `geracao` e `mapa`; estudo antigo não tem as chaves. `MapaDoEstudoAberto` com resposta que tem `mapa` desenha um `[data-no="parte-0"]`. `SalaEstudo` com `geracao.estado:"gerando"` e lição vazia mostra "Gerando esta lição…" e chama o fetch de `priorizar` 1 vez.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** `npx vitest run components/estudo lib/estudo app/api/estudo` → PASS (todos, inclusive os antigos).
- [ ] **Step 5:** Commit `feat(estudo): estudo gerado abre no mapa com as partes e lições em geração`.

### Task 7: Sugestões e Cartão de missão

**Files:**
- Create: `lib/estudo/gerador/sugestoes.ts`, `app/api/estudo/sugestoes/route.ts`, `components/estudo/CartaoMissao.tsx`, `app/zz-cartao/page.tsx` (prévia sem login, com fetch falso)
- Modify: `components/estudo/SalaEstudos.tsx` (com `gerador` ligado, "Novo estudo" abre o cartão em vez do `pedirTexto`)
- Test: `lib/estudo/gerador/sugestoes.test.ts`, `app/api/estudo/sugestoes/route.test.ts`, `components/estudo/CartaoMissao.test.tsx`

**Interfaces:**
- Consumes: `dominioPorPalavras`, `DOMINIOS`, `adaptadorDe` (Task 2); `POST /api/estudo/gerar` (Task 4); `Compartilhar` (`components/estudo/Compartilhar.tsx`, props `estudoId`).
- Produces:
  - `type Sugestao = { tema: string; porque: string }`; `SUGESTOES_DA_CASA: Sugestao[]` (5 fixas, uma por domínio menos geral, cada uma com `porque: "Popular na Zaeon"`); `sugerir(sinais: { estudos: string[] }, gen?: GenJson): Promise<Sugestao[]>` — sem sinais → as da casa; com sinais → 1 chamada `gerarPapelJson("curto")` `{ "sugestoes": [{ "tema", "porque" }] }`, mantém 3–5 com tema 3–80 e porquê ≤ 120 (o porquê cita o sinal: "você estudou Solana"); erro ou < 3 → as da casa.
  - Cache por pessoa por 24 h em memória do processo (`Map<userId, { em: number; lista }>`, teto 500 entradas).
  - `GET /api/estudo/sugestoes` → `{ sugestoes }`; sinais = títulos dos últimos 10 estudos da pessoa (`listarEstudos`). (O `User` não tem área; SkillTree e pedidos ficam pra depois.)
  - `CartaoMissao(p: { onCriado: (id: string) => void; onFechar: () => void }): JSX.Element` — fase "tema": campo grande (`aria-label="Tema do estudo"`), chips dos 6 domínios (`role="radio"`, marcado pelo `dominioPorPalavras` 400 ms depois de parar de digitar até a pessoa escolher à mão), as 4 fases com engrenagens apagadas, botão "Gerar estudo ▸" (desabilitado com tema < 3 ou enquanto gera), sugestões em lista embaixo (clicar põe o tema no campo); "gerando": as 4 fases acendem uma a uma e o texto "Traçando o estudo…"; "pronto": título do estudo, `Compartilhar` pra convidar o grupo e "Abrir estudo ▸" (`onCriado(id)`); erro 429/503 → a mensagem do servidor + "Tentar de novo".
- [ ] **Step 1: Failing tests:** `sugerir` sem sinais = as 5 da casa; gen com 2 sugestões → as da casa; gen com 4 válidas → 4. Rota: 2ª chamada da mesma pessoa no mesmo dia não chama o gen de novo. Cartão: digitar "Estação com ESP32" marca o chip "Hardware"; clicar em "Saúde" depois de digitar mais não volta pra detecção; "Gerar estudo ▸" com 2 letras desabilitado; clique manda `POST /api/estudo/gerar` com `{tema, dominio}` UMA vez mesmo com clique duplo; resposta 429 mostra a mensagem do servidor; resposta ok mostra "Abrir estudo ▸" e clicar chama `onCriado(id)`.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar + ligar em `SalaEstudos` (flag lida de `/api/estudo/flag`.`gerador`). **Step 4:** `npx vitest run components/estudo lib/estudo app/api/estudo` → PASS.
- [ ] **Step 5:** `npx tsc --noEmit` sem erros; `npx eslint` nos arquivos tocados.
- [ ] **Step 6:** Navegador: `/zz-cartao` (digitar, chips, sugestões, gerar com fetch falso, pronto) e `/zz-mapa` continua igual; screenshot pro dono.
- [ ] **Step 7:** Commit `feat(estudo): Cartão de missão e sugestões pelo perfil`.
