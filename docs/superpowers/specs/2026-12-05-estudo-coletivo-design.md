# Estudo coletivo — design

Data: 05/12/2026 · Branch: `claude/estudo-coletivo` · Flag de runtime: `ESTUDO_COLETIVO`

## Intenção (o porquê, nas palavras do dono)
Um "quadro branco de estudos em coletivo na internet". Cada pessoa estuda **sozinha com a IA**, no seu ritmo, sobre um
tema fixo. A IA sabe quanto cada uma domina. Quando **duas (ou mais) chegam ao mesmo ponto**, a IA faz um **teste em
coletivo**, conversando com as duas ao mesmo tempo. Só se passa ao próximo tema quando domina e faz o teste daquele.
"Semelhante aos nossos cursos, mas mais inteligente, mais interativo, mais participativo." Regra do dono: **nunca tirar,
só acrescentar** ao que já existe.

Pesquisa (05/12): não há produto que junte tutor individual + avanço por domínio + teste em dupla quando os níveis se
aproximam. O mais perto é o CollaClassroom (assistente pessoal + assistente do grupo, sem nível/progressão).

## Decisões do dono (conversa de 04–05/12)
1. **A turma é da sala** (não de cada tema): quem entra, participa de todos os temas.
2. **O mentor é pessoa E agente**: quem cria a sala conduz; os agentes (Aura conduz o chat individual; o Examiner aplica os
   testes) estão lá sempre.
3. **Visual: folha de papel branca**, sem malha/grade no fundo. Sai a estética de blueprint (nesta tela; o blueprint de
   hoje continua onde está).
4. **Os quadros de cada tema** usam o layout **C · blocos em grade** (linhas de 1–3 colunas; no celular, uma coluna).
5. **Board principal = o chat individual** com a IA, com tarefas coletivas ao lado.
6. **A IA gera os quadros** com o que o harness já qualifica para estudar sobre o tema que a pessoa iniciou.
7. **O que aparece primeiro é o início do estudo**, não todo o conteúdo: temas à frente ficam escondidos até destravar.
8. **Cada um segue no seu ritmo**; o teste coletivo acontece quando a outra pessoa alcança (a mais rápida volta pra ele).
9. Busca de parceiros de estudo: **depois** (fora desta entrega).

## Metas
- Criar uma sala de estudo coletivo a partir de um tema, convidar a turma por link.
- Cada pessoa: chat individual com a Aura sobre o tema em foco, domínio medido pelo juiz que já existe.
- Avanço com trava: o próximo tema só destrava com **domínio ≥ 0,8 + teste individual aprovado** no tema anterior.
- Teste coletivo automático entre quem passou no mesmo tema, no canal da sala (tempo real), com nota por pessoa.
- Quadro do tema gerado pela IA (blocos em grade), mais as notas e os trechos fixados pela turma, visíveis a todos.
- Atrás de flag de runtime; ligado em prod no fim.

## Não-metas (agora)
- Busca/descoberta de parceiros; salas abertas ao público.
- Editor de mapa mental montado à mão, arrastar/redimensionar blocos com o mouse (a grade C nesta entrega é por
  largura escolhida no bloco; arrastar fica pra depois). Livro como bloco.
- Mudar os cursos (Forja/Árvore Neuronal), o Estudo da peça 1, o blueprint ou o Escritório: nada disso muda de
  comportamento. A sala só **reusa** peças deles.
- Videochamada/voz no teste coletivo (é texto, no canal).

## Anti-metas (falharia mesmo "funcionando")
- A IA responder pelos alunos ou "atropelar" o mentor no canal coletivo.
- Um aluno destravar tema sem ter passado no teste (trava só no cliente).
- O mais rápido ficar travado esperando o colega.
- Nota de teste que o próprio aluno consiga inflar escrevendo instruções na resposta.

