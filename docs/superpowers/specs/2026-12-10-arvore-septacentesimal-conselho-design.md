# Árvore Septacentesimal + Conselho de Especialistas — desenho

Data: 2026-12-10 · Pedido do dono (Martinez) · Status: **rascunho de desenho, falta o dono aprovar**

> **Prompt executor (para o Fable):** `docs/EXECUTOR_PROMPT_CONSELHO_SALA.md`. Ele detalha este desenho em 9 PRs (C1–C9), com a matriz de testes completa, e acrescenta o **Acompanhante**: padrinho por pessoa, ciclo de 15 min, escada in-app → WhatsApp → dono → pausa, e o fio de resposta. Onde este rascunho e o prompt divergirem, vale o prompt.
Substitui a ideia da "Dupla de Entrega" (`docs/ANALISE_DUPLA_DE_ENTREGA_E_GRAFO_DE_CONVERSA.md`). A dupla deixa de ser fixa e vira um **conselho com quantos especialistas forem necessários**.

## Intenção

O harness da Sala de Estudos existe para **fazer um estudo virar realidade**. Quando um estudo é criado **na Sala** (no chat normal, não), um harness principal faz três coisas:

1. **Interpreta o estudo** de forma concisa, ao mesmo tempo acadêmica e prática, por meio de um brainstorming prático de inovação.
2. **Convoca um conselho de especialistas** (agentes) do tamanho que o estudo pedir.
3. **Faz o conselho conversar de verdade**: debater, votar e decidir os próximos passos. Os passos seguem uma **árvore de possibilidades** de 7 níveis, pendurada numa das **100 referências** fixas.

Tudo isso acontece em segundo plano enquanto o estudante faz as coisas dele. Os debates entram na memória e ficam visíveis no board. Os agentes **adotam o humano e o levam pela mão**: o produto é entregue **com** a pessoa, e o agente nunca faz a tarefa dela.

## O que já existe e o que falta (achados no código, 10/12)

