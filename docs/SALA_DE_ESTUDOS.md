# Sala de Estudos — para onde vamos, o que já existe e como construir

> Documento de passagem (dez/2026). Quem pegar isto implementa por fases, um PR por fase.
> Os protótipos estão em `docs/sala-de-estudos/prototipos/`: abra os `.html` direto no navegador antes de ler o resto.
> Eles são descartáveis (HTML + SVG puro) e servem de referência de forma e de movimento. Não são código de produto.

---

## 1. O objetivo final

**Uma sala de estudos 100% interativa, de onde a pessoa não precisa sair.**
Tudo o que ela precisa para estudar um tema chega até ela dentro da sala: o melhor da internet (artigos, vídeos, livros, fontes) e o melhor das IAs (explicação, esquemas, vídeo gerado, correção, conversa). Ela não abre outra aba para "ir buscar". A sala busca, filtra, organiza e mostra.

Os princípios que vieram das conversas com o dono:

- **Mínimo e automático.** Aperta Play, estuda, responde, progride. Nada de botão de "concluir", contador no topo ou menu que distrai.
- **De baixo para cima.** O começo (Introdução) fica embaixo e o objetivo em cima. A pessoa vê para onde está subindo.
- **Cada tipo de estudo tem a sua cara.** Quem estuda medicina não deve ver uma sala de programador, e quem estuda humanas também não.
- **O Play é a entrada no "modo estudo".** A partir dele a pessoa está estudando: a música entra e os agentes da Zaeon passam a acompanhar (com aviso discreto).
- **O estudo é um feed daquele tema.** Não é um feed geral: é o feed específico do estudo, que a IA gera e a pessoa também alimenta.

---

## 2. A experiência decidida

### 2.1 Entrar ou criar um estudo → o anel

Vale igual para **criar** um estudo e para **entrar** num que já existe.

- A sala abre **direto no anel**. Hoje ela abre em "Arquivos" (`SalaEstudos.tsx`, `useState<Vista>("arquivos")`).
- A **sidebar** começa **recolhida** no canto esquerdo, mostrando só as 4 engrenagens das fases.
- O **topo** fica só com `← Estudos` e `Grupo`. Saem dali:
  - o título do estudo;
  - o progresso "x de y passos";
  - o botão Fechar;
  - o botão Conselho ("os conselheiros não falam assim com o usuário");
  - o "Tirar dúvida". Ele volta depois, como botão fixo.
- A **legenda** de cores sai da tela e fica atrás de um botão pequeno (👁) no canto de baixo.

**O anel.** É a mesma forma do estilo Anéis de produção (`components/estudo/mapa/estilos/Aneis.tsx`), com estas mudanças:

- **No centro:** um **Play grande** com o **título do estudo**. Embaixo vem "Tudo pronto? Vamos estudar." no primeiro acesso, ou "Continuar de onde parou" depois.
- **Anel de dentro = fases. Anel do meio = lições.** O anel de fora fica **incompleto**: são as partes ou tarefas do projeto, e a borda irregular é proposital.
  - **Como os dados são de verdade:** `mapaComPartes` (`lib/estudo/mapa/mapa.ts`) pendura as partes nas **fases 2–4**, nunca no Fundamento nem numa lição. `mapaComTarefas` pendura cada tarefa na parte de mesmo nome ou na fase Final. A rota só devolve tarefas em estudo de grupo (`coletivo`) com `estudoGeradorOn()`.
  - O protótipo pendura as partes em lições só por efeito visual. **Na construção, o anel de fora é desenhado por fase**, em cima do arco da fase, e só aparece quando há partes. Ligar partes a lições exigiria mudar o gerador; isso fica para depois.
- **Posição das fases:**
  - fase 1 (Fundamento) **centrada embaixo**;
  - fase 4 (Final, o objetivo) **centrada em cima**;
  - fase 2 à esquerda, fase 3 à direita.
  - As fases 1 e 4 ocupam o tamanho normal (graus por lição × número de lições). As fases 2 e 3 dividem o que sobra de cada lado, sem sobrepor. A conta está no protótipo, procure "o encaixe".