## Abordagens consideradas
1. **Sala nova sobre a árvore de habilidades + canal do Escritório (ESCOLHIDA).** Modelo próprio `SalaColetiva` ligado a um
   tópico da `SkillTree` (árvore por tema, cache global), progresso por pessoa no `SkillProgress` que já existe, juiz
   `assessAndUpdate` que já roda no turno do chat (basta mandar `skillTopic`/`skillNodeId`), canal (`Canal`) para o
   coletivo (Pusher, pessoas + agentes, em prod com `NEXT_PUBLIC_ESCRITORIO_COWORK=1`), motor de prova no molde do
   Examiner (`lib/publicacao/exame`). Ganha quase tudo pronto; só acrescenta.
2. **Em cima do Estudo da peça 1** (estudo = sala, lição = tema). O dono preferiu outro caminho: a árvore do estudo é
   de módulos/pastas soltos, não de domínio, e não tem trava nem nível.
3. **Em cima dos cursos (Forja + Árvore Neuronal).** Os cursos são curados com gabarito fixo e a trava é fraca (dá pra
   abrir a próxima lição); exigiria mudar o que existe — contra a regra "só acrescentar".

## Como funciona

### Dados (coleções novas; nenhuma coleção existente muda)
- `SalaColetiva { id, ownerId, titulo, topico, topicSlug, membros: String[], canalId, conviteSalt?, createdAt, updatedAt }`
  — `membros` NÃO inclui o dono. Índices: `ownerId+updatedAt`, `membros`.
- `TesteSala { id, salaId, nodeId, tipo: "individual"|"coletivo", participantes: String[], status, perguntas: Json,
  respostas: Json, notas: Json, comentarios: Json, resultado: Json?, createdAt, encerradoEm? }`
  — status: `aguardando` (só coletivo, esperando todos dizerem "pronto") | `em_andamento` | `aprovado` | `reprovado` |
  `expirado` | `cancelado`. `perguntas = [{ texto, paraId }]`. `resultado` (coletivo) = `{ [userId]: { soma, aprovado } }`.
  Índices: `salaId+nodeId+tipo+status`, `salaId+participantes`.
- `QuadroTema { id, topicSlug, nodeId, blocos: Json, modelo, createdAt }` — `@@unique([topicSlug, nodeId])`: o quadro
  gerado pela IA é **cache global por tema** (como a `SkillTree`); duas salas do mesmo tema dividem o quadro.
- `BlocoSala { id, salaId, nodeId, autorId, tipo: "nota"|"da-conversa", conteudo, largura (1–3), createdAt }` — o que a
  turma acrescenta ao quadro do tema; visível a todos da sala.

### O tema e a trava
- Criar a sala: título + tema → `getOrCreateSkillTree(tema)` (gera ou reaproveita) → `topicSlug`. Cria também um `Canal`
  `{ ownerId, titulo: "Turma · <título>", acesso: "turma", membros: [], agentes: ["aura","examiner"] }`.
- Estado de cada tema **para cada pessoa na sala** (puro, `lib/coletivo/progresso.ts`): parte do `computeStates` da árvore
  (domínio no `SkillProgress`) e acrescenta o teste:
  - `aprovado` = teste individual aprovado naquele tema (TesteSala individual `aprovado`);
  - `liberado` = todos os pré-requisitos `aprovado` (raiz sempre liberada);
  - `pronto_pro_teste` = liberado e domínio ≥ 0,8 e ainda não aprovado;
  - `validado` = passou também num teste coletivo daquele tema.
  - O que a pessoa vê: temas `liberado`/`aprovado`/`validado` + "**+N temas à frente**" (o resto escondido).
- O juiz que já existe (`masteryUpdate`) só sobe domínio de nó cujos prereqs estão `mastered`. Na sala os prereqs também
  precisam de teste aprovado: a sala só manda `skillNodeId` de tema `liberado`, então a trava vale de fato no servidor
  (a rota de começar teste confere `liberado` + domínio ≥ 0,8 no banco).

### Board principal (o chat individual)
- Coluna do meio, folha branca: chat com a Aura (`useAuraChat`, o mesmo do mobile e da conversa da lição), escopo
  `coletivo-<salaId>` por pessoa (o histórico L0/L1 é da pessoa), `agentContext: { activeTab: "sala-de-estudos",
  skillTopic, skillNodeId: <tema em foco> }` — com isso o turno já injeta "onde o aluno está" + guardrail pedagógico, e o
  juiz sobe o domínio. **Nenhuma mudança no runChatTurn.**
