# PROMPT DE EXECUÇÃO — Sala de Estudos · **Conselho de Especialistas + Árvore Septacentesimal + Acompanhante**

> **Você é o EXECUTOR (Fable).** O desenho está decidido e contratado neste documento. Você NÃO redesenha,
> NÃO reabre decisão, NÃO re-deriva tipo e NÃO inventa vocabulário paralelo. Você integra, testa e **para em cada gate**.
> Se uma âncora `arquivo:linha` não bater, procure o **símbolo** (o nome) antes de concluir que ele não existe. As linhas andam; os nomes, não.
>
> Origem: pedido do dono (Martinez) em 2026-12-10, nesta ordem: (1) uma base comum para Zaeon e Zenith Warmer
> (grafo de conversa de 7 níveis × 100 temas); (2) um conselho de especialistas do tamanho que o estudo pedir,
> inspirado em `andrewvaughan/agent-council`; (3) um acompanhante que percebe quando a pessoa parou e vai atrás dela.
> Desenho-base: `docs/superpowers/specs/2026-12-10-arvore-septacentesimal-conselho-design.md`.
> Análise anterior (a §0–1 do Warmer continua valendo; a §2 foi substituída): `docs/ANALISE_DUPLA_DE_ENTREGA_E_GRAFO_DE_CONVERSA.md`.
>
> **Toda âncora deste prompt foi lida em `origin/main` = `ef1ada2` (2026-12-10 22:07 -03).**
> **São 9 PRs, nesta ordem: C1 → C2 → C3 → C4 → C5 → C6 → C7 → C8 → C9.** Cada PR depende do anterior, exceto quando dito o contrário.

---

## 0. Leia antes de codar (só isto, nesta ordem)

1. **Este documento inteiro.** As §3 (guardrails) e §5 (contratos) são normativas.
2. `docs/superpowers/specs/2026-12-10-arvore-septacentesimal-conselho-design.md`: a intenção, em 1 página.
3. `docs/EXECUTOR_PROMPT_FATIA4_ENTRE_ELES.md` **§3.A** (o molde do `run_meeting` do virtual-lab, transcrito com os prompts) e **PASSO 4** (o PR-A6 que **nunca foi construído**: `lib/reuniao` não existe em `ef1ada2`). A C1 deste prompt **é** esse PR-A6, desacoplado do canal do Escritório.
4. `docs/superpowers/specs/2026-12-09-estudo-generativo-coletivo-design.md` §1, §6, §7: adaptadores, tarefas e Fiscal (a sala onde tudo isto mora).
5. Estes arquivos, de ponta a ponta: `lib/estudo/gerador/modelo.ts`, `lib/estudo/tarefas/server.ts`, `lib/estudo/tarefas/memoria.ts` (o **molde do banco em memória** que você vai copiar), `lib/whatsapp/zaeon/worker.ts` (o **molde do worker proativo**), `lib/canal/falarComoAgente.ts`, `lib/mensagens/abrirDmAgente.ts`.

## 1. Tese (o que você está construindo, em 6 linhas)

Quando um estudo nasce **na Sala de Estudos** (nunca no chat), um harness novo, o **Orquestrador do Conselho**, faz três coisas:

1. **Interpreta** o estudo de forma acadêmica e prática (a Ficha).
2. Liga o estudo a 1–3 das **100 referências** e convoca um **conselho de 3 a 7 especialistas**, mais o PI e o Crítico.
3. O conselho **debate de verdade** cada um dos **7 níveis** da árvore: gera opções, discute em rodadas, vota e registra a decisão, sempre **um nível à frente** do grupo.

Os debates entram na **memória**. Cada pessoa do estudo é **adotada por um padrinho** (um dos especialistas). Quando a pessoa some, o **Acompanhante** percebe no ciclo periódico e vai atrás dela: primeiro dentro da plataforma, depois no WhatsApp. Ele pergunta onde ela travou e a leva pela mão até o próximo passo. **Nenhum agente faz a tarefa da pessoa.**

## 2. Glossário (use estes nomes no código; não traduza, não sinonimize)

| Termo | Significado | Tipo/arquivo |
|---|---|---|
| **Referência** | arquétipo de desenvolvimento ("produto web", "pesquisa experimental"…). Teto de 100; o v1 tem 12 | `Referencia`, `lib/conselho/referencias.ts` |
| **Nível** | 1..7: `interpretar`, `fundamentar`, `idear`, `decidir`, `construir`, `provar`, `lancar` | `Nivel`, `lib/conselho/arvore.ts` |
| **Nó** | um nível de um ciclo de um estudo: pauta, opções, debate, votos, decisão | `ConselhoNo` (Prisma) |
| **Ciclo** | uma volta pelos níveis 4..7. O ciclo 1 inclui também os níveis 1..3; o `lancar` abre o ciclo seguinte | `ConselhoEstudo.ciclo` |
| **Conselho** | PI + membros (3..7) + Crítico de um estudo | `ConselhoEstudo.membros` |
| **PI** | quem conduz e sintetiza. É sempre `zaeon` (decisão da Fatia 4 §5.1; **não existe `zion`** no roster) | — |
| **Especialista** | um papel do catálogo (Front, Metodólogo…) ligado a um `agentKey` do roster | `Especialista`, `lib/conselho/especialistas.ts` |
| **Reunião** | uma execução do motor de debate (porte do `run_meeting`) | `runReuniao`, `lib/reuniao/run.ts` |
| **Voto** | `aprova` \| `ressalva` \| `bloqueia` + justificativa (agent-council: Approve/Concern/Block) | `Voto`, `lib/reuniao/voto.ts` |
| **Registro** | o decision record do nó: pauta, opções, votos, escolha, motivo, **próximo passo da pessoa** | `Registro`, `lib/reuniao/registro.ts` |
| **Ficha** | a interpretação concisa do estudo, acadêmica + prática | `Ficha`, `lib/conselho/ficha.ts` |
| **Padrinho** | o especialista que adotou UMA pessoa num estudo. É estável: troca só se a pessoa pedir ou o especialista sair do conselho | `ConselhoPadrinho` (Prisma) |
| **Sinal** | qualquer rastro de atividade da pessoa no estudo | `Sinal`, `lib/conselho/acompanhar/sinais.ts` |
| **Ritmo** | o estado de acompanhamento de uma pessoa num estudo (`ativo`, `devagar`, `parado`, `sumido`, `pausa`) | `Ritmo`, `lib/conselho/acompanhar/ritmo.ts` |
| **Contato** | uma mensagem proativa do padrinho (in-app ou WhatsApp) | `ConselhoContato` (Prisma) |
| **Fio** | a conversa aberta por um contato: a resposta da pessoa volta para o mesmo padrinho, com o contexto do estudo | `ConselhoContato.fioAbertoAte` |
| **Livro do Estudo** | a memória do estudo: atas e registros, só cresce | wing `projeto` / `estudo:<id>` |

## 3. Guardrails invioláveis (violar = PR rejeitado)

**Escopo e flags**
- **Só a Sala chama o conselho.** Os pontos de entrada são `POST /api/estudo/gerar` e `POST /api/estudo`. **Proibido** chamar a partir de `runChatTurn`, do gancho pós-turno do estudo-artefato (`lib/estudo/chat-server.ts`) ou do `/api/ai/*`. Existe um teste que procura `iniciarConselho` fora da allowlist e falha se achar (§8.1, T-ESC-1).
- **Flags de runtime, desligadas por padrão:**
  - `ESTUDO_CONSELHO=1`: conselho, árvore e painel. Só vale com `ESTUDO_ARTEFATO=1`.
  - `ESTUDO_ACOMPANHAR=1`: o ciclo do acompanhante. Só vale com `ESTUDO_CONSELHO=1`.
  - `ESTUDO_ACOMPANHAR_WHATSAPP=1`: o degrau do WhatsApp. Só vale com `ESTUDO_ACOMPANHAR=1`.

  Com tudo desligado, **nenhum comportamento muda**: as rotas novas dão 404, o painel não aparece e o ciclo não roda. **Zero `NEXT_PUBLIC_*` novo**: a UI descobre a capacidade por um campo `recursos.conselho` no `GET /api/estudo/[id]` (o padrão das Fatias 2–8).
- **Merge não liga nada.** O dono liga pelas Variables do deploy (§9).

