# Dupla de Entrega + Grafo de Conversa — análise

Data: 2026-12-10 · Pedido do dono (Martinez) · Status: **análise, não é spec nem plano**

> **Atualização (mesmo dia):** a Dupla virou um **Conselho de especialistas** do tamanho que o estudo pedir, guiado pela **Árvore Septacentesimal** (100 referências × 7 níveis). O desenho está em `docs/superpowers/specs/2026-12-10-arvore-septacentesimal-conselho-design.md`. A §0 (grafo do Warmer) e a §1 continuam valendo; a §2 foi substituída por esse desenho.

Dois problemas, uma base:

- **Zenith Warmer**: chips conversando P2P em pares. Quando o LLM cai, a conversa vira texto repetido, e texto repetido derruba chip.
- **Zaeon**: o estudo do grupo termina na "Entrega final" provada (`Estudo.concluidoEm`) e **para aí**. Ninguém leva o resultado ao mundo, e ninguém transforma o que foi entregue no próximo degrau.

A base comum é um **motor de conversa entre 2 participantes, guiado por grafo**: os **temas** são fixos e curados (até 100), cada conversa anda por **7 níveis**, e as **opções** de cada nível são geradas. No Warmer os 2 participantes são chips que conversam por conversar. Na Zaeon são **2 agentes** que conversam para trabalhar, e o que sai da conversa é um produto no mundo.

---

## 0. A base comum: o Grafo de Conversa em 7 níveis

### 0.1 Por que grafo e não árvore

Uma árvore com 3 opções por nível e 7 níveis tem **3.279 nós por tema** (3+9+…+2187). Com 100 temas são 328 mil falas para gerar, validar e guardar, e a maioria nunca vai ser usada.

A saída é uma **grade com arestas de compatibilidade**. Cada tema tem, em cada nível, um **conjunto de opções** (por exemplo 12). As arestas dizem qual opção do nível *k* pode vir depois de qual opção do nível *k−1*.

| | Árvore (3 por nível) | Grade (12 por nível, ~1/3 compatível) |
|---|---|---|
| Falas guardadas por tema | 3.279 | **84** |
| Falas no catálogo (100 temas) | 328 mil | **8.400** (×3 variantes = 25 mil frases) |
| Caminhos distintos por tema | 2.187 | **~16 mil** (4⁷) |

Assim o armazenamento cresce de forma linear e a variedade cresce de forma exponencial. Isso resolve a repetição sem explodir o catálogo.

### 0.2 O formato (um só para os dois produtos)

```
Tema      { id, nome, regras (tom, proibidos, fatos incertos), papéis: [A, B], níveis: Nivel[7] }
Nivel     { k: 1..7, intencao: "abrir" | "contexto" | ..., opcoes: Opcao[] }
Opcao     { id, quem: A|B, intencoes: [...], responde_a: [...intenções], texto|acao, slots, variantes[] }
Aresta    implícita: opção do nível k casa com a do k−1 se `responde_a` ∩ `intencoes(anterior)` ≠ ∅
Ponte     aresta especial do nível 6 → nível 2 de OUTRO tema (o assunto muda e a conversa continua)
```

- **A opção declara a intenção dela e a intenção a que responde.** É isso que dá cara de chatbot de IA sem chamar IA: uma pergunta só pode ser seguida de uma resposta, e uma opinião abre espaço para concordar ou discordar.
- **Posição sem estado.** Toda fala do catálogo está num índice, então a última mensagem diz em que tema, nível e nó a conversa está. O `dialogos_prontos.py` do Warmer já faz isso (`_INDICE` + `responder_por_roteiro`). A diferença é que lá cada roteiro é linear, e aqui é grafo.
- **Escolha pela menos usada.** O Warmer já mede o uso do dia na frota (`uso`) e escolhe a fala menos usada. O mesmo vale para a escolha da opção no grafo.
- **O formato é portável**: um JSON com schema. O Warmer é Python e a Zaeon é TypeScript, então o que se compartilha é o **formato e o gerador**, não uma biblioteca.

### 0.3 Os temas são fixos e as opções são geradas