- **O nome de cada lição fica DENTRO do pedaço:**
  - em negrito, no sentido do raio e sempre de pé (no lado esquerdo, gira 180°);
  - quebra em até 2 linhas e quebra também no hífen ("Anti-" / "hipertensivos");
  - quando o nome é comprido, **encolhe a letra em vez de cortar com "…"**;
  - os nomes de fora do anel saem.
- **Cor** por fase. Uma lição feita fica **mais clara**, com ✓. Não aparece o amarelo de "fazendo agora".
- **Você:** um pontinho pulsante na lição atual.
- **Mouse por cima:** a peça se desloca 6–7 px para fora e o contorno engrossa. Não existe radar nem luz girando. Esse efeito foi testado e o dono recusou.

**A entrada animada.** As peças chegam de fora e **se juntam**, fase por fase, de baixo para cima (1 → 2 → 3 → 4). Cada fase acende a sua engrenagem na sidebar.

### 2.2 Play → o pedaço vira o card → o feed

Protótipo: `prototipos/entrada-e-feed.html`.

1. **Play.** O anel **se desmonta**: as peças e as fases voam para fora. O **pedaço da lição atual vira o card do título**, crescendo do lugar dele no anel até o topo (técnica FLIP).
2. **Card + feed.** O card mostra **só o título**. Embaixo dele vem **o feed com o estudo**, para rolar e estudar. Não existem os rótulos "Sessão de estudo · Fundamento · lição X de Y" nem botão "Concluir e seguir".
3. **O que aparece no feed** (cada item é um "post"):
   - o texto da lição (Aura);
   - a **aula em vídeo**, só nas lições-chave (veja 3.2);
   - **esquemas**;
   - a **pergunta rápida**, que responde na hora se está certo;
   - **o que a pessoa adicionou** (link, artigo, nota, imagem);
   - no fim, **"+ adicionar ao feed"**.
4. **Chegou ao fim do feed:** o card **volta a ser o pedaço** e o anel **remonta**, mostrando a lição feita mais clara e o pontinho na próxima. No topo aparece "x de y feitas · faltam z". Depois ele **desmonta de novo** e o próximo pedaço vira o card. O efeito "remonta e desmonta" serve para mostrar quanto falta.
5. **Clicar no card** volta ao anel.
6. **Modo estudo:** aparece uma pílula discreta, "♪ Rádio Zaeon · conectar Spotify". A proposta é ter também um aviso discreto de que os agentes estão acompanhando (veja 5).

### 2.3 Uma estética por tipo de estudo

Protótipo: `prototipos/esteticas-por-dominio.html`, com uma aba para cada domínio.

O domínio **já existe** e é detectado na criação: `Dominio = "codigo" | "hardware" | "saude" | "pesquisa" | "projeto" | "geral"` em `lib/estudo/gerador/tipos.ts`, gravado no estudo por `criarEstudoGerado`. A rota `GET /api/estudo/[id]/mapa` **já devolve `estudo.dominio`** (por `camposDoGerador`). Escolher a estética é, portanto, só front-end. Estudo antigo, sem domínio, usa `geral`.

Muda **a forma das peças, o centro, a entrada e o movimento**, não só as cores. O dono aprovou todos os seis abaixo.