- Em cima do chat: o tema em foco (trocável entre os liberados) e a barra de domínio. Com domínio ≥ 0,8: botão
  **"Fazer o teste deste tema"**.
- Cada resposta da IA tem "Fixar no quadro" → vira `BlocoSala` tipo `da-conversa` no tema em foco (visível à turma).

### Teste individual
- 3 perguntas geradas sobre o tema (título + resumo + o que o quadro do tema traz), rubrica 0–2 por resposta, aprova com
  ≥ 4 de 6. Corrigido no servidor uma resposta por vez (mesma blindagem do Examiner: a resposta é dado, nota fora de 0–2
  vira 0, gravação condicional). Tentativas: 3 por tema a cada 24 h. Aplicado num painel do próprio board (pergunta →
  resposta → nota + comentário), não no chat.
- Aprovou → o tema vira `aprovado`, os seguintes destravam e entra a lógica do coletivo (abaixo).

### Teste coletivo
- Ao aprovar o individual no tema N: se outra pessoa da sala também tem N `aprovado`, a sala abre (ou completa) **um**
  teste coletivo `aguardando` do tema N com os participantes: quem acabou de aprovar + os outros que aprovaram N e ainda
  não validaram (se todos os outros já validaram, entra o que aprovou há menos tempo — a mais rápida "volta").
  Máximo 4 participantes por teste.
- O Examiner escreve no canal da sala: quem dominou o quê, e "quando estiverem aqui, escrevam **pronto**". Aparece como
  **tarefa coletiva** no board de cada participante.
- Todos disseram "pronto" → começa: 2 perguntas por participante, cada uma endereçada a uma pessoa pelo nome, em
  sequência no canal. A mensagem do participante da vez é a resposta (a rota do canal desvia pro corretor, como já faz
  com o exame do Examiner); mensagens dos outros seguem como conversa normal (sem turno da IA enquanto o teste roda,
  pra ninguém atropelar). Nota 0–2 por resposta; no fim, resultado **por pessoa** (valida com ≥ 3 de 4).
- Validou → tema `validado` para aquela pessoa + AURA `node_validated` (idempotente, ref `coletivo:<salaId>:<nodeId>`).
  Não validou → nada é tirado; a IA marca o tema para revisão (aparece no board individual). **O coletivo não trava
  ninguém.**
- Aberto há mais de 24 h sem começar/terminar → `expirado`; o próximo que aprovar o tema abre outro.

### Quadro do tema (gerado pela IA)
- Aba "Quadro do tema" no board, folha branca, blocos em grade (largura 1–3). Gerado na 1ª abertura do tema (Gemini via
  o mesmo envelope dos outros geradores; JSON validado) e guardado em `QuadroTema`.
- Blocos gerados: `resumo` (texto), `conceitos` (lista), `exemplo`, `exercicio` (pergunta + resposta que abre no clique),
  `mapa` (mapa mental em ```mermaid mindmap```, renderizado pelo ChatMarkdown que já existe), `buscar` (termos para vídeo
  e leitura → links de **busca** no YouTube/Google Livros; a IA nunca inventa URL).
- Embaixo, o que a turma acrescentou: `BlocoSala` (nota escrita à mão, trecho fixado da conversa), com autor.

### Coluna da turma (direita)
- Quem está na sala e em que tema cada um está (bolinha por tema: liberado/aprovado/validado).
- Tarefas coletivas pendentes (testes `aguardando` em que estou).
- O canal coletivo (mensagens em tempo real via o canal do Escritório; `@aura`/`@examiner` chamam os agentes).

### Entrada e convites
- Lista: na "Sala de Estudos" (lista dos estudos, flag `ESTUDO_ARTEFATO`), uma seção **"Estudos coletivos"** com as
  minhas salas e "Novo estudo coletivo" (com `ESTUDO_COLETIVO` ligada). Sem a flag, nada aparece.
- Página própria `/coletivo/[id]` (tela cheia, como `/estudo/[id]`). Convite: o dono gera um link assinado (o mesmo
  esquema da cartolina, `lib/cartolina/convite`, sal em `SalaColetiva.conviteSalt`, 7 dias); quem abre logado entra na
  sala e no canal. Sem login → `/login` e volta.