1. Um humano cura o **tema** (nome, regras, papéis, a intenção de cada nível).
2. Um job em lote gera as **opções** com modelo barato (HF primário, Qwen da Contabo).
3. Um **validador em código** reprova o que quebra as regras. No Warmer: nada partidário, nada de marca de gênero, ≤ 200 caracteres, fato incerto não vira afirmação, sem interjeição banida. As regras já existem como testes em `test_dialogos_prontos.py`.
4. O LLM em tempo real fica **opcional**: só reescreve a superfície de uma opção já escolhida. Se ele cair, a conversa continua igual.

---

## 1. Zenith Warmer — rascunho (sem aprofundar)

**Hoje** (`zenith-warmer/app/services`): o turno P2P manda as últimas 6 mensagens ao LLM (Gemini/Vertex, `BLOCK_NONE`) com um "driver" sorteado de 12. Quando o LLM falha, `dialogos_prontos.py` assume com roteiros lineares A/B (variantes `|`, falas opcionais `?`, menos usada do dia). Medido em prod (10/11): a mesma fala saía de 30 a 36 chips no mesmo dia, e um chip com 30%+ de texto repetido caía de 3 a 4 vezes mais.

**Proposta:**

- **Os 7 níveis da conversa à toa:** 1 abertura · 2 gancho (notícia, cotidiano) · 3 reação/opinião · 4 pergunta · 5 aprofundamento ou história pessoal · 6 desvio ou **ponte** para outro tema · 7 fechamento (despedida, combinar algo).
- **100 temas**: os assuntos de hoje do catálogo (geopolítica, mídia, cinema 2026, economia, tecnologia, esporte, cotidiano) quebrados em 100. Uns são perenes; outros (notícia da semana) são regenerados toda semana.
- **O grafo vira o motor principal, e o LLM vira acabamento.** Isso inverte a ordem de hoje: o custo cai, a cota do Vertex deixa de ser um ponto único de falha, e a repetição passa a ser controlada por construção, não por sorte.
- **Encaixe:** troca o `_conversa_roteirizada` (flag `P2P_ROTEIRO_NOVATO_ENABLED`) e a `_reserve_reply` pelo andar no grafo. O shim do bridge (`warmer-bridge`) não muda.
- **Métrica de sucesso:** % de texto repetido por chip no dia e taxa de queda por faixa de idade, as mesmas de 10/11.
- **Risco:** o padrão "pergunta → resposta → pergunta" ficar previsível demais para quem olha a frota de fora. Mitigação: o nível 6 (ponte ou desvio) e as falas opcionais, que quebram o ritmo.

---

## 2. Zaeon — a Dupla de Entrega (a fundo)

### 2.1 A tese

> No fim de todo estudo existem **2 agentes reais** cujo trabalho é levar o estudo ao mundo. Eles aparecem desde o 1º dia, mas **lacrados**. Só são invocados quando o grupo cumpriu tudo. Depois disso não param: cada entrega deles gera o **próximo degrau** de estudo para os humanos.

Isso resolve 3 coisas de uma vez:

1. **Aprendizado de verdade**: os agentes não fazem o trabalho do aluno. Eles estão trancados até a "Entrega final" ser provada pelo Fiscal.
2. **O estudo deixa de ser um resultado fixo**: virou ciclo (estudar → provar → lançar → o mundo responde → novo degrau).
3. **Atração**: qualquer pessoa que quer ver sua ideia no mundo real vê, no mapa do estudo, os 2 construtores esperando por ela.

### 2.2 É correto encaixar 2 agentes no fim de cada estudo? Sim, e com uma regra que generaliza

Front-end + back-end é o caso do domínio **código**, mas a dupla não precisa ser sempre "front e back". O que se repete em todo domínio são **duas metades complementares do produto**:

- **Face**: o que o mundo vê e usa (interface, vitrine, publicação, divulgação).
- **Motor**: o que faz funcionar (lógica, dados, método, operação).

Os adaptadores de domínio já existem (`lib/estudo/gerador/adaptadores/`). Cada um passa a declarar a sua dupla:

| Domínio (adaptador) | Face | Motor | "No mundo" = | Prova de mundo |
|---|---|---|---|---|
| **código** | Agente Front-end | Agente Back-end | site/app/API no ar | URL viva + CI verde + 1º acesso real |
| **hardware** | Agente de Produto (manual, BOM, vitrine) | Agente de Firmware/Eletrônica | kit replicável publicado | repo com firmware + BOM + vídeo de bancada |
| **pesquisa** | Agente Editor (artigo, ABNT, divulgação) | Agente Metodólogo (dados, análise) | preprint ou submissão | DOI/preprint ou protocolo de submissão |
| **saúde** | Agente Educador (material para paciente/aluno) | Agente Revisor de Evidência | material educativo publicado | publicação **com aval de um profissional humano** |
| **projeto** (comunidade) | Agente Articulador (comunicação, parceiros) | Agente Operador (plano, cronograma, custos) | ação acontecendo | evento/entrega registrada no fórum |
| **geral** | Agente Vitrine | Agente Execução | produto publicado | link vivo + 1º usuário |

Outros produtos que a plataforma venha a ter cabem na mesma regra:

| Produto final | Face | Motor |
|---|---|---|
| app mobile | UI/loja | API/dados (o Octa Mobile e `lib/octa/android` já existem) |
| bot de WhatsApp | persona e roteiro (Grafo de Conversa!) | integração com os chips/adapter |
| curso ou conteúdo | vitrine no marketplace (#912) | revisão e prova (Examiner) |
| dataset | página e documentação | coleta e limpeza |
| negócio/serviço | landing e oferta | operação e preço |

A regra "sempre 2, Face × Motor" é o que permite à dupla ser **uma constante fixa em todo estudo**, como o dono pediu.

### 2.3 Os 2 agentes conversam como os chips do Warmer, só que para trabalhar

Aqui as duas metades do pedido viram uma coisa só. A rotina entre Face e Motor é **o mesmo Grafo de Conversa de 7 níveis**:

- **Os temas** (até 100) são os **tipos de entrega** (landing page, API REST, app mobile, bot de WhatsApp, artigo, protótipo Arduino, material educativo, evento…). Um tema é curado e fixo, e diz quais ações cada nível permite.
- **As opções** são geradas a partir do **título, do objetivo e do resultado do estudo** (o que está em `Estudo.titulo`, `geracao.objetivos`, `mapa` e nas provas das tarefas).

| Nível | Intenção | Exemplo (código: Front × Back) | Infra que já existe |
|---|---|---|---|
| 1 | **Entender** — ler o estudo e as provas | Front: "o grupo provou o cadastro e a listagem; a entrega final é este link" | `Estudo.mapa`, `EstudoTarefa.prova`, Fiscal |
| 2 | **Contrato** — fechar a interface entre as metades | Back: "proponho estas 4 rotas; te serve?" | — (novo) |
| 3 | **Plano** — v1 do mundo, pequena e real | "v1 = landing + formulário + API de inscrição" | comitê do Escritório (Fatia 4, `run_meeting`) |
| 4 | **Construir** | cada um no seu lado | Octa (qwen3-coder), `AgentTask`/`AgentChore` |
| 5 | **Provar** | prévia, testes, olhar do outro | prévia do Octa (#532), Examiner |
| 6 | **Lançar** — com aprovação humana | "publicar?" → o dono do estudo aprova | `lib/octa/publicar.ts` (GitHub Pages do aluno) |
| 7 | **Observar e propor** — o próximo degrau | "40 visitas, 0 inscrições: o formulário assusta. Proposta de ciclo 2: …" | Fiscal + gerador de tarefas |

Três consequências:

1. **A conversa entre os agentes é visível para o grupo.** As pessoas aprendem vendo dois especialistas discutindo o projeto *delas*, e podem se intrometer em qualquer nível.
2. **A previsibilidade fica no grafo e a inteligência fica nas opções.** A rotina não se perde, não pula etapa e não chega ao "lançar" sem passar por "provar", porque o grafo não permite.
3. **Código e formato compartilhados com o Warmer.** O mesmo gerador e o mesmo validador de opções; só mudam o vocabulário e as regras de cada tema.

### 2.4 "Sempre um passo à frente" — o que isso quer dizer operacionalmente

| Momento | O que a dupla faz | O que o humano vê |
|---|---|---|
| Durante o estudo | **Modo sombra**: lê cada prova que o Fiscal aprova e rascunha o plano de lançamento, sem executar nada | 2 silhuetas lacradas no fim do mapa, que vão se acendendo com o progresso ("faltam 3 tarefas pra nos chamar") |
| Entrega final provada | **Invocação**: o rascunho já está pronto, então a dupla começa no nível 2, não no 1 | a dupla "acorda" e mostra o plano |
| Depois do lançamento | **Observar**: lê os sinais do mundo (visitas, issues, citações, feedback) | relatório curto no chat do estudo e no WhatsApp (chips da Zaeon) |
| Ciclo seguinte | **Propor o próximo degrau** como **novas lições e tarefas para os humanos** (não para os agentes) | o mapa ganha a "Temporada 2"; as silhuetas se lacram de novo |

O ponto central: **o agente nunca faz a tarefa do humano.** Ele trabalha em cima do que o humano já provou e devolve ao humano o próximo desafio. "Um passo à frente" = a dupla sempre sabe qual é o próximo degrau antes do grupo chegar nele.

### 2.5 Memória: o estudo que sempre cresce

A memória L3 de hoje (`memory_drawers`, ligada em prod em 22/10) é **por aluno, verbatim e sem expiração**. A Dupla precisa de uma memória **por estudo** e de uma memória **da plataforma**:

```
Livro do Estudo (por estudo, cresce a cada ciclo)
  ├─ Ciclo N: o que os humanos provaram (links das provas)
  ├─ Ciclo N: o que a dupla lançou (URL, versão, commit)
  ├─ Ciclo N: o que o mundo respondeu (sinais)
  └─ Ciclo N: decisões e o próximo degrau proposto
        │
        ▼  promoção (só padrões, sem dado pessoal)
Padrões da Plataforma (por TEMA de entrega)
  └─ "landing de inscrição: formulário com mais de 4 campos perde a maioria das pessoas"
     → o próximo estudo com o mesmo tema já nasce sabendo disso
```

- O **Livro do Estudo** pode ser uma *wing* `estudo:<id>` no mesmo `memory_drawers`. Ele é escrito em append, em ciclos, e nada é sobrescrito: é o histórico de evolução do estudo.
- **Entregar para a plataforma** = promover padrões **anonimizados** ao nível do tema. É aqui que a plataforma aprende com cada estudo, e os 100 temas ficam mais inteligentes com o uso.
- **Pendência que este desenho torna urgente:** a memória L3 não tem tela de "esquecer" nem política de retenção. Um Livro do Estudo que é compartilhado e cresce para sempre precisa dessa decisão antes de ser ligado.

### 2.6 Onde isso encaixa na infra que já está em prod

| Peça | Existe | Falta |
|---|---|---|
| Gatilho (tudo cumprido) | `Estudo.concluidoEm` (fatia 3a, #950) | evento "estudo concluído" → acordar a dupla |
| Juiz das provas | Fiscal (`lib/estudo/fiscal/julgar.ts`) e Examiner | Fiscal também julgar a prova de mundo |
| Domínios | adaptadores (`codigo`, `hardware`, `saude`…) | campo `dupla` em cada adaptador |
| Conversa entre agentes | comitê `run_meeting` (Fatia 4), `AgentTask`/`AgentChore` | motor de grafo de 7 níveis por cima |
| Agente Front | Octa: qwen3-coder, prévia ao vivo, publicar no Pages do aluno | publicar projeto **React** (hoje dá `tipo_nao_publicavel`) |
| Agente Back | — | **lacuna principal**: não há deploy de back-end (decisão abaixo) |
| Memória | L3 por aluno, RAG de turmas (pgvector) | wing por estudo + promoção para padrões |
| Mundo → aluno | chips de WhatsApp da Zaeon, chat do estudo (#940) | relatório de sinais do ciclo |
| Valor | estudo → curso (#912), credencial, AURA | "lançado" como selo novo / item raro |
| Visual | mapa vivo (7 estilos), engrenagens | 2 slots lacrados no fim de todos os estilos |

### 2.7 Riscos e anti-objetivos

- **O agente fazer o trabalho do aluno.** A trava é o gate do `concluidoEm`, e no modo sombra os agentes só escrevem rascunho. Nunca tocam numa `EstudoTarefa` humana.
- **Lançar algo quebrado ou perigoso no nome do aluno.** O nível 6 exige aprovação do dono do estudo (HITL). Em **saúde**, também a de um profissional humano (encaixa na peça 3, "professor"). Os guardas do Octa (`guard`, anti-marca, só caminhos estáticos) continuam valendo.
- **Custo.** A dupla só existe em estudo concluído, e isso por si já limita o volume. Mesmo assim precisa de teto por ciclo e por dia (o padrão `ESTUDO_GERADOR_POR_DIA`) e do roteamento HF primário / Contabo.
- **Conflito com uma decisão anterior.** O desenho do estudo coletivo (09/12) tem como não-objetivo *"rodar o projeto final do aluno na nossa infra (deploy deles é deles)"*. A Dupla muda isso, ou respeita isso publicando na conta do aluno, como o Octa já faz. **O dono decide** (abaixo).
- **Promessa vazia.** Silhueta lacrada que nunca acorda é pior que nenhuma. A fase 0 só deve ir ao ar quando houver ao menos o plano do nível 3.

### 2.8 Fatias sugeridas (um PR por fatia, flag desligada)

| Fatia | Entrega | Custo de IA |
|---|---|---|
| **D0** | Adaptador declara `dupla`; 2 slots lacrados no mapa vivo, acendendo com o progresso | zero |
| **D1** | Motor de grafo de 7 níveis (formato da §0) + 10 temas de entrega curados; a dupla acorda no `concluidoEm` e entrega o **Plano de lançamento** (níveis 1–3), sem executar | baixo |
| **D2** | Código: Front = Octa constrói e publica no Pages do aluno com aprovação; Back = conforme a decisão de hospedagem | médio |
| **D3** | Livro do Estudo (wing por estudo) + nível 7: sinais do mundo → Temporada 2 com novas tarefas humanas | baixo |
| **D4** | Outros domínios (pesquisa com ABNT/PaperOrchestra, hardware, projeto) + relatório pelo WhatsApp | médio |
| **D5** | Padrões da Plataforma por tema (promoção anonimizada) | baixo |

A base comum (§0) pode nascer na D1 e ser portada para o Warmer em paralelo: o formato JSON e o validador servem aos dois.

### 2.9 Decisões que são do dono

1. **Onde roda o back-end que a dupla lança?** (a) na conta do aluno (GitHub + um provedor grátis ligado por OAuth), coerente com "deploy deles é deles"; (b) numa sandbox da Zaeon com prazo de validade; (c) na Contabo, como produto pago.
2. **Ciclo infinito ou com fim?** Temporadas até o grupo encerrar, ou um teto (por exemplo 3) antes de virar curso/produto.
3. **Retenção da memória** do Livro do Estudo e da L3 (tela de esquecer, prazo).
4. **Quem é o dono do que foi lançado**: o grupo inteiro, o dono do estudo, ou uma divisão como a do marketplace (90/10).
5. **Os 100 temas**: quem cura a lista inicial e se ela é a mesma taxonomia para Warmer e Zaeon (recomendo que não: só o formato é o mesmo).

---

### O que esta análise NÃO verificou

- O `p2p_engine` do Warmer foi lido só pelo que `dialogos_prontos.py` e `ai_service.py` dizem dele.
- Que o comitê (`run_meeting`) sirva como base do motor de 7 níveis sem refatorar: a hipótese vem da memória da Fatia 4, não do código.
- Números de custo por ciclo: nenhum foi medido.
