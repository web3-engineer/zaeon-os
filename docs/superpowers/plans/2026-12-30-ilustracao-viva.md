# Ilustração viva na Sala de Estudos — plano de implementação

> Escrito em 30/12/2026, a pedido do dono. Nada aqui foi construído ainda. Um PR por etapa, tudo atrás da flag
> `ESTUDO_ILUSTRAR` (desligada por padrão). Não ligar em produção sem o dono pedir.

**Objetivo:** o palco da direita passa a mostrar um desenho 3D em corte do assunto, que começa simples e ganha
detalhe conforme a pessoa avança. As camadas mais ricas são desenhadas em segundo plano, enquanto ela estuda, e
entram sem ela ver a troca.

**De onde vem o desenho:** a skill `boraiks/illustrate` (MIT), baixada em
`/Users/donmartinez/Documents/Projects.nosync/illustrate`, no commit `6f4b1f7` (29/12/2026). Lida, ainda não executada.

---

## 1. O que a skill é, medido no código dela

- **A IA só escreve um arquivo de dados** (JSON, formato `illustrate/1`): peças, passos, rótulos, fluxos, fatos com
  fonte. Um construtor em Python (`scripts/build.py`, só biblioteca padrão) confere e monta **um HTML único**, que
  funciona sem internet (three.js e a fonte vêm embutidos). A IA nunca escreve HTML nem código de desenho.
- **Uma página aceita ser pequena:** de 1 a 16 peças, de 4 a 6 passos, e as caixas laterais podem ficar de fora
  (`"facts": "offline"`). Os modelos de partida (`starters/`) têm 4 a 9 peças; os exemplos prontos, até 16. É isso que
  permite as camadas.
- **A página pode ser comandada:** abre fechada (`#shut`), num passo (`#step=3`), e tem funções prontas
  (`window.__illustrate`: `goStep`, `setCut`, `setView`, `pin`). Ela avisa quem a enquadra quando terminou de
  desenhar (`postMessage {illustrate:'drawn'}`) ou quando falhou.
- **Em cada passo, o que não é assunto fica apagado** (`steps[].zone`). É o destaque que a nossa regra pede: o
  visual acompanha o que está sendo dito à esquerda.