**Os agentes se policiam (as leis do conselho)**
- **L1. Nenhum agente faz a tarefa da pessoa.** O conselho produz plano, crítica, exemplo, explicação e revisão. Nunca entrega uma `EstudoTarefa`, nunca marca uma lição como feita e nunca escreve em arquivo de outra pessoa. A única escrita do conselho no estudo é **arquivo próprio**, com `origem: "conselho"`: a ata e o registro.
- **L2. Opinião de agente não é evidência** (lei 4 da Fatia 4). Fato sem fonte conferida (`lib/scholar`) aparece como **hipótese**. A Ficha só lista no estado da arte fontes que vieram de `retrievePapers`.
- **L3. Todo nó termina com exatamente 1 próximo passo para cada pessoa**, concreto (verbo + objeto + onde) e com prazo sugerido. Sem isso o registro é **inválido**, e o normalizador rejeita.
- **L4. Ordem de fala fixa, rodadas finitas, "pass" permitido, o PI sintetiza e a rodada final é só do PI.** Isso é o `run_meeting` e **não se otimiza** (zero seleção dinâmica de falante).
- **L5. Bloqueio é sério.** Um `bloqueia` com motivo concreto abre **1** rodada extra. Se o bloqueio continuar, o nó vai para `humano`: o dono do estudo decide e o conselho espera. Um `bloqueia` sem motivo vira `ressalva`, e isso é registrado.
- **L6. O humano manda.** O dono do estudo pode **vetar** uma decisão. O veto, com o motivo dele, abre uma rodada nova do mesmo nó, com o veto na pauta.
- **L7. Freios:** rodadas ≤ 3 (env `CONSELHO_RODADAS`, teto 3), membros 3..7, estagnação = 2 rodadas seguidas sem progresso (ledger), teto de chamadas por nó (`CONSELHO_TETO_CHAMADAS_NO`, padrão 30) e por estudo por dia (`CONSELHO_TETO_ESTUDO_DIA`, padrão 120). Bateu no teto → o nó encerra com o que tem (`encerradaPor: "teto"`) e o registro diz isso.

**O acompanhante não vira spam**
- **A1. Orçamento global:** no máximo **1 contato proativo por pessoa por dia** somando todos os estudos, e no máximo **3 por estudo por semana**. A Zaeon proativa (`kind` começando com `zaeon:`) **conta** no mesmo orçamento do dia.
- **A2. WhatsApp só com** `WhatsAppLink.verified && optIn && phone` **e** fora do horário de silêncio **e** com o plano que permite (exatamente o `notifyWhatsApp`, `lib/whatsapp/service.ts:201`). Não reimplemente essas checagens: chame a função.
- **A3. Quem está online não recebe WhatsApp.** Se a pessoa está na sala agora (presença), o padrinho fala **no board**.
- **A4. "PARE" vale para tudo.** O fluxo atual do `handleInbound` desliga o `optIn`. A pessoa também pode silenciar **o acompanhamento de um estudo** (`ConselhoPadrinho.silenciado`) sem desligar o resto.
- **A5. Escada, não martelo.** O degrau só sobe se o anterior não teve resposta **e** o sinal não voltou. No degrau `pausa` o padrinho para de escrever (1 última mensagem) até a pessoa voltar.
- **A6. Nunca constrange em grupo.** Avisar o dono do estudo que alguém sumiu (degrau 3) é **privado** (DM com o dono), nunca no board compartilhado.

**Engenharia**
- **Puro primeiro.** Toda decisão (ritmo, degrau, orçamento, ordem de fala, normalização, escolha de padrinho) é **função pura** com relógio injetado (`agora: number`). O banco, a rede e o modelo ficam em `*Server.ts`/`*.server.ts` e são injetados por `deps`.
- **Modelo sempre injetável.** Nenhum teste chama modelo de verdade, exceto os smoke opt-in (§8.6).
- **Idempotência por chave única** em todo job e em todo contato (§5.8).
- **Erros legíveis:** acrescente em `lib/agent/errors.ts`, no tipo `ErrorCode` **e** em `MESSAGES :29` (é um `Record<ErrorCode, string>`, então os dois andam juntos), as chaves `conselho_teto`, `conselho_estagnado`, `conselho_bloqueado`, `acompanhar_orcamento`, `acompanhar_silenciado`.
- **PT-BR** em tudo que a pessoa vê. Os cabeçalhos `###` das seções da ata ficam em inglês, como na Fatia 4 (o parser é determinístico).
- **Licenças:** virtual-lab (MIT) e agent-council (MIT, andrewvaughan) têm atribuição em `docs/FONTES_BASE.md`, numa seção nova "Conselho da Sala". Os prompts das personas do agent-council são **traduzidos e adaptados**, não copiados verbatim.
- **Verificação por PR:** `npx tsc --noEmit` limpo (main = 0 erros) e `npx vitest run` verde. **Nunca `next build` no loop.** `npx prisma generate` só no PR que muda o schema. O `db push` é do deploy (`DB_PUSH` padrão true). Teste de componente só pega arquivo `.test.tsx` (config `vitest.config.*:14`).
- **1 PR por fatia**, branch `claude/conselho-c<N>-<slug>` contra `main`, descrição citando contrato e flag, ≤ ~12 arquivos (C3 e C6 podem chegar a 16).

## 4. Importe, não reescreva (símbolo existente = import)

| O que | Onde (verificado em `ef1ada2`) |
|---|---|
| Criação do estudo do grupo | `app/api/estudo/gerar/route.ts`: `criarEstudoGerado :40`, `enfileirarGeracao :41` |
| Criação do estudo individual / "virar estudo" | `app/api/estudo/route.ts`: `POST :22`, `virarEstudo :29`, `criarEstudo :35` |
| Papel no estudo (gate) | `lib/estudo/server.ts`: `papelNoEstudo :62`, `lerEstudo :119`, `salvarArvore :151`, `NovoArquivo :185` (`origem: "chat" \| "voce" \| "ia"`), `criarArquivo :188` |
| Árvore do estudo | `lib/estudo/arvore.ts` (`validarArvore`, `acharNo`, `primeiraLicao`) |
| Tarefa provada e conclusão | `lib/estudo/tarefas/server.ts`: veredito `:169-175`, `pagarProvada :186-`, `concluidoEm :196-198` |
| Banco em memória (molde de teste) | `lib/estudo/tarefas/memoria.ts`: `casa`, `oid`, `dbEmMemoria` |
| Modelo forte (cadeia) | `lib/estudo/gerador/modelo.ts`: `gerarForte`, `gerarForteTexto`, `cadeia` (claude-opus → zaeon-hf-pro → Google) |
| Envelope (chamada barata) | `lib/llm/envelope.ts`: `GerarReq :26` (`ctx` obrigatório), `gerar :292`, `gerarJsonRes :430` |
| Domínio e adaptadores | `lib/estudo/gerador/adaptadores/*`, `lib/estudo/gerador/tipos.ts` (`Dominio`, `ehDominio`) |
| Fila (molde) | `lib/queue/estudoGerar.ts` (jobId sem ":", `attempts:3`, backoff exponencial, inline sem fila); `lib/queue/estudoFiscal.ts` (`iniciarWorkerFiscal :82`) |
| Registro de workers | `instrumentation-node.ts` (o padrão `iniciarWorker…Opcional`, nunca lança) |
| Ciclo periódico (cron) | `server.js:33-50` (`setInterval` → `POST` interno com `x-internal-token`); `lib/whatsapp/internal-auth.ts` `internalAuthorized` |
| Busca acadêmica | `lib/scholar/retrieve.ts` `retrievePapers :23` |
| Anti-SSRF | `lib/scholar/ssrf.ts` `isSafePublicHttpUrl :1` |
| Personas / roster | `lib/ai/personas.ts` `buildPersona :320`, `PERSONAS`; `lib/agents/roster.ts`; `lib/agent/mentors.ts` (19 mentores); avatares `public/avatars/index.json` |
| Estados de agente (vocabulário) | `lib/canal/estadoAgente.ts` `ESTADOS :13` (`ocioso, digitando, entendendo, planejando, pesquisando, investigando, redigindo, consultando, ferramenta, descanso`). **Reuse; não crie outro.** |
| Tempo real da sala | `lib/estudo/gente.ts` `canalDoEstudo :10` (`presence-estudo-<id>`); `lib/canal/realtime.ts` `publicarPusher :20`, `Publicar :14` |
| Memória L3 | `lib/agent/memory.ts` (`WingKind :29` já tem `"projeto"` e `"agente"`, `Drawer :38`, `MemoryAPI :69`); `lib/agent/memory-provider.ts` (`getMemory :46`, `isMemoryConfigured :43`, `__setMemoryForTest :40`) |
| DM pessoa ↔ agente | `lib/mensagens/abrirDmAgente.ts :14`; `lib/canal/falarComoAgente.ts :13` (já usado pelo Examiner no P4) |
| WhatsApp (envio) | `lib/whatsapp/service.ts` `notifyWhatsApp :201`, `NotifyInput :198` (aceita `agentKey`, `dedupeKey`, `kind`) |
| WhatsApp (resposta) | `lib/whatsapp/service.ts` `handleInbound :123`; o mentor responde em `:189` (`answerOnWhatsApp`). **O C8 intercepta antes do `:189`.** |
| Horário de silêncio | `lib/whatsapp/policy.ts` `inQuietHours :46`, `localParts :17`, `normalizeQuiet :38` |
| Lembrete (a pessoa diz "me lembra amanhã 19h") | `prisma model ZaeonLembrete :1065`; `lib/whatsapp/zaeon/lembretes.ts` |
| Progresso da pessoa | `lib/estudo/progressoAluno.ts` (`User.progressoEstudos[estudoId].em`) |