- Só o dono gera link e remove gente.

### Rotas (todas `exigirColetivo()` → 404 com a flag desligada; userId sempre da sessão; sem papel = 404)
- `GET /api/coletivo/flag` → `{ ligado }`.
- `GET|POST /api/coletivo` → minhas salas / criar.
- `GET /api/coletivo/[id]` → sala + árvore + estado de cada membro + testes abertos.
- `POST /api/coletivo/[id]/convite` (dono) → link; `POST /api/coletivo/[id]/entrar { token }`.
- `GET /api/coletivo/[id]/quadro?nodeId=` → quadro gerado + blocos da turma; `POST` → acrescentar bloco.
- `POST /api/coletivo/[id]/teste { nodeId }` → começa o individual; `POST /api/coletivo/[id]/teste/[testeId] { resposta }`.
- Canal: `app/api/canal/[id]/mensagem` ganha um desvio (como o do Examiner): canal de sala com teste coletivo aberto →
  `lib/coletivo/coletivo.ts` decide se a mensagem é "pronto", resposta da vez ou conversa.

### Restrições
- Mongo + Prisma: só coleções novas (db push do deploy cria). Campos novos sempre opcionais.
- Flag lida no servidor (`env.ESTUDO_COLETIVO === "1"`), Variable do deploy (deploy.yml + compose **web e worker** +
  `lib/flags/workerEnv.test.ts`), sem Variable = desligada.
- Prompts com dado do aluno delimitado; nota nunca vem do cliente.
- Script do deploy < 20,5 KB.
- Testes no padrão da casa (vitest, fakes de banco, `.test.tsx` pra componente). Prévia sem login em `/zz-coletivo`
  (dados de exemplo) pro visual.

## Calls do construtor (decididos por mim, o dono pode mudar)
- Teste individual: 3 perguntas, ≥ 4/6, 3 tentativas/24 h. Coletivo: 2 perguntas por pessoa, valida com ≥ 3/4, até 4
  pessoas, expira em 24 h.
- Quadro do tema = cache global por tema (barato e igual pra todos); o que é de cada sala fica em `BlocoSala`.
- Os testes moram no board (individual) e no canal (coletivo); o chat individual nunca vira prova.
- Nome na tela: "Estudo coletivo"; código: `lib/coletivo`, `components/coletivo`.

## Respostas à leitura do construtor (05/12, calls meus)
1. **O dono também estuda.** Quem cria a sala é aluno como os outros (chat, testes, coletivo) e, além disso, convida e
   remove gente. "Participantes" = `[ownerId, ...membros]`.
2. **Árvore de reserva não vira sala.** Se `getOrCreateSkillTree` devolver `degraded` (a geração falhou e a trilha linear
   não é cacheada, então os ids mudariam depois), criar a sala dá 503 "tente de novo em instantes". Árvore cacheada é
   estável: os `nodeId` das linhas da sala continuam valendo.
3. **O domínio é da pessoa, não da sala.** O `SkillProgress` é por (pessoa, tema): o que ela demonstrou em outro lugar
   conta aqui. A trava real é o **teste**: a rota que começa o teste confere no banco `liberado` (prereqs com teste
   aprovado NESTA sala) + domínio ≥ 0,8. O `skillNodeId` do chat vem do cliente e só pode subir domínio (que o juiz
   já limita a nó com prereqs dominados) — nunca destrava tema.
4. **A Aura não adianta tema escondido.** O cliente da sala manda um `systemContext` próprio (o servidor já aceita, é o
   mesmo campo do chat do desktop): tema em foco, temas liberados, "não ensine nem cite temas que não estão liberados;
   quando o domínio passar de 80% sugira o botão do teste". O `useAuraChat` ganha opções **opcionais** (`agentContext`
   extra e `systemContext`); sem elas, nada muda pra quem já usa.
