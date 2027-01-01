/**
 * lib/agent/runChatTurn.ts — UM turno do harness da Aura, extraído do /api/ai/chat pra
 * rodar em DOIS lugares (espelha lib/scholar/pipeline.ts):
 *   - inline no request (hoje, e fallback de CHAT_BG): turnId = null, `emit` → stream;
 *   - no WORKER da fila "chat" (CHAT_BG=1): turnId = o ChatTurn, `emit` → parcial no banco.
 *
 * O laço é o de sempre — buildHarnessDeps + runTrajectoryTraced. Nada foi reimplementado:
 * este arquivo é o bloco que vivia dentro do ReadableStream do route, com as dependências
 * da REQUISIÇÃO trocadas por parâmetros. A troca que importa é o dono do turno: no worker
 * não existe sessão NextAuth, então o `userId` chega pronto (o route o derivou da sessão).
 *
 * Contrato do `emit`: recebe pedaços de PROTOCOLO (eventos @@PROGRESS@@\n). O payload final
 * NÃO passa por ele — volta como retorno (HarnessOutput), e quem chamou decide onde escrever
 * (outputToWire no stream; `answer` no ChatTurn). Assim o parcial persistido nunca contém
 * a resposta pela metade — EXCETO no modelo local (lib/agent/turnoLocal): lá a resposta vem em
 * streaming pelo próprio `emit` (o aluno a vê nascer) e o payload final é texto vazio; quem
 * reengata recebe `partial + wire`, que é a resposta inteira.
 *
 * Modelo escolhido pelo aluno (`modelo`, id de lib/chat/modelos): Claude → o harness inteiro com
 * esse modelo; Zaeon (local) → o caminho enxuto, e se o local não começar a responder, o Claude
 * responde. No fim sai um evento "quem respondeu" (serializarModelo) com o que o SERVIDOR usou.
 */
import { getTool } from "./runtime";
import { PREFERENCIAS_PADRAO, blocoDasPreferencias, ehPadrao, reflexoesComEsforco, semAsDeInternet, soAsDeConsulta } from "./preferenciasDoTurno";
import { blocoDasLicoes } from "./licoesDeFalha";
import { buildHarnessDeps, resolveHarnessOutput, type HarnessOutput } from "@/lib/agent/aura-harness";
import { surfaceLedger } from "@/lib/llm/ledger";
import { orquestrarTurno } from "@/lib/orquestra/orquestrador";
import { novoIdDeTarefa } from "@/lib/orquestra/contrato";
import * as mem from "@/lib/agent/memory-provider";
import { serializarProgresso, serializarModelo, serializarPrevia } from "@/lib/agent/progresso";
import { criarEmissorPrevia } from "@/lib/agent/previa";
import { blocoFonteColada, objetivoComFonte, pedidoParaTitulo, separarFonteColada } from "@/lib/agent/fonteColada";
import { blocoDosAnexos, blocoOutrosArquivos } from "@/lib/agent/anexos";
import { sinteseLigada } from "@/lib/agent/sintese-flag";
import { graficoLigado } from "@/lib/agent/graficosDoTurno";
import { MODELO_PADRAO, modeloDoId, nomeDoModeloServido, viaGateway } from "@/lib/chat/modelos";
import { podeProNasPesadas } from "@/lib/ai/proNasPesadas";
import { GRUPOS_CLAUDE, MODELO_PADRAO as MODELO_PADRAO_LLM, degrauDoModelo } from "@/lib/llm/modelos";
import { podeClaudeNoChat } from "@/lib/chat/premiumChat";
import { markRunning, saveDone, saveError } from "@/lib/agent/chat-turn-store";
import type { Wing } from "@/lib/agent/memory";
import { mentorBySlug } from "@/lib/agent/mentors";
import { blocoDeEntregaveis, lerBriefing } from "@/lib/tcc/briefing";
import { capacidadeDe, habilidadesDoTurno, toolsPermitidas } from "@/lib/agents/capacidades";
import { agenteChat, type AgenteChatId } from "@/lib/agents/chatAgentes";
import { vozDoTurno } from "@/lib/agents/voz";
import { escopoDoTurno } from "@/lib/agents/escopo";
import { pedeImagem } from "@/lib/agent/pedeImagem";

export type ChatTurnParams = {
  prompt: string;
  /** Superfície crua do cliente ("sala-de-estudos", "pesquisa"…) — o harness decide o modo por ela. */
  surface: string | null;
  /** Dono do turno, derivado da SESSÃO pelo route. null = anônimo (sem memória). */
  userId: string | null;
  /** systemContext já com o mentor na frente (o route resolve, como sempre fez). */
  systemContext?: string;
  history: Array<{ role: string; text: string }>;
  /** World-state do cliente (AgentContext). Só JSON: atravessa a fila. */
  agentContext?: Record<string, unknown> | null;
  mentor?: { slug: string; wing: Wing } | null;
  /** Modelo escolhido no composer (id de lib/chat/modelos; o route já validou). Ausente = padrão. */
  modelo?: string;
  /**
   * QUEM o aluno escolheu no seletor (lib/agents/chatAgentes). Atravessa a fila como string.
   *
   * Antes deste campo o turno era SEMPRE a Aura — a escolha morria no localStorage do lab. É daqui
   * que saem três coisas: a voz (`transformarSystem`), as habilidades (o portão de tools) e a base
   * por área do RAG. Ausente = "aura", que é o comportamento de antes, byte a byte.
   */
  agente?: AgenteChatId;
  /**
   * F3 · os ARQUIVOS anexados, com o TEXTO já extraído pela rota (lib/agent/anexos-server). Vêm
   * prontos, e não como bytes, por dois motivos: as chamadas do harness vão pelo envelope, que é
   * texto; e assim o turno atravessa a fila do CHAT_BG como JSON. Vazio/ausente = turno sem anexo.
   */
  anexos?: import("@/lib/agent/anexos").AnexoDoTurno[];
  /**
   * F-visão ("be my eyes") · as IMAGENS anexadas. Ao contrário dos `anexos` (texto), estas viajam com
   * os BYTES (base64), porque a tool `descrever_imagem` precisa olhar a imagem — e por isso o turno de
   * imagem roda INLINE, nunca pela fila do CHAT_BG (base64 pesado não vai pro Redis). Só a rota com a
   * flag VISAO_HARNESS as preenche; ausente = turno sem imagem (o caminho de hoje, byte a byte).
   */
  imagens?: import("@/lib/agent/toolsVisao").ImagemDoTurno[];
  /**
   * O MOTOR que o aluno escolheu ao plugar um agente da orquestra na Loja (lib/orquestra/catalogo). O turno
   * continua sendo da Aura; a orquestra confere plano e chave e, se puder, entrega o trabalho a esse motor.
   */
  motorPedido?: string;
  /** documentos da base da pessoa que ela pôs em pausa (lib/rag/fontesEmPausa); a rota já validou. Ausente = nenhum. */
  fontesEmPausa?: string[];
  /** os ajustes que a pessoa escolheu para o turno (lib/agent/preferenciasDoTurno); a rota já validou. Ausente = padrão. */
  preferencias?: import("@/lib/agent/preferenciasDoTurno").Preferencias;
  /**
   * O id da tarefa a que as chamadas deste turno pertencem no TokenLedger (`taskId`). O console da orquestra
   * reserva o id antes de rodar, pra a trilha e o ledger do turno andarem juntos. Ausente = um id novo.
   */
  tarefaId?: string;
};