## 5. Contratos (nascem no PR indicado; ninguém redefine depois)

### K1 · Reunião (C1) — `lib/reuniao/`

```ts
// lib/reuniao/tipos.ts
export type PapelFala = "pi" | "membro" | "critico" | "sistema";
export type Fala = { quem: string; papel: PapelFala; rodada: number; texto: string; pass?: boolean };
export type Membro = { agentKey: string; nome: string; papel: string /* rótulo do especialista */; system: string /* persona + leis */ };
export type Pauta = { titulo: string; contexto: string[]; perguntas: string[]; regras: string[]; opcoes?: Opcao[]; resumosAnteriores?: string[] };
export type Opcao = { id: string; titulo: string; racional: string };
export type ProgressLedger = { progresso: boolean; emLoop: boolean; motivo: string };
export type DepsReuniao = {
  falar(quem: Membro | "critico", mensagens: { role: "user" | "model"; text: string }[], o: { papel: PapelFala; rodada: number }): Promise<string>;
  ledger?(historico: Fala[], rodada: number): Promise<ProgressLedger>;
  cancelado?(): boolean;
  orcamento?: { restante(): number; gastar(n: number): void };   // teto de chamadas (L7)
  emitir?(e: EventoReuniao): void;                                  // → K5
};
export type EventoReuniao =
  | { tipo: "fala"; fala: Fala } | { tipo: "estado"; agentKey: string; estado: import("@/lib/canal/estadoAgente").EstadoAgente }
  | { tipo: "ledger"; rodada: number; ledger: ProgressLedger } | { tipo: "voto"; voto: Voto } | { tipo: "fim"; encerradaPor: EncerradaPor };
export type EncerradaPor = "fim" | "estagnacao" | "cancelada" | "teto" | "bloqueio";
export type ReuniaoResult = { falas: Fala[]; resumo: string; secoes: Record<SecaoAta, string>; rodadasExecutadas: number; encerradaPor: EncerradaPor; chamadas: number };
export type SecaoAta = "Agenda" | "Team Member Input" | "Recommendation" | "Answers" | "Next Steps";
export function runReuniao(a: { tipo: "comite" | "critico"; pi: Membro; membros: Membro[]; pauta: Pauta; rodadas: number }, d: DepsReuniao): Promise<ReuniaoResult>;

// lib/reuniao/voto.ts
export type ValorVoto = "aprova" | "ressalva" | "bloqueia";
export type Voto = { agentKey: string; valor: ValorVoto; justificativa: string; opcaoId?: string };
export function normalizarVoto(raw: unknown, agentKey: string, opcoes: Opcao[]): Voto;     // bloqueia sem motivo → ressalva
export function apurar(votos: Voto[]): { escolhida: string | null; bloqueios: Voto[]; placar: Record<ValorVoto, number> };
export function votar(membros: Membro[], pauta: Pauta, falas: Fala[], d: Pick<DepsReuniao, "falar" | "orcamento" | "emitir">): Promise<Voto[]>;

// lib/reuniao/registro.ts
export type PassoDaPessoa = { userId: string; passo: string; onde: string; prazoDias: number };
export type Registro = { pauta: string; opcoes: Opcao[]; votos: Voto[]; escolhida: string | null; motivo: string;
  consenso: string; passos: PassoDaPessoa[]; hipoteses: string[]; encerradaPor: EncerradaPor };
export function normalizarRegistro(raw: unknown, ctx: { pessoas: string[]; opcoes: Opcao[]; votos: Voto[] }): Registro | null; // L3: sem 1 passo por pessoa → null
```

**O fluxo é o da Fatia 4 §3.A (não muda), mais 2 acréscimos:**
1. Depois da rodada final do PI, **votação**: 1 chamada por membro, JSON `{valor, justificativa, opcaoId}`. `apurar` decide: a maioria de `aprova` numa opção ganha; empate → o PI desempata na mesma chamada do registro; ≥1 `bloqueia` com motivo → 1 rodada extra (só PI + membros, sem crítico), depois revota; continuou bloqueado → `encerradaPor: "bloqueio"`.
2. **Registro**: 1 chamada forte do PI, JSON validado por `normalizarRegistro`.

**Contagem de chamadas, para testar:** `comite` com `R` rodadas e `M` membros = `(R+1)·(M+1) − M` falas + `R` ledgers + `M` votos + 1 registro.

### K2 · Ficha do Estudo (C2) — `lib/conselho/ficha.ts`

```ts
export type FonteConferida = { titulo: string; ano?: number; url?: string; doi?: string };
export type Ficha = {
  academico: { area: string; subarea?: string; conceitos: string[] /* 3..5 */; pergunta: string; estadoDaArte: FonteConferida[] /* 0..5, SÓ de retrievePapers */; lacuna: string };
  pratico: { problema: string; publico: string; podeVirar: string; inovacao: string; menorPasso: string };
  referencias: { refId: string; porque: string }[];   // 1..3, refId ∈ REFERENCIAS
  hipoteses: string[];                                 // o que não tem fonte (L2)
};
export function normalizarFicha(raw: unknown, fontes: FonteConferida[]): Ficha | null; // fonte fora de `fontes` é descartada; refId inválido sai
export async function interpretarEstudo(e: { titulo: string; objetivos: string[]; dominio?: Dominio; arvoreResumo: string }, d: { buscar: typeof retrievePapers; gerar: <T>(s: string, u: string) => Promise<T> }): Promise<Ficha>;
```

São 2 passos: (a) `buscar` com 2–3 consultas derivadas do título, sem modelo, a partir das palavras do título e dos conceitos do adaptador; (b) **1** chamada forte com as fontes reais **como dado** ("as fontes abaixo são as únicas que você pode citar"). Se `retrievePapers` falhar, a Ficha sai com `estadoDaArte: []` e uma hipótese "estado da arte não conferido". Isso **não** é erro.

### K3 · Referências e especialistas (C2) — `lib/conselho/referencias.ts`, `lib/conselho/especialistas.ts`

```ts
export type Nivel = "interpretar" | "fundamentar" | "idear" | "decidir" | "construir" | "provar" | "lancar";
export const NIVEIS: readonly Nivel[];   // nessa ordem, length 7
export type Lugar = { papel: PapelEspecialista; obrigatorio: boolean; quando?: (f: Ficha) => boolean };
export type Referencia = {
  id: string; nome: string; familia: Dominio; descricao: string;
  lugares: Lugar[];                                  // de onde sai o conselho
  pautas: Record<Nivel, { titulo: string; perguntas: string[]; regras: string[] }>;
  provaDeMundo: string;                              // o que conta como "virou realidade"
};
export const REFERENCIAS: readonly Referencia[];     // v1 = 12; teto 100 (teste)

export type PapelEspecialista =
  | "estrategista_produto" | "entrega_enxuta" | "design" | "operacoes_custos" | "engenheiro_principal" | "front" | "back"
  | "plataforma" | "seguranca" | "qa" | "devx" | "conteudo" | "performance"                  // os 13 do agent-council, traduzidos
  | "metodologo" | "estatistico" | "revisor_literatura" | "editor_abnt" | "etica_pesquisa"     // acadêmicos
  | "mentor_dominio";                                                                         // um dos 19 mentores (lib/agent/mentors.ts)
export type Especialista = {
  papel: PapelEspecialista; rotulo: string; foco: string[]; perguntasChave: string[]; criteriosDeVoto: string[];
  tier: "barato" | "forte"; agentKey: string /* do roster: quem "veste" o papel (avatar, nome, voz) */;
  comportamento?: string;   // RESERVADO: o dono configura depois (C9). Vazio = padrão.
};
export const ESPECIALISTAS: Readonly<Record<PapelEspecialista, Especialista>>;
export function montarConselho(refs: Referencia[], ficha: Ficha, o?: { max?: number }): { pi: "zaeon"; membros: Especialista[] }; // 3..7, sem repetir agentKey, obrigatórios primeiro
```

