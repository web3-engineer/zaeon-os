# O estudo como artefato (peça 1 de 4) — design

Data: 2026-11-29 · Branch: `claude/estudo-artefato` · Prévia do visual: `/zz-estudo` (commits ff61ff2, a4a5509).

## Intenção
O dono quer que um ESTUDO seja um artefato só, criado fácil pelo chat da Aura. Tudo o que a conversa gera (textos,
diagramas, aulas, código, imagens) fica **salvo sozinho**, organizado numa árvore de **módulos → lições → pastas**,
com os arquivos dentro do nó da lição. Para quê: o aluno **revisa** o que estudou e o estudo **vira curso no
marketplace**. Quem revisa são os agentes; se for produção acadêmica, um professor humano da área (peças 2 e 3).

Hoje não existe "o estudo": ele está espalhado em `Conversation`, `Cartolina` (blueprint, "Meus Estudos"),
`StudioArtifact`, `ResearchWork`, `StudySpace/StudyItem` e PDFs no navegador. Diagramas mermaid e blocos de código
ficam só dentro do texto da mensagem. Nenhum artefato sabe a que módulo ou lição pertence.

## As 4 peças (ordem decidida com o dono: 1 → 2 → 3, a 4 em paralelo)
1. **Este documento:** o estudo como artefato, a sala nova e o salvar automático.
2. Revisão pelos agentes (o Examiner do #891) e publicação como curso no marketplace (o `CursoAutor` do #894), com selo.
3. Rota acadêmica humana: ticket → admin atribui (ou já tem) um número de WhatsApp ao agente → o agente explica o
   estudo pelo WhatsApp (harness inteiro) e procura um professor da área. Rasa nesta rodada, mas existe.
4. Ícones dos cards do marketplace, ORIGINAIS no estilo GTA (traço grosso, cor forte, marcador de radar).

## Objetivos / fora do escopo / anti-objetivos
- **Objetivos:** criar um estudo com uma frase no chat; o estudo junta VÁRIAS conversas; cada conversa salva sozinha,
  na lição em que está, os arquivos que gera; a sala nova mostra a árvore, o arquivo aberto e a conversa; mover
  arquivos (arrastar ou pedir no chat); editar a árvore (renomear, criar, apagar, reordenar módulos/lições/pastas).
- **Fora do escopo:** cursores ao vivo. **Peças 2–4:** revisão, publicação, WhatsApp, ícones. Aqui só os GANCHOS: `revisao` por lição e
  `status` do estudo.
- **Anti-objetivos:** inundar a árvore com cada resposta do chat; perder ou duplicar o que já existe (os artefatos do
  Studio e o TCC são APONTADOS, não copiados); quebrar a Sala de Estudos de hoje com a flag desligada; pôr o estudo
  só no navegador.

## Abordagens (decidido com o dono)
- **A, escolhida — modelo novo `Estudo` + `EstudoArquivo`.** A árvore mora no estudo; cada arquivo é um registro
  preso a um nó; o arquivo aponta pro que já existe (StudioArtifact, ResearchWork) ou guarda o conteúdo (texto,
  mermaid, código). Mover = mudar um campo; virar curso = ler a árvore.
- B — reaproveitar `Cartolina`/`StudySpace`: já servem a quatro telas, cada uma de um jeito; pôr árvore e pastas por
  cima fica frágil.
- C — pastas de verdade em disco/storage (como o Octa): natural pra código, ruim pra mover, buscar e ligar ao
  marketplace; diagramas e aulas já vivem no banco.

**Também decidido com o dono:** um estudo junta várias conversas (não 1 estudo = 1 conversa); o estudo SUBSTITUI a
Sala de Estudos; a árvore é a **coluna da sala** (layout A da prévia), e a sidebar principal só lista os estudos
(gavetas por dia, por portal como o `BlueprintsSlot`); o visual é o da prévia `/zz-estudo` (papel azul técnico do
blueprint, Space Grotesk na interface e JetBrains Mono só nos nomes de arquivo, fios da árvore, carimbo "salvo").

## O desenho
**Dados (Prisma/Mongo, aditivo — `db push` no deploy):**
- `Estudo { id, ownerId, titulo, arvore Json /* NoEstudo[] */, rev Int, status String /* rascunho | em_revisao |
  revisado | publicado — gancho da peça 2 */, createdAt, updatedAt }`, índice `[ownerId, updatedAt]`.
  `NoEstudo = { id, tipo: modulo|licao|pasta, titulo, filhos, revisao?: pendente|agentes|professor }` (os tipos de
  `lib/estudo/tipos.ts`). Pastas só dentro de lições (e de outras pastas); lições só dentro de módulos.
- `EstudoArquivo { id, estudoId, noId, nome, tipo: texto|diagrama|aula|codigo|imagem|documento, conteudo String?,
  lang?, ref Json? /* { studio: id } | { research: id } */, origem: chat|voce, conversaId?, mensagemId?, chave String?,
  createdAt }`, índice `[estudoId, noId]`. `chave` = dedupe do salvar automático (a mesma mensagem não salva duas
  vezes o mesmo bloco).
- `Conversation` ganha `estudoId?` e `noId?` (a lição onde a conversa está salvando agora).
- Editar a árvore usa `rev` (como a `Cartolina`): quem grava com `rev` velho recebe conflito e relê.

**Criar pelo chat:** ferramenta do harness `criar_estudo` (registrada só com a flag): recebe o pedido, um modelo
barato propõe a árvore (3–6 módulos, 2–5 lições cada), o servidor cria o `Estudo`, liga a conversa atual à primeira
lição e devolve um cartão "Abrir o estudo". Também: um botão **"Virar estudo"** nas conversas que o gatekeeper já
marca como `estudavel`. Ferramentas irmãs: `mover_para_licao` (a conversa passa a salvar em outra lição: "põe isso em
Sistema Nervoso") e `criar_licao`.

**Salvar automático (depois de cada turno, no mesmo ponto do `blueprintDoTurno` em `lib/agent/runChatTurn.ts`):**
se a conversa tem `estudoId`, o servidor tira da resposta e grava em `EstudoArquivo`, no `noId` da conversa:
1. cada artefato do Studio que o turno gravou (`meta.bloco {studioKind, artifactId}`) → arquivo com `ref.studio`
   (diagrama, aula, imagem, caderno…);
2. cada bloco ```mermaid → `diagrama`; cada bloco de código → `codigo` (com `lang`);
3. o TCC/documento do turno (`ResearchWork`) → `documento` com `ref.research`;
4. TEXTO: só quando a resposta é um DOCUMENTO (tem título e ≥ 600 caracteres) ou quando a pessoa pede ("salva
   isso", "faz um resumo"). Resposta comum de conversa não vira arquivo — a conversa inteira já aparece na lição.
Nomes: o título do bloco/artefato, ou um nome curto gerado do conteúdo; repetido ganha "-2".
Falha no salvar NÃO derruba o turno (como o blueprint hoje).

**A sala (`components/estudo/SalaEstudo`, a da prévia, ligada aos dados):**
- Sidebar principal → "Sala de Estudos" lista os estudos (gavetas por dia) + "Novo estudo".
- Coluna da árvore (300 px): fios, número de módulo/lição, marca de revisão, arrastar pra mover, menu do nó
  (renomear, nova lição/pasta, apagar — apagar lição com arquivos pede confirmação e manda os arquivos pra lição de
  cima/"sem lugar", nunca apaga artefato do Studio).
- Arquivo aberto em abas: texto/diagrama/código pelo `ChatMarkdown`; aula; imagem; documento abre o editor do TCC;
  artefatos do Studio abrem pelo que já existe (`abrirDocumento`).
- A conversa da lição (360 px): o chat de sempre da Aura, preso à conversa do estudo, com "Salvando em Módulo ›
  Lição"; escolher uma lição na árvore muda onde ela salva. Várias conversas por lição: uma lista curta no topo da
  conversa ("Nova conversa nesta lição").
- Aba **Blueprint** dentro do estudo: a prancha de hoje (`PranchaBlueprint`) da conversa aberta.
- Celular: árvore por botão, conversa por cima (como a prévia).

**Flag runtime `ESTUDO_ARTEFATO`** (servidor) e a leitura dela no cliente pela rota de config já usada pelas flags
runtime. Desligada = a Sala de Estudos de hoje, intocada. Ligada = a sala nova. (#934: a entrada "Estudos antigos" saiu,
a pedido do dono; os blueprints antigos não abrem mais por ela.)

**Dados antigos:** sem migração automática. "Virar estudo" numa conversa antiga cria o estudo e importa os
artefatos já gravados nela (os `meta.bloco` das mensagens) para a primeira lição.

## Restrições
- Prisma/Mongo aditivo; o `.env` local é o Atlas de PROD — nada de logar no app local; teste de rota com dados
  simulados e a prévia `/zz-estudo`.
- Testes em vitest (jsdom) como o resto do repo; `tsc` limpo (rodar com `NODE_OPTIONS=--max-old-space-size=8192`
  com o servidor de dev ligado).
- O harness: uma chamada de modelo a mais só na criação (a árvore); o salvar automático é por CÓDIGO (extração), sem
  LLM por turno.

## Decisões que tomei (dono, confira)
1. Texto só vira arquivo quando é documento (título + ≥ 600 caracteres) ou quando você pede — pra não inundar a árvore.
2. A conversa salva sempre na lição em que está; o agente só troca de lição quando você pede ("põe em…"). Classificar
   cada turno sozinho fica pra depois, se fizer falta.
3. Sem migração dos estudos antigos; "Virar estudo" importa uma conversa antiga quando você quiser.
4. Pastas só dentro de lições.
5. O Blueprint vira uma aba dentro do estudo.

## Compartilhar (decidido com o dono: o estudo é COMPARTILHADO)
Mesmo desenho do quadro compartilhado de hoje (`lib/cartolina/access.ts`, `lib/estudos/convites-board.ts`), com
modelos próprios:
- **Papéis:** `dono` (= `Estudo.ownerId`), `editor`, `leitor` — `EstudoMembro { estudoId, userId, papel }` (único por
  par). O acesso passa pelas funções PURAS de `lib/cartolina/access.ts` (`papelDe`, `podeLer`, `podeEscrever`,
  `podeAdministrar`) — toda rota do estudo decide por elas; sem papel = 404.
- **Convite nominal:** `ConviteEstudo { estudoId, deId, paraId, papel, status: pendente|aceito|recusado }`, aceitar
  numa transação que cria o membro (nunca rebaixa quem já é membro), como o `ConviteBoard`. O convite chega em
  Mensagens/notificação como os do quadro.
- **O que cada um faz:** leitor vê a árvore e abre os arquivos; editor também edita a árvore, move e cria arquivos e
  conversa no estudo; só o dono convida/remove gente, apaga o estudo e (peça 2) manda revisar e publica.
- **Conversas:** cada pessoa tem as SUAS conversas dentro do estudo (`Conversation.userId` = quem conversa); os
  ARQUIVOS que elas geram são de todos. `EstudoArquivo` ganha `autorId`; a árvore mostra quem criou.
- **Ao vivo:** a sala relê a árvore e os arquivos a cada 5 s enquanto está aberta (e na volta do foco); edição da
  árvore com `rev` (conflito → relê e reaplica). Cursores ao vivo ficam fora desta peça.
- **Quadros compartilhados antigos:** continuam abertos pela seção "Em grupo" (na lista e na sidebar) e pelos links de convite (#934).
- **Na sidebar:** os estudos dos outros em que você é membro aparecem na lista, com o nome do dono.

## Respostas à leitura do construtor
- **Blueprint com a flag ligada:** `blueprintDoTurno` NÃO roda pra conversa que tem `estudoId` (o estudo já guarda o
  que ela gera); conversas fora de estudo seguem como hoje. "Virar estudo" aparece em QUALQUER conversa (não depende do
  `estudavel` nem do `ESTUDO_GATEKEEPER`).
- **Conversas do estudo no chat principal:** continuam na lista de conversas da sidebar, com o nome do estudo; quem
  continua por lá segue salvando na lição dela. `criar_estudo`/`mover_para_licao` valem em todo chat da Aura (estudos,
  modo pesquisa, Escritório).
- **Artefatos do Studio (gerados pelo navegador depois do turno):** a rota de geração do Studio recebe a `conversaId`
  e, se a conversa tem estudo, grava o `EstudoArquivo` com `ref.studio` no próprio servidor, na hora em que o artefato
  nasce (dedupe pela `chave` = id do artefato). O gancho pós-turno cuida só do que está no texto (mermaid, código,
  documento); a `chave` dele = conversa + hash do bloco.
- **Apagar/mover lição:** mover mantém os ids, então conversas e arquivos vão junto. Apagar uma lição manda os
  arquivos pra "Sem lugar" — um balde VIRTUAL no pé da árvore (arquivos com `noId` que não existe mais), fora do curso
  — e as conversas dela ficam sem lição até a pessoa escolher ("Escolha onde salvar" no topo da conversa); enquanto
  isso, nada é salvo.
- **Flag no cliente:** rota própria pra `ESTUDO_ARTEFATO` (não há rota geral de flags runtime).

## Deixado pro construtor
O nome das rotas da API, o componente exato do chat na coluna da direita (reusar o motor do chat de sempre), o modelo
barato que propõe a árvore, o formato do cartão "Abrir o estudo", a ordem das fatias do plano.
