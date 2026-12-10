# Estudo generativo coletivo — desenho

Data: 2026-12-09 · Pedido do dono (Martinez) · Branch: `claude/estudo-generativo-coletivo`

## Intenção e porquê

Hoje a Sala de Estudos tem o **Estudo como artefato** (#895): árvore módulo → lição → pasta, arquivos que o chat salva sozinho, compartilhado por convite (dono/editor/leitor), com as **engrenagens de circuito** mostrando feita/agora/depois (#943). A IA só propõe o ÍNDICE (`lib/estudo/propor.ts`, papel "curto"); o conteúdo nasce quando a pessoa conversa com a Aura.

O dono quer que **a IA mais forte faça o trabalho que hoje a pessoa faz na sala**: um GRUPO digita um tema e recebe um estudo inteiro traçado — da fundamentação ao projeto final com prova (código rodando; hardware testado e documentado; pesquisa com fontes e dados; projeto construído em coletivo no fórum). Por cima, **agentes que conferem se o projeto está sendo feito de verdade e pontuam cada pessoa**, com consequências pra quem não entrega — gamificar quem constrói e entrega.

A **visualização é a base do projeto**: todo estudo, de qualquer área (código, hardware, anatomia, pesquisa, projeto…), vira um **mapa** desenhado, e a pessoa escolhe o estilo do desenho.

## Decisões do dono (nesta conversa)

1. **Um estudo do grupo** — a IA gera UM estudo e o grupo inteiro constrói junto um projeto final (não uma trilha por pessoa).
2. **O score tem consequências** (não só ranking/pontos).
3. **Geração híbrida (opção 3)**: esqueleto completo na hora; conteúdo das lições numa fila em segundo plano, na ordem da trilha, com o esqueleto inteiro como contexto; lição aberta antes de pronta passa à frente.
4. **Card do tema = "Cartão de missão" (A)**: cartão grande e vivo; tema vira manchete; tipo detectado (código/hardware/projeto…); as 4 fases acendem; avatares do grupo + convidar; "Gerar estudo ▸"; sugestões da IA pelo perfil em lista embaixo, cada uma com o porquê ("você estudou Solana").
5. **Mapa do estudo com vários estilos, a pessoa escolhe** — os 7 do protótipo: Circuito, Bolhas, Anéis, Grafo vivo, Torres isométricas, Linha do tempo, Constelação. Vale pra qualquer tema, não só repositório de código.
6. **Harness adaptativo e modular**: adaptadores por tipo de tema; qualquer ideia cabe (inclusive anatomia de medicina); sempre se traduz num visual. Os diagramas continuam como parte do estudo (arquivos das lições).
7. **O seletor de estilo não pode ser uma fileira de botões solta**: precisa ser bonito e integrado ao painel (ex.: interruptores, um seletor de verdade).
8. **Provas por links externos** (vídeo no YouTube, fotos no Drive, log no GitHub, etc.) + texto da pessoa. Sem upload/armazenamento na Zaeon no v1.
9. **Todos podem gerar, com limite de 2 estudos gerados por pessoa por dia** (env `ESTUDO_GERADOR_POR_DIA`, padrão 2; ajustável sem deploy). O dono do app (super-admin) não tem limite.

Protótipos aprovados (não commitados): `.superpowers/brainstorm/*/content/card-tema-v2.html` (opção A), `mapa-universal-v2.html` (os 7 estilos sobre 4 estudos).

## Objetivos

- G1. Criar estudo do grupo a partir de um tema no Cartão de missão, com sugestões da IA tiradas do perfil.
- G2. Gerar o estudo inteiro em 4 fases fixas (as do blueprint prático: **Fundamento → Prova de conceito → Produto → Final**), com conteúdo por lição (texto, diagrama, quiz; snippets que rodam quando o tema é código), tarefas do projeto final com critério de prova.
- G3. Mapa do estudo (formato único) + 7 estilos de desenho + seletor bonito; o mapa é a 1ª vista do estudo do grupo.
- G4. Tarefas com dono: a IA quebra o projeto final; as pessoas pegam; entrega exige prova.
- G5. Agentes conferem provas e atividade (GitHub, fórum, quizzes, provas enviadas) e mantêm o **score por pessoa** no estudo, com consequências.

## Não-objetivos (agora)

- Testar hardware automaticamente (impossível): hardware é provado por evidência enviada + avaliação do agente.
- Rodar o projeto final do aluno na nossa infra (deploy deles é deles). Provamos "está rodando" checando um link público e/ou o CI do repo.
- Trilha individual por pessoa dentro do estudo do grupo.
- Cobrança/marketplace (a peça "estudo vira curso" #912 segue como está).
- Mudar o estudo individual existente: tudo novo é ACRESCENTADO; estudos antigos continuam iguais.

## Anti-objetivos (falharia mesmo funcionando)

- Score que dá pra inflar postando lixo no fórum ou com commits vazios.
- Punição injusta: alguém perde ponto/tarefa por falha nossa (GitHub fora, fila parada).
- Conteúdo genérico/repetido entre lições (por isso a geração vê o esqueleto inteiro).
- Mapa ilegível ou pesado (o desenho tem que rodar liso no notebook do aluno, sem WebGL obrigatório).
- Seletor de estilo com cara de "botões soltos" (decisão 7).

## Restrições

- Stack: Next.js App Router + Prisma/Mongo (`prisma/schema.prisma`), BullMQ no `zaeon_worker` (padrão de `lib/queue/rag.ts`), Pusher pra presença/tempo real, estilo da sala em `components/estudo/estilo.ts` (papel azul blueprint, ciano/âmbar, Space Grotesk + JetBrains Mono).
- Flag de runtime nova, desligada por default: `ESTUDO_GERADOR` (Variable do deploy, web+worker), só vale com `ESTUDO_ARTEFATO`. Precisa `db push` antes de ligar.
- Modelo "mais avançado": grupo `claude-opus` do gateway (Claude Opus 5.5). **Em prod o `.env` da VPS não tem `ANTHROPIC_API_KEY`** → hoje cai na reserva. Cadeia: `claude-opus` → `zaeon-hf-pro` (gpt-oss-120b, funciona) → Google. Env `ESTUDO_GERADOR_MODELO` troca o grupo sem deploy. O dono põe a chave quando quiser o Opus de verdade.
- Nada de dado de aluno em URL; links de prova checados no servidor com `isSafePublicHttpUrl` (anti-SSRF), como o blueprint (#371).
- PT-BR em tudo que o usuário vê.

## Abordagens consideradas

| | Como | Troca | Escolha |
|---|---|---|---|
| Onde mora | Sala nova separada (como #921) | duplica árvore/fórum/convites; contra "não tirar, só acrescentar" | ✗ |
| | **Dentro do `Estudo` existente** | reusa árvore, engrenagens, convites, chat da lição, fórum, revisão | ✓ |
| Quando gera | 1. Tudo na criação | coerente, mas minutos de espera e paga tudo mesmo se o grupo desiste | ✗ |
| | 2. Sob demanda por lição | barato, mas 30 s por lição e lições incoerentes entre si | ✗ |
| | **3. Híbrido** | esqueleto em ~20 s; conteúdo em fila com o esqueleto como contexto; prioridade pra lição aberta | ✓ (dono) |
| Visual | 1 estilo fixo (ex.: só Circuito) | simples | ✗ |
| | **Mapa único + estilos plugáveis, escolha da pessoa** | 7 renderizadores, um formato | ✓ (dono) |

## O desenho

### 1. Harness em três camadas

```
tema ──► [Detector] ──► Adaptador do domínio ──► Mapa único ──► Estilo escolhido (SVG)
                          │  gera esqueleto/lições/tarefas/critérios
                          │  lê o estado real (GitHub, provas, quizzes, fórum)
                          └► Fiscal (agente) ──► score por pessoa ──► consequências
```

**Detector** (`lib/estudo/gerador/dominio.ts`): classifica o tema em `codigo | hardware | saude | pesquisa | projeto | geral` (1 chamada JSON curta, com fallback por palavras-chave; o grupo pode trocar no cartão antes de gerar — os chips Código/Hardware/Projeto do cartão).

**Adaptador** (`lib/estudo/gerador/adaptadores/<dominio>.ts`, interface única):
```ts
type Adaptador = {
  dominio: Dominio;
  rotulo: string;                        // "Código", "Hardware", "Saúde"...
  promptEsqueleto: string;               // o que gerar em cada fase, tom, exemplos
  promptLicao: string;                   // como escrever o conteúdo de uma lição
  tiposDeProva: TipoProva[];             // o que vale como prova neste domínio
  partesDoMapa: (e: EsqueletoGerado) => NoMapa[];   // as "partes" do projeto (arquivos, peças, estruturas, hipóteses…)
  lerEstadoReal?: (ctx) => Promise<Atualizacao[]>;  // GitHub (código); resto vem das provas/fórum
};
```
Domínios do v1 e o que vale como prova:

| Domínio | Partes do mapa | Prova da tarefa | Prova final |
|---|---|---|---|
| código | pastas/arquivos planejados → reais do repo (GitHub) | commit/PR do autor no repo + teste | link público respondendo **e** CI verde no ramo principal |
| hardware | subsistemas → peças (lista de peças), testes | foto/vídeo/log + descrição; agente avalia | teste de bancada documentado (≥ 1 log/vídeo por teste do plano) + aval do Fiscal |
| saúde (anatomia, clínica) | sistemas → estruturas → clínica | quiz + caso clínico resolvido | caso clínico final aprovado pelo Examiner + quiz do grupo |
| pesquisa | pergunta → hipóteses → evidências → método → resultados | fonte conferida (scholar/verifyQuote) ou dado coletado | relatório com fontes verificadas |
| projeto (comunidade) | objetivos → entregas → pessoas | post no fórum com entregável; votos do grupo + aval do Fiscal | entrega final no fórum aprovada |
| geral | objetivos → entregas | link/arquivo + aval do Fiscal | aval do Fiscal |

Novo domínio = novo arquivo de adaptador registrado num índice; nada mais muda.

### 2. Geração híbrida

- **Esqueleto (síncrono, alvo ≤ 30 s)** — `POST /api/estudo/gerar`: modelo forte com o prompt do adaptador → JSON validado: 4 módulos fixos (as 4 fases) com 2–5 lições cada (título + objetivo de 1 linha), `partes` do mapa, `tarefas` do projeto final (título, descrição, critério de prova, tipo de prova, peso 1–3, parte do mapa ligada). Cria o `Estudo` (árvore = as fases/lições) com o dono e os convites do cartão; grava `EstudoTarefa`s e o `mapa`. Falhou o modelo forte → reserva; falhou tudo → erro claro (não cai no "Fundamentos/Aprofundando" padrão, que é do estudo individual).
- **Conteúdo (fila `estudo-gerar`, worker)** — um job por lição, na ordem da trilha, com o esqueleto inteiro + lições já prontas (resumo) como contexto. Cada job grava `EstudoArquivo`s na lição com `origem: "ia"`: texto (markdown), diagrama (bloco mermaid quando fizer sentido), quiz (5 perguntas), e — domínio código, fases Prova de conceito/Produto — snippet que roda no navegador (`components/octa/PreviaReact` / Python já existente do #532). Idempotente por `chave = "ia:<noId>:<tipo>"`.
- **Prioridade** — mesmo padrão do #944: jobs da fila com prioridade; `GET` de uma lição ainda sem conteúdo promove o job dela (`changePriority({priority:0})`).
- **Estado** — `Estudo.geracao = { estado: "esqueleto"|"gerando"|"pronto"|"erro", feitas, total }`; as engrenagens mostram lição "gerando" (girando, apagada) vs pronta; Pusher avisa a sala quando uma lição fica pronta.

### 3. Mapa único

`lib/estudo/mapa/tipos.ts`:
```ts
type EstadoNo = "feito" | "agora" | "falta" | "falhou";
type NoMapa = { id: string; pai: string | null; nome: string; tipo: string /* do adaptador: arquivo, peça, estrutura… */;
  estado: EstadoNo; autorId?: string; peso: number; tarefaId?: string; prova?: { tipo: TipoProva; url?: string } };
type MapaEstudo = { nos: NoMapa[]; relacoes: [string, string, string?][] /* de, para, rótulo */ };
```
- Guardado em `Estudo.mapa` (Json), escrito pelo gerador e atualizado pelo Fiscal / pelas tarefas (estado e autor vêm da tarefa ligada). Domínio código: o Fiscal também acrescenta os arquivos REAIS do repo (`readRepoTree` de `lib/projects/github-service.ts`) sob as partes planejadas.
- **Puro e testável**: `estadoDoNo`, agregação de estado do pai (mesma regra das engrenagens: agora > feito > falta; falhou aparece), peso agregado.

### 4. Estilos de desenho

`components/estudo/mapa/estilos/*.tsx` — 7 renderizadores SVG puros (`(mapa, tamanho) => SVG`), todos lendo o mesmo `MapaEstudo`, portados do protótipo: **Circuito** (padrão), Bolhas, Anéis, Grafo vivo, Torres isométricas, Linha do tempo, Constelação. Clique num nó → ficha do nó (tarefa ligada, prova, autor, arquivos) no painel ao lado. Respeita `prefers-reduced-motion` e a pausa de aba escondida (`z-pausado`), como as engrenagens.

**Seletor de estilo** (decisão 7): um **painel de interruptores** integrado à moldura do mapa — uma régua de 7 chaves no estilo de painel de controle (alavanca que desce com clique, LED âmbar aceso no estilo ativo, miniatura do desenho em cada chave), na borda do mapa, não solta. A escolha fica salva por pessoa (`localStorage zaeon.mapa.estilo:<userId>`), como os painéis (#943). O desenho exato é do builder dentro desse conceito; mostrar ao dono antes do PR (prévia sem login).

O mapa vira a **primeira vista** de um estudo do grupo (`Mapa | Arquivos | Blueprint`); estudos individuais antigos seguem abrindo em Arquivos.

### 5. Card do tema (Cartão de missão)

`components/estudo/CartaoMissao.tsx` substitui o `pedirTexto` do "Novo estudo" **quando a flag `ESTUDO_GERADOR` está ligada** (desligada = fluxo de hoje). Campo grande do tema; chips de tipo (detectados ao parar de digitar, editáveis); as 4 fases com engrenagens que acendem; grupo (avatares + "convidar", reusando os convites de `lib/estudo/convites.ts`); botão "Gerar estudo ▸"; abaixo, **sugestões pelo perfil**.

**Sugestões** (`GET /api/estudo/sugestoes`): 3–5 temas com o porquê, a partir de sinais que já temos do usuário — títulos dos estudos dele, progresso da SkillTree, pedidos de estudo do grupo/turma (#889), área do perfil. 1 chamada JSON (papel curto), cache de 24 h por pessoa. Sem sinais → sugestões populares da casa.

### 6. Tarefas

Modelo `EstudoTarefa` (ver Dados). Estados: `aberta → pega → entregue → provada | recusada` (recusada volta pra `pega` com o motivo). Regras:
- Só **editor/dono** pega tarefa (leitor acompanha e comenta).
- Uma pessoa pode ter no máx. 2 tarefas pegas ao mesmo tempo.
- **Entregar** = anexar prova do tipo pedido (link, arquivo, commit/PR, post do fórum, quiz). A entrega vai pra fila do Fiscal.

### 7. Fiscal (agente) e score

**Fiscal** = o papel do Examiner aplicado a tarefas, job na fila `estudo-fiscal` (worker):
- Ao receber uma entrega: confere a prova segundo o adaptador (código: commit/PR existe e é do GitHub login ligado ao usuário, CI do repo; link: responde 2xx via servidor anti-SSRF; hardware/geral: o modelo lê fotos/logs/descrição contra o critério; saúde: nota do quiz/caso) → `provada` ou `recusada` com motivo.
- **Varredura diária** (cron no worker): lê atividade por pessoa — commits por autor no repo do estudo, posts/comentários no fórum do estudo, lições feitas, quizzes — e atualiza score e consequências.

**Score por pessoa no estudo** (`EstudoPonto`, idempotente como o `AuraEvent`: `@@unique(estudoId, userId, fonte, refId)`):

| Fonte | Pontos |
|---|---|
| tarefa provada | 10 × peso |
| prova final do projeto (quem tinha tarefa provada) | 30 |
| lição feita (quiz ≥ 70%) | 2 |
| post do fórum julgado útil pelo Fiscal (máx. 3/dia) | 1 |

Commits e posts **não pontuam por quantidade** — só via tarefa provada ou "útil" julgado pelo Fiscal (anti-objetivo de inflar). Tarefa provada também grava `AuraEvent` (source novo `estudo_entrega`) — pontos que a pessoa leva pro perfil.

**Consequências** (decisão 2; números são chamada minha, ajustáveis por env):
- Tarefa pega **3 dias sem atividade ligada a ela** → aviso no sino da pessoa.
- **5 dias** → a tarefa volta pra fila (perde a tarefa) e o ranking marca "parado".
- **2 tarefas perdidas no mesmo estudo** → o dono do estudo e o mentor (se houver) são avisados; a pessoa só pega nova tarefa depois de entregar uma lição.
- Quem chega no fim **sem nenhuma tarefa provada não recebe a credencial/selo do projeto** (os outros recebem).
- **Proteção (anti-objetivo de punição injusta)**: se o GitHub/fila/modelo falhou na janela, o relógio da tarefa para (nada vence enquanto o Fiscal não conseguiu ler); toda consequência tem motivo legível e o dono do estudo pode desfazer.

**Painel do score** (vista "Grupo" na sala): ranking do estudo (pontos, tarefas provadas, "parado"), a linha do tempo de entregas, e — no mapa — a borda de cada nó na cor de quem fez.

### 8. Fórum do estudo

Cada estudo do grupo ganha um fórum (o feed do #925 sobre um board criado pro estudo — `Cartolina` surface `meus-estudos`, scope = estudoId). No domínio **projeto** o fórum é onde a obra acontece (as tarefas de projeto pedem post do fórum como prova). O Fiscal lê os posts do fórum do estudo pra "útil" e pra provas.

### 9. Dados (Prisma, precisa db push)

- `Estudo`: + `coletivo Boolean?`, `dominio String?`, `mapa Json?`, `geracao Json?`, `repo String?` (owner/nome do GitHub do grupo, domínio código), `forumId String?`.
- `EstudoTarefa { id, estudoId, noMapaId?, titulo, descricao, criterio, tipoProva, peso, estado, donoId?, pegaEm?, ultimaAtividadeEm?, prova Json?, veredito Json?, perdas Int @default(0), createdAt, updatedAt; @@index([estudoId, estado]) }`
- `EstudoPonto { id, estudoId, userId, fonte, refId, pontos, motivo, createdAt; @@unique([estudoId, userId, fonte, refId]) }`
- `EstudoConsequencia { id, estudoId, userId, tipo (aviso|perdeu_tarefa|travado|sem_selo), tarefaId?, motivo, desfeitaEm?, createdAt }`
- Login do GitHub por usuário: reusar o vínculo do GitHub que o Octa/Projects já guarda, se existir; senão campo `githubLogin` informado pela pessoa no estudo (o Fiscal só casa commit ↔ pessoa por esse login).
- `EstudoArquivo.origem` aceita `"ia"`.

### 10. Rotas (todas exigem sessão e papel no estudo)

`POST /api/estudo/gerar` · `GET /api/estudo/sugestoes` · `GET /api/estudo/[id]/mapa` · `GET|POST /api/estudo/[id]/tarefas` (listar, pegar, largar, entregar) · `GET /api/estudo/[id]/score` · `POST /api/estudo/[id]/consequencias/[cid]/desfazer` (dono). Flag desligada → 404.

### 11. Chamadas minhas depois da revisão do builder (o dono pode trocar)

- **Mapa inclui o aprendizado, não só o projeto.** Raiz → as 4 fases. Em Fundamento ficam as lições (estado = progresso do grupo). Em Prova de conceito, Produto e Final ficam as lições daquela fase **e** as partes do projeto, com as tarefas penduradas. Assim o mapa não fica todo "falta" antes da fatia 3, e a Linha do tempo bate com as fases.
- **Fim do estudo e selo.** Toda geração cria uma tarefa especial "Entrega final", com o tipo de prova final do domínio. Qualquer editor entrega e o Fiscal aprova; aí o estudo vai pra `status = "concluido"`. O selo do projeto é um `AuraEvent` (source `estudo_projeto`) mais um selo exibido no estudo e no perfil. Solana/credencial acadêmica ficam de fora do v1.
- **GitHub.** O dono do estudo informa `Estudo.repo` quando o grupo cria o repositório (fica no card ou na fase Produto, não é obrigatório na criação). Repo público é lido com o token do servidor; privado, com o `githubUserToken` do dono do estudo (já existe em `User`, cifrado). Commit casa com a pessoa pelo `githubUserLogin` dela. Se ninguém ligou o GitHub, tarefa de código cai na aprovação manual do dono do estudo.
- **Quiz.** Num estudo do grupo, "lição feita" passa a exigir quiz ≥ 70%, com a resposta guardada por pessoa (modelo novo `EstudoQuizResposta`). O estudo individual continua com a marcação manual de hoje. "Quiz do grupo" = o teste em grupo do Examiner já existente (`lib/coletivo/teste`).
- **Revisão de colega fica de fora do v1** (sai da tabela de pontos). Só o Fiscal decide `provada`.
- **Avisos e mentor.** Não existe tabela de notificação geral. Os avisos aparecem no painel "Grupo" do estudo e chegam como mensagem do Fiscal no chat do estudo (#940). No v1, "mentor" = o dono do estudo.
- **Proof que o Fiscal não consegue julgar sozinho** (sem modelo de visão, sem GitHub) vai pra "aguardando o dono do estudo". Enquanto aguarda, o relógio da tarefa para: a espera nunca conta contra quem entregou.

## Fatias (um PR cada, nesta ordem)

1. **Mapa + estilos + seletor** — tipos puros, 7 renderizadores, seletor de interruptores, vista "Mapa" com mapa de exemplo; prévia sem login `/zz-mapa`. (Sem banco.)
2. **Gerador** — detector, adaptadores (código, hardware, saúde, pesquisa, projeto, geral), esqueleto síncrono, fila `estudo-gerar` com prioridade, `Estudo.mapa/geracao`, Cartão de missão + sugestões, flag `ESTUDO_GERADOR`.
3. **Tarefas + Fiscal + score + consequências** — modelos, rotas, fila `estudo-fiscal`, varredura diária, painel do grupo, fórum do estudo.

## O que fica com o builder

- Layout fino do seletor de interruptores e da ficha do nó (dentro do conceito acima; mostrar ao dono pela prévia).
- Prompts exatos de cada adaptador e o esquema JSON do esqueleto.
- Como achar o vínculo GitHub existente (Octa/Projects) antes de criar `githubLogin`.
- Algoritmos de layout de cada estilo (o protótipo é ponto de partida, não contrato), desde que legíveis com 5–60 nós.
