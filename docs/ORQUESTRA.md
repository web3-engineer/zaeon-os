# Orquestra: a Zaeon decide quem trabalha (nov/2026)

> Código: `lib/orquestra/` · Entrada no turno: `lib/agent/runChatTurn.ts` (onde antes era só `runTrajectoryTraced`)
> Python: `research-engine/` vira o hospedeiro de motores Python (contrato `/motor/v1`)
> Flag: `ORQUESTRA=off|sombra|on` (padrão `off` = byte a byte o caminho de antes)
>
> **Dez/2026:** os laboratórios de fora saíram (DeepSeek, Moonshot/Kimi, Alibaba/Tongyi/Qwen, Hugging Face, OpenRouter,
> DashScope). Os motores continuam os mesmos em desenho (agente profundo e enxame); quem pensa é o **Claude**, pelo
> gateway da casa. Os ids dos agentes na Loja (`orq-deepseek`, `orq-kimi`…) ficaram, porque estão gravados em quem já
> plugou um; o nome e o texto de cada um dizem o que ele é hoje.

## A decisão

A Zaeon deixa de ser **um agente** e passa a ser a **orquestradora**. Antes, todo pedido ia para o
mesmo harness, do "oi" ao TCC de quem paga MAX. Agora o pedido é entendido (o mesmo `classify`
do harness, chamado uma vez), o roteador decide **quem trabalha** (plano × formato da tarefa), e
a saída de qualquer motor passa pelo **mesmo portão de qualidade** e volta **no mesmo formato**
(`StructuredAnswer`). O resto do turno não sabe de onde veio a resposta: TCC, cartolina, memória e cliente.

**O que é da Zaeon, seja quem for o motor:** o contexto do aluno, as ferramentas (as 8 bases acadêmicas
do Scholar, web, memória), o registro de evidência com chave `[E#]`, o verificador, o prazo de relógio
e o ledger por tarefa. **O que é do motor:** a arquitetura do agente (loop, decomposição, raciocínio).