| Domínio | Fundo | Letra | Cores das fases 1/2/3/4 | Peça | Centro | Entrada | Movimento depois |
|---|---|---|---|---|---|---|---|
| `codigo` (Tecnologia) | **azul `#0a2036` + grade**, o de hoje | mono | `#7fe0ff` `#8a7cff` `#e55fbe` `#ffbe5c` | arco | círculo | voa e encaixa | parado |
| `hardware` | grafite `#0e120f` com pontos de cobre | mono | `#d98b4a` `#6fcf8e` `#9fb3c8` `#f2c84b` | **chip** (cantos de fora cortados + 3 pinos) | **processador quadrado** com pinos | voa e encaixa | sinais correndo pelas trilhas de cobre em volta |
| `saude` | **branco clínico** `#fff → #eef7f5` | arredondada | `#2a9d8f` `#4d96c9` `#e76f51` `#d9a13b` | **cápsula** (comprimido no raio) | núcleo que **respira** | **um pulso** (linha de batimento) desenha e some, e **depois** o anel cresce do centro | só o núcleo respirando; **nada de pulso passando no fundo** |
| `pesquisa` (Humanas e pesquisa) | **papel branco-gelo** `#fbfbf9 → #f1f2ef` | serifada (Georgia), itálico nas fases | `#8c2f39` `#b7791f` `#5c6b3a` `#2f4a6d` | arco com **traço tremido de pena** (feTurbulence) e **hachura** de gravura | círculo duplo a tinta | as peças **são desenhadas** (stroke-dashoffset) | o aro de astrolábio (marcas de grau, I–IV) gira em 240 s |
| `projeto` (Projeto e negócios) | creme `#f1ede6` | pesada, CAIXA ALTA | `#d7263d` `#1b4b9b` `#f4c430` `#1a1a1a` | **lados retos** (anel poligonal), cor chapada, contorno preto grosso | círculo de contorno grosso | **carimbo** (escala 1.5 → 1) | círculo, quadrado e triângulo flutuando no fundo (Bauhaus) |
| `geral` | gradiente pastel | sans simples | `#8b7cf6` `#f59e7b` `#5cc9a7` `#60a5fa` | **pétala** (o anel vira uma flor) | círculo branco com sombra | a flor abre do centro | as pétalas balançam ±1,6° |

Detalhes que valem para todos:

- Nas formas cápsula e pétala, as partes do anel de fora viram **bolinhas**.
- Quando a forma é chip ou lados retos, o anel das fases acompanha a mesma forma. Nos lados retos, a fase leva **vários lados**, um a cada ~22°, porque um lado só atravessaria o centro.
- O card e o feed (2.2) também devem seguir o tema do estudo: papel e serifa em Humanas, branco clínico em Saúde. Isso é proposta, ainda não foi prototipado.

---

## 3. O que já existe

### 3.1 Na `main`

| Peça | Onde |
|---|---|
| A sala (vistas, abre em Arquivos) | `components/estudo/SalaEstudos.tsx` |
| O estudo aberto (topo, árvore, Visor, conversa da lição, Conselho) | `components/estudo/SalaEstudo.tsx` |
| O mapa: título + legenda + seletor de "Visão" + desenho + ficha do nó | `components/estudo/mapa/MapaDoEstudo.tsx` |
| 8 estilos de mapa (Anéis, Bolhas, Circuito, Constelação, **Engrenagens = padrão hoje**, Grafo, Linha, Torres) | `components/estudo/mapa/estilos/`, padrão em `useEstiloMapa.ts` (`ESTILO_PADRAO`) |
| Cores por estado (`feito`/`agora`/`falta`/`falhou`) | `components/estudo/mapa/cores.ts` |
| Formato único do mapa (`NoMapa`, `EstadoNo`, árvore) | `lib/estudo/mapa/tipos.ts`, `lib/estudo/mapa/mapa.ts` |
| Dados do mapa (árvore, domínio, feitas, tarefas) | `app/api/estudo/[id]/mapa/route.ts` |
| Fases do gerador | `FASES = ["Fundamento","Prova de conceito","Produto","Final"]` em `lib/estudo/gerador/tipos.ts` |
| Geração de estudo (esqueleto → estudo → lição, por domínio) | `lib/estudo/gerador/` (adaptadores por domínio em `adaptadores/`) |
| Detecção do domínio pelo tema | `lib/estudo/gerador/dominio.ts` |

#### O 3D na lição, a música e a coluna das lições (24/12/2026)

