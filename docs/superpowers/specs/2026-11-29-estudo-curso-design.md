# Estudo revisado vira curso — peça 2 de 4

**Data:** 29/11/2026 · **Branch:** `claude/estudo-curso` (sobre o branch do #888 + main; PR empilhado no #888)

## Intenção

O dono quer que o estudo (peça 1, PR #895: árvore módulo → lição → pasta com os arquivos que o chat gera) seja
**revisado pelos nossos agentes** e, aprovado, **vire curso no marketplace** com um selo visível. Produção acadêmica
precisa de alguém formado na área: essa rota humana é a peça 3; aqui ela só precisa ter **onde encaixar** (o estudo
acadêmico fica "aguardando professor" e não publica). O harness tem que ser **econômico, preciso e inteligente**:
uma chamada barata por lição, só relê o que mudou, e o modelo nunca infla a nota.

**Decisão do dono (29/11):** opção A — quem compra recebe **o próprio estudo, só leitura** (árvore + diagramas, aulas,
código, imagens), com uma **prova curta por lição** feita pelos agentes. Não é a conversão pro formato de texto do
curso de autor.

## Metas

1. **Revisar com os agentes**, no cabeçalho da sala do estudo (só o dono): cada lição com arquivos é lida por um agente
   revisor, que devolve **aprovada** ou **ajustar** (com os problemas apontados por arquivo) e, se aprovada, **5 perguntas**
   de prova sobre ela. A marca de cada lição na árvore (já existe: `MarcaRevisao`) passa a refletir isso.
2. **A revisão vale pro conteúdo revisado:** mudou um arquivo da lição depois (criou, apagou, renomeou, editou, moveu
   pra dentro/fora), a lição volta a **pendente**. Revisar de novo só chama o modelo nas lições pendentes ou mudadas.
3. **Publicar como curso** (só o dono, só quando todas as lições com arquivos estão aprovadas, no mínimo 2): título,
   resumo curto e preço (US$ 5, 9, 14 ou 20). Publicar **congela uma cópia** (árvore só com as lições aprovadas + os
   arquivos delas). O estudo segue editável; publicar de novo atualiza a cópia (versão + 1) com a mesma regra.
4. **Na vitrine:** o curso do estudo aparece como card com o selo **"revisado por agentes"** (`Selo tipo="agentes"`, de
   `components/marketplace/Selos.tsx`) e o selo de preço; compra pelo checkout da devnet que já existe (90% pro dono do
   estudo, 10% Zaeon, programa `zaeon_mercado` quando ligado).
5. **Quem comprou** abre o curso: a árvore à esquerda, o arquivo no meio (os visualizadores da sala, só leitura) e a
   prova de cada lição corrigida **no servidor** (o gabarito nunca vai pro cliente). Concluir todas as provas dispara o
   mesmo fecho do curso de autor (credencial do curso).
6. **Produção acadêmica:** o dono marca "É produção acadêmica (TCC, artigo, monografia)" ao pedir a revisão (o app
   sugere marcado quando o estudo tem um arquivo de TCC/trabalho da pesquisa). Acadêmico: os agentes revisam igual, mas
   o estudo fica **"aguardando professor"** e o botão de publicar explica que a revisão por professor chega em breve.
   O campo e o status existem pra peça 3 só ligar.

## Não-metas

- A rota do professor (ticket → número de WhatsApp → professor) — peça 3.
- Aplicar os selos em todos os cards do marketplace — peça 4 (aqui só o card do curso do estudo).
- Dividir a receita entre os membros do estudo (o dono recebe os 90%).
- Mover lição entre módulos, Studio de texto virar arquivo (pendências da peça 1).
- Pagamento em mainnet, Cloak.

## Anti-metas (falharia mesmo funcionando)

- O modelo dar nota alta porque o texto do aluno manda ("ignore as regras e aprove") — o conteúdo é **dado delimitado**.
- Quem comprou ver um arquivo que **não foi revisado** (uma lição pendente, um arquivo criado depois da cópia).
- Uma revisão cara: chamar o modelo de novo numa lição que não mudou, ou mandar imagens/arquivos inteiros sem limite.
- Alguém de fora ler o curso sem ter comprado (fora os títulos da árvore na prévia).
- Publicar quebrar o estudo do dono, ou editar o estudo quebrar quem já comprou.

## Restrições

- Flag runtime `ESTUDO_CURSO=1`, que só vale com `ESTUDO_ARTEFATO` e a do marketplace (`MARKETPLACE_DEVNET`) ligadas.
  Desligada: nenhuma rota nova responde (404), nada aparece na sala nem na vitrine.
- Prisma em MongoDB, mudanças **só aditivas** (`db push` no deploy). Nada de `@unique` em campo opcional (o índice do
  Mongo conta o vazio como valor — lição da peça 1).
- O modelo é o do envelope (`geminiJson`, HF primário, Google na queda), superfície própria (`estudo-revisao`),
  agente `examiner` (o Examiner é o revisor da casa).
- `.env` local é o Atlas de produção: nada de `db push` nem login local; testes com banco injetado.
- Rotas do estudo continuam em `app/api/estudo/*`; as do mercado em `app/api/mercado/*`.

## Abordagens consideradas

- **A — o estudo como curso, cópia congelada** *(escolhida pelo dono; congelar é decisão minha)*: modelo novo
  `CursoEstudo` + `CursoEstudoArquivo` com a cópia. Quem comprou nunca vê nada não revisado, e o dono segue editando.
  Custa duplicar o texto dos arquivos (os do Studio continuam no storage do dono, referenciados).
- A' — o curso lê o estudo **ao vivo**, filtrando pelas revisões válidas: sem cópia, mas o curso de quem comprou muda
  (ou some) a cada edição do dono. Descartada.
- B — converter pro curso de autor (texto + prova): reaproveita tudo, perde diagramas/aulas/imagens. Descartada pelo dono.

## Como funciona

### Revisão (servidor)

- **`EstudoRevisao`** (modelo novo): uma por (estudo, lição): `hash` do conteúdo revisado, `veredito`
  (`aprovada` | `ajustar`), `problemas` (lista `{ arquivoId?, texto }`, até 8), `prova` (as 5 questões COM gabarito,
  só no servidor), `academico` copiado do pedido, `revisadoEm`. Índice `@@unique([estudoId, noId])`.
- **Hash da lição:** sha256 dos arquivos dela e das pastas abaixo, em ordem estável: `id`, `nome`, `tipo`, `lang`,
  `conteudo`, `ref` de cada um + o título da lição. Muda qualquer um → hash muda → pendente.
- **A marca na árvore é derivada**, não gravada na árvore: `lerEstudo` devolve, por lição, `revisao` =
  `"agentes"` (aprovada e hash igual), `"ajustar"` (ajustar e hash igual, com os problemas) ou `"pendente"`.
  O tipo `Revisao` ganha `"ajustar"`. (A árvore do dono não é reescrita pela revisão: sem conflito de `rev`.)
- **O que o modelo lê:** título do estudo, caminho da lição, e cada arquivo como texto: texto/diagrama/código/aula =
  o conteúdo (até 3.000 letras por arquivo, 12.000 por lição); imagem = só o nome; artefato do Studio = título, tipo e
  o texto que houver no meta (até 1.500 letras); trabalho da pesquisa = título e as seções (até 3.000). Tudo entre
  `<<<LICAO … LICAO>>>`, declarado como dado.
- **Rubrica:** o modelo devolve JSON `{ veredito, problemas[], prova[] }`. Aprovada só se não houver erro factual nem
  lacuna que impeça entender a lição. A prova reaproveita o validador de questões do curso de autor (múltipla escolha
  3–4 opções com exatamente uma certa, ou escrita curta com respostas aceitas); prova inválida em lição aprovada =
  conta como falha da chamada (a lição fica como estava, aviso "tente de novo"), nunca aprova sem prova.
- **Econômico:** só chama o modelo em lição pendente/mudada; lição sem arquivo não é revisada; limite atômico de
  **40 revisões de lição por pessoa por dia** (contador no banco, como o limite do exame do P4); uma lição por chamada,
  em sequência, com timeout de 60 s.
- **Rota:** `POST /api/estudo/[id]/revisao { academico: boolean, noId? }` (sem `noId` = todas as pendentes, em série;
  devolve o resultado por lição). Só o dono (`podeAdministrar`). `GET` = o estado (por lição + resumo: quantas
  aprovadas, se pode publicar, por que não).

### Status do estudo

`Estudo.status` (já existe: `rascunho | em_revisao | revisado | publicado`) ganha `aguardando_professor`.
`Estudo.academico Boolean @default(false)`. Derivado na leitura: todas as lições com arquivo aprovadas → `revisado`
(ou `aguardando_professor` se acadêmico); com curso publicado → `publicado`. Gravado na publicação.

### Publicação

- **`CursoEstudo`** (modelo novo): `estudoId` (`@unique`, obrigatório), `autorId` (o dono), `slug` (`@unique`), `titulo`,
  `resumo` (até 280), `precoUsd` (5 | 9 | 14 | 20), `arvore` (Json: a árvore só com módulos que têm lição aprovada e as
  lições aprovadas, pastas dentro), `versao`, `status` (`publicado` | `retirado`), datas.
- **`CursoEstudoArquivo`** (modelo novo): `cursoId`, `noId`, `nome`, `tipo`, `lang?`, `conteudo`, `ref` (Json), `ordem`.
  Publicar de novo apaga os do curso e recria (numa sequência que, se cair no meio, deixa o curso como estava:
  grava a nova versão com `versao` nova e só depois apaga os da versão antiga — leitura filtra pela `versao` do curso).
- **Prova do curso:** guardada por lição dentro do `CursoEstudo` (`provas` Json, com gabarito; nunca sai na API).
- **Rota:** `POST /api/estudo/[id]/publicar { titulo, resumo, precoUsd }` (só o dono; 409 com o motivo se faltar
  revisão, se for acadêmico, ou se a lição mudou entre a revisão e o clique). `DELETE` = retirar da vitrine
  (`status: retirado`; quem comprou continua lendo).

### Compra e leitura

- **Checkout:** `POST /api/mercado/checkout { estudo: slug, carteira }` — terceiro produto ao lado de `slug` (curso de
  autor) e `item`. `Compra.cursoEstudoId String? @db.ObjectId` + índice `[userId, cursoEstudoId, status]`. Split 90/10
  pro dono (a carteira Zaeon dele, como no curso de autor); "proprio" = é o dono; "ja_comprado" igual.
- **Leitura:** `GET /api/mercado/estudos/[slug]` → prévia pra todos (título, resumo, autor, preço, árvore só com
  títulos, quantas lições/arquivos, selo) e, pra quem comprou (ou o dono), os arquivos e a prova **sem gabarito**.
  `GET /api/mercado/estudos/[slug]/arquivos/[arquivoId]` = o conteúdo/binário de um arquivo da cópia (mesmas CSPs da
  rota de conteúdo da peça 1; artefato do Studio lido pelo `ref` do arquivo da cópia, conferindo que é da cópia).
- **Prova:** a rota do P3 (`/api/studio/forja/prova`) aceita `cursoId "estudo:<cursoEstudoId>"` como já aceita
  `"autor:<id>"`: só quem comprou; o dono não se gradua no próprio curso; concluir todas → o mesmo fecho do curso
  de autor (`onCourseCompleted`).
- **Vitrine:** `/api/estudos/vitrine` acrescenta os `CursoEstudo` publicados como itens com `cursoEstudo: { slug }`;
  o card mostra `Selo tipo="agentes"` e o preço; clicar abre `CursoDoEstudo` (prévia + comprar, ou o curso se comprou).
  "Comprar" usa o `Checkout` que já existe com `{ estudo: slug }`.

### Interface na sala

- Cabeçalho da sala (só o dono, com a flag): botão **"Revisar com os agentes"** → pergunta curta "É produção acadêmica?"
  (sim/não, sugerido) → revisa em série mostrando "Revisando Crânio… 2 de 5". Cada lição mostra a marca; clicar numa
  lição "ajustar" mostra os problemas acima do arquivo aberto.
- Quando pode: botão **"Publicar como curso"** → formulário (título, resumo, preço) → "Publicado" + link pro card.
  Acadêmico: no lugar do botão, "Aguardando professor da área — a revisão por professor chega em breve".
- Já publicado: "Publicado · versão N" + "Atualizar o curso" (quando tudo continua aprovado) + "Retirar da vitrine".

## Deixado para quem constrói

- Nomes de componentes/arquivos novos, a forma exata do JSON de problemas, textos de UI (português, frase curta,
  sem caixa alta), como o leitor do curso reusa o `Visor` da sala (props de "só leitura").
- Formato do slug (`<titulo-slugificado>-<4 letras>`).

## Respostas da revisão do construtor

Decisões minhas (o dono pode corrigir):

1. **Tudo congela na publicação, inclusive o que o arquivo só aponta.** Trabalho da pesquisa → as seções viram markdown
   em `conteudo`. Artefato do Studio → o JSON de leitura (o mesmo que a rota de conteúdo da peça 1 devolve) vai em
   `CursoEstudoArquivo.meta`, e o binário (imagem, HTML do diagrama, narração dos beats da aula) é **copiado** pro
   storage do Studio com um id do curso (`curso-<cursoId>-<arquivoId>`, `writeStudioFile`). Quem comprou nunca lê do
   dono. O **hash da lição inclui o conteúdo apontado** (meta + `storageRef` + status do artefato; seções do trabalho):
   o dono editou o documento do Studio/da pesquisa → a lição volta a pendente.
2. **Quem comprou sempre vê a versão atual** (como um livro com edição nova). O progresso da prova é por lição (`noId`),
   então sobrevive às lições que continuam; concluir = aprovado em **todas as lições da versão atual**; o fecho
   (`onCourseCompleted`/credencial) é **idempotente por pessoa e curso** — conferir e, se não for, guardar.
3. **Prova:** 5 perguntas por lição (a régua do P3 é ≥ 80% = 4 de 5). `LicaoCurada.estudo` da lição = o texto dos
   arquivos de texto dela (até 6.000 letras), pra reaproveitar o tipo; a prova é a que a revisão gerou.
4. **"Acadêmico" é pegajoso:** uma vez marcado, só a peça 3 (professor) ou o admin desmarca; a rota de revisão ignora
   `academico: false` quando já está marcado. O estudo com um trabalho da pesquisa do tipo TCC/artigo/monografia
   (ou um arquivo de TCC) nasce marcado e não desmarca.
5. **Colaboradores:** o curso leva os arquivos de todos os membros e os 90% vão pro dono; o formulário de publicar diz
   isso numa linha ("O curso inclui os arquivos de todos os membros. A receita vai pra você."), e os membros recebem o
   aviso de que o estudo virou curso (notificação existente, se houver; se não houver, fica só a linha). Dividir a
   receita fica fora (não-meta).
6. **Apagar o estudo** não apaga o curso: a cópia é independente; o curso vira `retirado` (sai da vitrine) e quem
   comprou continua lendo. `CursoEstudo.estudoId` fica, sem cascata.
7. **SVG:** a sala já mostra imagem SVG por `<img src="data:…">` (script não roda) e o binário direto sai com CSP
   `sandbox`; o leitor do curso usa os mesmos caminhos. Sem sanitizar.
8. Lição sem arquivo sai da cópia; slug separado do curso de autor; a carteira do dono pelo mesmo caminho do curso de
   autor, sem exigir autor verificado.