- **Português já existe** nos textos fixos (`assets/runtime/words.json`, chave `pt`).
- **Prontos para usar:** 12 assuntos em `examples/` (coração, olho, motor a gasolina, motor a jato, submarino, bomba
  d'água, furadeira, aspirador, chaleira, liquidificador, secador, ventilador em duto) e medidas publicadas de 18
  partes do corpo (`reference/measures.json`).

**Limites declarados pelo autor:** desenha coisas, não ideias; não desenha pessoas nem animais inteiros; uma página
nova leva de 10 a 25 minutos de um modelo capaz; nenhuma página foi revisada por médico ou engenheiro.

**Riscos que são nossos:**

| Risco | Como o plano trata |
|---|---|
| Código de terceiro com uma semana de vida | Cópia fixada no commit lido, auditada antes de rodar, num contêiner sem rede |
| `quotes.py` e `look.py` abrem endereços e navegador | Não entram no serviço. As fontes passam pelo nosso caminho (`isSafePublicHttpUrl`) |
| A página é HTML com script | Sai em iframe isolado, com a mesma política de `lib/estudo/csp.ts` |
| A página foi feita para 1280×800; no palco o texto dela fica ilegível | Modo palco: só o desenho; os nomes das peças são nossos. A página inteira fica no "Abrir" |
| Custo: cada camada é uma rodada longa do Claude | Acervo (cada assunto é desenhado uma vez), teto diário e medição antes de ligar |
| Rótulo do desenho pode entregar a resposta do quiz | Mesma trava de hoje (`entregaResposta`); na pergunta, os rótulos somem |

---

## 2. O desenho da solução

### 2.1 Dois movimentos diferentes, que juntos dão o efeito pedido

**Revelar** (instantâneo, sem IA): dentro de uma mesma página, cada card da lição põe o desenho num estado.

| Momento da lição | Estado do desenho |
|---|---|
| Card do título | Fechado, só o lado de fora (a "arte inicial") |
| Primeiro texto | O corte abre |
| Texto sobre uma parte | O passo daquela parte: ela acesa, o resto apagado |
| Pergunta | A parte em destaque, sem nomes na tela |
| Fim da lição | Tudo funcionando, com o controle liberado |

**Aprofundar** (em segundo plano, com IA): o mesmo assunto ganha camadas, cada uma um arquivo de dados válido e
maior que o anterior, com as mesmas peças mantendo o mesmo `id`.

| Camada | O que tem | Quando fica pronta |
|---|---|---|
| C0 · arte inicial | 4 a 6 peças, forma de fora, 4 passos curtos, sem caixas | Antes da 1ª lição abrir |
| C1 · por dentro | 8 a 12 peças, corte, todos os rótulos | Durante a 1ª lição |
| C2 · funcionando | Movimento, fluxos, 5 a 6 passos, controle e medidor | Durante as lições do meio |
| C3 · completa | Lupas, caixas e curiosidades com fonte conferida, proporções medidas | Antes da fase final |

A lição diz a camada mínima de que precisa. Se a camada ainda não chegou, o palco mostra a anterior: a pessoa nunca
espera e nunca vê um aviso de "gerando".

### 2.2 A troca que a pessoa não vê

- A camada nova carrega num segundo iframe, escondido, e só conta como pronta quando avisa `drawn`.
- A troca acontece **na passagem de um card para o outro**, com a mesma vista (ângulo copiado por `setView`), em
  fusão curta. Nunca enquanto a pessoa está girando ou tocando o desenho.
- Com "menos movimento" ligado no aparelho, troca seca.

### 2.3 As peças do sistema

```
estudo criado ──► assunto central do estudo ──► fila estudo-ilustrar
                                                   │
                     ┌─────────────────────────────┤
                     ▼                             ▼
              está no acervo?                 autor (Claude, pelo gateway)
              sim: usa na hora                escreve o JSON da camada
                                                   │
                                                   ▼
                                          serviço ilustrador (Python, sem rede)
                                          confere e monta o HTML
                                                   │
                                                   ▼
                                    acervo: assunto + idioma → camadas prontas
                                                   │
                                                   ▼
            lição (arquivo kind "ilustracao") ──► palco: iframe isolado + ponte
```

- **Acervo:** um assunto ("coração humano", "motor a quatro tempos") é desenhado uma vez e serve a todos os estudos.
- **Serviço ilustrador:** contêiner novo no molde de `infra/rea-engine` (Dockerfile + `bridge.mjs` + `compose.yml`),
  com a cópia fixada da skill. Sem acesso à rede, disco só de leitura, pasta de trabalho temporária, prazo e teto de
  memória. Roda `start.py`, `build.py --unopened`, `measures.py` e as consultas de seção.
- **Autor:** `lib/ilustracao/autor.ts`. Um laço curto: escreve o JSON → manda conferir → lê as mensagens do
  construtor → corrige. Teto de rodadas por camada. Usa `gerarForte` de `lib/estudo/gerador/modelo.ts`.
- **Ponte:** ~30 linhas acrescentadas ao HTML depois da montagem. Ouve mensagens só do `window.parent` e chama as
  funções da própria página. É o que deixa a sala comandar um iframe isolado.

### 2.4 Caminhos considerados

| Caminho | Por que não |
|---|---|
| Instalar a skill e deixar um agente gerar a página inteira a cada lição | 10 a 25 min por lição, custo repetido, e a pessoa esperaria |
| Uma página completa só, com as camadas feitas escondendo peças | A 1ª lição esperaria a página inteira; esconder peça não está na interface da página |
| **Camadas como arquivos crescentes + acervo + revelação por card** (escolhido) | A arte inicial sai rápido, o detalhe chega em segundo plano, e cada assunto custa uma vez |

---

## 3. Regras que valem em todas as etapas

- Flag `ESTUDO_ILUSTRAR` desligada por padrão; passa por `.github/workflows/deploy.yml` e `docker-compose.beta.yml`
  (web **e** worker), como `ESTUDO_VERIFICAR`.
- O serviço ilustrador nunca abre endereço da internet. Fonte de fato só entra depois de passar por
  `isSafePublicHttpUrl` e pela conferência que já existe (`lib/estudo/gerador/conferencia.ts`).
- HTML do desenho só é servido com a política de `CSP_HTML` (`lib/estudo/csp.ts`) e em
  `<iframe sandbox="allow-scripts">`, sem `allow-same-origin`.
- Nada da pessoa vai para o autor além do tema do estudo. O assunto do acervo é um nome de coisa, nunca texto dela.
- Cor nova na sala usa `C.*` ou `tom(C.x, %)`; a cena 3D nunca mede tamanho zero.
- O visual não entrega a resposta (`entregaResposta` em `lib/estudo/gerador/visual.ts`).
- Avisos de licença mantidos: illustrate (MIT), three.js (MIT), fonte Cabin (OFL 1.1).
- `ANTHROPIC_API_KEY` só no gateway. Nenhum provedor novo.

---

## 4. Etapas

### Etapa 0 — Prova técnica (sem código de produção)

Responde às quatro dúvidas que decidem o resto. Entrega: um relatório curto em `docs/ILUSTRACAO_PROVA.md`.

- [ ] **Auditar os scripts** que o serviço vai rodar (`build.py`, `validate.py`, `start.py`, `measures.py` e os
      módulos que eles importam): confirmar que não abrem rede nem processo. Hoje `subprocess` e `urllib` aparecem
      só em `body.py`, `look.py`, `quotes.py` e `start.py`; ler os quatro.
- [ ] **Montar os 12 exemplos** num contêiner sem rede e medir tempo e memória de cada montagem.
- [ ] **Abrir um exemplo no palco** de `/zz-estudo` dentro do iframe isolado, com `CSP_HTML`. Se a página pedir algo
      que a política barra, anotar o quê.
- [ ] **Provar a ponte:** fechar, abrir o corte, ir ao passo 3, destacar uma peça, esconder os rótulos, copiar a vista.
- [ ] **Um assunto novo em quatro camadas** escrito pelo Claude pelo gateway (sugestão: rim). Medir, por camada:
      minutos, rodadas até passar na conferência e custo.
- [ ] **Decidir com os números:** teto de rodadas, teto diário, e em qual servidor o ilustrador mora (o de modelos
      está cheio até o recálculo dos vetores terminar).

**Segue adiante se:** a página abre no iframe isolado, a ponte funciona e a C0 fica pronta em poucos minutos.

**Feita em 30/12/2026: `docs/ILUSTRACAO_PROVA.md`.** Dá para seguir. Correções que a prova trouxe e que valem daqui em diante:

1. A página não avisa quando desenhou (só no modo de foto). A ponte confere a tinta na tela depois de cada quadro.
2. A camada escondida carrega dentro do palco, com opacidade zero; fora da tela o navegador não a desenha.
3. O estado aponta a peça (`foco`), não o número do passo.
4. `setView` conta a partir da vista de abertura; a ponte guarda essa vista e converte.
5. As camadas têm de sair com o mesmo enquadramento (`view` copiado da mais rica); `continua()` confere isso.
6. No palco, o que não é desenho some por CSS e a folha de 1280 × 800 é ampliada; a cópia da skill fica travada numa versão.

Limites do serviço: 512 MB, 120 s por montagem, uma por vez, até 6 rodadas por camada. O rim em quatro camadas (`docs/ilustracao-prova/`) é o exemplo da Etapa 1.

### Etapa 1 — Ver (sem IA gerando)

O palco aprende a mostrar e comandar uma ilustração pronta. Valor imediato para coração, olho e máquinas.

**Arquivos**
- Criar `lib/ilustracao/tipos.ts`: `EstadoDoDesenho`, `Momento`, `Camada`.
- Criar `lib/ilustracao/estado.ts` (+ teste): card → estado.
- Criar `lib/ilustracao/ponte.ts` (+ teste): o script da ponte e as mensagens.
- Criar `components/estudo/Ilustracao.tsx` (+ teste): o iframe, a troca invisível, "Abrir".
- Criar `app/api/estudo/[id]/arquivos/[arquivoId]/ilustracao/route.ts`: serve o HTML com `CSP_HTML`.
- Mudar `lib/estudo/tipos.ts`: `KINDS_3D` ganha `"ilustracao"`; `RefArquivo` ganha `camada?` e `momentos?`.
- Mudar `components/estudo/Visor.tsx` (`Ver3D`) e `components/estudo/modo/FeedDaLicao.tsx` (`Palco` passa o card atual).
- Mudar `lib/estudo/exemplo.ts`: um exemplo com ilustração, para `/zz-estudo`.
- Criar `public/ilustracoes/` com os exemplos em português (textos traduzidos no JSON, montados na Etapa 0).

**Interfaces**
```ts
// foco: id da peça. A ponte acha, na camada carregada, o passo cuja zona começa por ela (o número do passo muda entre camadas).
export type EstadoDoDesenho = { fechado?: boolean; corte?: number; foco?: string; destaque?: string; rotulos?: boolean };
export type Momento = { trecho?: string; pergunta?: string; estado: EstadoDoDesenho };
export function estadoDoCard(passo: Passo, momentos: readonly Momento[], i: number, total: number): EstadoDoDesenho;
export function scriptDaPonte(): string;                       // entra no HTML depois da montagem
export type Comando = { zaeon: "estado"; estado: EstadoDoDesenho } | { zaeon: "vista" };
```

**Testes que provam a etapa**
- `estadoDoCard`: card do título → `{ fechado: true }`; pergunta → `rotulos: false`; sem momento que case → o
  estado do card anterior (o desenho nunca "volta" sozinho).
- `Ilustracao`: só troca de camada depois do `drawn`; não troca com o ponteiro pressionado; mensagem de outra
  origem é ignorada; `failed` mostra "Não consegui abrir este desenho" e a lição segue.
- Rota: responde com `CSP_HTML` e `X-Content-Type-Options: nosniff`; quem não é do estudo recebe 404.

### Etapa 2 — Desenhar em camadas

**Arquivos**
- Criar `infra/ilustrador/` (`Dockerfile`, `bridge.mjs`, `compose.yml`, `vendor/illustrate` fixado no commit lido).
- Criar `lib/ilustracao/servico.ts` (+ teste): cliente do serviço (`ILUSTRADOR_URL`, `ILUSTRADOR_TOKEN`).
- Criar `lib/ilustracao/autor.ts` (+ teste): o laço escreve → confere → corrige, por camada.
- Criar `lib/ilustracao/camadas.ts` (+ teste): o que cada camada exige e a conferência de continuidade.
- Criar `lib/ilustracao/acervo.ts` (+ teste) e o modelo `IlustracaoAcervo` em `prisma/schema.prisma`.
- Criar `lib/queue/estudoIlustrar.ts` (+ teste), no molde de `lib/queue/estudoGerar.ts`; ligar em `instrumentation-node.ts`.

**Interfaces**
```ts
export type Camada = 0 | 1 | 2 | 3;
export type Montagem = { ok: true; html: string; avisos: string[] } | { ok: false; mensagens: string[] };
export async function montar(json: unknown, a: { rascunho?: boolean }): Promise<Montagem>;
export async function escreverCamada(a: { assunto: string; idioma: "pt"; camada: Camada; anterior?: unknown; userId: string }): Promise<{ ok: true; json: unknown; html: string } | { ok: false; motivo: string }>;
export function continua(anterior: unknown, nova: unknown): { ok: true } | { ok: false; motivo: string };  // nenhum id de peça some
export const chaveDoAssunto = (assunto: string, idioma: string): string;
```
Fila `estudo-ilustrar`: `jobId` fixo `ilu_<chave>_c<n>`, `attempts: 2`, um job por vez (`concurrency: 1`); ao
terminar a camada n, enfileira a n+1.

**Testes que provam a etapa**
- `continua`: peça que some entre camadas reprova; peça nova passa.
- `escreverCamada`: para ao atingir o teto de rodadas e devolve o motivo; nunca devolve HTML que o serviço não montou.
- Acervo: dois estudos com o mesmo assunto geram um job só; camada já pronta não é refeita.
- Serviço fora do ar: a fila tenta de novo e a lição segue com os visuais de hoje.

### Etapa 3 — O estudo usa

**Arquivos**
- Mudar `lib/estudo/gerador/esqueleto.ts`: o esqueleto ganha `objeto?: { termo: string; nome: string }` (a coisa
  física no centro do estudo; vazio quando o tema é uma ideia).
- Mudar `lib/estudo/gerador/criar.ts`: com objeto e flag ligada, enfileira a C0 na criação do estudo.
- Mudar `lib/estudo/gerador/visual.ts`: tipo novo `"ilustracao"`, fonte `FontesDeVisual.ilustracao`, e a escolha
  dos `momentos` (qual estado em cada trecho e em cada pergunta). Preferência: máquinas e física → ilustração
  primeiro; corpo → o atlas continua para a estrutura isolada, a ilustração entra para "como funciona".
- Mudar `lib/estudo/gerador/licao.ts`: a lição grava a camada mínima conforme a posição dela no estudo.

**Testes que provam a etapa**
- Tema que é ideia ("inflação") não gera objeto nem job.
- Lição cuja camada ainda não existe abre com a camada anterior; quando a nova chega, o arquivo é atualizado e o
  palco troca na passagem de card.
- Momento que aponta para peça que não existe no desenho é descartado.
- Rótulo que entrega a resposta: na pergunta, o estado sai com `rotulos: false`.

### Etapa 4 — Confiança e custo

- [ ] Caixas e curiosidades da C3 só entram com fonte que passou em `isSafePublicHttpUrl` e na conferência; sem
      fonte conferida, a C3 fica sem caixas (`"facts": "offline"`).
- [ ] O que o desenho simplifica (`simplified`) aparece junto do aviso educacional que a anatomia já mostra.
- [ ] O Conselho (`lib/estudo/verificar/`) passa a ler também os rótulos e passos do desenho.
- [ ] Tetos: `ESTUDO_ILUSTRAR_POR_DIA` e rodadas por camada, com os números da Etapa 0.
- [ ] Recibo em `/api/health`: serviço no ar, fila, camadas prontas no acervo.
- [ ] Estudos antigos: ilustração só quando alguém abrir a lição, nunca varredura.

### Depois (não entra agora)

- Ideias explicadas por um objeto concreto (pressão → bomba de bicicleta), com a pessoa escolhendo o objeto.
- Narração dos passos.
- O estudo de anatomia como exemplo do onboarding.

---

## 5. Onde um erro mais provável morde

1. **Camada nova quebra o que a anterior mostrava.** Coberto por `continua` e pelo teste de momentos órfãos.
2. **A troca acontece na cara da pessoa.** Coberto pelos testes de `Ilustracao` (só depois de `drawn`, nunca com o
   ponteiro pressionado).
3. **Aparelho sem WebGL ou fraco.** A página avisa `failed`; o palco mostra o aviso e os outros visuais da lição.
4. **O serviço fica lento junto com os modelos locais.** A fila é de um job por vez e a lição nunca depende dela.
5. **O autor gasta sem terminar.** Teto de rodadas por camada e teto diário; ao estourar, fica a camada anterior.

---

## 6. Decisões que são do dono

- Em qual servidor o ilustrador roda (sai da medição da Etapa 0).
- O teto de gasto por dia com desenho.
- Se a cópia da skill fica dentro do nosso repositório ou num fork nosso no GitHub.
- Quais assuntos entram primeiro no acervo além dos 12 prontos.