5. **O canal da sala não aparece no Escritório.** `Canal` ganha o campo opcional `salaColetivaId String?`; `GET /api/canal`
   passa a pular canais com esse campo (só acrescenta um filtro). A sala é a fonte da verdade da turma: entrar/sair
   atualiza `SalaColetiva.membros` e `Canal.membros` juntos. As rotas do canal exigem `ESCRITORIO_COWORK` ou `MENSAGENS`
   (prod: `NEXT_PUBLIC_ESCRITORIO_COWORK=1`), então `coletivoOn()` = `ESTUDO_COLETIVO === "1"` **e** canal ligado.

## O que fica para depois
Busca de parceiros; mapa mental editável à mão; arrastar/redimensionar blocos; mentor humano aprovar tema
(o `MapaValidacao` humano); credencial Solana por tema validado; virar curso (peça 2) a partir da sala.

## Adendo (05/12): falar dentro do board — balões de fala e áudio

Pedido do dono: "conversar, tanto por chat de voz quanto por mensagem, dentro do próprio board, como aparecendo em
balãozinhos de fala" — como no board de estudos, onde um já vê o outro.

### O que a pessoa vê
- **A roda da turma**, uma faixa no alto do centro do board: o rosto (foto ou inicial) de cada participante, aceso se
  está na sala agora (presença ao vivo), apagado se não. Ao lado, os agentes quando falam (Examiner, Aura).
- **Balões de fala**: o que alguém escreve pra turma sobe num balão em cima do rosto dele por ~8 s (o último texto de
  cada um). Um campo "Falar com a turma…" fica na própria roda (Enter manda).
- **Áudio**: "Entrar no áudio" liga a voz da sala (microfone pedido uma vez, começa FECHADO); "Abrir o microfone" /
  "Fechar o microfone" alterna. Quem está no áudio tem 🎧 no rosto; com o microfone aberto, um anel verde pulsando.
  "Sair do áudio" desliga.

### Como funciona (calls meus)
- **Balão = mensagem do canal da turma.** O campo da roda manda pelo mesmo `POST /api/canal/[canalId]/mensagem` da
  conversa da turma: a mensagem fica no histórico, vale como "pronto"/resposta do teste coletivo, e chega ao vivo pelo
  canal `private-canal-<canalId>`. O balão é só outra forma de mostrar a mesma mensagem (nada duplicado no banco).
- **Presença**: canal `presence-coletivo-<salaId>` (Pusher, auth em `/api/coletivo/[id]/pusher-auth`, só participante;
  `user_info` leva só o nome). A mesma rota autoriza `private-canal-<canalId>` da sala e a caixa de voz da pessoa.
- **Voz = a malha WebRTC do cyberespaço** (`components/cyber/Voz.ts`, perfect negotiation, ≤ 4 conexões por pessoa —
  uma sala pequena). O áudio vai direto entre navegadores. Muda só o SIGNALING: em vez do Colyseus, o servidor repassa
  (`POST /api/coletivo/[id]/sinal { to, data[] }` → evento `rtc` na caixa `private-coletivo-<salaId>-<userId>` de quem
  recebe; o remetente vem da SESSÃO). Sem eventos de cliente do Pusher (não dependem de configuração no painel).
  Os candidatos ICE vão em lotes (~120 ms) pra não estourar o limite de pedidos (bucket `lounge-pos`, 360/min).
- **Quem está no áudio**: `POST /api/coletivo/[id]/voz { on, mic }` publica `voz` na presença; quem já está no áudio
  responde uma vez (`eco`) pra quem acabou de entrar saber. ICE: `GET /api/coletivo/[id]/voz` → STUN público + TURN da
  VPS quando `TURN_URLS`/`TURN_SECRET` existem (`lib/lounge3d/ice`, credencial temporária).
- `Voz.ts` ganha só `preparar()` (pede o microfone antes de falar, pra as conexões abrirem já com a trilha muda);
  nada do cyberespaço muda.
- Tudo atrás da mesma flag `ESTUDO_COLETIVO`. Sem Pusher configurado: sem presença/áudio, e os balões vêm da releitura
  (a conversa da turma segue funcionando por consulta).

### Não-metas desta fatia
Vídeo/câmera; cursores no quadro; gravação do áudio; transcrição da voz em balão.