| Peça | Estado | Onde |
|---|---|---|
| Estudo criado na Sala (grupo, gerado pela IA) | **existe** | `POST /api/estudo/gerar` → `detectarDominio` → `gerarEsqueleto` → `criarEstudoGerado` → fila `estudo-gerar` |
| Estudo criado na Sala (individual) | **existe** | `POST /api/estudo` (`criarEstudo`; o "virar estudo" vem da conversa) |
| Interpretação acadêmica + prática do estudo | **não existe** | hoje o tema vai direto para o esqueleto, numa chamada só; o domínio é 1 de 6 rótulos |
| Brainstorming de inovação | **não existe** | — |
| Conselho / comitê de agentes | **só no papel** | `docs/EXECUTOR_PROMPT_FATIA4_ENTRE_ELES.md` §3.A transcreve o `run_meeting` do virtual-lab (MIT), mas **`lib/reuniao` nunca foi construído** |
| Juiz pós-entrega | existe | Fiscal (`lib/estudo/fiscal/julgar.ts`), Examiner, revisão por lição (#912) |
| Personas e especialistas | existe | `lib/ai/personas.ts` (12) + `lib/agent/mentors.ts` (19 mentores por curso) → `lib/agents/roster.ts`; avatares em `public/avatars/index.json` |
| Memória de agente | existe | `lib/agent/memory.ts` (`WingKind` já tem `"agente"` e `"projeto"`), L3 ligada em prod |
| Tempo real na sala | existe | canal Pusher `presence-estudo-<id>` (`lib/estudo/gente.ts`) |
| Fila e worker | existe | BullMQ no `zaeon_worker`, no molde de `lib/queue/estudoGerar.ts` |

**Conclusão:** o harness que o dono descreve **não existe** como função. As peças de baixo (fila, memória, personas, Pusher, juiz) estão prontas. Faltam três coisas: o **motor de debate**, a **árvore** e a **interpretação**.

## Referências externas lidas

- **[andrewvaughan/agent-council](https://github.com/andrewvaughan/agent-council)** (MIT). 13 personas em 6 conselhos (Product, Feature, Architecture, Review, Deployment, GTM). Cada membro vota **Approve / Concern / Block** com justificativa, há um *decision record* por decisão, um "tier" de modelo por complexidade (barato na rotina, forte na decisão crítica) e o lema "a IA propõe, você decide". **Adotamos:** o voto em três valores, o decision record, os conselhos por fase e o tier de modelo.
- **zou-group/virtual-lab `run_meeting`** (MIT), já transcrito na Fatia 4. PI + membros em ordem fixa, rodadas finitas, "pass" permitido, o PI sintetiza, um crítico separado e a ata em 5 seções. **Adotamos como o motor da conversa**, porque é o que evita loop e custo.
- **karpathy/llm-council**: respostas independentes → revisão cruzada **anônima** com ranking → o presidente sintetiza. **Adotamos só no brainstorming**: as ideias são julgadas sem saber quem propôs.

## O desenho

### 1. A Árvore Septacentesimal (7 × 100)

```
            100 REFERÊNCIAS (fixas, curadas)  ← "ordem limitada de referências"
                 │  o estudo é ligado a 1–3 delas na interpretação
                 ▼
   nível 1  Interpretar ─┐
   nível 2  Fundamentar  │  em cada nível: o conselho GERA 2–4 opções de desenvolvimento,
   nível 3  Idear        │  DEBATE, VOTA e escolhe uma; as outras ficam como galhos
   nível 4  Decidir      │  não seguidos (visíveis, retomáveis)
   nível 5  Construir    │
   nível 6  Provar       │
   nível 7  Lançar e evoluir ─┘ → o nível 7 abre um NOVO ciclo (volta ao 4 com o que o mundo respondeu)
```

- **Referência** = um arquétipo de desenvolvimento, não um assunto. Exemplos: "produto web", "API pública", "app mobile", "pesquisa experimental", "revisão sistemática", "protótipo eletrônico", "negócio social", "material educativo", "política pública local", "dataset aberto", "bot de atendimento", "evento comunitário". Cada referência declara:
  - `especialistas`: os lugares do conselho, por exemplo `{papel, obrigatorio, tier}`;
  - `pautas[7]`: o molde da pauta de cada nível;
  - `provaDeMundo`: o que conta como "virou realidade";
  - `familia`: o domínio de hoje (`codigo | hardware | saude | pesquisa | projeto | geral`), para continuar casando com os adaptadores.
- **A árvore é expandida sob demanda.** Só existe o caminho escolhido, mais as opções irmãs que foram debatidas. Nada é pré-gerado. No Warmer é o contrário: lá a grade é pré-gerada e reusada por milhares de chips. O formato é o mesmo, a estratégia é oposta.
- **100 é o teto, não o começo.** O v1 nasce com **12 referências curadas à mão**. As outras são geradas offline, revisadas e entram por PR, porque cada referência é código e tem teste.

### 2. O harness principal: o Orquestrador do Conselho

É a função nova que a Sala chama. Ela não fala no debate: **monta a pauta e conduz**.

```
criarConselho(estudoId)                         ← chamado por POST /api/estudo/gerar e POST /api/estudo (só na Sala)
  ├─ 1. interpretarEstudo → FichaDoEstudo       (1 chamada forte + busca acadêmica)
  ├─ 2. escolherReferencias → 1–3 refIds        (da Ficha; o humano pode trocar)
  ├─ 3. montarConselho → PI + 3–7 especialistas + Crítico
  └─ 4. abrirNivel(1..3) na fila estudo-conselho
avancarArvore(estudoId)                         ← chamado pelos eventos do estudo (tarefa provada, fase concluída, concluidoEm)
  └─ abre o próximo nível: o conselho fica SEMPRE um nível à frente do grupo
```

**Ficha do Estudo** (a interpretação concisa, em 1 tela):

| Lado acadêmico | Lado prático |
|---|---|
| área e subárea | problema real que isso resolve |
| 3–5 conceitos-chave | para quem (público) |
| pergunta central | o que pode virar (produto, serviço, artigo, kit…) |
| estado da arte: 3–5 fontes **conferidas** (`lib/scholar`) | a inovação: o que ninguém está fazendo assim |
| a lacuna | o menor passo real nesta semana |

**O brainstorming de inovação** (nível 3, "Idear") é concreto: (a) **divergir**: cada especialista propõe 1–2 ideias, sem ver as dos outros; (b) **revisão cega**: cada um ranqueia as ideias dos outros sem saber o autor (llm-council); (c) **convergir**: o PI junta o top 3 e o conselho debate e vota (agent-council). O que sai daqui são as **opções** do nível 4.

### 3. O conselho: quantos especialistas forem necessários

- **Catálogo de especialistas** (`lib/conselho/especialistas.ts`):
  - os 13 papéis do agent-council traduzidos (Engenheiro Principal, Segurança, QA, Front, Back, Plataforma, DevX, Estrategista de Produto, Entrega Enxuta, Design, Operações/Custos, Conteúdo, Performance);
  - papéis acadêmicos (Metodólogo, Estatístico, Revisor de Literatura, Editor ABNT, Ética em Pesquisa);
  - os **19 mentores por curso que já existem** como especialistas de domínio (medicina, direito…).
- **A referência diz os lugares; a Ficha preenche.** Exemplo: "produto web" pede Produto, Design, Front, Back e QA (obrigatórios), mais Segurança se a Ficha fala de dados pessoais.
- **Tamanho:** de 3 a 7 membros, mais o PI e o Crítico. Acima de 7 o debate fica caro e raso (o virtual-lab usa de 3 a 5).
- **PI** = a Zaeon (é o padrão já assumido na Fatia 4). O **Crítico** é o `SCIENTIFIC_CRITIC` portado.
- **Cada especialista tem comportamento próprio**: a persona, as perguntas-chave e os critérios de voto, como no formato do agent-council. O dono quer configurar isso depois, então o desenho só reserva o lugar: `systemPrompt`, `perguntasChave[]`, `criterios[]` e `tier`.

### 4. A conversa de verdade (o motor)

O motor é o **porte do `run_meeting`** (`lib/reuniao/run.ts`, como especificado na Fatia 4 §3.A), com 3 acréscimos:

1. **Voto no fim de cada nível**: cada membro vota `aprova | ressalva | bloqueia` com uma justificativa de 1 a 3 frases. Um único `bloqueia` com motivo concreto obriga mais uma rodada; se continuar bloqueado, a decisão sobe para o humano.
2. **Decision record** por nível: pauta, opções, votos, escolha, motivo e **o próximo passo do humano**.
3. **Leis de autopoliciamento**, para os agentes se policiarem:
   - opinião de outro agente **não é evidência** (lei 4 do handoff);
   - fato sem fonte conferida é marcado como hipótese;
   - **nenhum agente faz a tarefa do humano**: o conselho produz plano, revisão, exemplo e crítica, e quem constrói é a pessoa (até o nível 6; no nível 7 os agentes podem publicar, sempre com aprovação);
   - todo nível termina com **1 ação concreta para a pessoa** ("pegar na mão");
   - os tetos da Fatia 4 valem: rodadas ≤ 3, loop guard, estagnação em 2 rodadas encerra, teto de chamadas por nível.

**Quando os debates acontecem** (segundo plano, "um passo à frente"):

| Evento do estudo | O conselho abre |
|---|---|
| estudo criado na Sala | níveis 1–3 (interpretar, fundamentar, idear) |
| grupo entra na fase "Prova de conceito" | nível 4 (decidir o escopo do que construir) |
| primeira tarefa provada na fase "Produto" | nível 5 (revisão do que está sendo construído e próximo passo) |
| todas as tarefas menos a final provadas | nível 6 (provar: o que falta para estar pronto) |
| `concluidoEm` | nível 7 (lançar e evoluir) → um novo ciclo abre o nível 4 de novo |

### 5. Memória: os debates mudam o que os agentes lembram

Cada nível decidido escreve em 3 lugares (`lib/agent/memory.ts`, `kind: "nota"`, texto verbatim):

| Gaveta | Wing | O que guarda | Quem lê |
|---|---|---|---|
| Livro do Estudo | `{kind:"projeto", label:"estudo:<id>"}` | a ata e o decision record de cada nível | o conselho inteiro, nos níveis seguintes; o chat da lição |
| Caderno do especialista | `{kind:"agente", label:"<agentKey>/estudo:<id>"}` | o que **aquele** agente defendeu e por quê | o próprio agente, para não se contradizer e para evoluir a posição |
| Padrões da referência | `{kind:"agente", label:"ref:<refId>"}` | o aprendizado **sem dado pessoal**, promovido só quando o estudo conclui | conselhos futuros da mesma referência |

**Problema real a resolver:** o `Drawer` exige `userId` (isolamento por pessoa), mas o estudo é compartilhado. Proposta: gravar com o `userId` do **dono do estudo** e liberar a leitura para quem é membro (`EstudoMembro`), verificado no servidor. Os Padrões da referência precisam de um tenant de sistema. **É decisão do dono**, junto com a retenção: a L3 ainda não tem botão de "esquecer".

### 6. Visível no board (importante, mas não é o centro)

- Eventos no canal que já existe, `presence-estudo-<id>`: `conselho:estado` (pensando, falando, votou, ocioso), `conselho:fala` e `conselho:decisao`.
- **Painel "Conselho"** na barra da sala (o padrão de painéis do #943): os avatares dos especialistas (roster e `public/avatars`), que **piscam quando estão falando**; a fala aparecendo; o placar de votos; e a ata aberta como arquivo do estudo.
- **Mapa vivo**: a árvore aparece como galho novo, com o caminho escolhido aceso e as opções descartadas apagadas e clicáveis.
- Depois: os personagens anime (os VRM dos avatares vivos) sentados à mesa. Isso fica fora do v1.

### 7. Dados (Prisma, precisa db push)

- `ConselhoEstudo { estudoId @unique, ficha Json, refIds String[], membros Json /* [{agentKey,papel,tier}] */, nivelAtual Int, ciclo Int, estado, createdAt, updatedAt }`
- `ConselhoNo { id, estudoId, ciclo, nivel 1..7, paiId?, pauta, opcoes Json, escolhida String?, votos Json, record Json, estado (aberto|debatendo|decidido|humano|falhou), custoChamadas Int, createdAt; @@unique([estudoId, ciclo, nivel]) }`
- `ConselhoFala { id, noId, estudoId, quem, papel (pi|membro|critico), rodada, texto, createdAt; @@index([noId, createdAt]) }`
- Fila `estudo-conselho` no `zaeon_worker` (as flags que já existem: `ESTUDO_QUEUE` / `ESTUDO_WORKER`), um job por nível, idempotente por `(estudoId, ciclo, nivel)`.
- Flag de runtime nova: `ESTUDO_CONSELHO=1`, desligada por padrão. Só vale com `ESTUDO_ARTEFATO`.

### 8. Ponto de entrada (a mudança no harness)

- `POST /api/estudo/gerar`: depois de `criarEstudoGerado`, chama `iniciarConselho(id)` (enfileira; nunca atrasa a resposta).
- `POST /api/estudo` (criação manual e "virar estudo" na Sala): idem.
- **Não** entra no `runChatTurn` nem no gancho pós-turno do chat (estudo-artefato). Chat normal fica de fora, como pedido.
- Eventos que avançam a árvore: os pontos onde já se grava `EstudoTarefa.estado = "provada"` e `Estudo.concluidoEm` (fatia 3a) chamam `avancarArvore(estudoId)`.

### 9. Custo (estimado, não medido)

Um nível com PI + 5 membros, 2 rodadas e Crítico dá cerca de `(2+1)·(5+1) − 5 + 2 ≈ 15` chamadas, mais 1 ledger por rodada. Os níveis 1–3 na criação dão de 40 a 50 chamadas por estudo. Tier barato (HF primário / Contabo) para os membros, forte só para o PI e o decision record (é o tier do agent-council). O teto por estudo e por dia segue o padrão de `ESTUDO_GERADOR_POR_DIA`.

### 10. Fatias (um PR por fatia, flag desligada)

| Fatia | Entrega | Prova |
|---|---|---|
| **C1** | `lib/reuniao` (porte do `run_meeting` + Crítico + voto + decision record), puro, com `falar` injetável | testes da Fatia 4 §PASSO 4 (ordem de fala exata, pass, estagnação, crítico) + voto/bloqueio |
| **C2** | Ficha do Estudo (`interpretarEstudo`) + 12 referências + catálogo de especialistas + `montarConselho` | testes puros + prévia `/zz-conselho` com o modelo fake |
| **C3** | Ponto de entrada nas 2 rotas da Sala + fila `estudo-conselho` + níveis 1–3 + `ConselhoNo`/`ConselhoFala` + memória (3 gavetas) | teste de rota (chat não chama) + job idempotente + memória escrita |
| **C4** | Painel "Conselho" + eventos Pusher + galho no mapa vivo | prévia sem login |
| **C5** | Níveis 4–7 ligados aos eventos do estudo + ciclo + Padrões da referência | testes dos gatilhos |
| **C6** | Comportamento por especialista (o dono configura) + 100 referências | — |

### 11. Decisões do dono

1. **Tenant da memória compartilhada**: gravar no dono do estudo e liberar a leitura para os membros (proposta), ou criar um `WingKind: "estudo"` com tenant próprio?
2. **Retenção**: os debates ficam para sempre? Precisa de botão de esquecer antes de ligar em prod?
3. **A interpretação muda o esqueleto?** v1 proposto: o conselho roda **depois** do esqueleto, sem atrasar os 30 s de hoje. Depois, a Ficha pode alimentar a geração do esqueleto.
4. **O humano pode vetar** uma decisão do conselho? (proposta: sim; o veto vira uma rodada nova com o motivo dele)
5. **As 12 referências do v1**: a lista do §1 serve, ou o dono quer outra?