- **A regra do dono:** a lição sempre mostra do que fala, em 3D quando existe forma física. O arquivo 3D (`KINDS_3D` em `lib/estudo/tipos.ts`: `anatomia`, `molecule`, `cad`) vem antes de tudo na lição (`lib/estudo/passos.ts`).
- **Imagem à direita, leitura à esquerda:** o que se vê (3D, imagem, diagrama, vídeo) fica parado no **palco**, à direita (em cima, na tela estreita), e os cards de texto e pergunta andam à esquerda: responder nunca tira a imagem da tela. Dá para mexer na peça ali mesmo, pequena. Quem separa é `separarPalco`; código e aula continuam como card, e lição sem nada para ver fica com os cards no meio.
- **O anel do estudo fica minimizado** no canto superior esquerdo; clicar no card do título volta ao anel grande. O "Continuar" usa a cor da área, não o âmbar.
- **A peça do corpo** (`components/estudo/Peca3D.tsx`): gira arrastando, diz o nome da parte tocada e separa as partes sem precisar abrir; "Abrir" leva à tela cheia, com a lista das partes. Só a estrutura pedida, isolada. Baixa só os pedaços dela (`lib/anatomia/pedacos.ts`). Os nomes em português ficam em `lib/anatomia/nomesDasPecas.ts`; o que falta lá aparece com o nome do atlas (sobretudo músculos).
- **Em dev** a geometria (~33 MB, fora do git) vem do site no ar, por um rewrite no `next.config.mjs`.
- **A música** (`lib/audio/faixasDeEstudo.ts`): piano, lo-fi, ambiente e chuva, compostas por `scripts/som/musica_de_estudo.py`. O botão ♪ troca ou tira; a escolha fica no aparelho.
- **As lições ficam sempre na coluna da sala**, nunca na sidebar geral do site.
- **O gerador escolhe o que mostrar** (`lib/estudo/gerador/visual.ts`, com a área em `area.ts`): corpo → 3D do atlas; química → molécula; máquinas → peça em CAD; matemática → gráfico, geometria ou simulação; física → simulação com controles; código → o código aceso por partes; engenharia reversa → no máximo 2 visuais simples (o foco é o Ghidra). Cada visual entra no trecho que ele explica e acompanha a pergunta dele no palco.
- **O que o visual não pode fazer:** entregar a resposta (`entregaResposta`; se o nome da estrutura é a resposta, o 3D aparece sem nome; ponto marcado em cima do valor certo sai do gráfico). Os escritos por IA passam por uma segunda conferência.
- **Falta:** os estudos antigos continuam sem visual, e ninguém confere os fatos do texto e das perguntas (só os dos visuais).

#### O resultado da pessoa, as engrenagens e o tempo (24/12/2026)

- **Resumo** (`components/estudo/modo/ResumoDaPessoa.tsx`): o 2º ícone da coluna é uma página só: lições feitas, acertos de primeira e tempo; e, em cada lição aberta, até que card foi, os pontos principais e como foi cada pergunta. "Editar" leva à árvore e aos arquivos de sempre.
- **O resultado mora na conta**, junto do progresso: `User.progressoEstudos[estudo].licoes[lição] = { vistos, total, seg, resp }` (sem mudança no banco). As contas e a página são puras em `lib/estudo/resultado.ts`; vai em lotes por `POST /api/estudo/[id]/progresso { licaoId, resultado }`. Só a própria pessoa recebe o dela. A taxa de acerto conta a 1ª tentativa; refazer não muda.
- **Engrenagens:** só gira a da etapa em que a pessoa está (e a do módulo dela). Feita = acesa e parada; depois = apagada e parada. Em cima, "2/8".
- **O tempo da lição** (`TempoDaLicao.tsx`): previsto pelo tamanho do texto, das perguntas e dos visuais (3 a 60 min). Só conta com a aba à vista; quando acaba, avisa uma vez e não trava nada.

#### A conferência de fatos (24/12/2026)

