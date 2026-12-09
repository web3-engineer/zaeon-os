# Sala de Estudo: painéis que expandem e minimizam, engrenagens de circuito e chat direto com quem estuda junto

Data: 08/12/2026 · Pedido do dono · Branch `claude/friendly-chandrasekhar-1da6d5`

## Por que

A Sala de Estudo (`components/estudo/SalaEstudo.tsx`, o estudo aberto do #930/#936) é onde as pessoas vão **passar muito
tempo**: estudando, conversando, fazendo projetos juntas. O dono quer que ela seja **agradável de olhar por horas**, com
uma fluidez visual mais criativa, e que conversar com quem divide o estudo seja tão direto quanto no chat do Facebook.

Três pedidos dele, nas palavras dele resumidas:

1. O painel da **esquerda** (a árvore do estudo: 1, 1.1, 1.2…) e o da **direita** (Compartilhar, Conversa) têm que
   **expandir e minimizar**, e o minimizado tem que ser **diferente** (não só sumir).
2. As ligações da árvore "ainda estão muito simples": cada número ganha uma **engrenagenzinha girando**, e as engrenagens
   se ligam por um **fiozinho de energia**, aberto e minimizado.
3. O chat com a pessoa: a **fotinha dela fica lá em cima**; clicou, abre um **chat minimizável no canto**, como o widget
   antigo estilo Facebook (`LoungeChatWidget`, removido no commit `edb0d4b`).

## Decisões do dono (08/12)

- **Chat = mensagem direta (A)**: a mesma conversa privada das Mensagens (aba Mensagens do lab), não uma conversa presa
  ao estudo. Ele aceitou que isso exige ligar `MENSAGENS=1` em produção (a aba Mensagens passa a aparecer para todos).
- **Chat como descrito**: todos os membros do estudo no alto, bolinha verde para quem está com o estudo aberto agora;
  clicar abre a conversa **direto, sem convite**; várias janelinhas lado a lado; minimizada mostra as não lidas.
- **Engrenagens: estilo B · Circuito** (esboço `.superpowers/brainstorm/…/content/engrenagens.html`): engrenagem metálica
  com brilho, fio como trilho de placa de circuito (cantos chanfrados), **faíscas andando** no trilho. Ciano = lição
  feita (gira devagar, faísca corre), âmbar = onde está agora (gira mais rápido), apagado = falta (parado, fio pontilhado).
- **Painéis: 3 tamanhos (minimizado · normal · expandido) por botões E borda arrastável (C)**, com o tamanho lembrado
  por pessoa (esboço `paineis-v3.html`). Minimizada, a árvore vira a **coluna de engrenagens**; minimizada, a conversa vira
  uma **tira** com a Aura, as fotos das pessoas e o Compartilhar.

## Objetivos

1. Painel da árvore e painel da conversa com 3 tamanhos, botões e borda arrastável; o meio (arquivo aberto) fica com o resto.
2. Árvore com engrenagens de circuito e faíscas, aberta e minimizada, refletindo o progresso de cada pessoa.
3. Fotos dos membros do estudo no cabeçalho, com presença ao vivo.
4. Janelinhas de chat direto (Mensagens) no canto da sala, minimizáveis, várias ao mesmo tempo.
5. Ligar as Mensagens em produção ao final.

## Não-objetivos

- Celular (< 768 px): continua como hoje (árvore pela gaveta "Lições", conversa em tela cheia). As engrenagens aparecem
  na gaveta também (é o mesmo `painelArvore`), mas os 3 tamanhos e a borda arrastável são só de computador.
- A árvore na sidebar do lab (`arvoreNaSidebar`) não ganha os 3 tamanhos (a sidebar já tem o recolher dela); ganha as
  engrenagens.
- Chat em grupo do estudo, voz, chamada de vídeo. O widget é só mensagem direta 1 a 1.
- Widget global no app inteiro: as janelinhas vivem **dentro da Sala de Estudo** (é o pedido). A conversa continua
  acessível pela aba Mensagens fora dela.
- Mudar o visual das Mensagens (bolhas, campo): o widget reaproveita o que existe.

## Anti-objetivos (falhou mesmo que "funcione")

- Animação que pesa: a sala fica aberta por horas; não pode esquentar o notebook nem travar a rolagem.
- Movimento que cansa ou distrai: tem que ser calmo. Quem pede menos movimento no sistema (`prefers-reduced-motion`) vê
  tudo parado.
- Perder o que já funciona na árvore: arrastar arquivo para lição, menu do nó, marcas ✓ ▮ ○, aviso "· agora",
  "Sem lugar", foco pelo teclado, alvos de 40 px no toque.
- Abrir conversa privada entre quem **não** divide um estudo (o atalho sem convite não pode virar um jeito de mandar
  mensagem a estranhos).

## Restrições

- Linguagem visual da sala: `components/estudo/estilo.ts` (fundo `#0a2540`, papel `#0d3156`, traço ciano `#7fe0ff`,
  âmbar `#ffd36b`, verde `#7dffb0`, Space Grotesk). Nada de cor nova fora dessa paleta.
- Tempo real é o Pusher (`lib/collab/realtime.ts`); sem as envs, tudo tem que funcionar sem ao vivo (sem bolinha verde,
  conversa relendo como as Mensagens já fazem).
- Mensagens atrás da flag de runtime `MENSAGENS` (`lib/mensagens/flags.ts`); com ela desligada, nada novo quebra.
- Hoje a conversa privada entre pessoas só nasce por convite aceito (`app/api/canal/convites/[id]/route.ts` cria o
  `Canal` com `dmCom`, `acesso: "privado"`).
- `GET /api/estudo/[id]/pessoas?membros=1` é só do dono e não traz o próprio dono nem foto.

## Abordagens consideradas

**Janelinha de chat**
- *Ressuscitar o `LoungeChatWidget`* (1.242 linhas, heroicons, framer-motion, IA misturada): descartado, está
  desatualizado e foi removido por isso.
- *Janela nova, no visual do antigo, por dentro a conversa das Mensagens* (**escolhida**): reaproveita
  `components/mensagens/Conversa.tsx` (bolhas, "digitando…", lida, anexos, Pusher `private-canal-<id>` com reserva por
  releitura) dentro de uma moldura flutuante.

**Abrir a conversa sem convite**
- *Rota nova que acha ou cria o `Canal` privado entre duas pessoas que dividem um estudo* (**escolhida**).
- *Mandar convite automático*: descartado, o dono quer que abra direto.

**Bolinha verde (presença)**
- *Canal de presença do Pusher por estudo, igual ao do board compartilhado* (**escolhida**).
- *Deduzir pela releitura de 5 s*: descartado, atrasa e pesa no servidor.

**Engrenagens e fios**
- *Um SVG só por cima da árvore, medindo as posições*: descartado, quebra ao rolar, arrastar, abrir/fechar nós e mudar a
  largura.
- *Cada linha desenha a sua engrenagem e o seu pedaço de fio* (**escolhida**): a altura variável das linhas (pastas,
  arquivos) não importa; o desenho acompanha o DOM sozinho.

## Como funciona

### 1. Painéis (computador, ≥ 768 px)

- **Expandido é só mais largo** (decisão minha, revisão): cabe o título inteiro e os arquivos de cada lição sem cortar. O
  "quem estudou junto" que aparecia no esboço `paineis-v3.html` **não entra** — o progresso dos outros não é exposto hoje
  (`User.progressoEstudos`, a rota de progresso só grava) e mostrá-lo é uma decisão de privacidade à parte.
- Estado por painel: `"mini" | "normal" | "expandido"` + largura em px (para o ajuste fino). Guardado em
  `localStorage` (`zaeon.sala.paineis`) — por aparelho, por pessoa (é o navegador dela), igual para todos os estudos.
- **Árvore**: mini = 56 px; normal = 300 px (o de hoje); expandido = 45% da largura da sala (mín. 420 px).
  **Conversa**: mini = 48 px; normal = 360 px (o de hoje); expandido = 50% (mín. 480 px). O meio nunca fica com menos de
  320 px: se não couber, o painel que está sendo expandido para no limite.
- **Botões**: no topo de cada painel, três botõezinhos (minimizar · normal · expandir), com `aria-pressed` e rótulo.
  No mini, um `»` / `«` volta ao normal.
- **Borda arrastável**: uma alça fina (linha ciano) na borda interna de cada painel, `cursor: col-resize`, arrastar
  com ponteiro (pointer events). Arrastou abaixo de 140 px → mini; duplo clique → normal. Pelo teclado: a alça é
  focável (`role="separator"`, `aria-valuenow`), setas mudam 16 px.
- A transição de largura é animada (~180 ms) e desliga com `prefers-reduced-motion`.
- O botão "Conversa" do cabeçalho continua: fecha/abre a coluna como hoje. Aberta, ela respeita o tamanho guardado.

**Árvore minimizada**: a coluna de engrenagens — só módulos e lições (sem pastas nem arquivos), em ordem, ligadas por um
trilho vertical com faíscas. Módulo = engrenagem maior com o número dentro; lição = menor. Passar o mouse/focar mostra
"2.1 Memória L3"; clicar escolhe a lição (como clicar na árvore aberta), sem expandir o painel.

**Conversa minimizada**: uma tira vertical com: ✦ (abre a conversa da Aura no normal), as fotos dos membros (as mesmas do
cabeçalho; clicar abre o chat direto) e o Compartilhar (se a pessoa pode administrar).

### 2. Engrenagens de circuito (árvore aberta e minimizada)

- Componente `EngrenagemCircuito` (SVG inline): engrenagem de 8 dentes (lição) ou 10 (módulo), preenchimento metálico
  (gradiente radial da cor do estado até o fundo), contorno da cor do estado, halo suave quando feita/agora.
- Estado vem do que já existe: `estadoDa(id)` (`feita` / `agora` / `depois`) — o progresso **de quem está olhando**. Módulo: `feita` se todas as lições
  dele estão feitas; `agora` se contém a lição atual; senão `depois`. Pastas não têm engrenagem (seguem com o ícone de
  pasta, ligadas pelo fio).
- Giro: feita = 9 s/volta; agora = 4 s/volta; depois = parada. Irmãos alternam o sentido (parece engrenado).
- A engrenagem fica **ao lado do número** (antes dele, no lugar da `MarcaLicao` ✓ ▮ ○ — a marca continua acessível como
  texto para leitor de tela; visualmente, a cor da engrenagem diz o estado).
- **Fios**: substituem as linhas de CSS de hoje (`.z-fios` + `::before`). Cada `li` desenha: o trecho vertical do tronco
  (até a sua linha, e até o fim se não é o último irmão) e o cotovelo **chanfrado** (45°) até a sua engrenagem. Cor do
  trecho = estado do nó de destino. Fio de `depois` = pontilhado, parado.
- **Faíscas**: pontinhos com brilho que andam pelo trilho (CSS: gradiente que se move no trecho, ou um pequeno elemento
  com `offset-path`). No ciano, devagar; no âmbar, mais rápidas. Do "feito" até o "agora" a energia corre; depois do
  "agora", não.
- **Desempenho**: só `transform`/`opacity`/`background-position` animados (composição na GPU); animações pausam com a
  aba escondida (`visibilitychange` → classe que põe `animation-play-state: paused`) e somem com
  `prefers-reduced-motion`. Árvores grandes: faíscas só nos trechos visíveis (`IntersectionObserver` ou
  `content-visibility`), engrenagens sempre.
- Tudo que já existe na linha continua igual: arrastar arquivo, menu do nó, foco, `z-alvo` no toque, "· agora".

### 3. Fotos e presença no cabeçalho

- **Rota nova** `GET /api/estudo/[id]/gente` (qualquer membro; estranho = 404): dono + `EstudoMembro`, cada um com
  `{ userId, nome, imagem, papel }`. Não substitui `?membros=1` do Compartilhar.
- **Presença**: canal `presence-estudo-<id>`, autorizado por `POST /api/estudo/[id]/pusher-auth` (só quem tem papel no
  estudo, via `papelNoEstudo`), assinado pela Sala ao abrir o estudo. `user_info` leva **só o nome** (revisão: foto em
  `data:image` estoura o limite do `user_info` do Pusher e a pessoa nunca aparece online — ver o #468 em
  `app/api/canal/pusher-auth/route.ts`); as fotos vêm da rota `gente`. Sem Pusher: fotos sem bolinha.
- No cabeçalho, à direita, antes do Compartilhar: as fotos de **todos os membros menos eu** (até 5; depois "+N"), com a
  bolinha verde de quem está online. Com 1 pessoa só no estudo (eu), nada aparece. Selo de não lidas na foto quando há
  mensagem dela não lida (de `GET /api/mensagens`, item `tipo: "pessoa"` com `chave = userId`).
- Clicar na foto: abre a janelinha com ela (se as Mensagens estão ligadas — `GET /api/mensagens?resumo=2` → `ligado`).
  Desligadas: a foto mostra o nome e não abre nada.

### 4. Abrir a conversa direta sem convite

- **Rota nova** `POST /api/mensagens/pessoa { userId, estudoId }` (atrás de `exigirMensagens()`): confere que **eu e ela
  temos papel no mesmo estudo** (`papelNoEstudo` dos dois); acha o `Canal` privado já existente entre nós (em qualquer
  sentido: `ownerId=eu, dmCom=ela` ou o contrário) ou cria um igual ao do convite aceito (`acesso: "privado"`,
  `membros: []`, `agentes: []`). Devolve o `ItemLista` pronto para a `Conversa`. Não pode criar duas conversas entre as
  mesmas duas pessoas (corrida entre abas: tratar como `semDuplicadas` trata os agentes — fica a mais antiga).
- Fora de um estudo em comum, nada muda: continua o convite.
- **Depois que as duas deixam de dividir o estudo** (alguém é removido, o estudo é apagado), **a conversa continua**
  (decisão do dono, 08/12): vira uma conversa privada como as nascidas por convite. O estudo em comum só é conferido
  para **abrir** a conversa; o acesso dela segue as regras de sempre do canal (`lib/canal/gate.ts`, sem mudança).

### 5. As janelinhas (widget estilo Facebook)

- Componente `JanelasDeChat` montado na Sala de Estudo (só com Mensagens ligadas). Cada janela: barra no topo com foto,
  nome, bolinha verde e "–" / "×"; corpo = `<Conversa item=…>` (sem o "voltar"); largura 320 px, altura 420 px,
  ancoradas embaixo à direita, lado a lado da direita para a esquerda, com 12 px entre elas.
- **Minimizada**: só a barra (com o selo de não lidas). Clicar na barra abre de novo. Minimizada **não monta** a
  `Conversa` (revisão: montada, ela marca como lida sempre que a aba está visível e no fim da conversa — marcaria como lida
  sem a pessoa ver).
- **Visual**: as janelas forçam o modo escuro do app (envolvidas num elemento com a classe `dark`; o Tailwind usa
  `darkMode: 'class'`), assim o vidro das Mensagens (`lib/canal/vidro.ts`) sai escuro e combina com a sala mesmo com o
  app no modo claro. A `Conversa` e a `Bolha` **não mudam** (são as mesmas da aba Mensagens e do Escritório). Decisão
  minha, revisão.
- **Chegou mensagem e não há janela aberta** (estilo Facebook, decisão minha): a barra dela **aparece minimizada**, com
  o selo, sem som. Ao vivo assim: a Sala pega das Mensagens (`GET /api/mensagens`, ao abrir e a cada 60 s) quais conversas
  privadas existem com os membros do estudo e assina o `private-canal-<id>` de cada uma (são poucas). Conversa nova que
  alguém começa comigo aparece na próxima leitura (até 60 s). Nada muda no servidor das Mensagens.
- **Várias**: até 3 abertas; abrir a 4ª fecha a mais antiga. Abrir de novo quem já está aberta só traz o foco para ela.
- Mensagem nova de quem tem janela minimizada: a barra pisca uma vez (sem som) e o selo sobe.
- Quais janelas estão abertas/minimizadas fica em `sessionStorage` (sobrevive a recarregar; não a fechar a aba).
- Não cobre o campo de mensagem da conversa da Aura: com a conversa da Aura aberta no normal/expandido, as janelinhas
  ficam à esquerda dela.
- Leitor (papel `leitor` no estudo) também conversa: a mensagem direta é entre pessoas, não edita o estudo.

### 6. Ligar em produção

- **Antes**: `MENSAGENS` não está ligado no deploy (revisão). Acrescentar em `.github/workflows/deploy.yml` (o `env` do
  passo, a lista `envs:` e o laço que grava o `.env` na VPS, perto da linha 551) e no `docker-compose.beta.yml`, como o
  `FORUM_ESTUDOS`.
- Depois de tudo no ar e conferido com duas contas: `gh variable set MENSAGENS --body 1` + rerun do deploy. Antes disso,
  o widget não aparece (as fotos e a presença sim).
- Efeito colateral conferido: `exigirFlag()` (`lib/canal/server.ts`) abre `/api/canal` com `MENSAGENS` **ou** o
  Escritório; o Escritório já está ligado em produção (`NEXT_PUBLIC_ESCRITORIO_COWORK=1`), então `/api/canal` já está
  aberto hoje — ligar `MENSAGENS` só acrescenta `/api/mensagens` e a aba Mensagens.

## O que fica para quem construir

- Tamanhos exatos de dente, brilho, velocidade das faíscas — afinar olhando o esboço do estilo B.
- Como desenhar o trecho de fio de cada `li` (SVG com `preserveAspectRatio="none"` ou CSS puro), desde que o cotovelo
  chanfrado e as faíscas apareçam.
- Ordem dos PRs (sugestão: 1) engrenagens; 2) painéis; 3) fotos + presença + rota `gente`; 4) rota `pessoa` + janelas).

## Testes

- Unidade: estado do módulo a partir das lições; regras do tamanho dos painéis (limites, mini abaixo de 140 px, meio ≥
  320 px); `POST /api/mensagens/pessoa` (sem estudo em comum → 403/404, existente reaproveitado, sem duplicar, flag
  desligada → 404); `GET /api/estudo/[id]/gente` (estranho → 404); auth da presença; janelas (máx. 3, minimizar, foco).
- Componente: árvore com engrenagens mantém arrastar/menu/foco; reduced-motion sem animação; mini da árvore escolhe a
  lição.
- Ponta a ponta (manual, duas contas): as duas no mesmo estudo, foto com bolinha verde, clicar abre a conversa, mensagem
  chega ao vivo, minimizada mostra não lida, a mesma conversa está na aba Mensagens.