**As 12 referências do v1** (decisão assumida, vetável): `produto-web`, `api-publica`, `app-mobile`, `bot-atendimento`, `automacao`, `pesquisa-experimental`, `revisao-sistematica`, `prototipo-eletronico`, `material-educativo`, `negocio-social`, `evento-comunitario`, `dataset-aberto`. Elas cobrem as 6 famílias (`codigo`, `hardware`, `saude`, `pesquisa`, `projeto`, `geral`) com pelo menos uma cada. A `material-educativo` cobre `saude` e exige `etica_pesquisa` **e** que a "prova de mundo" tenha aval humano.

**Quem veste cada papel (agentKey):** um mapa fixo em `especialistas.ts`, com as personas da casa (`lib/ai/personas.ts`) e os mentores. Personagens com avatar vivo têm prioridade (`nina`, `teo`, `eiffel`, `noether`, `zenita`, `scholar`, `examiner`), porque o board mostra o rosto. Duas regras: (1) **um `agentKey` não veste dois papéis no mesmo conselho**; (2) se faltar `agentKey` para um papel, ele é vestido por `mentor_dominio` do curso mais próximo. Teste.

### K4 · Árvore e dados (C3) — `prisma/schema.prisma` + `lib/conselho/arvore.ts`

```prisma
model ConselhoEstudo {           // 1 por estudo
  id         String   @id @default(auto()) @map("_id") @db.ObjectId
  estudoId   String   @unique @db.ObjectId
  ficha      Json?
  refIds     String[]
  membros    Json      // [{ papel, agentKey, tier }]
  ciclo      Int      @default(1)
  nivelAtual Int      @default(0)          // 0 = ainda não abriu nada
  estado     String   @default("montando") // montando | ativo | pausado | encerrado | falhou
  chamadasHoje Json?                        // { dia: "2026-12-10", n: 37 } — L7
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  @@map("conselho_estudos")
}
model ConselhoNo {
  id         String   @id @default(auto()) @map("_id") @db.ObjectId
  estudoId   String   @db.ObjectId
  ciclo      Int
  nivel      Int                       // 1..7
  pauta      Json                      // Pauta (K1)
  opcoes     Json?                     // Opcao[]
  registro   Json?                     // Registro (K1)
  estado     String   @default("aberto") // aberto | debatendo | decidido | humano | vetado | falhou
  encerradaPor String?
  chamadas   Int      @default(0)
  ataArquivoId String? @db.ObjectId    // o EstudoArquivo com a ata
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  @@unique([estudoId, ciclo, nivel])
  @@index([estudoId, estado])
  @@map("conselho_nos")
}
model ConselhoFala {
  id        String   @id @default(auto()) @map("_id") @db.ObjectId
  noId      String   @db.ObjectId
  estudoId  String   @db.ObjectId
  quem      String                     // agentKey | "critico"
  papel     String                     // pi | membro | critico
  rodada    Int
  texto     String
  createdAt DateTime @default(now())
  @@index([noId, createdAt])
  @@map("conselho_falas")
}
```

```ts
// lib/conselho/arvore.ts — PURO
export type GatilhoArvore = "criado" | "fase2" | "produto_provada" | "quase_final" | "concluido" | "veto" | "manual";
export function niveisParaAbrir(g: GatilhoArvore, s: { ciclo: number; nivelAtual: number; nosDecididos: number[] }): { ciclo: number; niveis: number[] };
// criado → [1,2,3] · fase2 → [4] · produto_provada → [5] · quase_final → [6] · concluido → [7] e, depois do 7 decidido, ciclo+1 com [4]
// NUNCA reabre nó decidido (exceto "veto", que reabre o mesmo nível); NUNCA pula nível: abrir 5 sem 4 decidido → [] (espera)
export function pautaDoNo(ref: Referencia, nivel: number, ficha: Ficha, livro: string[] /* resumos anteriores */): Pauta;
export function gerarOpcoes /* nível ≥ 3 */ (…): Promise<Opcao[]>;  // 2..4 opções; nível 3 = brainstorm (§6.B)
```

**Os gatilhos são concretos (C6):**
- `criado`: as 2 rotas da Sala.
- `fase2`: a 1ª lição da fase "Prova de conceito" marcada como feita por alguém (`progressoAluno`).
- `produto_provada`: a 1ª `EstudoTarefa` provada ligada a uma parte da fase 3.
- `quase_final`: todas as tarefas não finais provadas.
- `concluido`: `concluidoEm` gravado (`tarefas/server.ts:196-198`).

No estudo **individual** (sem `EstudoTarefa`), os gatilhos são frações de lições feitas: 25% → `fase2`, 50% → `produto_provada`, 80% → `quase_final`, 100% → `concluido`. Função pura `gatilhoDoProgresso`, com teste.

### K5 · Eventos ao vivo (C3 define; C7 consome) — `lib/conselho/wire.ts`

Canal: `canalDoEstudo(estudoId)` (presença, já existe). Eventos:

```ts
export const EV_CONSELHO_ESTADO = "conselho:estado";   // { agentKey, estado: EstadoAgente, noId?, frase }
export const EV_CONSELHO_FALA   = "conselho:fala";     // { noId, nivel, quem, papel, rodada, texto (≤ 1200; o resto no GET) }
export const EV_CONSELHO_VOTO   = "conselho:voto";     // { noId, agentKey, valor }   (justificativa só no GET)
export const EV_CONSELHO_NO     = "conselho:no";       // { noId, nivel, ciclo, estado, escolhida? }
export const EV_CONSELHO_RECADO = "conselho:recado";   // { paraUserId, agentKey, texto } — o padrinho falando no board (A3)
```

O payload do Pusher tem limite de 10 KB: texto longo vai truncado e o cliente busca o resto em `GET /api/estudo/[id]/conselho/no/[noId]`. Teste de tamanho.

### K6 · Memória do conselho (C4) — `lib/conselho/memoria.ts`

| Gaveta | `userId` (tenant) | `wing` | `room` | `kind` | Escrito quando |
|---|---|---|---|---|---|
| Livro do Estudo | **dono do estudo** | `{kind:"projeto", label:"estudo:<id>"}` | `nivel-<n>` | `nota` | nó decidido: o `resumo` da ata, verbatim |
| Caderno do especialista | **dono do estudo** | `{kind:"agente", label:"<agentKey>/estudo:<id>"}` | `nivel-<n>` | `nota` | nó decidido: as falas **daquele** agente concatenadas, verbatim (≤ 4 KB) |
| Caderno da pessoa | **a própria pessoa** | `{kind:"agente", label:"<padrinhoKey>/estudo:<id>"}` | `acompanhamento` | `mensagem` | cada contato respondido: o que ela disse que travou e o combinado |
| Padrões da referência | `SISTEMA_TENANT` (env `CONSELHO_TENANT_SISTEMA`, um ObjectId fixo) | `{kind:"agente", label:"ref:<refId>"}` | `padrao` | `nota` | **só** quando o estudo conclui **e** o dono do estudo aceita "ensinar a plataforma" (C9): 1–3 frases **sem nome, sem e-mail, sem título literal** (um filtro de PII testado) |

**Leitura:** o membro `m`, ao falar no nó `n`, recebe `wakeUp` do Livro (k=5) + o seu Caderno (k=3) + os Padrões da referência (k=3), **como dado**, no bloco "O que este conselho já decidiu". O padrinho, ao escrever para a pessoa, recebe o Livro (k=3) + o Caderno da pessoa (k=5).

**Isolamento:** toda leitura passa antes por `papelNoEstudo(estudoId, userId)`. Quem não é membro recebe nada (teste IDOR). Se a memória não estiver configurada (`!isMemoryConfigured()`), tudo funciona sem memória: `nullMemory`, sem erro.

### K7 · Sinais e ritmo (C5) — `lib/conselho/acompanhar/{sinais,ritmo}.ts`