Toda lição nova passa por uma conferência antes de ser guardada (`lib/estudo/gerador/conferencia.ts`, ligada em `gerarLicao`). O mesmo modelo, pensando um pouco mais, faz papéis separados:

1. **Texto:** dois revisores leem cada parte (um começa pelos fatos, outro pelas contas). Cada erro apontado vai a dois juízes que recebem as duas versões em ordem trocada, sem saber qual é a nova, com provas da Wikipédia (e da busca do servidor) e as fontes da lição. Só entra a correção que os dois escolhem.
2. **Conta errada em exercício:** o exercício é reescrito inteiro, do enunciado à resposta. **Desenho:** é julgado inteiro, porque uma caixa vale para várias setas.
3. **Quiz:** resolvido sem ver o gabarito, duas vezes quando há discordância. Gabarito errado é trocado; pergunta sem uma única resposta certa é substituída ou sai.

O quiz e os visuais nascem do texto já corrigido. Modelo fora do ar ou sem tempo (teto de 3 min) = a lição sai como estava, com `texto:false` no aviso `[estudo-conferir]` do log. `ESTUDO_CONFERIR=0` desliga.

- **Medido em 24/12/2026** (modelo real, 4 lições com 13 erros plantados e 8 gabaritos trocados): 11, 12 e 12 dos 13 erros achados em três rodadas, 8 de 8 gabaritos em todas, nenhuma pergunta boa mexida. Custa de 5 a 25 s por lição.
- **Limites:** não garante zero erro; o resultado varia entre rodadas. O ponto mais fraco são menus e funções de programas (no Ghidra, já trocou uma função inexistente por outra). O arquivo de exemplo de código separado e as legendas dos visuais não são conferidos. Estudos já gerados não passam por ela.
- **Medir de novo:** `scripts/estudo-laboratorio/conferir.mts` roda a conferência em lições salvas do laboratório.

### 3.2 Em andamento, ainda **fora** da `main`

**PR #966** (`claude/estudo-visual-profundo`), aberto. O CI está travado pela cobrança do GitHub, não por erro do código.
- Vistas como ícones à esquerda, Conselho no fim da árvore, "Dúvida" dentro de cada seção.
- Estudo gerado mais profundo: Introdução, capítulos mais longos e **referências reais** (`lib/estudo/gerador/referencias.ts`).

**Laboratório do estudo**, que serve para comparar a geração da main com a nova num tema real. Está na mesma worktree do #966, ainda sem commit:
- `scripts/estudo-laboratorio/` (`rodar.mts`, `relatorio.mts`) e `lib/estudo/laboratorio/`. O desenho está em `docs/superpowers/specs/2026-12-13-laboratorio-estudo-design.md`.
- **Referências:**
  - busca em inglês primeiro;
  - os mais citados do OpenAlex (`searchOpenAlexClassicos`);
  - filtro de fora do assunto e de retratados.
- **Vídeo só nas lições-chave:** os conceitos mais difíceis do estudo inteiro, no máximo 5, nunca ferramenta ou entrega (`lib/estudo/gerador/chave.ts`).
- **Roteiro de vídeo próprio da aula:** problema → ideia → mecanismo → exemplo → erro comum → resumo (`lib/estudo/gerador/roteiroAula.ts`).
- **Curadoria do YouTube** que prefere vídeos com bons comentários (`lib/estudo/gerador/curadoria.ts`).
- Resultado em Deep Learning, main → novo:

  | | main | novo |
  |---|---|---|
  | Palavras | ~10 mil | ~28 mil |
  | Referências | 0 | 55–78 |
  | Esquemas | 14 | 16–21 |

  Os mermaid validados em todas as rodadas.
- **Pendências do laboratório:**
  - a chave `OPENALEX_API_KEY`, que ainda não existe em lugar nenhum;
  - a chave do YouTube de produção, que responde 403. A cobrança do projeto Google está travada; provavelmente nenhuma lição em produção tem vídeo hoje;
  - as lições de código ainda ficam abaixo do tamanho-alvo (~1.570 palavras);
  - o roteiro de vídeo ainda lê números e símbolos crus ("0,7514", "η").