Isso muda uma regra antiga do `docs/PROSPECCAO_AGENTES_AUTONOMOS.md` ("toda em TypeScript, sem
microserviço Python"). A regra servia para **um** agente nosso. Arquiteturas de pesquisa abertas são, na
maioria, Python (STORM, PaperQA2, gpt-researcher). Por isso o `research-engine` pode hospedá-las, falando
o contrato `/motor/v1`.

## Os motores

| id | na Loja | origem | formato | arquitetura |
|---|---|---|---|---|
| `aura` | (a Aura) | zaeon | único | o harness de hoje (classify → plano → coleta → rascunho → crítica) |
| `claude-profundo` | Pesquisador profundo (`orq-deepseek`) | anthropic | profundo | Claude Opus em laço ReAct com function-calling nativo, até 30 passos |
| `claude-folego` | Pesquisador de fôlego (`orq-tongyi`) | anthropic | profundo | Claude Sonnet no mesmo laço, até 40 passos |
| `claude-agil` | Pesquisador ágil (`orq-qwen`) | anthropic | profundo | Claude Haiku no mesmo laço, até 24 passos |
| `claude-enxame` | Equipe de pesquisa (`orq-kimi`) | anthropic | enxame | Sonnet como orquestrador criando subagentes Haiku em paralelo |
| `enxame-misto` | Equipe mista (`orq-enxame`) | zaeon | enxame | Opus como orquestrador + subagentes Sonnet e Haiku em rodízio |
| `http:<id>` | — | (env) | (env) | serviço Python que fala `/motor/v1` (research-engine) |

**O runtime de enxame é nosso.** A Zaeon fornece:
- a ferramenta `delegar`;
- subagentes em paralelo, com **contexto isolado**;
- relatórios compactos de volta para o orquestrador;
- um registro de evidência único, compartilhado por todos.

O modelo usa isso porque o prompt manda. A arena diz qual combinação faz melhor.

**Regras do Claude no laço** (`lib/orquestra/provedores.ts`, `lib/orquestra/react.ts`):
- o histórico é **só de acréscimo**. O Claude devolve blocos de pensamento assinados, e a API confere que nada antes de
  cada bloco mudou (system, ferramentas, mensagens). A mensagem do assistente volta com os blocos intactos;
- a **conclusão forçada** manda as mesmas ferramentas com `tool_choice: "none"`, em vez de tirá-las;
- a **compactação** edita observações antigas, então tira **todos** os blocos de pensamento (deixar todos de fora é
  permitido; tirar um do meio, não);
- se o gateway recusar os blocos devolvidos (400), a chamada é refeita sem eles e o agente para de mandá-los;
- `max_tokens` sempre, com folga para o pensamento (`ORQ_FOLGA_PENSAMENTO`); sem `temperature`; JSON pedido no system;
  esforço em `ORQ_ESFORCO` (padrão `medium`).

## Quem trabalha em cada pedido

| plano | conversa · dúvida · livro · artefato | explicar conceito | revisar | trabalho · levantamento de fontes |
|---|---|---|---|---|
| free / plus | Aura | Aura | Aura | Aura |
| pro | Aura | Aura | profundo | enxame com até 4 subagentes |
| max | Aura | profundo (se não for quick) | profundo | enxame com até 12 subagentes + verificador global |

- Enxame ganha em tarefa **ampla**, não em pergunta curta. Disparar 300 agentes para "o que é mitose?" é dinheiro queimado e aluno esperando.
- Sem motor de enxame disponível, a tarefa ampla ganha um agente profundo. Sem o gateway configurado, fica com a Aura.
- **Motor longo só roda no worker** (`CHAT_BG=1`). O caminho inline vive sob `maxDuration = 60`, e lá é sempre a Aura.
- **Trabalho da Sala de Pesquisa sem chat único** é gerado no cliente (sentinela research), então também fica com a Aura.
- **Teto por processo:** `ORQ_MAX_SIMULTANEAS`, padrão 2. Um enxame segura um slot do `CHAT_WORKER_CONCURRENCY` (padrão 4) por minutos. Com a orquestra lotada, a Aura responde na hora.
- **Motor que falha** faz a Aura assumir, com aviso no progresso. Se o próprio aluno cancelou, a Aura não é chamada.

## O que este desenho conserta

| Defeito de antes | Aqui |
|---|---|
| `withTimeout` era `Promise.race`: a chamada perdedora seguia rodando e cobrando | `lib/orquestra/prazo.ts`: um AbortSignal desce pela árvore inteira (tarefa → subagente → fetch → espera de retry) |
| Orçamento estimado (`charge()`), sem prazo de relógio | Prazo de relógio por formato, com teto de 12 min (o reaper corta em 15) |
| 429 do Vertex ia direto para outra família de modelo | Retry no **mesmo** modelo, com `Retry-After` e jitter; a rota seguinte é o mesmo modelo por outro provedor |
| `systemContext.slice(0, 4000)` cortava o texto colado pelo aluno | Contexto com orçamento (início e fim preservados) e compactação das observações antigas estilo Tongyi |
| Ledger sem id de turno | Toda chamada grava o `taskId` da tarefa, então dá para somar o custo de um enxame inteiro |
| JSON no prompt, até 6 voltas × 3 ferramentas | Function-calling nativo e dezenas de passos; o freio é prazo e teto de ferramentas |
| Crítico heurístico, sem modelo | Portão de citação determinístico (sempre) + verificador global por modelo (MAX), com uma revisão |

## Os datasets da casa chegam aos motores

As bases do RAG só chegavam à Aura, injetadas no prompt. São elas:
- as áreas: SciELO pt, Wikipédia pt, medicina/enfermagem/farmácia e ENEM;
- a base da turma;
- a base pessoal do aluno.

Agora todo motor de fora recebe a ferramenta **`base_conhecimento`** (`lib/orquestra/datasets.ts`). Ela faz a
**mesma** busca do turno (permissão, corte de similaridade, disjuntor), com as áreas da agente e do mentor,
e cada trecho vira evidência `[E#]`. Sem `RAG_PG_URL`, a ferramenta não existe: o motor não é avisado de
uma base que não está lá. Na arena, sem aluno, só as bases públicas por área respondem.

## Console interno: Zaeon Hermes (app macOS)

Cada tarefa assumida por um motor fica gravada em `OrquestraTarefa` (`lib/orquestra/trilha.ts`):
- a decisão;
- os eventos no tempo;
- as evidências;
- o texto com `[E#]`;
- as métricas.

O custo de cada chamada fica no TokenLedger, ligado por `taskId`. O app **Zaeon Hermes**
(`apps/zaeon-hermes-mac`) lê tudo pelas rotas `/api/admin/orquestra/*`. Ele tem:
- um quadro kanban;
- o dashboard de cada motor;
- a trilha de cada tarefa;
- os datasets;
- a arena;
- o export das trajetórias para um dataset do Hugging Face.

Contrato e autenticação: `docs/HERMES_ZAEON.md`.

## Portão de qualidade (`lib/orquestra/verificador.ts`)

1. **Citação.** Cada achado de ferramenta ganha uma chave `[E#]`, e a observação já chega ao modelo com as chaves (desenho do PaperQA2). Chave que nenhuma ferramenta devolveu é **cortada** do texto e contada em `invalidas`. A cobertura mede quantos parágrafos substantivos têm fonte.
2. **Verificador global** (MiroThinker-H1). Um modelo lê o texto contra as evidências e aponta afirmação sem lastro, citação que não sustenta a frase e pedido não atendido. Se reprovar e houver tempo, roda **uma** revisão, e o passo 1 roda de novo. Se o verificador estiver fora do ar, o texto que já passou pela citação é entregue.

## Quem pensa: o Claude, pelo gateway da casa

Uma rota só: `GATEWAY_URL` + a key do agente (`GATEWAY_KEY_<AGENTE>` → `GATEWAY_KEY_ORQUESTRA` → `GATEWAY_KEY_DEFAULT` →
`GATEWAY_MASTER_KEY`). Os três modelos são os grupos do gateway (`claude-opus`, `claude-sonnet`, `claude-haiku`;
`ORQ_MODELO_OPUS|SONNET|HAIKU` trocam o grupo). Não há chave de laboratório por motor: com o gateway no ar, os cinco
motores existem; sem ele, nenhum.

Nenhum modelo local entra no laço: function-calling longo no modelo do servidor não foi provado.

**Roteamento automático vs. escolha na Loja.** Os agentes escolhidos na Loja já trabalham. O roteamento
automático (Pro/Max sem escolher nada) fica atrás de `ORQ_AUTOMATICO=1` e só deve ser ligado depois da Arena.

## Como ligar (rollout)

1. **O gateway com o Claude**: `ANTHROPIC_API_KEY` no `.env` da VPS (posta pelo dono) e as keys do gateway (`scripts/gateway-keys.mjs`). É a mesma condição do chat.
2. **Arena antes de tudo**, para saber quem é bom antes de dar a aluno:
   `docker exec -w /app zaeon_web npx tsx scripts/orquestra/arena.ts` (com `ARENA_AURA=1` para a linha de base).
3. `ORQUESTRA=sombra`: os logs `[orquestra]` mostram o que mudaria, sem mudar nada.
4. `ORQUESTRA=on` com `ORQ_PLANO_MINIMO=max`: só MAX no começo. Acompanhar `[orquestra] concluído` (tempo, custo, citações inventadas, cobertura) e o TokenLedger por `taskId`.
5. `ORQ_SORTEIO=1`: sorteia o motor entre os disponíveis do formato. É o A/B com alunos reais; o 👍/👎 do chat diz quem ganhou.

## Custo: cuidado

Sistemas multiagente gastam várias vezes os tokens de um chat. A Anthropic relatou cerca de 15× no
sistema de pesquisa dela, em 2025; número de memória, a ser conferido. Os tetos que seguram isso:
`ORQ_SUBAGENTES_*`, `ORQ_MAX_FERRAMENTAS` (80 por tarefa), os passos por motor e os prazos.

**Antes de ligar para alunos pagantes:** medir o custo real por tarefa na arena e comparar com o preço
do plano (MAX R$250). Um enxame com orquestrador Opus é o motor mais caro da casa: os preços do Claude estão
em `lib/ai/preco.ts`, e o pensamento conta como saída.

## O que NÃO foi verificado (precisa do gateway real)

- Nada foi chamado de verdade: os testes (`lib/orquestra/*.test.ts`) usam fetch e modelo falsos.
- Se o gateway (LiteLLM) aceita `tool_choice: "none"` para o Claude com pensamento ligado. Se devolver 400, o laço refaz a conclusão sem a proibição.
- Se o gateway devolve e aceita de volta os `thinking_blocks` como o laço espera. Se recusar, a chamada é refeita sem eles.
- O custo real de um enxame: medir na arena antes de ligar o automático.

## Como adicionar um motor

- **TS:** um objeto `Motor` em `lib/orquestra/motores.ts` e uma linha em `MOTORES_NATIVOS`. Se precisar de modelo novo, uma entrada em `MODELOS` (`lib/orquestra/provedores.ts`).
- **Python:** um arquivo e uma linha de registro no `research-engine` (ver o README de lá), e `ORQ_MOTORES_HTTP=<id>:<formato>:<origem>`.
- **Depois, rodar a arena.**