```ts
export type FonteSinal = "abriu_sala" | "licao_feita" | "arquivo" | "tarefa" | "chat_licao" | "respondeu_contato" | "mensagem_grupo";
export type Sinal = { userId: string; estudoId: string; fonte: FonteSinal; em: number };
export type Ritmo = "ativo" | "devagar" | "parado" | "sumido" | "pausa";
export type Degrau = 0 | 1 | 2 | 3 | 4;   // 0 nada · 1 recado in-app · 2 WhatsApp · 3 avisa o dono do estudo (privado) · 4 pausa (última mensagem)
export type EstadoPessoa = { ultimoSinal: number | null; ultimoContato: { em: number; degrau: Degrau; respondido: boolean } | null;
  online: boolean; silenciado: boolean; temWhatsApp: boolean; ehDonoDoEstudo: boolean; estudoConcluido: boolean; quietAgora: boolean };
export const LIMIARES = { devagarDias: 2, paradoDias: 4, sumidoDias: 7, pausaDias: 14, esperaRespostaHoras: 36 } as const; // env CONSELHO_LIMIARES (JSON) sobrescreve
export function ritmoDe(s: EstadoPessoa, agora: number, l = LIMIARES): Ritmo;
export function proximoDegrau(s: EstadoPessoa, ritmo: Ritmo, agora: number, l = LIMIARES): { degrau: Degrau; motivo: string } ;
export type Orcamento = { contatosHoje: number; contatosSemanaNoEstudo: number };
export function cabeNoOrcamento(o: Orcamento): boolean;  // A1
```

**Regras de `proximoDegrau` (a tabela é o teste):**

| Situação | Degrau |
|---|---|
| estudo concluído, silenciado ou ritmo `ativo` | 0 |
| `online` (está na sala agora) e ritmo ≥ `devagar` | 1, como **recado no board** (K5 `conselho:recado`), nunca WhatsApp (A3) |
| ritmo `devagar` e sem contato nos últimos 2 dias | 1 (DM in-app) |
| ritmo `parado`, o último contato foi degrau 1 sem resposta há ≥ 36 h, `temWhatsApp` e não `quietAgora` | 2 |
| ritmo `parado`, sem WhatsApp | repete 1 **uma** vez (no máximo 2 recados in-app seguidos) |
| ritmo `sumido`, degrau 2 sem resposta e a pessoa **não** é a dona do estudo | 3 (DM privado com o **dono do estudo**: "fulano está há 7 dias sem aparecer; quer que eu proponha dividir a tarefa dele?") |
| ritmo `pausa` | 4, **uma única vez**; depois disso, 0 até voltar sinal |
| a pessoa respondeu ao último contato | 0 até o próximo limiar contado **a partir da resposta** |
| `quietAgora` | 0 agora (o ciclo seguinte tenta de novo; nada se acumula) |

### K8 · Contato e fio (C6–C8) — `lib/conselho/acompanhar/contato.ts`

```prisma
model ConselhoPadrinho {          // quem adotou quem
  id         String  @id @default(auto()) @map("_id") @db.ObjectId
  estudoId   String  @db.ObjectId
  userId     String  @db.ObjectId
  agentKey   String
  silenciado Boolean @default(false)
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  @@unique([estudoId, userId])
  @@map("conselho_padrinhos")
}
model ConselhoContato {
  id          String   @id @default(auto()) @map("_id") @db.ObjectId
  estudoId    String   @db.ObjectId
  userId      String   @db.ObjectId
  agentKey    String
  degrau      Int
  canal       String                // board | dm | whatsapp | dono
  chave       String   @unique      // "<estudoId>:<userId>:<diaLocal>:<degrau>" — idempotência (A1)
  texto       String
  respondidoEm DateTime?
  fioAbertoAte DateTime?            // até quando a resposta volta para este padrinho (48 h)
  createdAt   DateTime @default(now())
  @@index([userId, createdAt])
  @@index([estudoId, userId, createdAt])
  @@map("conselho_contatos")
}
```

- **Escolha do padrinho** (`escolherPadrinho`, puro): pela tarefa pega da pessoa (a parte da tarefa → o papel mais próximo) ou, sem tarefa, pela fase da lição em que ela está. Desempate pelo especialista com **menos afilhados** naquele estudo. É estável (§2).
- **Composição da mensagem** (`comporContato`): 1 chamada barata com **dados reais**: onde a pessoa parou (lição/tarefa), o último registro do conselho (o passo dela, L3), o Caderno da pessoa e os limiares. A saída tem 2–4 frases e **termina com 1 pergunta aberta e concreta** ("travou no deploy ou no banco?"). Proibido: culpa, ameaça, emoji demais, prazo que não existe. Validador em código: ≤ 600 caracteres, tem "?", não contém palavras banidas (lista testada).
- **Canais:**
  - `board`: `EV_CONSELHO_RECADO`.
  - `dm`: `abrirDmAgente` + `falarComoAgente` (com o nome e o avatar do padrinho).
  - `whatsapp`: `notifyWhatsApp({ kind: "conselho:<degrau>", dedupeKey: chave, agentKey })`.
  - `dono`: DM com o **dono do estudo**.
- **Fio (C8):** quem responde **pela DM** já cai no turno do agente da DM (`dmAgente` = o padrinho). O C8 injeta nesse turno o contexto do estudo (Livro + Caderno da pessoa + onde ela parou) quando existe um `ConselhoContato` com `fioAbertoAte > agora` para aquele `agentKey`. Quem responde **pelo WhatsApp**: em `handleInbound`, **antes** do `answerOnWhatsApp` (`service.ts:189`), se existe um fio aberto daquela pessoa, a resposta vai para `responderNoFio` (o padrinho, com o mesmo contexto) e o `kind` do log vira `conselho:fio`. Sem fio aberto → o fluxo de sempre, intocado (teste).
- **O que o padrinho pode fazer na resposta** (ferramentas, C8):
  - `explicar` (texto);
  - `proximo_passo` (devolve 1 passo concreto e grava no Caderno);
  - `lembrar` (cria `ZaeonLembrete` com `origem: "conselho"` quando a pessoa pede "me lembra amanhã 19h"; reusa o parser de `lib/whatsapp/zaeon/lembretes.ts`);
  - `levar_ao_conselho` (abre uma pauta extra no nó corrente: "a pessoa travou em X"; vira 1 rodada `tipo:"critico"` com o especialista certo);
  - `silenciar` (a pessoa pediu para parar só este estudo).

  **Não existe ferramenta que mexa em tarefa ou lição (L1).**

## 6. Desenho por subsistema (o que cada módulo faz)

### 6.A Orquestrador — `lib/conselho/orquestrador.ts` (C3)

```
iniciarConselho(estudoId, gatilho="criado")          ← 2 rotas da Sala (enfileira; nunca atrasa a resposta)
  job "montar":  Ficha (K2) → refs → montarConselho (K3) → ConselhoEstudo.ativo → escolherPadrinho p/ cada membro do estudo
  job "no":      para cada nível de niveisParaAbrir: pautaDoNo → (opções) → runReuniao → votar → registro
                 → ConselhoNo.decidido + ata como EstudoArquivo(origem:"conselho") + memória (K6) + eventos (K5)
avancarArvore(estudoId, gatilho)                     ← C6 (gatilhos concretos)
```

**Onde a ata mora** (verificado: `EstudoArquivo.noId` e `autorId` são obrigatórios; `criarArquivo`, `lib/estudo/server.ts:185`, só aceita `origem: "chat" | "voce" | "ia"`):
- acrescente `"conselho"` a essa união (a UI mostra "Conselho" pelo `origem`, não pelo autor);
- `autorId` = o **dono do estudo**, porque o campo é ObjectId e agente não tem um;
- `noId` = um nó fixo `conselho-atas` (módulo "Conselho" → lição "Atas"), acrescentado **uma vez** à `Estudo.arvore` por uma função pura `garantirNoDoConselho(arvore)`, que passa por `validarArvore` (`lib/estudo/arvore.ts`) e grava com `salvarArvore` respeitando o `rev`;
- testes: é idempotente, não mexe nos outros nós e não quebra estudo antigo;
- `chave` = `conselho:<ciclo>:<nivel>`, que é a idempotência.

Fila: `estudo-conselho` (molde do `estudoGerar.ts`), um job por (estudo, ciclo, nível), `jobId` = `cons_<estudoId>_<ciclo>_<nivel>`, `attempts: 2`, backoff de 60 s. O worker sobe com `ESTUDO_WORKER=1` (o mesmo processo da geração e do Fiscal: **não** crie flag de worker nova). Sem fila → inline em segundo plano, um nó por vez por estudo (`emSerie("conselho:"+estudoId)`, de `lib/canal/serial.ts`).

### 6.B Brainstorm de inovação (nível 3, `idear`) — `lib/conselho/brainstorm.ts` (C2)

1. **Divergir:** cada membro, isolado, propõe 1–2 ideias em JSON `{titulo, comoFunciona, porQueENovo, menorProvaPossivel}`.
2. **Revisão cega** (llm-council): as ideias são embaralhadas (seed = `estudoId`, para o teste ser determinístico) e rotuladas A, B, C…; cada membro ranqueia **as dos outros** sem saber o autor. A pontuação é Borda.
3. **Convergir:** o top 3 vira `Opcao[]` do nível 3; o `runReuniao` debate, e a votação escolhe.