**O Conselho verifica os estudos — fatia V1, o motor** (`lib/estudo/verificar/`, flag `ESTUDO_VERIFICAR`, desligada). O desenho está em `docs/superpowers/specs/2026-12-24-conselho-verifica-estudos-design.md`.
- **O que faz:** quando a IA termina uma lição (e numa varredura a cada 15 min para as antigas e as que ficaram pela metade), o motor lê a lição inteira, separa cada afirmação verificável e cada pergunta do quiz, e põe três membros para votar às cegas:
  - o **verificador** (o modelo principal), com as provas;
  - o **especialista** e o **refutador**, em modelos de **outras famílias** no Hugging Face (`ESTUDO_VERIFICAR_MODELOS`, padrão `zai-org/GLM-5.3` e `moonshotai/Kimi-K3.1-Pro`). O refutador tenta derrubar a afirmação.
- **Os vereditos** (`EstudoAfirmacao.veredito`):
  - `comprovado`, por fonte citada que confere, por conta refeita, ou por acordo de modelos de famílias diferentes;
  - `corrigido`: dois ou mais disseram que é falsa, e a troca passou pelo julgamento às cegas da conferência (`conferirTexto({ apontadas })`);
  - `suposicao`: sem consenso, só no nível alto, com três itens — o que já é conhecido, onde a suposição começa e o teste que a confirmaria. No nível básico não existe: o trecho é reescrito de forma geral e verdadeira;
  - `em_revisao`: a busca caiu, o modelo falhou ou o teto acabou (volta sozinha, até 3 vezes), ou espera gente (lição editada por uma pessoa, pergunta do quiz em disputa: o motor nunca mexe no quiz nem no texto de uma pessoa).
- **As provas:** o *acervo da lição* — até 8 pedidos à Wikipédia por lição, um de cada vez, e os parágrafos de cada afirmação escolhidos localmente (`provas.ts`). A Wikipédia limita o pedido anônimo a cerca de 10 por janela de ~40 s; buscar afirmação por afirmação estoura isso na primeira lição. Busca na web e artigos ficam para o que é central ou é proposta.
- **Tetos** de chamadas de modelo: 80 por lição, 1.500 por estudo por dia, 8.000 por dia (`flag.ts`).
- **Para a tela e o coworking:** cada voto e cada veredito saem como evento `verificacao` no canal do estudo (`canalDoEstudo`), e ficam em `EstudoAfirmacao.votos`.
- **Medição** (`scripts/estudo-laboratorio/verificar.mts --plantas`), em 4 lições de áreas diferentes com 13 erros e 4 suposições plantados, modelos reais: 11 de 13 erros pegos e 4 de 4 suposições reconhecidas na rodada completa; 30 a 40 chamadas e 1 a 4 minutos por lição.
- **Pendências:**
  - repetir a medição depois dos últimos ajustes (acervo da lição, contexto para os membros, encaixe da correção) e medir o nível básico: parou porque a chave do Hugging Face do laboratório ficou sem crédito (402);
  - antes de ligar em produção: criar os índices únicos de `estudo_afirmacoes` e `estudo_verificacoes` (`prisma db push`) e pôr `vars.ESTUDO_VERIFICAR=1`;
  - próximas fatias: V2 a tela (etiqueta, fonte ao toque, progresso), V3 o grafo e a memória (nó `hipotese`), V4 a mesa do Conselho no coworking.

---

## 4. Como construir — fases sugeridas (um PR por fase, atrás de flag)

Flag sugerida: `NEXT_PUBLIC_SALA_ANEL`, desligada por padrão. **Não ligar em produção sem o dono pedir.**

1. **O anel de entrada.**
   - A sala abre no anel e o topo fica limpo (2.1).
   - A legenda vai para o botão 👁.
   - Play + título no centro; fases embaixo e em cima; nomes dentro das peças; entrada que se junta; pontinho de "você".
   - Um componente novo, de preferência separado dos 8 estilos de hoje (o seletor "Visão" sai desta tela). Os dados vêm de `/api/estudo/[id]/mapa`.