export async function runChatTurn(
  turnId: string | null,
  params: ChatTurnParams,
  emit: (chunk: string) => void,
): Promise<HarnessOutput> {
  const { userId, surface, mentor } = params;
  const prompt = String(params.prompt || "");
  // A AGENTE DESTE TURNO. O mentor ativo ACRESCENTA habilidade (ele é a Aura parametrizada), nunca
  // tira — ver habilidadesDoTurno.
  const agente: AgenteChatId = params.agente ?? "aura";
  const comecoDoTurno = Date.now();
  const cap = capacidadeDe(agente);
  const nomeDaAgente = agenteChat(agente).nome;
  const habilidades = habilidadesDoTurno({
    agente,
    habilidadesDoMentor: mentor?.slug ? mentorBySlug(mentor.slug)?.enabledSkills ?? null : null,
  });

  /**
   * `specific_knowledge` — O DADO DELA RESPONDENDO POR SI.
   *
   * Pra quem tem a habilidade `anatomia`, a pergunta é testada contra os 3.432 conceitos do atlas,
   * palavra por palavra. É o único sinal que `termosProprios` não dá: o aluno que digita o nome em
   * latim ou inglês ("hippocampus", "femur"). O alcance é esse e só esse — `termoDeBusca` não
   * tokeniza (ele procura a string INTEIRA no mapa PT→EN), e por isso a pergunta vem fatiada aqui
   * em vez de inteira; jogar a frase toda devolveria `false` sempre.
   *
   * Palavras de 4+ letras, no máximo 12: um teto, porque isto roda em todo turno dela.
   */
  const reconheceDoProprio = habilidades.includes("anatomia")
    ? await (async () => {
        const [{ carregarAtlas }, { buscarConceitos }] = await Promise.all([
          import("@/lib/anatomia/carregar"),
          import("@/lib/anatomia/busca"),
        ]).catch(() => [null, null] as any);
        if (!carregarAtlas || !buscarConceitos) return undefined;
        return (pergunta: string): boolean => {
          const atlas = carregarAtlas();
          if (!atlas) return false;                    // sem manifesto em disco: o sinal não existe
          const palavras = String(pergunta).toLowerCase().match(/[\p{L}]{4,}/gu)?.slice(0, 12) ?? [];
          return palavras.some((w) => buscarConceitos(atlas, w, 1).total > 0);
        };
      })()
    : undefined;

  const veredictoDeEscopo = escopoDoTurno({
    pergunta: prompt,
    areaDaAgente: cap.area,
    termosProprios: cap.termosProprios,
    reconheceDoProprio,
  });
  // "escreva um artigo com base neste: <artigo colado>": o PEDIDO (curto) é o objetivo do turno — roteador, buscas,
  // título; o texto colado vira bloco de contexto (lib/agent/fonteColada). Sem texto colado, tudo igual a antes.
  const colada = separarFonteColada(prompt);
  const objetivo = colada.fonte ? objetivoComFonte(colada) : prompt;
  // Tudo que o turno narrou até aqui — vai junto com a resposta pro banco, pra quem
  // reengatar depois ver as mesmas fases que quem ficou na sala viu.
  let narrado = "";
  const narrar = (chunk: string) => {
    narrado += chunk;
    try { emit(chunk); } catch { /* canal fechado/abortado: o turno segue, progresso é enfeite */ }
  };

  if (turnId) await markRunning(turnId);
  try {
    // RAG F2: base da turma + pessoal. Dispara já, em paralelo com memória/cartolina/TCC/árvore
    // (não soma latência); import lazy pra o load do módulo nunca tocar o pg. O módulo já não
    // rejeita, mas se rejeitar (ou o import falhar) loga e vira null — a base nunca derruba o turno.
    // #873 PR 3 (parte 2): o critério do #868 no chat — pedido sem assunto não busca; com anexo, sem as bases públicas
    const busca = (await import("@/lib/rag/buscaDoTurno")).buscaDoTurno({ pergunta: objetivo, temAnexo: !!params.anexos?.length });
    // #873 PR 4: com anexo, os NOMES dos outros arquivos guardados (pra apontar "isso está no seu outro arquivo")
    const outrosArquivosPromise: Promise<string[]> = params.anexos?.length && userId
      ? Promise.race([
          Promise.all([import("@/lib/rag/pg"), import("@/lib/rag/store")])
            .then(([pg, st]) => st.listarDocumentos(pg.ragPg(), { donoId: userId }))
            .then((ds) => ds.filter((d) => d.status !== "erro" && !(params.fontesEmPausa ?? []).includes(String(d.id))).map((d) => d.titulo || d.nomeArquivo || "")),
          new Promise<string[]>((r) => setTimeout(() => r([]), 1500)),
        ]).catch(() => [])
      : Promise.resolve([]);
    const basePromise = !busca.buscar ? Promise.resolve(null) : import("@/lib/rag/turno")
      // + as bases por área (lib/rag/areas): a do mentor ativo e a geral (ENEM, conceitos)
      // F4: com a flag, a consulta é LARGA (K_AMPLO) pra todo documento aparecer no agrupamento por
      // documento. O bloco de citação do prompt continua recebendo só o top-k — ver `baseCurta`.
      .then(async (m) => m.baseParaTurno({
        userId, pergunta: objetivo,
        ...(params.fontesEmPausa?.length ? { semDocumentos: params.fontesEmPausa } : {}),
        // A ÁREA DA AGENTE vem antes da do mentor: a Zenita é a da medicina por ser quem é, não por
        // haver um mentor de medicina ativo (é lá que moram os datasets de saúde do HF).
        areas: busca.areasPublicas ? (await import("@/lib/rag/areas")).areasDoTurno(cap.area ?? mentor?.slug) : [],
        // o gráfico de cobertura por documento (G3) precisa do MESMO agrupamento, então ele também
        // pede a consulta larga — senão `HARNESS_GRAFICO=1` com `HARNESS_SINTESE=0` produziria um
        // gráfico silenciosamente ausente, que é a dependência não declarada de sempre.
        ...(sinteseLigada() || graficoLigado() ? { k: (await import("@/lib/rag/porDocumento")).K_AMPLO } : {}),
      }))
      .catch((e) => {
        console.error("[rag/chat] base do turno falhou:", (e as Error)?.message ?? String(e));
        return null;
      });
    /**
     * TRECHOS EM PAPEL (lib/trechos, flag TRECHOS_EM_PAPEL): a pessoa quer VER o que o material dela diz ("onde a
     * apostila fala de X", "ache todos os trechos sobre Y"). A skill roda em PARALELO com o preparo (memória, base,
     * cartolina): plano → busca larga → varredura do documento inteiro → juiz → citação conferida letra por letra.
     * Nunca lança; sem trecho, o turno é o de sempre.
     */
    const { pedeTrechos } = await import("@/lib/trechos/achar");
    const trechosMod = await import("@/lib/trechos/server");
    const temAnexoTexto = (params.anexos ?? []).some((a) => !a.escaneado);
    // #499 Parte 5: com `TRECHOS_EM_PAPEL` ligado (padrão ON), verifica trechos literais quando a pergunta
    // pede passagens do material OU quando há documento com texto anexado ao turno.
    const querTrechos = trechosMod.trechosEmPapelLigado()
      && ((!!userId && pedeTrechos(prompt)) || (temAnexoTexto && !pedeImagem(prompt) && prompt.trim().length > 0));
    const trechosPromise: Promise<import("@/lib/agent/contracts").TrechoEmPapel[]> = querTrechos
      ? (async () => {
          narrar(serializarProgresso({ fase: "gather", rotulo: "Procurando os trechos no seu material" }));
          const areas = (await import("@/lib/rag/areas")).areasDoTurno(cap.area ?? mentor?.slug);
          const r = await trechosMod.acharTrechosDaPessoa({ userId: userId ?? null, pergunta: objetivo, areas, ledger: { taskId: turnId ?? null }, anexos: params.anexos ?? [] });
          console.info("[trechos]", JSON.stringify({ achados: r.trechos.length, ...r.relatorio }));
          if (r.trechos.length) narrar(serializarProgresso({ fase: "gather", rotulo: `${r.trechos.length} ${r.trechos.length === 1 ? "trecho achado" : "trechos achados"} no seu material` }));
          return r.trechos;
        })().catch((e) => { console.warn("[trechos] turno seguiu sem trechos:", (e as Error)?.message ?? e); return []; })
      : Promise.resolve([]);
    const ac: any = params.agentContext && typeof params.agentContext === "object" ? params.agentContext : {};
    const hctx: any = {
      ...ac,
      userId: userId || undefined,
      activeTab: surface || ac.activeTab || "sala-de-estudos", // academicMode vem daqui (pesquisa→enforced)
      plan: "free",     // memória/studio/research = free; gate de plano é só compute pesado (PR03)
      execMode: "auto", // HITL "guiado" entra no PR07
      currentGoal: ac.currentGoal || objetivo.slice(0, 200),
      // Mentor ativo: andar de memória "<slug>/<userId>" (isola por mentor E por usuário).
      mentor: mentor?.slug,
      wing: mentor?.wing.label,
      // F3: os anexos viajam no ToolContext — é dele que `ler_anexo`/`listar_anexos` os tiram, e é
      // ele que o `disponivelNoTurno` consulta pra decidir se as tools existem neste turno.
      ...(params.anexos?.length ? { anexos: params.anexos } : {}),
      // F-visão: as imagens viajam no MESMO ToolContext — é delas que `descrever_imagem` tira os
      // bytes, e é o `disponivelNoTurno` dela que vê se há imagem neste turno.
      ...(params.imagens?.length ? { imagens: params.imagens } : {}),
      // O PORTÃO DE HABILIDADE (lib/agent/runtime ToolContext.toolsDoAgente): a base inteira pra
      // todas + as tools das habilidades desta. É o que faz `enabledSkills` deixar de ser rótulo.
      // "Não buscar na internet": as ferramentas de rede saem do portão, e com ele do cardápio do modelo
      toolsDoAgente: ((t) => (params.preferencias?.soConsulta ? soAsDeConsulta(t, (n) => getTool(n)?.risk) : t))(params.preferencias?.semInternet ? semAsDeInternet(toolsPermitidas(habilidades)) : toolsPermitidas(habilidades)),
    };
    let escolhido = modeloDoId(params.modelo);
    // #499 Parte 3: `ler_anexo` consulta `ctx.modelo` para ajustar o teto de leitura à janela real do modelo.
    hctx.modelo = escolhido?.grupo ?? MODELO_PADRAO_LLM;
    // `taskId` = o TURNO: todas as chamadas de modelo deste turno ficam ligadas no TokenLedger (o console Zaeon Hermes
    // agrupa por ele pra medir a saúde do chat — quantos turnos caíram na reserva, quanto cada fase levou).
    const ledgerTurno = { agentKey: mentor?.slug ?? agente, mentorSlug: mentor?.slug ?? null, userId: userId ?? null, surface: surfaceLedger(surface ?? hctx.activeTab), scopeId: typeof ac.cartolinaScopeId === "string" ? ac.cartolinaScopeId : null, taskId: turnId ?? params.tarefaId ?? novoIdDeTarefa() };
    // GATE do OPUS no chat = o MESMO da #786 no Octa: plano Max + flag premium + BUDGET por pessoa (virtual key,
    // que viaja no harness como `chaveGateway`). Sem direito, sem flag, ou a key não saiu → o turno responde com o
    // modelo padrão (Sonnet): fecha fechado, nunca gasta o modelo caro pela key do agente. lib/chat/premiumChat.
    // Sonnet e Haiku são de todos (dez/2026: o chat inteiro roda no Claude, com o harness completo).
    let keyGateway: string | undefined;
    if (escolhido && degrauDoModelo(escolhido.grupo) === "profundo") {
      const nomeDoCaro = escolhido.nome;
      if (userId && (await podeClaudeNoChat(userId))) {
        const [{ emitirVirtualKey }, { premiumBudgetUsd }] = await Promise.all([
          import("@/lib/octa/litellm"), import("@/lib/octa/modelosPremium"),
        ]);
        const vk = await emitirVirtualKey({
          userId, sessionId: ledgerTurno.taskId, maxBudgetUsd: premiumBudgetUsd(),
          duracao: "24h", modelos: [...GRUPOS_CLAUDE],
        }).catch(() => null);
        if (vk?.ok) keyGateway = vk.vk.key;
      }
      if (!keyGateway) {
        narrar(serializarProgresso({ fase: "draft", rotulo: `${nomeDoCaro} é do plano Max — respondendo com o Claude Sonnet` }));
        escolhido = null;   // sem direito/budget: o turno segue com o modelo padrão, abaixo
      }
    }
    // MODELO LOCAL (Zaeon/Contabo, hoje fora do catálogo): caminho enxuto em streaming, sem as tools do harness.
    // Não começou → segue pelo Claude (harness completo), abaixo.
    if (viaGateway(escolhido)) {
      narrar(serializarProgresso({ fase: "draft", rotulo: `${escolhido.nome} pensando no servidor Zaeon` }));
      try {
        const [{ turnoLocal }, { blocoDaBase }] = await Promise.all([import("@/lib/agent/turnoLocal"), import("@/lib/rag/citar")]);
        const s = await turnoLocal({
          prompt, history: params.history, systemContext: params.systemContext,
          base: blocoDaBase(await basePromise) || undefined, grupo: escolhido.grupo, key: keyGateway, ctx: ledgerTurno,
        }, (pedaco) => narrar(pedaco));
        if (s.interrompido) narrar("\n\n_(a resposta foi interrompida aqui)_");
        narrar(serializarModelo(nomeDoModeloServido(escolhido.grupo)));
        const outLocal: HarnessOutput = { mode: "text", text: "" };
        if (userId) {
          void Promise.all([import("@/lib/canal/usage"), import("@/src/lib/prisma")])
            .then(([u, { prisma }]) => u.registrarUso(prisma as any, mentor?.slug ?? "aura", userId)).catch(() => null);
        }
        if (turnId) await saveDone(turnId, outLocal, narrado);
        return outLocal;
      } catch (e: any) {
        console.warn("[chat] modelo local não respondeu — o Claude responde:", String(e?.message ?? e).slice(0, 160));
        narrar(serializarProgresso({ fase: "draft", rotulo: "Servidor local ocupado — respondendo com o Claude" }));
      }
    }
    // O CACHE DE RESPOSTAS (lib/rag/cacheRespostas, CACHE_RESPOSTAS=1): pergunta de conceito já respondida volta sem
    // modelo. Consulta EM PARALELO com o preparo abaixo, com o mesmo vetor da pergunta que o RAG da turma usa. Só no
    // modelo padrão (quem escolheu outro no composer quer aquele modelo), sem texto colado, pergunta autocontida e
    // impessoal. Qualquer falha = "não achou": o turno segue normal.
    const cache = await import("@/lib/rag/cacheRespostas");
    const escopoCache = cache.escopoDoCache(surfaceLedger(surface ?? hctx.activeTab), mentor?.slug);
    // #764: pedido de IMAGEM nunca consulta o cache — "faça uma imagem do coração humano" tinha virado explicação antes
    // do #756, e o cache seguia servindo essa explicação (com diagrama) em vez de deixar o turno gerar a imagem
    // #499 Parte 2: turno com anexo/imagem nunca usa nem grava o cache compartilhado (senão responderia sem ler o arquivo)
    const usaCache = ehPadrao(params.preferencias ?? PREFERENCIAS_PADRAO) && cache.cacheLigado() && !colada.fonte && !(params.anexos?.length) && !(params.imagens?.length) && (!escolhido || escolhido.id === MODELO_PADRAO) && cache.perguntaCacheavel(prompt) && !pedeImagem(prompt) && !querTrechos;
    const cacheP = usaCache
      ? Promise.all([import("@/lib/rag/pg"), import("@/lib/rag/embed")])
        .then(async ([{ ragPg }, { embedPerguntaCompartilhado }]) => cache.consultarCache(ragPg(), { pergunta: prompt, vetor: await embedPerguntaCompartilhado(objetivo), escopo: escopoCache }))
        .catch(() => null)
      : Promise.resolve(null);
    // Só anuncia quando é verdade: sem dono do turno não há memória pra reler.
    if (userId) narrar(serializarProgresso({ fase: "memoria", rotulo: "Retomando a conversa" }));
    // O PREPARO do turno, em PARALELO (out/2026, "as respostas estão lentas"): memória L3, bússola da cartolina,
    // trabalhos/TCC e árvore de habilidades não dependem um do outro — antes eram 4 awaits em fila e o turno pagava a
    // SOMA; agora paga o mais lento. Cada um continua best-effort do jeito que era.
    // CHAT ÚNICO (o cliente manda `chatUnico`): a conversa pode ter VÁRIOS trabalhos — a Aura vê todos, com o
    // aberto no editor marcado, e o roteador sabe que "agora outro sobre Y" é pedido de trabalho.
    const multi = ac.chatUnico === true;
    // Árvore de habilidades: posição do aluno no tópico + guardrail pedagógico. Best-effort.
    const skillTopic = typeof ac.skillTopic === "string" && ac.skillTopic.trim() ? String(ac.skillTopic).trim() : null;
    const skillNodeId = typeof ac.skillNodeId === "string" && ac.skillNodeId.trim() ? String(ac.skillNodeId).trim() : null;
    const tccModP = import("@/lib/tcc/turno"), cartolinaP = import("@/lib/map/memoria-turno");
    const [memBlock, cartolinaBlock, tccMod, cartolina, trabalhos, tccBlocoUnico, skillBlock] = await Promise.all([
      // wakeUp (L3, A8): recall + perfil pinado → systemContext. Best-effort; "" se o L3 não ligou.
      userId ? mem.wakeUpContext({ userId, surface: hctx.activeTab, hint: prompt, wingLabel: mentor?.wing.label }).catch(() => "") : Promise.resolve(""),
      // Memória do estudo → agente (a "bússola"): o que já foi estudado nesta conversa e o que está
      // em aberto. Com MAP_HARNESS o grafo (cérebro) é a fonte; senão a cartolina. "" sem nada.
      cartolinaP.then((m) => m.bussolaParaTurno(userId, ac.cartolinaScopeId, objetivo)),
      // TCC cross-sala: se a conversa já tem TCC, a Aura sabe (e edita por seção). "" com TCC_CROSS
      // off / sem TCC. O scope é o mesmo da cartolina (a aba do chat).
      tccModP,
      cartolinaP,
      multi ? tccModP.then((m) => m.trabalhosParaTurno(userId, ac.cartolinaScopeId, ac.trabalhoAbertoId)) : Promise.resolve(null),
      multi ? Promise.resolve("") : tccModP.then((m) => m.tccContextoParaTurno(userId, ac.cartolinaScopeId)),
      userId && skillTopic
        ? import("@/lib/skilltree/progress").then((m) => m.treeContextBlock(userId, skillTopic, skillNodeId)).catch(() => "")
        : Promise.resolve(""),
    ]);
    if (trabalhos?.total) hctx.trabalhos = { total: trabalhos.total, kind: trabalhos.kind };
    const tccBlock = multi ? trabalhos!.bloco : tccBlocoUnico;
    /**
     * O BURACO DE ROTEAMENTO (ver lib/tcc/briefing.ts): um pedido pode trazer duas entregas — o
     * documento E algo que é da resposta ("ao final, forneça uma lista dos dados que eu preciso
     * fornecer"). O turno é binário: tudo virava documento, e a segunda entrega sumia sem aviso.
     * Este bloco diz ao modelo, no system, o que tem de sair NESTA mensagem. Puro e barato: sai
     * vazio em pedido simples, então nenhum turno de hoje ganha texto novo no prompt.
     */
    const entregaveisBlock = blocoDeEntregaveis(lerBriefing(prompt).entregaveis);
    // Quem serviu (o envelope pode cair na reserva): fica o da resposta (draft) se houver, senão o último.
    let servido: { modelo: string; alvo?: string; phase?: string } | null = null;
    // F4 · COBERTURA POR DOCUMENTO. `baseCurta` é o que vai pro prompt e pras citações: `blocoDaBase`
    // numera [B1]..[Bn] por POSIÇÃO e o modelo devolve `citacoes_base: [n]`, então mandar a lista
    // larga desalinharia toda citação. O agrupamento viaja à parte, no ctx, pra síntese cruzada.
    const baseDoTurno = await basePromise;
    const baseCurta = baseDoTurno && sinteseLigada()
      ? { ...baseDoTurno, trechos: (await import("@/lib/rag/porDocumento")).trechosParaCitar(baseDoTurno.trechos) }
      : baseDoTurno;
    // o agrupamento serve a DUAS coisas: a síntese cruzada (F4) e o gráfico de cobertura (G3).
    // Qualquer uma das duas ligada já justifica montá-lo — é barato e é puro.
    if (baseDoTurno && (sinteseLigada() || graficoLigado()) && baseDoTurno.status === "ok") {
      const { agruparPorDocumento } = await import("@/lib/rag/porDocumento");
      const grupos = agruparPorDocumento(baseDoTurno.trechos);
      if (grupos.length) hctx.docsDaBase = grupos;
    }
    // F7 · O PRO NAS FASES PESADAS (plan/síntese/draft), só pra quem paga. Resolvido AQUI e não no
    // adaptador: é uma leitura de banco, e o adaptador é a camada que não sabe de plano nem de
    // conta. Falha fechado (erro = Flash) e tem memo de 60 s, pra não consultar a cada turno.
    const proPesadas = await podeProNasPesadas(userId);
    const trechosAchados = await trechosPromise;
    // o contexto do turno numa variável só: o harness da Aura E os motores da orquestra leem o MESMO
    // #873 PR 3 (parte 2): pedido vago ("resume") sem anexo → usar a conversa; se ela não disser, perguntar "de quê?"
    const vagoBlock = busca.vago ? (await import("@/lib/canal/pedidoVago")).INSTRUCAO_PEDIDO_VAGO.replace("conversa do canal", "conversa") : "";
    const outrosArquivosBlock = blocoOutrosArquivos(await outrosArquivosPromise, params.anexos ?? []);
    const prefs = params.preferencias ?? PREFERENCIAS_PADRAO;
    const systemContextDoTurno = [prefs.semPerguntas ? "" : vagoBlock, blocoDasPreferencias(prefs), blocoDasLicoes(userId), params.systemContext, memBlock, cartolinaBlock, tccBlock, entregaveisBlock, skillBlock, blocoDosAnexos(params.anexos ?? []), outrosArquivosBlock, colada.fonte ? blocoFonteColada(colada.fonte) : ""].filter(Boolean).join("\n\n") || undefined;
    const deps = buildHarnessDeps(hctx, {
      modelo: escolhido?.grupo,
      ...(keyGateway ? { chaveGateway: keyGateway } : {}),
      modeloEhPadrao: escolhido?.id === MODELO_PADRAO,
      proNasPesadas: proPesadas,
      onModelo(m) { if (!servido || servido.phase !== "draft" || m.phase === "draft") servido = m; },
      // a PRÉVIA da resposta: o texto do rascunho enquanto nasce, em PEDAÇOS (lib/agent/previa criarEmissorPrevia)
      onPrevia: criarEmissorPrevia((pedaco) => narrar(serializarPrevia(pedaco))),
      // A VOZ: troca "Você é a Aura" pelo nome da agente nos prompts do harness (lib/agents/voz).
      // undefined pra Aura — o caminho dela fica idêntico ao de antes.
      transformarSystem: vozDoTurno(nomeDaAgente),
      // `specific_knowledge`: decidido aqui (o dado da agente é server-side), obedecido no harness
      escopo: veredictoDeEscopo,
      // o PROTOCOLO do cargo: `ensemble` é lido no rascunho; `reflexoes` vai por TrajectoryOpts
      // (quem conhece `maxRevisions` é o motor), logo abaixo.
      protocolo: cap.protocolo,
      systemContext: systemContextDoTurno,
      history: params.history,
      baseConhecimento: baseCurta,
      trechosEmPapel: trechosAchados.length ? trechosAchados : null,
      // C5: cada chamada do turno grava no TokenLedger com quem/onde (mentor em agentKey E mentorSlug, como o registrarUso).
      ledger: ledgerTurno,
      // O CANAL DE PROGRESSO: cada fase do trajectory (plan → reason → draft…) vira um
      // evento. Uma falha do canal nunca derruba a resposta.
      onStep(step) {
        if (step?.kind !== "say") return;
        const rotulo = String(step.label ?? "").trim();
        if (!rotulo) return;
        narrar(serializarProgresso({ fase: String(step.detail ?? ""), rotulo }));
      },
    });
    // ACHOU no cache: a resposta guardada entra no lugar do motor (e segue pelo mesmo pós-processamento: memória,
    // cartolina, uso…). Não achou: o motor de sempre — e a resposta boa vai pro cache depois (fire-and-forget).
    const doCache = await cacheP;
    if (doCache) narrar(serializarProgresso({ fase: "finalize", rotulo: "Já respondi isso antes" }));
    // A ORQUESTRA (lib/orquestra, flag ORQUESTRA): decide QUEM trabalha — a Aura, um agente profundo
    // ou um enxame (Claude pelo gateway) — pelo plano da conta × formato do pedido. Com a flag
    // desligada é o `runTrajectoryTraced` de sempre, byte a byte.
    const orq = doCache ? null : await orquestrarTurno({
      objetivo, hctx, deps, userId,
      emSegundoPlano: !!turnId,
      trabalhoGeradoNoCliente: surface === "pesquisa" && !multi,
      systemContext: systemContextDoTurno,
      history: params.history,
      ledger: ledgerTurno,
      narrar,
      motorPedido: params.motorPedido,
      // o PROTOCOLO do cargo vale também quando a Aura responde por dentro da orquestra
      opcoesTrajetoria: { reflexoes: reflexoesComEsforco(cap.protocolo.reflexoes, prefs.esforco) },
      // as MESMAS bases por área do RAG do turno (a da agente antes da do mentor) — viram a tool dos motores
      areas: (await import("@/lib/rag/areas")).areasDoTurno(cap.area ?? mentor?.slug),
    });
    const { answer, state } = doCache
      ? { answer: doCache.answer as any, state: { intent: doCache.intent, kind: doCache.kind, artifacts: [], degraded: false } as any }
      : orq!;
    // as FOLHAS: o código tira os marcadores [[T#]] do texto e ancora cada trecho no parágrafo certo (lib/trechos/bloco).
    // Vale pra qualquer motor que respondeu (Aura ou orquestra): sem marcador, as folhas vão pro fim da resposta.
    if (!doCache && trechosAchados.length && answer && typeof answer === "object") {
      Object.assign(answer, (await import("@/lib/trechos/bloco")).comTrechos(answer as any, trechosAchados));
    }
    if (!doCache && usaCache && cache.respostaGuardavel(answer as any, state.intent, !!state.degraded)) {
      void Promise.all([import("@/lib/rag/pg"), import("@/lib/rag/embed")])
        .then(async ([{ ragPg }, { embedPerguntaCompartilhado }]) => cache.guardarNoCache(ragPg(), {
          pergunta: prompt, vetor: await embedPerguntaCompartilhado(objetivo), escopo: escopoCache,
          answer: answer as any, intent: state.intent, kind: state.kind, modelo: (servido as { modelo: string } | null)?.modelo ?? null,
        }))
        .catch((e) => console.error("[cache] guardar falhou:", String((e as Error)?.message ?? e).slice(0, 160)));
    }
    /**
     * A PEÇA DO ATLAS NO LUGAR DO PALPITE (lib/agent/anatomiaDoTurno). Para quem tem a habilidade
     * `anatomia`: se o PEDIDO nomeia uma estrutura que o atlas tem, o artefato do turno é ela — e não
     * o diagrama, a imagem ou o guia que o harness escolheria sozinho. Decidido pelo dado, sem modelo;
     * vale também para a resposta que veio do cache. Best-effort: sem atlas no disco, nada muda.
     */
    let respostaFinal = answer;
    if (habilidades.includes("anatomia")) {
      try {
        const [{ carregarAtlas }, { estruturaNomeada }, { artefatosComAnatomia }] = await Promise.all([
          import("@/lib/anatomia/carregar"), import("@/lib/anatomia/pedido"), import("@/lib/agent/anatomiaDoTurno"),
        ]);
        const atlas = carregarAtlas();
        const estrutura = atlas ? estruturaNomeada(atlas, objetivo) : null;
        if (estrutura) {
          const artefatos = artefatosComAnatomia({
            artefatos: (answer as { artifacts?: any[] }).artifacts ?? state.artifacts ?? [],
            objetivo, estrutura, explicito: state.intent === "gerar_artefato",
          });
          respostaFinal = { ...(answer as object), artifacts: artefatos } as typeof answer;
        }
      } catch { /* a peça é um ganho, não uma condição: o turno segue como estava */ }
    }
    /**
     * O PORTÃO DO ISOLAMENTO, para TODO agente (lib/agent/anatomiaDoTurno `validarArtefatosDeAnatomia`):
     * artefato de anatomia só viaja se o atlas consegue mostrá-lo ISOLADO. Título que é classe
     * genérica, o corpo inteiro ou estrutura que o atlas não tem cai aqui — carregar o que não é a
     * parte pedida é erro (decisão do dono, 2026-11-12), e erro não vira cartão.
     */
    {
      const atuais = ((respostaFinal as { artifacts?: any[] }).artifacts ?? state.artifacts ?? []) as any[];
      if (atuais.some((a) => String(a?.studioKind) === "anatomia")) {
        try {
          const [{ carregarAtlas }, { cenaDoConceito }, { validarArtefatosDeAnatomia }] = await Promise.all([
            import("@/lib/anatomia/carregar"), import("@/lib/anatomia/cena-do-conceito"), import("@/lib/agent/anatomiaDoTurno"),
          ]);
          const atlas = carregarAtlas();
          if (atlas) {
            const validos = validarArtefatosDeAnatomia(atuais, (titulo) => {
              const r = cenaDoConceito(atlas, titulo);
              return r.ok ? { ok: true, nome: r.dados.conceito.nome } : { ok: false };
            });
            respostaFinal = { ...(respostaFinal as object), artifacts: validos } as typeof answer;
          }
        } catch { /* sem atlas no disco a rota do cartão já recusa (503): nada a validar aqui */ }
      }
    }
    const out = resolveHarnessOutput(state, respostaFinal, surface, objetivo, { trabalhoNoEditor: multi });
    // TCC cross-sala: "crie um TCC sobre X" cria o TCC da conversa; nos turnos seguintes
    // `work.sections` vira operação por seção. AGUARDADO (é só banco, sem modelo) porque o cliente
    // precisa do workId pra abrir a aba — e best-effort: null nunca derruba o turno.
    const tcc = await tccMod.tccDoTurno({ userId, scopeId: ac.cartolinaScopeId, surface, intent: state.intent, kind: state.kind, prompt: colada.fonte ? pedidoParaTitulo(colada) : prompt, answer, multi, abertoId: ac.trabalhoAbertoId });
    // O texto das seções mora na ABA do TCC (e a Aura relê as seções pela bússola do TCC): a bolha
    // do chat leva só o núcleo + o aviso `tcc`, sem repetir o documento.
    if (tcc && out.mode === "structured") out.answer = { ...out.answer, work: undefined, tcc };
    // #873 PR 4: a peça nasceu, mas a bolha recusou por "a base não contém informações" → vira a confirmação
    if (tcc?.criado && out.mode === "structured") {
      const pj = await import("@/lib/documento/pecaJuridica");
      if (tcc.tipo === pj.TIPO_TRABALHO_PECA) out.answer = { ...out.answer, nucleo: pj.respostaDaPecaCriada(out.answer.nucleo, tcc.titulo) };
    }
    // VÍDEO DO DOCUMENTO pedido no chat ("faz um vídeo desse artigo" — lib/videodoc): AGUARDADO (só banco; a geração
    // corre em segundo plano) porque o card com ▶ vai NESTA resposta. Best-effort: falhou, a resposta segue sem ele.
    if (userId && out.mode === "structured") {
      const vd = await import("@/lib/videodoc/server");
      if (vd.videoDocOn() && (await import("@/lib/videodoc/pedido")).pedidoDeVideo(prompt)) {
        const videoDoc = await (await import("@/lib/videodoc/chat-server")).videoDoChat({ userId, scopeId: typeof ac.cartolinaScopeId === "string" ? ac.cartolinaScopeId : null, prompt, answer: tcc ? { ...answer, tcc } : answer }).catch(() => null);
        if (videoDoc) out.answer = { ...out.answer, videoDoc };
      }
    }
    // ESTUDO COMO ARTEFATO: "cria um estudo de X" / "põe isso em <lição>" — AGUARDADO (o cartão "Abrir o estudo" vai NESTA resposta).
    if (userId && out.mode === "structured") {
      const estudo = await (async () => {
        if (!(await import("@/lib/estudo/flag")).estudoArtefatoOn()) return null;
        const it = await import("@/lib/estudo/intencao");
        if (!it.pedeCriarEstudo(prompt) && !it.pedeMoverPara(prompt)) return null;
        const cs = await import("@/lib/estudo/chat-server");
        return cs.estudoDoChat({ userId, scopeId: typeof ac.cartolinaScopeId === "string" ? ac.cartolinaScopeId : null, prompt }, await cs.depsDeProducao(userId));
      })().catch(() => null);
      if (estudo) out.answer = { ...out.answer, estudo };
    }
    // BLUEPRINT REA (engenharia reversa): "faz a engenharia reversa de X" / "como X funciona por dentro" cria o
    // blueprint da conversa — um MÓDULO próprio no chat (estilo REA: achados por proveniência + reconstrução).
    // AGUARDADO só o `iniciarRea` (cria o id, pra o card ir NESTA resposta); a composição corre em 2º plano.
    if (userId && out.mode === "structured") {
      const reaT = await import("@/lib/rea-blueprint/tipos");
      const scopeIdRea = typeof ac.cartolinaScopeId === "string" ? ac.cartolinaScopeId : null;
      if (reaT.reaBlueprintOn() && scopeIdRea && (await import("@/lib/agent/aprender")).pedeEngenhariaReversa(prompt)) {
        const srv = await import("@/lib/rea-blueprint/server");
        const { textoDaResposta } = await import("@/lib/blueprint/patch");
        const titulo = String(out.answer.nucleo || prompt).replace(/\s+/g, " ").trim().slice(0, 120) || "Engenharia reversa";
        const id = await srv.iniciarRea(userId, scopeIdRea, titulo).catch(() => null);
        if (id) {
          out.answer = { ...out.answer, reaBlueprint: { id, titulo, gerando: true } };
          const grupoGateway = viaGateway(escolhido) ? escolhido.grupo : null;
          // CAMADA EXECUTORA REAL: se o pedido tem um alvo analisável (um site/URL no texto) E o motor do REA
          // está ligado (REA_BRIDGE_URL/TOKEN), rodamos a engenharia reversa DE VERDADE em paralelo e a evidência
          // real entra no blueprint como OBSERVAÇÃO. Sem motor/sem alvo → cai no modo leve (explicação), como antes.
          // O REA herda o modelo da superfície (gateway Claude/Zaeon) ou Gemini (ver genPadrao em server.ts).
          void (async () => {
            let evidencia: string | undefined, ferramentas: string[] | undefined;
            try {
              const rea = await import("@/lib/octa/rea");
              if (rea.reaBridgeConfigurado()) {
                const alvo = (await import("@/lib/rea-blueprint/alvoReal")).detectarAlvoReal(prompt);
                if (alvo) {
                  // mesmo tier da conta (dono/Max = motor primário; resto = motor dos usuários)
                  const tierRea = await (await import("@/lib/rea/tier")).reaTierDoUsuario(userId);
                  const r = await (await import("@/lib/rea-blueprint/executor")).executarReaReal(alvo, {
                    chamarRea: (o, e) => rea.chamarRea(o, e, fetch, tierRea),
                    uploadRea: (o, e) => rea.uploadRea(o, e, fetch, tierRea),
                  });
                  if (r.ok) { evidencia = r.evidencia; ferramentas = r.ferramentas; }
                }
              }
            } catch { /* motor fora do ar: segue no modo leve (explicação) */ }
            await srv.reaBlueprintDoTurno({ userId, scopeId: scopeIdRea, titulo, prompt, answerTexto: textoDaResposta(out.answer), history: params.history, grupoGateway, evidencia, ferramentas }).catch(() => null);
          })();
        }
      }
    }
    // Chat → memória: o turno entra no grafo do estudo (e a cartolina recebe a projeção) — ÚNICO
    // ponto de escrita por turno. Fire-and-forget. Seções que foram pro TCC não viram notas soltas.
    if (userId) void cartolina.fixarTurno({ userId, scopeId: ac.cartolinaScopeId, prompt, answer: tcc ? { ...answer, work: undefined } : answer, msgId: ac.cartolinaMsgId });
    // GATEKEEPER do cérebro (§2): barato, decide se a conversa é estudável (bolinha azul). Fire-and-forget.
    // Em seguida o BLUEPRINT PRÁTICO (lib/blueprint): conversa válida cria o estudo na Sala de Estudos e cada turno
    // seguinte o recompõe (flag BLUEPRINT_PRATICO; também fire-and-forget).
    if (userId) {
      const scopeId = typeof ac.cartolinaScopeId === "string" ? ac.cartolinaScopeId : null;
      void import("@/lib/map/gatekeeper")
        .then((g) => g.gatekeeperDoTurno({ userId, scopeId, prompt, history: params.history, answer }))
        .catch(() => null)
        .then(async (sinal) => {
          // estudo como artefato: a conversa de um estudo salva na lição dela e não gera blueprint solto
          const { estudoArtefatoOn } = await import("@/lib/estudo/flag");
          if (estudoArtefatoOn()) {
            const [{ salvarDoTurno }, { prismaDb }] = await Promise.all([import("@/lib/estudo/salvar"), import("@/lib/estudo/server")]);
            const r = await salvarDoTurno((await prismaDb()) as Parameters<typeof salvarDoTurno>[0], { userId, scopeId, prompt, answer: tcc ? { ...answer, tcc } : answer }).catch(() => null);
            if (r?.temEstudo) return;
          }
          const [{ blueprintOn }, { textoDaResposta }] = await Promise.all([import("@/lib/blueprint/tipos"), import("@/lib/blueprint/patch")]);
          if (!blueprintOn()) return;
          const { blueprintDoTurno } = await import("@/lib/blueprint/server");
          await blueprintDoTurno({ userId, scopeId, sinal, prompt, answerTexto: textoDaResposta(answer), history: params.history, answer: tcc ? { ...answer, tcc } : answer });
        })
        .catch(() => null);
    }
    // L3 write (A7, fire-and-forget): deriva o turno em drawers verbatim. Nunca bloqueia.
    if (userId) {
      void mem.writeTurnMemory({
        userId, surface: hctx.activeTab, scopeId: ac.currentStudyId ?? ac.currentResearchId ?? null,
        prompt, answer, wing: mentor?.wing,
      });
      // memória ligada a obras (ligada por padrão; MEMORIA_OBRAS=0 desliga): cada evidência com fonte vira "esta memória se apoia nesta obra". Nunca bloqueia.
      void Promise.all([import("@/lib/obras/server"), import("@/lib/obras/apanhar")])
        .then(([o, a]) => o.memoriaObrasOn() ? o.registrarApoios(userId, a.apoiosDoChat(answer, ac.currentStudyId ?? ac.currentResearchId ?? null)) : 0)
        .catch(() => null);
    }
    // Moderação: fora do chat (decisão do dono, 2026-10-22); o llama-guard saiu da Contabo.
    // Uso do agente (card founder): +1 em (mentor|aura, userId). Fire-and-forget; nunca derruba o turno.
    if (userId) {
      void Promise.all([import("@/lib/canal/usage"), import("@/src/lib/prisma")])
        .then(([u, { prisma }]) => u.registrarUso(prisma as any, mentor?.slug ?? "aura", userId))
        .catch(() => null);
    }
    // Árvore: o mentor SOBE a maestria quando o aluno demonstra domínio do nó em foco.
    if (userId && skillTopic && skillNodeId) {
      void import("@/lib/skilltree/assess")
        .then((m) => m.assessAndUpdate({ userId, topicSlug: skillTopic, nodeId: skillNodeId, message: prompt }))
        .catch(() => null);
    }
    const quem = servido as { modelo: string; alvo?: string } | null;
    if (doCache) narrar(serializarModelo("Aura · resposta guardada"));
    else if (orq?.servidoPor) narrar(serializarModelo(orq.servidoPor));
    else if (quem) narrar(serializarModelo(nomeDoModeloServido(quem.modelo, quem.alvo)));
    const rota = doCache ? { intent: doCache.intent, mode: "quick" as const, via: "cache" as const } : deps.rotaDoTurno?.() ?? null;
    if (turnId) await saveDone(turnId, out, narrado, rota as any);
    // AVISO PARA FORA (lib/agent/avisosDeFora-boot): só com destino no ambiente do servidor; só forma, nada da conversa.
    void import("./avisosDeFora-boot").then((m) => m.avisarDeFora("turno.terminou", { agente, superficie: surface, ms: Date.now() - comecoDoTurno, comResposta: !!answer })).catch(() => null);
    return out;
  } catch (e: any) {
    void import("./avisosDeFora-boot").then((m) => m.avisarDeFora("turno.falhou", { agente, superficie: surface, ms: Date.now() - comecoDoTurno })).catch(() => null);
    // O erro CRU vai pro banco (diagnóstico); quem mostra ao aluno passa por messageForError.
    if (turnId) await saveError(turnId, String(e?.message ?? e)).catch(() => {});
    throw e;
  }
}