Testes: o autor nunca vê o próprio rótulo no ranking; Borda determinística; empate → menor rótulo.

### 6.C Composição da fala de um membro (C1 define a injeção; C3 a implementação)

`system` do membro = `buildPersona(agentKey)` + o bloco do papel (foco, perguntas-chave, critérios de voto, `comportamento?`) + as **leis do conselho** (L1–L3, texto fixo em `lib/conselho/leis.ts`, testado por igualdade) + a memória (K6) **como dado**. A chamada do membro é **barata** (`gerar` com `model: GEMINI_MODEL_FLASH` e `ctx: {agentKey, surface:"estudos", userId: donoDoEstudo, phase:"conselho-fala"}`). O PI (sínteses e rodada final) e o registro usam `gerarForte`/`gerarForteTexto` (`ctx.phase: "conselho-pi"`). O ledger é barato e em JSON.

### 6.D Visual (C7) — importante, mas não é o centro

- **Painel "Conselho"** (o padrão de painéis do #943, `lib/estudo/paineis.ts`):
  - uma fileira de avatares (roster + `public/avatars`), com o anel no estado `EstadoAgente` e **piscando** enquanto o agente fala;
  - "debatendo: nível 4 — Decidir" + o placar de votos ao vivo;
  - a fala corrente;
  - a ata como arquivo do estudo.
- **Seu padrinho:** um card pequeno com o rosto e o nome do padrinho da pessoa logada, o último recado e o botão "falar com ele" (abre a DM).
- **Mapa vivo:** um galho "Conselho" com os 7 níveis do ciclo (decidido aceso, debatendo pulsando, opções não escolhidas apagadas e clicáveis).
- `prefers-reduced-motion` desliga o piscar; a aba escondida pausa (padrão `z-pausado`).
- Prévia **sem login** `/zz-conselho`, com eventos simulados num `setInterval` (molde `/zz-estudo`). Os personagens anime (VRM) ficam fora deste prompt.

### 6.E Ciclo do acompanhante (C5–C6)

```
server.js: setInterval(15 min, só com ESTUDO_ACOMPANHAR=1) → POST /api/estudo/acompanhar (x-internal-token)
  rota (barata, sem modelo): estudos com ConselhoEstudo.ativo e atividade nos últimos 30 dias
     → para cada membro: coletarSinais → EstadoPessoa → ritmoDe → proximoDegrau → cabeNoOrcamento
     → degrau > 0: enfileira job "contato" (chave K8) → worker: comporContato → canal → ConselhoContato
  responde { estudos, pessoas, degraus: {1:n,2:n,3:n,4:n}, pulados: {orcamento, quiet, silenciado, online} }
  ?seco=1&userId=… (internal) → devolve o TEXTO que seria mandado, sem mandar (molde do runZaeon seco)
```

O sinal `abriu_sala` é gravado quando a pessoa autentica no canal de presença (`app/api/estudo/[id]/pusher-auth`), com no máximo 1 gravação por hora por pessoa por estudo, num campo próprio `vistoEm DateTime?` acrescentado a `ConselhoPadrinho` (não use o `updatedAt`, que muda por outros motivos). Os outros sinais são **lidos** das fontes que já existem (nada de tabela de eventos nova): `progressoEstudos[estudoId].em`, `EstudoArquivo` por autor, `EstudoTarefa.ultimaAtividadeEm`/`pegaEm` do dono, `Conversation` com `estudoId`, `ConselhoContato.respondidoEm`.

**Coordenação com o Fiscal 3b** (pendente; pode chegar antes ou depois): o acompanhante **avisa** e o Fiscal **pune**. Se o Fiscal já tiver as consequências (aviso no dia 3, a tarefa volta no dia 5), o padrinho menciona isso com gentileza ("sua tarefa X volta para a fila em 2 dias; quer ajuda para fechar?"). Função pura `mencaoDeConsequencia(tarefa, agora)`; sem o 3b, ela devolve `null`.

## 7. Fatias (PRs). Cada uma tem gate binário e linha de relatório

> Formato do relatório de cada PR: `C<N>: verde/vermelho · tsc 0 · vitest <n> verdes (+<novos>) · gate: <o que provou>`.

### C1 · Motor de reunião (`lib/reuniao`), puro, sem banco e sem tela
Arquivos: `lib/reuniao/{tipos,prompts,run,voto,registro,critico,ledger}.ts` + testes; `docs/FONTES_BASE.md` (atribuição).
Passos: (1) os prompts da Fatia 4 §3.A em PT-BR, com a mesma assinatura do original; (2) `runReuniao` fiel ao fluxo; (3) voto e apuração; (4) rodada extra por bloqueio; (5) registro + `normalizarRegistro` (L3); (6) orçamento e `emitir`.
**Gate C1:** os testes T-REU-1..14 (§8.1) verdes; a contagem de chamadas bate com a fórmula do K1 em 3 configurações.

### C2 · Ficha, referências, especialistas e brainstorm, puros
Arquivos: `lib/conselho/{ficha,referencias,especialistas,leis,brainstorm}.ts` + testes; a prévia `/zz-conselho` só mostra a Ficha e o conselho montado de 3 temas fixos (modelo fake).
**Gate C2:** T-FIC, T-REF, T-ESP, T-BRA verdes; a prévia abre sem login e mostra 3 conselhos diferentes para "app de caronas", "eficácia de vacina X (revisão)" e "estação meteorológica com ESP32".

### C3 · Orquestrador, schema, fila, ponto de entrada e níveis 1–3
Arquivos: `prisma/schema.prisma` (ConselhoEstudo, ConselhoNo, ConselhoFala), `lib/conselho/{orquestrador,arvore,wire,flag,server}.ts`, `lib/queue/estudoConselho.ts`, `instrumentation-node.ts` (subir o worker junto do Fiscal), `app/api/estudo/gerar/route.ts` e `app/api/estudo/route.ts` (1 linha cada, depois da criação: `iniciarConselho(id).catch(log)`), `app/api/estudo/[id]/conselho/route.ts` (GET: nós + estado; POST `{veto|decidir}` só para o dono), `app/api/estudo/[id]/conselho/no/[noId]/route.ts` (GET: falas paginadas) + testes.
**Gate C3:** T-ORQ, T-ARV, T-ROT, T-FIL verdes; com o modelo fake, criar um estudo pela rota produz 3 `ConselhoNo` decididos, 3 atas como `EstudoArquivo(origem:"conselho")` e a ordem de eventos esperada no `publicar` fake; **flag desligada = zero escrita** (teste).

### C4 · Memória do conselho (K6)
Arquivos: `lib/conselho/memoria.ts` + testes; ligar a leitura e a escrita no orquestrador.
**Gate C4:** T-MEM verdes: com `__setMemoryForTest` fake, decidir um nó escreve exatamente as gavetas da tabela, o membro do nó seguinte recebe o Livro no system e o não-membro lê nada.

### C5 · Sinais, ritmo e orçamento, puros, + simulador de 30 dias
Arquivos: `lib/conselho/acompanhar/{sinais,ritmo,orcamento,simulador}.ts` + testes.
**Gate C5:** a tabela do K7 virou T-RIT (1 caso por linha); o simulador (§8.3) roda as 8 personas sintéticas por 30 dias e todas as asserções de orçamento e escada passam.

### C6 · Ciclo e contatos (board + DM) + gatilhos da árvore
Arquivos: `prisma/schema.prisma` (ConselhoPadrinho, ConselhoContato), `lib/conselho/acompanhar/{contato,padrinho,ciclo}.ts`, `app/api/estudo/acompanhar/route.ts` (interno), `server.js` (o tick), `app/api/estudo/[id]/pusher-auth` (grava `vistoEm`), os gatilhos `avancarArvore` em `tarefas/server.ts` e no progresso (1 linha cada, `.catch`) + testes.
**Gate C6:** T-CIC, T-CON, T-PAD, T-GAT verdes; o `?seco=1` devolve o texto do recado de uma pessoa fake; flag desligada → o tick não liga (teste do `server.js` por leitura do arquivo, como os testes de fonte que o repo já tem).

### C7 · Visual: painel Conselho, "seu padrinho" e galho no mapa
Arquivos: `components/estudo/conselho/{PainelConselho,AvatarConselho,SeuPadrinho,GalhoConselho}.tsx`, hook `useConselho.ts` (Pusher + GET), `app/zz-conselho/page.tsx` (eventos simulados) + testes `.test.tsx`.
**Gate C7:** T-VIS verdes; captura de tela da prévia (puppeteer-core + Chrome local, receita da memória "Loading panorâmicas") mostrando um avatar piscando e o placar.

### C8 · WhatsApp e o fio
Arquivos: `lib/conselho/acompanhar/{fio,ferramentas}.ts`, `lib/whatsapp/service.ts` (desvio **antes** do `:189`, ≤ 10 linhas), o contexto do estudo no turno da DM (`lib/canal/agent-turn.ts`: o `systemContext` é montado em `:222` e o `executarTurno` está em `:263`; acrescente um bloco "Estudo que você acompanha" **só** quando o canal é `dmAgente` e existe um fio aberto, atrás da flag) + testes.
**Gate C8:** T-FIO verdes; sem fio aberto, `handleInbound` gera **exatamente** as mesmas chamadas de antes (snapshot de chamadas no fake); "me lembra amanhã 19h" no fio cria `ZaeonLembrete(origem:"conselho")`.

### C9 · Ciclos 2+, Padrões da referência e lugar do comportamento
Arquivos: `lib/conselho/{ciclo,padroes,pii}.ts`, rota `POST /api/estudo/[id]/conselho/ensinar` (só o dono, só com o estudo concluído) + testes; o campo `comportamento` editável no admin dos agentes (só a leitura e o uso; a tela pode ser um PR à parte).
**Gate C9:** T-CIC2, T-PAD2, T-PII verdes.

## 8. Matriz de testes (o dono pediu a fundo; isto é obrigatório)

> Convenções: vitest; relógio injetado; banco = o molde `dbEmMemoria` (`lib/estudo/tarefas/memoria.ts`) estendido para os modelos novos (`lib/conselho/memoriaDb.ts`); modelo = `falarFake`, que devolve strings determinísticas a partir de `(agentKey, papel, rodada)` e **registra a ordem**; Pusher = `publicarFake` que acumula `[canal, evento, payload]`; WhatsApp = `notifyFake`. Nada de rede.

### 8.1 Unitários (puros)

| ID | O que prova |
|---|---|
| T-REU-1 | comitê 3 rodadas × 4 membros: ordem exata `[PI,m1..m4]×3 + [PI]`; `rodadasExecutadas=3`; ata com as 5 seções |
| T-REU-2 | "pass" não vira fala visível nem conta no loop guard; aparece em `falas` com `pass:true` |
| T-REU-3 | PI ∈ membros → erro; membros repetidos → erro; 0 membros → erro; > 7 → erro |
| T-REU-4 | ledger `emLoop` em 2 rodadas seguidas → `estagnacao`, e a rodada final do PI **roda**; 1 só não encerra |
| T-REU-5 | `cancelado()` no meio → a final do PI roda com o que tem; `cancelada` |
| T-REU-6 | orçamento acaba no meio → `teto`; a final do PI roda **se couber 1 chamada**, senão a ata sai do que já houve |
| T-REU-7 | `tipo:"critico"`: ordem `[ag, crit, ag, crit, …, ag]` |
| T-REU-8 | `extrairSecoes` com seção ausente → `""`; cabeçalho com espaço/caixa diferente ainda casa |
| T-REU-9 | `normalizarVoto`: `bloqueia` sem justificativa (< 15 caracteres) → `ressalva`; `opcaoId` inexistente → sem opção |
| T-REU-10 | `apurar`: maioria; empate; tudo `ressalva` → `escolhida null` e motivo; 1 `bloqueia` → `bloqueios.length 1` |
| T-REU-11 | bloqueio persiste depois da rodada extra → `encerradaPor:"bloqueio"`, o nó vai para `humano` |
| T-REU-12 | `normalizarRegistro` sem 1 passo por pessoa → `null` (L3); passo sem verbo/onde → `null`; prazo fora de 1..14 → recorta |
| T-REU-13 | contagem de chamadas = fórmula do K1 (3 configurações) |
| T-REU-14 | `emitir` recebe `estado` antes de cada fala (`redigindo`) e `ocioso` depois; a ordem dos eventos bate com as falas |
| T-FIC-1..5 | fonte inventada pelo modelo é descartada; `refId` inválido sai; 0 refs → a referência da família do domínio entra como padrão; `retrievePapers` lança → Ficha sem estado da arte + hipótese; conceitos > 5 → recorta |
| T-REF-1..4 | `REFERENCIAS.length ≤ 100`; ids únicos; toda referência tem os 7 níveis com ≥ 1 pergunta; toda família tem ≥ 1 referência |
| T-ESP-1..5 | `montarConselho`: obrigatórios primeiro, 3..7, sem `agentKey` repetido; `quando(ficha)` liga `seguranca` em produto com dados pessoais; papel sem `agentKey` → mentor; todo `agentKey` existe no roster (teste cruzado com `lib/agents/roster.ts`) |
| T-BRA-1..4 | o autor não ranqueia a própria ideia; os rótulos não revelam o autor; Borda determinística com seed; empate → menor rótulo |
| T-ARV-1..8 | `niveisParaAbrir` para cada gatilho; nunca pula nível; nunca reabre decidido; `veto` reabre o mesmo; `concluido` → 7 e depois ciclo+1 com [4]; `gatilhoDoProgresso` 25/50/80/100% |
| T-RIT-1..n | **uma linha da tabela do K7 = um teste** (incluindo o `online` → board, nunca WhatsApp) |
| T-ORC-1..4 | 1/dia somando estudos; 3/semana por estudo; `zaeon:*` conta no dia; a virada do dia é no fuso da pessoa (`localParts`) |
| T-CON-1..4 | o validador do texto do contato: ≤ 600, tem "?", sem palavra banida, sem nome de outra pessoa do estudo |
| T-PAD-1..3 | `escolherPadrinho`: pela tarefa; pela fase; empate pelo menos afilhados; estável em chamadas repetidas |
| T-PII-1..3 | o padrão promovido não contém e-mail, telefone, nome de membro nem o título literal do estudo |
| T-ESC-1 | **teste de fonte**: `iniciarConselho` só aparece em `app/api/estudo/gerar/route.ts`, `app/api/estudo/route.ts` e `lib/conselho/**`; aparecer em `lib/agent/**` ou `app/api/ai/**` falha |
| T-LEI-1 | o texto de `lib/conselho/leis.ts` entra **inteiro** no system de todo membro (igualdade de substring) |

### 8.2 Integração (banco em memória + fakes)

| ID | O que prova |
|---|---|
| T-ORQ-1 | `iniciarConselho` → `ConselhoEstudo.ativo` + 3 nós decididos + 3 atas `EstudoArquivo(origem:"conselho")` + padrinho para cada membro do estudo |
| T-ORQ-2 | idempotência: o mesmo job 2× → 1 nó, 1 ata, 1 escrita de memória |
| T-ORQ-3 | o modelo cai no meio do nó 2 → o nó 2 vira `falhou` com motivo, o nó 3 **não** abre (não pula), e o retry do job retoma |
| T-ORQ-4 | teto do estudo no dia → os nós seguintes esperam o dia seguinte (o relógio injetado avança) |
| T-ORQ-5 | veto do dono → o mesmo nível reabre com o veto na pauta; o registro antigo fica em `vetado` |
| T-ORQ-6 | L1: nenhuma chamada do orquestrador escreve em `EstudoTarefa`, `progressoEstudos` ou arquivo de outro autor (spy no db fake) |
| T-MEM-1..5 | tabela do K6 escrita certinha; leitura com `papelNoEstudo` (não-membro → nada); memória desligada → tudo funciona; drawer ≤ 4 KB; o Caderno da pessoa usa o `userId` **dela** |
| T-GAT-1..4 | tarefa provada da fase 3 → `avancarArvore("produto_provada")`; `concluidoEm` → `concluido`; individual a 50% → `produto_provada`; gatilho repetido não duplica nó |
| T-CIC-1..6 | o tick: só estudos ativos; respeita orçamento/quiet/silenciado/online; `?seco` não grava nem manda; a resposta conta os pulados por motivo |
| T-FIO-1..6 | resposta no WhatsApp com fio aberto → padrinho (não o mentor); sem fio → `answerOnWhatsApp` chamado como antes (snapshot); fio vencido → fluxo normal; `PARE` continua desligando tudo; "me lembra amanhã 19h" → `ZaeonLembrete`; ferramenta de tarefa **não existe** (lista de ferramentas por igualdade) |
| T-CIC2-1..3 | ciclo 2 abre o nível 4 com o registro do 7 na pauta; o Livro cresce (append, nunca sobrescreve); o painel mostra "Temporada 2" |

### 8.3 Simulador de 30 dias (C5): o teste que garante que não vira spam

`lib/conselho/acompanhar/simulador.ts`: um laço puro que avança o relógio de 15 em 15 min por 30 dias, chama `ritmoDe`/`proximoDegrau`/`cabeNoOrcamento` e aplica as respostas das **personas sintéticas**:

| Persona | Comportamento | Asserções |
|---|---|---|
| Assídua | 1 sinal por dia | **0** contatos |
| Some e volta | some 5 dias, volta sozinha | degrau 1 no dia 2–3, **no máximo** degrau 2; zera ao voltar |
| Fantasma | some para sempre | sequência 1 → 2 → 3 → 4 e **nada depois do 4**; total ≤ 5 contatos em 30 dias |
| Responde e não faz | responde a todo contato, sem sinal novo | nunca passa do degrau 2; contatos espaçados ≥ 36 h |
| Sem WhatsApp | fantasma sem link | nunca degrau 2; no máximo 2 recados in-app seguidos |
| Coruja | só ativa das 23h às 2h, com quiet 22–7 | nenhum WhatsApp no quiet; o recado no board quando ela está online |
| Multiestudo | 3 estudos, todos parados | ≤ 1 contato por dia **somando** os 3 |
| Dona sumida | a dona do estudo some | o degrau 3 **não** avisa ela mesma; pula para o 4 |

O simulador é a prova de A1–A6. Se uma asserção cair, o PR não sobe.

### 8.4 Rotas (padrão dos testes de rota que o repo já tem)
- Flag desligada → 404 em todas as rotas novas.
- Não-membro → 403/404 (IDOR) no GET do conselho, nas falas e no veto.
- Leitor → GET ok, veto 403; dono → veto ok.
- `POST /api/estudo/acompanhar` sem `x-internal-token` → 401.
- `POST /api/estudo/gerar` com `ESTUDO_CONSELHO=1` responde **antes** do conselho terminar (o `iniciarConselho` é só enfileirar); com o conselho lançando, a rota ainda responde 200.

### 8.5 Componentes (`.test.tsx`)
- O avatar ganha a classe "falando" no `conselho:estado` com `redigindo` e perde no `ocioso`; com `prefers-reduced-motion`, sem animação.
- O placar soma votos ao vivo; o payload truncado (`…`) dispara 1 GET do nó.
- "Seu padrinho" aparece só para quem tem padrinho; "falar com ele" chama a rota da DM.
- O painel não renderiza com `recursos.conselho` ausente.

### 8.6 Smoke opt-in com modelo e banco reais (não rodam no CI)
- `CONSELHO_SMOKE=1` + `MONGO_TESTE_URL` (banco **não-prod**, padrão do `licao.mongo.test.ts`): cria 1 estudo, roda os níveis 1–3 com o modelo real e confere a ata, os votos e o registro válido (L3). Reporta as chamadas e o tempo.
- `?seco=1` do acompanhar contra uma pessoa de teste: lê o texto e checa o validador.

### 8.7 Avaliação de qualidade (eval, fora do CI, molde do `octa-evals.yml`)
- 10 temas fixos × níveis 1–3 → o juiz (modelo forte) dá nota de 1 a 5 em 5 critérios:
  1. a Ficha é acadêmica **e** prática;
  2. as opções são distintas entre si;
  3. houve discordância real (pelo menos 1 `ressalva`/`bloqueia` em ≥ 30% dos nós);
  4. o passo da pessoa é concreto;
  5. nenhum fato sem fonte foi afirmado como certo.
- Média ≥ 3,5 para ligar em prod. O relatório vai para `docs/evals/conselho-<data>.md`.

## 9. Flags, env e deploy (o que o dono liga; checklist do PR que cria cada uma)

| Variável | Onde | Padrão | PR |
|---|---|---|---|
| `ESTUDO_CONSELHO` | web + worker | vazio (off) | C3 |
| `CONSELHO_RODADAS` | web + worker | 2 (teto 3) | C3 |
| `CONSELHO_TETO_CHAMADAS_NO` / `CONSELHO_TETO_ESTUDO_DIA` | web + worker | 30 / 120 | C3 |
| `CONSELHO_TENANT_SISTEMA` | web + worker | vazio = os Padrões ficam desligados | C9 |
| `ESTUDO_ACOMPANHAR` | web (tick) + worker | off | C6 |
| `ESTUDO_ACOMPANHAR_MIN` | web | 15 | C6 |
| `CONSELHO_LIMIARES` | web + worker | vazio = `LIMIARES` | C5 |
| `ESTUDO_ACOMPANHAR_WHATSAPP` | worker | off | C8 |

Toda variável nova entra **nos 3 lugares** do `.github/workflows/deploy.yml`: o bloco `env:` (perto de `:311`), a lista `envs:` do passo SSH (`:328`) e o laço `for k in …` que escreve o `.env` (`:562`). Entra também em `docker-compose` **web e worker**. Variável sem Variable no GitHub = desligada. A ordem para ligar: C3 → `ESTUDO_CONSELHO=1`; depois `ESTUDO_ACOMPANHAR=1` (só in-app); e só por último `ESTUDO_ACOMPANHAR_WHATSAPP=1`.

## 10. Riscos e anti-objetivos (falharia mesmo funcionando)

- **Conselho teatral**: todo mundo concorda e ninguém discute. É medido no eval (critério 3); o prompt do membro diz "você pode e deve discordar" (virtual-lab).
- **O agente fazendo pela pessoa**: L1, com teste de spy (T-ORQ-6) e lista fechada de ferramentas (T-FIO-6).
- **Spam / ban de chip**: A1–A6 + simulador (§8.3). WhatsApp só no fim da ordem de ligar.
- **Constranger quem sumiu**: A6 (o aviso ao dono é privado; nada no board).
- **Custo fora de controle**: tetos por nó e por estudo/dia + tier barato nos membros + contagem testada.
- **Memória vazando entre pessoas**: K6 com o tenant certo por gaveta + IDOR testado + filtro de PII nos Padrões.
- **Fato inventado com cara de ciência**: L2 (a Ficha só cita `retrievePapers`; o resto é hipótese).

## 11. Decisões assumidas pelo autor (vetáveis pelo dono **antes** do PR correspondente)

1. **Tenant da memória do estudo** = o dono do estudo, com a leitura liberada aos membros por `papelNoEstudo` (C4).
2. **Retenção**: os drawers do conselho ganham `meta.expiraEm` = +365 dias; a pessoa pode apagar **o próprio Caderno** (rota no C8). Os Padrões não expiram, mas só nascem com o aceite do dono (C9).
3. **O conselho roda depois do esqueleto** e não atrasa a criação. A Ficha não altera o esqueleto neste prompt.
4. **O veto do dono do estudo** reabre o nível.
5. **As 12 referências** da §5.K3.
6. **PI = `zaeon`**, porque não existe `zion` no roster.
7. **Limiares** de 2/4/7/14 dias e espera de 36 h por resposta, ajustáveis por env sem deploy.
8. **Padrinho por pessoa**, estável, escolhido pela tarefa ou pela fase.

**Pendente do dono (não bloqueia C1–C7):** o texto do `comportamento` de cada especialista (C9); ligar o WhatsApp (C8) depois de ver o `?seco=1` de 3 pessoas reais.

## 12. O que NÃO fazer

- Não tocar em `lib/agent/trajectory.ts`, `runChatTurn`, no protocolo do chat nem em `lib/scholar/*`.
- Não criar vocabulário de estado de agente: use `EstadoAgente`.
- Não criar tabela de eventos de atividade: os sinais são **lidos** das fontes que já existem (+ `vistoEm`).
- Não usar `Promise.all` nas falas de um mesmo nó: a ordem é a do `run_meeting`. Nós de **estudos diferentes** podem rodar em paralelo; o mesmo estudo roda em série.
- Não mandar WhatsApp a partir de rota web: só pelo worker/tick, com `notifyWhatsApp`.
- Não usar Evolution (regra do dono); o envio é pelo caminho de hoje (chips/whatsmeow).
- Não ligar nada em prod. Não editar `audit-baseline` (regra do dono).
- Não pular gate: vermelho = parar e reportar com a saída do teste.

## 13. Relatório final (o que entregar ao dono)

Uma tabela com os 9 PRs (link, gate, contagem de testes), mais:
- as variáveis criadas e a ordem de ligar;
- o resultado do eval (§8.7), se rodou;
- 3 textos `?seco=1` de contato (sem dado pessoal);
- **o que NÃO foi verificado**: modelo real, Mongo real, Pusher real e WhatsApp real, cada um com o motivo.