2. **As estéticas por domínio.**
   - Um objeto de tema por `Dominio`: fundo, letra, cores, forma da peça, forma da fase, centro, entrada, movimento, enfeites.
   - As 5 formas de peça (arco, chip, cápsula, lados retos, pétala) são funções puras que devolvem o `d` do SVG. Dá para testar com vitest.
   - Ponto de partida: os objetos `TEMAS`, `FORMAS` e `ENFEITES` do protótipo.
3. **Play → card → feed.**
   - O pedaço vira o card (FLIP) e o feed mostra a lição atual em posts: texto, vídeo, esquemas, pergunta, referências.
   - Reaproveitar o que o Visor e o `blocoLegivel` já sabem renderizar (markdown, mermaid, KaTeX).
4. **A passagem entre lições.**
   - O fim do feed marca a lição como feita, pelo mesmo caminho de hoje (`marcarLicao`).
   - O card vira pedaço, o anel remonta com "faltam z", desmonta e a próxima lição abre.
   - Clicar no card volta ao anel.
5. **"+ adicionar ao feed".**
   - A pessoa adiciona link, nota ou imagem ao feed do estudo.
   - Precisa de modelo de dados e passa pelos filtros de sempre: URL segura via `isSafePublicHttpUrl` e nada do aluno em URL.
6. **Modo estudo.**
   - A música (rádio + Spotify).
   - O aviso de acompanhamento dos agentes.
   - Depois: notificações e camadas de level-up, que o dono quer numa etapa seguinte.

### Decisões já tomadas para quem constrói

Estas surgiram na revisão do documento. São decisões de quem escreveu o documento, não do dono; o dono pode mudar.

- **Quem ganha o anel:** só os estudos com as 4 fases do gerador (criados por `criarEstudoGerado`, com `dominio`). Estudo pessoal do chat, prévia de curso, estudo antigo, ou árvore com outro número de módulos, lições na raiz ou nós `pasta` **continuam na sala de hoje**. A fase 1 é um caso especial, não um layout geral.
- **Nada some na fase 1.** Arquivos (árvore + Visor), a conversa da lição, Mapa vivo, Conselho, o documento e o Grupo continuam alcançáveis pelos ícones da sidebar recolhida (`vistasLado`). Só deixam de ser a primeira tela. O "Tirar dúvida" fixo entra na fase 3, junto com o feed. Até lá vale a dúvida dentro do texto do PR #966.
- **Base:** construir depois que o **PR #966 entrar na main**, porque ele reescreve `SalaEstudos.tsx`, `SalaEstudo.tsx` e `Visor.tsx` e cria a lição Introdução. Se precisar começar antes, empilhar sobre a branch do #966.
- **Vídeo no feed (fase 3):** mostrar o vídeo que a lição já tiver (hoje, o arquivo de link do YouTube `ia:<id>:video`). Ligar a aula em vídeo gerada (`chave.ts` + `roteiroAula.ts`, que hoje só rodam no laboratório) ao gerador de produção é uma frente separada.
- **Pergunta rápida (fase 3):** o quiz é salvo como markdown, com o gabarito num `<details>` (`quizEmMarkdown`). O feed lê esse markdown e mostra **uma pergunta por post**, espalhadas pelo feed (não as 5 juntas no fim). Guardar o quiz como dado estruturado é melhoria posterior.

Regras do projeto que pesam aqui:
- Os testes rodam com vitest e só coletam `lib/**`, `app/**`, `components/**` e `infra/**`.
- `tsc --noEmit` deve ficar em 0 erros.
- Não rodar `next build` no ciclo de trabalho.
- Respeitar `prefers-reduced-motion`: sem a montagem animada, o anel aparece já montado.

---

## 5. Em aberto — decisões do dono

1. **Humanas vira um domínio próprio?** Hoje um estudo de humanas cai em `pesquisa`, cuja trilha é um projeto de pesquisa (pergunta, fontes, ensaio), ou em `geral`. Um domínio `humanas` próprio pediria um adaptador no gerador, além da estética.
2. **Cor por dificuldade.** O dono pediu cores que variam com a dificuldade, mas **não existe nenhum campo de dificuldade** nas lições hoje. O protótipo usa cor por fase. Cor por dificuldade exigiria que o gerador gravasse uma nota de 1–3 por lição.
3. **O que a pessoa adiciona ao feed** fica só para ela ou aparece para todos que estudam o mesmo estudo? O estudo coletivo e o Fórum já compartilham o board.
4. **Agentes observando:** o que exatamente é observado a partir do Play e como a pessoa vê isso. A proposta é um aviso discreto, "modo estudo · a Aura está acompanhando".
5. **Música:**
   - A "rádio de antes" não foi encontrada no código. O mais próximo é o toca-discos do lounge do cyberespaço, PR #241.
   - O **Spotify** só toca a música inteira dentro do site para quem tem **Premium** e faz login (Web Playback SDK). Sem login, o player embutido toca só prévias de 30 s.
   - Uma "Rádio Zaeon" própria tocaria para todo mundo.
6. **O ícone da legenda:** o protótipo usa 👁. Confirmar com o dono.

---

## 6. Os protótipos

| Arquivo | Mostra | Reaproveitar |
|---|---|---|
| `prototipos/entrada-e-feed.html` | o anel (tema Tecnologia), Play → o pedaço vira o card → o feed, o fim do feed → o anel remonta ("faltam z") → a próxima lição, o clique no card para voltar, a pílula de música | a conta do encaixe das fases, a FLIP do card (`cardDeVolta`, `viraCard`, `viraPedaco`), o `IntersectionObserver` do fim do feed |
| `prototipos/esteticas-por-dominio.html` | os 6 domínios, cada um com forma, entrada e movimento próprios | `TEMAS`, `FORMAS` (arco, chip, cápsula, faceta, facetas, pétala), `ENFEITES`, `linhas()` + `encolhe()` para os nomes dentro das peças |

Os exemplos de estudo dos protótipos são inventados. Na sala de verdade tudo vem do estudo.

## Criar estudo e chamar os amigos (dez/2026)

- **Um jeito só de criar**: o botão "Novo estudo" (`components/estudo/BotaoNovoEstudo.tsx`, classes `.z-novo` em `estilo.ts`). "Criar estudo em coletivo" saiu; as pessoas entram por dentro do estudo.
- **A bandeja "Chamar seus amigos pra estudar"** mora no cartão de criar (`CartaoMissao.tsx`). Antes de gerar ela só avisa; com o estudo criado, o link de convite aparece sozinho (`LinkDeConvite.tsx`), com "Copiar link" e, no celular, "Enviar". O mesmo bloco está em "Compartilhar" ("Chamar por link"), onde também dá para trocar o link.
- **O link**: `/chamada/<estudoId>?convite=<token>` (`app/chamada/[id]/page.tsx`). Sem login, a pessoa passa pelo login e volta; logada, entra como **leitor** (`PUT /api/estudo/[id]/chamada`) e cai na Sala com o estudo aberto (`?estudo=<id>`, que a Sala lê e tira do endereço).
- **Segurança** (`lib/estudo/chamada.ts`): token assinado com `NEXTAUTH_SECRET` (o mesmo da cartolina, `lib/cartolina/convite.ts`), vale 7 dias, só o dono cria (`POST`), o papel é sempre leitor, e "Trocar o link" troca `Estudo.conviteSalt` e mata os links antigos. O sal nunca sai nas respostas (`semSal` em `app/api/estudo/[id]/route.ts`). Convite que não vale e estudo de outra pessoa respondem igual: 404.
- **Prévia sem login**: `/zz-cartao` (o botão de verdade + o cartão com respostas de mentira).
