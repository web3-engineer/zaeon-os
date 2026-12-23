import { NextResponse } from 'next/server';
import { projetosOn } from "@/lib/research/unifiedRoom";
import { VertexAI } from '@google-cloud/vertexai';
import type { FunctionDeclaration } from '@google-cloud/vertexai';
import { GEMINI_MODEL_FLASH } from '@/lib/ai/model';
import { vertexCredentials, vertexTextClientOpts } from '@/lib/ai/vertex-credentials';
import { guard } from '@/src/lib/ratelimit';
import { sanitizeHistory } from '@/lib/ai/history';
import { generateWithCache, CacheMissError } from "@/lib/ai/contextCache";
import { studioGenerateTool, normalizeStudioKind, studioLabel, researchGenerateTool } from "@/lib/agent/tools";

// Sentinela do stream: turno de tool-call não tem texto; o servidor emite esta
// linha e o cliente executa a AÇÃO (gera o artefato no Studio). Ver StudyCoworkChat.
// As sentinelas moram em lib/agent/chat-turn-wire.ts (a mesma fonte do worker e do cliente).
import { STUDIO_SENTINEL, RESEARCH_SENTINEL, outputToWire } from "@/lib/agent/chat-turn-wire";
import { buildPersona, DEFAULT_AGENT_ID } from "@/lib/ai/personas";

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// --- 1. SCHEDULE TOOL DEFINITION (Function Calling - Gemini) ---
const updateScheduleTool: FunctionDeclaration = {
    name: "update_schedule",
    description: "Adiciona, remove ou atualiza uma aula OU evento na agenda do aluno. Ao adicionar, preencha sempre o NOME (aula/evento), o HORÁRIO e pelo menos um DETALHE (professor, sala ou observação).",
    parameters: {
        type: "OBJECT" as any,
        properties: {
            action: { type: "STRING" as any, description: "Ação: 'add', 'remove', ou 'update'." },
            day: { type: "INTEGER" as any, description: "Dia da semana. 1 = Segunda, 2 = Terça, 3 = Quarta, 4 = Quinta, 5 = Sexta, 6 = Sábado, 7 = Domingo." },
            hour: { type: "INTEGER" as any, description: "Hora de início. Formato 24h (ex: 8, 10, 14)." },
            name: { type: "STRING" as any, description: "Nome da aula ou evento." },
            teacher: { type: "STRING" as any, description: "Nome do professor (se for aula)." },
            room: { type: "STRING" as any, description: "Local ou sala." },
            detail: { type: "STRING" as any, description: "Detalhe livre do evento (ex.: 'prova', 'entrega', observação) quando não for professor/sala." },
            duration: { type: "INTEGER" as any, description: "Duração em horas. Padrão 2." }
        },
        required: ["action", "day", "hour"]
    }
};

// --- LESSONS TOOL (o agente acessa as AULAS do aluno) ---
const lessonsTool: FunctionDeclaration = {
    name: "lessons",
    description: "Acessa as AULAS do aluno (enviadas pelos professores). Use action='list' para listar as aulas do aluno; action='open' para abrir/rolar até uma aula específica pelo tema/título.",
    parameters: {
        type: "OBJECT" as any,
        properties: {
            action: { type: "STRING" as any, description: "Ação: 'list' (listar minhas aulas) ou 'open' (abrir uma aula)." },
            topic: { type: "STRING" as any, description: "Tema ou título da aula a abrir (quando action='open')." }
        },
        required: ["action"]
    }
};

const PROJETOS_ON = projetosOn();

// --- SUMMON TOOL (a Zaeon convoca um agente especialista) ---
const summonAgentTool: FunctionDeclaration = {
    name: "summon_agent",
    description: "Convoca um agente especialista e JÁ EXECUTA a ação na sala certa. Use SEMPRE que a pessoa pedir para ESTUDAR um assunto, PESQUISAR/ler literatura, ESCREVER um texto, ou PROGRAMAR algo — em vez de só responder em texto. Preencha o 'topic' com o assunto exato.",
    parameters: {
        type: "OBJECT" as any,
        properties: {
            skill: { type: "STRING" as any, description: PROJETOS_ON ? "Uma de: 'study' (estudar), 'research' (pesquisar), 'write' (escrever), 'code' (programar)." : "Uma de: 'study' (estudar), 'research' (pesquisar), 'write' (escrever)." },
            topic: { type: "STRING" as any, description: "O assunto/tema EXATO em linguagem natural (ex.: 'fotossíntese', 'redes neurais'). Obrigatório quando houver um assunto." }
        },
        required: ["skill", "topic"]
    }
};

// --- OPEN ROOM TOOL (a Zaeon NAVEGA entre salas por voz/texto, em tempo real) ---
const openRoomTool: FunctionDeclaration = {
    name: "open_room",
    description: "Abre/troca para uma SALA da plataforma quando a pessoa pedir pra ir, abrir, voltar ou mudar de sala (ex.: 'me leva pra pesquisa', 'volta pro lounge', 'abre meus estudos'). Use quando NÃO há uma tarefa a executar — só navegação. Se houver tarefa (estudar/pesquisar/escrever/programar um tema), use summon_agent.",
    parameters: {
        type: "OBJECT" as any,
        properties: {
            room: { type: "STRING" as any, description: PROJETOS_ON ? "Uma de: 'estudos' (Sala de Estudos: chat, Meus Estudos, Estudos), 'pesquisa' (Sala de Pesquisa: chat, Pesquisas), 'projetos', 'pesquisas-salvas', 'lounge', 'sala-de-aula', 'perfil'." : "Uma de: 'estudos' (Sala de Estudos: chat, Meus Estudos, Estudos), 'pesquisa' (Sala de Pesquisa: chat, Pesquisas), 'pesquisas-salvas', 'lounge', 'sala-de-aula', 'perfil'." },
        },
        required: ["room"]
    }
};

// Mapa de salas → aba/rota (navegação da Zaeon entre as salas do research-lab).
const ROOM_MAP: Record<string, { tab: string; label: string }> = {
    "pesquisa": { tab: "pesquisa", label: "Pesquisa" },
    "estudos": { tab: "sala-de-estudos", label: "Sala de Estudos" },
    "sala-de-estudos": { tab: "sala-de-estudos", label: "Sala de Estudos" },
    // Projetos / Zaeon Code: só existe com NEXT_PUBLIC_PROJETOS (senão nada aponta pra lá).
    ...(PROJETOS_ON ? {
        "projetos": { tab: "projetos", label: "Projetos (Zaeon Code)" },
        "codigo": { tab: "projetos", label: "Projetos (Zaeon Code)" },
        "zaeon-code": { tab: "projetos", label: "Projetos (Zaeon Code)" },
    } : {}),
    "pesquisas-salvas": { tab: "pesquisas", label: "Pesquisas salvas" },
    "pesquisas": { tab: "pesquisas", label: "Pesquisas salvas" },
    "sala-de-aula": { tab: "pevem", label: "Sala de Aula" },
    "aulas": { tab: "pevem", label: "Sala de Aula" },
    "perfil": { tab: "profile", label: "Perfil" },
    "profile": { tab: "profile", label: "Perfil" },
};

// Mapa habilidade → agente/sala/rota (handoff da Zaeon pro agente certo).
const SUMMON_MAP: Record<string, { agent: string; route: string; cta: string; verb: string }> = {
    study: { agent: "Nina · Sala de Estudos", route: "/research-lab?tab=sala-de-estudos", cta: "Abrir a Sala de Estudos", verb: "estudar" },
    research: { agent: "Aura · Pesquisa", route: "/research-lab?tab=pesquisa", cta: "Abrir a Pesquisa", verb: "pesquisar" },
    write: { agent: "Caio · Pesquisa", route: "/research-lab?tab=pesquisa", cta: "Escrever com o Caio", verb: "escrever" },
    ...(PROJETOS_ON ? { code: { agent: "Téo · Projetos", route: "/research-lab?tab=projetos", cta: "Abrir o Zaeon Code", verb: "programar" } } : {}),
};

// Formata o world-state (AgentContext) em texto enxuto pro prompt. Puro (server-safe).
function formatAgentContext(c: any): string {
    if (!c || typeof c !== "object") return "";
    const bits: string[] = [];
    if (c.activeTab) bits.push(`Sala/aba atual: ${c.activeTab}`);
    if (c.currentGoal) bits.push(`Objetivo atual: ${c.currentGoal}`);
    if (c.currentStudyId) bits.push(`Estudo aberto: ${c.currentStudyId}`);
    if (c.currentResearchId) bits.push(`Pesquisa aberta: ${c.currentResearchId}`);
    if (c.currentProjectId) bits.push(`Projeto aberto: ${c.currentProjectId}`);
    if (Array.isArray(c.recentActions) && c.recentActions.length) {
        const recent = c.recentActions.slice(-5).map((a: any) => `${a?.kind}${a?.detail ? `(${a.detail})` : ""}`);
        bits.push(`Ações recentes: ${recent.join(", ")}`);
    }
    return bits.join("\n");
}

export async function POST(req: Request) {
    try {
        const { resolveUserId } = await import("@/lib/agent/transcript");
        const authenticatedUserId = await resolveUserId().catch(() => null);
        if (!authenticatedUserId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        const rl = await guard(req, "ai-chat", "ai-heavy");
        if (!rl.ok) return rl.response;
        // 🔥 NOVO: Recebendo userData + history + agentContext do frontend
        const { prompt, agent, systemContext: rawSystemContext, fileData, anexoId, anexoNome, anexos: rawAnexos, userData, voiceMode, history, agentContext, cacheName, stream, surface, mentor, mentorId, modelo: modeloPedido } = await req.json();
        // Modelo escolhido no composer: só ids do catálogo (lib/chat/modelos) — nome solto do cliente é ignorado.
        const { modeloDoId } = await import("@/lib/chat/modelos");
        const modelo = modeloDoId(modeloPedido)?.id;
        // AGENTE DA ORQUESTRA (plugado pela Loja — lib/orquestra/catalogo): no chat ele é a Aura (voz, harness,
        // memória, mentor) PEDINDO outro motor à orquestra. Daqui pra baixo o turno segue como "aura"; o pedido
        // viaja em `motorPedido` até lib/orquestra/roteador, que confere plano e chave.
        const motorPedido = (await import("@/lib/orquestra/catalogo")).motorDoAgenteChat(agent);
        const agentKey = motorPedido ? DEFAULT_AGENT_ID : (agent?.toLowerCase() || DEFAULT_AGENT_ID);
        /**
         * AS AGENTES DE CONVERSA — as que passam pelo HARNESS. Até aqui o gate era
         * `agentKey === "aura"` em três pontos (anexo, anexo-no-harness, turno), e isso é o que
         * fazia o seletor ser enfeite: mandar `agent:"zenita"` não trocava de agente, DESLIGAVA o
         * harness e devolvia um turno sem laço, sem tools, sem base RAG, sem memória, sem anexo,
         * sem a rede da F0 e sem a regra de tabela.
         *
         * O pedido do dono é o contrário disso: "todas as capacidades de harness em um mesmo nível
         * — mas com habilidades diferentes". Então todas as agentes de conversa entram pelo mesmo
         * caminho, e a diferença entre elas é o portão de habilidade (lib/agents/capacidades), não
         * um desvio pro motor velho. Quem NÃO entra: a anfitriã (`zaeon`/`bento`, que convoca),
         * `core_active` (agenda), o Octa (tela de IDE) e as personas de serviço (scholar,
         * examiner, abnt_structurer) — essas têm caminho próprio e tools próprias.
         */
        const { AGENTES_CHAT } = await import("@/lib/agents/chatAgentes");
        const agentesDeConversa = AGENTES_CHAT.filter((a) => a.tela === "chat").map((a) => a.id as string);
        const ehAgenteDeConversa = agentesDeConversa.includes(agentKey);

        // MENTOR ativo — `mentor:"farmacia"` (slug = a chave; `mentorId` ObjectId só como fallback).
        // Um mentor NÃO é motor novo: é a Aura parametrizada — o personaText entra NA FRENTE do
        // systemContext (legado, cache e harness leem a mesma variável) e a memória ganha
        // wing = slug/userId. Só p/ agent="aura". Slug desconhecido = Aura base (nunca derruba o turno).
        let systemContext: string | undefined = rawSystemContext;
        let activeMentor: import("@/lib/agent/mentors-server").ResolvedMentor | null = null;
        if ((mentor || mentorId) && ehAgenteDeConversa) {
            const [{ resolveMentor }, { resolveUserId: rid }] = await Promise.all([
                import("@/lib/agent/mentors-server"),
                import("@/lib/agent/transcript"),
            ]);
            const uid = await rid().catch(() => null);
            activeMentor = await resolveMentor(mentor || mentorId, uid).catch(() => null);
            if (activeMentor) systemContext = [activeMentor.context, rawSystemContext].filter(Boolean).join("\n\n");
        }
        // C5: contexto do TokenLedger para as 2 chamadas diretas ao Vertex deste arquivo (chat legado).
        const { surfaceLedger } = await import("@/lib/llm/ledger");
        const ledgerUserId: string | null = await import("@/lib/agent/transcript").then((m) => m.resolveUserId()).catch(() => null);
        const ledgerCtx = { agentKey: activeMentor?.slug ?? String(agentKey || "aura"), mentorSlug: activeMentor?.slug ?? null, userId: ledgerUserId, surface: surfaceLedger(surface ?? "estudos") };

        // Histórico da conversa (memória entre turnos). Ver lib/ai/history.ts.
        const chatHistory = sanitizeHistory(history);
        // Persona = preâmbulo (modelo mental "Zaeon = coletivo" + regra de nomes) + prompt do agente.
        const persona = buildPersona(agentKey);

        // =================================================================
        // GEMINI ROUTE (VERTEX AI) — ÚNICA IA DO APP (Gemini Flash)
        // =================================================================
        const { project, client_email, private_key } = vertexCredentials();
        const vertexAI = new VertexAI({
            project,
            ...vertexTextClientOpts(),
            googleAuthOptions: { credentials: { client_email, private_key } }
        });

        /**
         * A ZENITA SAIU DAQUI. Ela era listada pra receber `update_schedule`/`lessons` no caminho
         * LEGADO, e isso nunca aconteceu uma vez: nenhum chamador do app manda `agent: "zenita"`
         * (a agenda é do Davi, por `core_active`, em components/sub/ClassesView.tsx), e agora ela
         * entra pelo harness. Era configuração que mentia sobre o sistema — e o lugar certo dessas
         * é fora, não de enfeite (a mesma regra que tirou o `deepThink` do HarnessOpts).
         */
        const scheduleAgents = ["core_active"];
        // "bento" virou "zaeon" (a anfitriã); aceitamos os dois como alias (compat).
        const isHost = agentKey === "zaeon" || agentKey === "bento";
        const tools = scheduleAgents.includes(agentKey)
            ? [{ functionDeclarations: [updateScheduleTool, lessonsTool] }]
            : isHost
                ? [{ functionDeclarations: [summonAgentTool, openRoomTool] }]
                : agentKey === "aura"
                    // Sala de Pesquisa (surface="pesquisa") → gera TRABALHO; senão → Studio.
                    ? [{ functionDeclarations: [surface === "pesquisa" ? researchGenerateTool : studioGenerateTool] }]
                    : undefined;
        const generativeModel = vertexAI.getGenerativeModel({
            // Gemini Flash é a ÚNICA IA do app (lib/ai/model.ts). Troca via env GEMINI_MODEL.
            model: GEMINI_MODEL_FLASH,
            generationConfig: { temperature: 0.4 },
            tools: tools
        });

        const parts: any[] = [];
        if (fileData && typeof fileData === "string") {
            // Aceita data URL ("data:<mime>;base64,XXXX") — usado por imagem (Vision) —
            // OU base64 cru (fluxo legado de PDF, sem prefixo → assume application/pdf).
            let mime = "application/pdf";
            let b64 = fileData;
            const m = /^data:([^;]+);base64,(.*)$/s.exec(fileData);
            if (m) { mime = m[1]; b64 = m[2]; }

            // PDF dentro do limite: vai INLINE e o Gemini lê nativamente (texto, tabelas, figuras, escaneado) — o
            // caminho mais barato e completo. PDFs grandes estouram o limite inline → extrai o TEXTO: primeiro a
            // leitura ESTRUTURADA do pdf-loader (opendataloader-pdf: ordem de leitura, títulos, tabelas em
            // markdown); sem o serviço, o texto cru do pdf.js.
            const TOO_BIG = b64.length > 18_000_000; // ~13.5MB em base64
            if (mime === "application/pdf" && TOO_BIG) {
                try {
                    const { extractPdfParagraphs, extractPdfStructured } = await import("@/lib/scholar/pdf");
                    const bytes = Uint8Array.from(Buffer.from(b64, "base64"));
                    const est = await extractPdfStructured(bytes);
                    const md = est?.markdown?.trim() || est?.paragraphs?.map((p) => p.text).join("\n\n") || "";
                    if (md) parts.push({ text: `=== CONTEÚDO DO PDF (documento grande — leitura estruturada, em markdown) ===\n${md.slice(0, 120_000)}` });
                    else {
                        const paras = await extractPdfParagraphs(bytes).catch(() => [] as any[]);
                        const text = (paras as any[]).map((p) => `[p.${p.page}] ${p.text}`).join("\n\n").slice(0, 120_000);
                        if (text) parts.push({ text: `=== TEXTO EXTRAÍDO DO PDF (documento grande — texto puro, sem layout) ===\n${text}` });
                    }
                } catch { /* se a extração falhar, segue sem o PDF (responde com o que tiver) */ }
            } else {
                // imagem (Gemini Vision) ou PDF dentro do limite → inline com o mime certo
                parts.push({ inlineData: { data: b64, mimeType: mime } });
            }
        }
        parts.push({ text: prompt });

        // =================================================================
        // SYSTEM INSTRUCTION ASSEMBLY (Persona + User Data + Context)
        // =================================================================
        let finalSystemInstruction = persona;

        // Injeta a memória persistente do usuário se ela existir
        if (userData && Object.keys(userData).length > 0) {
            finalSystemInstruction += `\n\n=== MEMÓRIA DA REDE: DADOS DO USUÁRIO ===\n`;
            if (userData.name) finalSystemInstruction += `- Nome: ${userData.name}\n`;
            if (userData.age) finalSystemInstruction += `- Idade: ${userData.age} anos\n`;
            if (userData.studyArea) finalSystemInstruction += `- Área de Atuação/Curso: ${userData.studyArea}\n`;
            if (userData.institution) finalSystemInstruction += `- Instituição de Ensino/Empresa: ${userData.institution}\n`;

            finalSystemInstruction += `\nDiretriz: Você já conhece essas informações. Use-as para dar respostas altamente qualificadas e contextualizadas à área profissional/acadêmica do usuário, mas NUNCA liste esses dados como um robô. Mantenha a naturalidade de um colega humano.\n`;
        }

        if (systemContext) {
            finalSystemInstruction += `\n\n=== CONTEXTO ADICIONAL FORNECIDO PELO SISTEMA ===\n${systemContext}`;
        }

        // World-state durável do workspace (sala/aba atual, entidades abertas, objetivo,
        // ações recentes). Dá à IA "contexto real do projeto", não só da conversa.
        const wsText = formatAgentContext(agentContext);
        if (wsText) {
            finalSystemInstruction += `\n\n=== ESTADO ATUAL DO WORKSPACE (use pra agir com contexto; não liste como robô) ===\n${wsText}`;
        }

        // Modo de voz (passivo/ativo) ajusta a personalidade da resposta falada.
        if (voiceMode === "passive" || voiceMode === "active") {
            const directive = voiceMode === "active"
                ? `MODO VOZ ATIVO: você pode conversar com leveza, calor e personalidade sobre o assunto — comente brevemente — e AO MESMO TEMPO acione o agente certo para executar. NÃO narre tarefas técnicas; converse com naturalidade enquanto age. Seja humana e concisa.`
                : `MODO VOZ PASSIVO: receba o comando e EXECUTE com o mínimo de conversa. Seja breve e direto, acione o agente certo sem rodeios nem narração.`;
            finalSystemInstruction += `\n\n=== MODO DE VOZ ===\n${directive}`;
        }

        // CHAT VIA CACHE: o PDF está num cachedContent do Vertex → mandamos só o
        // systemInstruction + histórico + pergunta (sem reenviar o PDF). ~90% menos
        // tokens por turno. Cache expirou → { cacheExpired: true } e o cliente recria.
        if (typeof cacheName === "string" && cacheName) {
            try {
                const text = await generateWithCache({
                    cacheName,
                    systemText: finalSystemInstruction,
                    prompt,
                    history: chatHistory,
                });
                return NextResponse.json({ text });
            } catch (e: any) {
                if (e instanceof CacheMissError) {
                    return NextResponse.json({ cacheExpired: true });
                }
                return NextResponse.json({ success: false, error: e?.message }, { status: 500 });
            }
        }

        // =================================================================
        // AURA HARNESS (Fase 1) — laço agêntico atrás da flag AURA_HARNESS.
        // Ligado por padrão; AURA_HARNESS="0" = kill-switch → cai no streaming legado
        // abaixo (IDÊNTICO a hoje). Só o co-working da Aura EM TEXTO entra no laço; turnos
        // com PDF/imagem (fileData) seguem pelo caminho legado (multimodal). Responde no
        // MESMO protocolo (datilografia + sentinelas @@STUDIO_ACTION@@/@@RESEARCH_ACTION@@).
        // =================================================================
        // VÍDEO DE UM PDF ANEXADO ("faz um vídeo desse PDF" — lib/videodoc): o PDF entra na Minha base da pessoa e a
        // Zaeon prepara o vídeo; a resposta vai no protocolo @@STRUCTURED@@ com o card ▶ (flag VIDEO_DOC).
        if (stream === true && ehAgenteDeConversa && fileData && typeof fileData === "string" && ledgerUserId) {
            const vd = await import("@/lib/videodoc/server");
            const anexo = await import("@/lib/videodoc/anexo-server");
            // só PDF de verdade (imagem anexada segue o caminho normal) e só pedido explícito de vídeo
            if (vd.videoDocOn() && anexo.bytesDoPdf(fileData) && (await import("@/lib/videodoc/pedido")).pedidoDeVideo(String(prompt || ""))) {
                const scope = agentContext && typeof agentContext === "object" && typeof (agentContext as any).cartolinaScopeId === "string" ? (agentContext as any).cartolinaScopeId as string : null;
                const v = await anexo.videoDoAnexo({ userId: ledgerUserId, fileData, prompt: String(prompt || ""), scopeId: scope }).catch(() => ({ titulo: "", motivo: "pdf_falhou" }));
                const { STRUCTURED_SENTINEL } = await import("@/lib/agent/chat-turn-wire");
                return new Response(STRUCTURED_SENTINEL + JSON.stringify(anexo.respostaDoVideo(v)), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
            }
        }

        // ── F3: O ANEXO ENTRA NO HARNESS (docs/PLANO_HARNESS_AGENTICO.md) ──────────────────────
        // Até aqui, QUALQUER arquivo anexado derrubava o turno pro streaming legado (o `!fileData`
        // do gate abaixo): sem laço, sem tools, sem base, sem memória, sem a rede da F0 — e documento
        // anexado é o caso acadêmico por excelência. Com dois ou mais arquivos o harness já ficava
        // ligado (o lote não manda `fileData`), ou seja: 1 arquivo = modo burro, 2 = modo esperto.
        //
        // NÃO BASTA APAGAR O `!fileData`: as chamadas do harness vão pelo envelope, que é TEXTO (é o
        // que nos dá Vertex + pool + reserva HF). Sem extrair antes, o harness IGNORARIA o arquivo —
        // pior que hoje. Então o texto sai aqui, e `[]` significa "o harness não deve pegar este
        // turno": IMAGEM e PDF ESCANEADO seguem no legado, que é o único caminho que os lê.
        let anexos: import("@/lib/agent/anexos").AnexoDoTurno[] = [];
        const nomeAnexo = typeof anexoNome === "string" && anexoNome.trim() ? anexoNome.trim() : undefined;
        let anexoResolvido = false;
        if (stream === true && ehAgenteDeConversa) {
            const { anexoNoHarnessLigado, avisoNaoLidos } = await import("@/lib/agent/anexos");
            if (anexoNoHarnessLigado()) {
                anexoResolvido = true;
                const { resolverAnexosDaRequisicao } = await import("@/lib/agent/anexos-server");
                const listaAnexos = Array.isArray(rawAnexos) && rawAnexos.length
                    ? rawAnexos
                    : (fileData && typeof fileData === "string") || (typeof anexoId === "string" && anexoId.trim())
                        ? [{ ...(fileData ? { fileData } : {}), ...(anexoId ? { anexoId } : {}), ...(nomeAnexo ? { anexoNome: nomeAnexo } : {}) }]
                        : [];
                if (listaAnexos.length) {
                    const resolvido = await resolverAnexosDaRequisicao(listaAnexos, { userId: authenticatedUserId });
                    if (resolvido.cacheMiss) {
                        return NextResponse.json({ error: "anexo_cache_miss", code: "anexo_cache_miss" }, { status: 410 });
                    }
                    anexos = resolvido.anexos;
                    // um arquivo só, sem texto, ainda tem o caminho multimodal abaixo; num LOTE, o que falhou sumiria calado
                    if (listaAnexos.length > 1 && resolvido.naoLidos.length) {
                        systemContext = [systemContext, avisoNaoLidos(resolvido.naoLidos)].filter(Boolean).join("\n\n");
                    }
                }
            }
        }
        // Só o hash, num caminho que não consulta o cache (harness de anexo desligado, agente sem conversa): pede os bytes de
        // volta. Seguir em frente responderia SEM o arquivo, como se ele não existisse.
        if (!anexoResolvido && !fileData && typeof anexoId === "string" && anexoId.trim()) {
            return NextResponse.json({ error: "anexo_cache_miss", code: "anexo_cache_miss" }, { status: 410 });
        }

        // F-visão ("be my eyes", flag VISAO_HARNESS): uma IMAGEM anexada passa a entrar no HARNESS em
        // vez do multimodal legado — mas SÓ quando a descrição EAGER funciona. Aí a imagem entra no
        // turno descrita como evidência (paridade com o legado, que sempre a via) E com os bytes, pra a
        // tool `descrever_imagem` voltar a olhá-la. Visão fora do ar / sem credencial → nada é setado e
        // a imagem cai no multimodal legado de hoje, sem regressão. `anexos.length===0`: se o arquivo já
        // virou texto (PDF com texto), aquele caminho vence; isto é só pro que não tem texto (imagem).
        let imagens: import("@/lib/agent/toolsVisao").ImagemDoTurno[] = [];
        if (stream === true && ehAgenteDeConversa && fileData && typeof fileData === "string" && anexos.length === 0) {
            const { visaoNoHarnessLigado } = await import("@/lib/agent/toolsVisao");
            if (visaoNoHarnessLigado()) {
                const m = /^data:([^;]+);base64,(.*)$/s.exec(fileData);
                const mime = (m?.[1] ?? "").toLowerCase();
                const { MIMES_IMAGEM, descreverImagem } = await import("@/lib/ai/descreverImagem");
                if (m && MIMES_IMAGEM.includes(mime)) {
                    const dataB64 = m[2];
                    const d = await descreverImagem({ dataB64, mime }).catch(() => ({ ok: false as const, erro: "visao_excecao" }));
                    if (d.ok) {
                        imagens = [{ id: "img1", nome: "imagem anexada", mime, dataB64 }];
                        const { anexoDe } = await import("@/lib/agent/anexos");
                        anexos = [anexoDe({ id: "img1", nome: "imagem anexada (o que a visão leu)", tipo: mime, texto: d.texto })];
                    }
                }
            }
        }

        if (stream === true && ehAgenteDeConversa && process.env.AURA_HARNESS !== "0" && (!fileData || anexos.length > 0 || imagens.length > 0)) {
            const encoder = new TextEncoder();
            const turnParams = () => ({
                prompt: String(prompt || ""),
                surface: surface ?? null,
                /**
                 * A IDENTIDADE da agente entra no CONTEXTO DO SISTEMA, na frente de tudo — não numa
                 * frase solta no fim do prompt do usuário. Pra Aura fica `undefined` e o
                 * systemContext segue byte a byte o de antes: a voz dela já está escrita nos
                 * prompts do harness ("Você é a Aura, parceira de estudo/pesquisa").
                 */
                systemContext: agentKey === DEFAULT_AGENT_ID ? systemContext : [persona, systemContext].filter(Boolean).join("\n\n"),
                agente: agentKey as import("@/lib/agents/chatAgentes").AgenteChatId,
                ...(motorPedido ? { motorPedido } : {}),
                history: (chatHistory as any[]).map((h) => ({ role: h.role, text: h?.parts?.[0]?.text ?? "" })),
                agentContext: (agentContext && typeof agentContext === "object") ? agentContext : null,
                mentor: activeMentor ? { slug: activeMentor.slug, wing: activeMentor.wing } : null,
                ...(modelo ? { modelo } : {}),
                ...(anexos.length ? { anexos } : {}),
                ...(imagens.length ? { imagens } : {}),
            });

            // ── FASE 3: MODO BACKGROUND (CHAT_BG=1) ─────────────────────────────────────
            // O turno vai pra fila e roda no WORKER até o fim; este stream só ACOMPANHA o
            // ChatTurn. Quem fica na sala vê igual a hoje; quem sai não perde a resposta —
            // reengata por GET /api/ai/chat/turns/:id (o turnId vai no header).
            // Sem sessão / sem Redis / sem bullmq / enfileirar falhou → cai no inline abaixo
            // (anônimo continua funcionando exatamente como antes da flag).
            // Turno de IMAGEM roda INLINE, nunca pela fila: o base64 da imagem é pesado demais pro
            // Redis (os `anexos` de texto vão; os bytes não). Sem imagem, o CHAT_BG decide como antes.
            // Documento anexado vai por REFERÊNCIA (lib/agent/anexos-fila); `null` = grande demais pro Redis → inline.
            const anexosNaFila = process.env.CHAT_BG === "1" && imagens.length === 0
                ? await (await import("@/lib/agent/anexos-fila")).anexosParaFila(anexos, authenticatedUserId)
                : null;
            if (anexosNaFila) {
                const [{ resolveUserId }, store, { enqueueChatJob }] = await Promise.all([
                    import("@/lib/agent/transcript"),
                    import("@/lib/agent/chat-turn-store"),
                    import("@/lib/queue/chat"),
                ]);
                const bgUserId = await resolveUserId().catch(() => null);
                if (bgUserId) {
                    const ac: any = (agentContext && typeof agentContext === "object") ? agentContext : {};
                    const turn = await store.createTurn({
                        userId: bgUserId,
                        surface: store.toChatSurface(surface),
                        scopeId: store.sanitizeScopeId(ac.cartolinaScopeId),
                        prompt: String(prompt || "").slice(0, 20000),
                    });
                    const ok = await enqueueChatJob({ turnId: turn.id, userId: bgUserId, ...turnParams(), ...(anexosNaFila.length ? { anexos: anexosNaFila } : {}) }).catch(() => false);
                    if (ok) {
                        const [{ acompanharTurno }, { serializarProgresso }, { messageForError }] = await Promise.all([
                            import("@/lib/agent/chat-turn-tail"),
                            import("@/lib/agent/progresso"),
                            import("@/lib/agent/errors"),
                        ]);
                        let fechado = false;
                        const rsBg = new ReadableStream<Uint8Array>({
                            async start(controller) {
                                const emit = (c: string) => { if (!fechado) { try { controller.enqueue(encoder.encode(c)); } catch { fechado = true; } } };
                                // 1º sinal de vida na hora (o worker ainda nem pegou o job)
                                const acordar = serializarProgresso({ fase: "acordar", rotulo: "Acordando a Aura" });
                                emit(acordar);
                                await acompanharTurno({
                                    load: () => store.getTurnForUser(turn.id, bgUserId),
                                    emit,
                                    mensagemDeErro: messageForError,
                                    parar: () => fechado,
                                    prefixoJaEnviado: acordar, // o worker grava o mesmo "Acordando" no parcial
                                });
                                if (!fechado) { fechado = true; try { controller.close(); } catch { /* já fechado */ } }
                            },
                            cancel() { fechado = true; }, // aluno saiu da sala: só o acompanhamento para
                        });
                        return new Response(rsBg, {
                            headers: {
                                "Content-Type": "text/plain; charset=utf-8",
                                "Cache-Control": "no-cache, no-transform",
                                "X-Accel-Buffering": "no",
                                "X-Chat-Turn-Id": turn.id,
                                "Access-Control-Expose-Headers": "X-Chat-Turn-Id",
                            },
                        });
                    }
                    // fila indisponível: o turno já criado é marcado e o pedido segue inline
                    await store.saveError(turn.id, "fila indisponível — atendido inline").catch(() => {});
                }
            }

            // TUDO o que precede a trajetória mora DENTRO do start(), de propósito.
            //
            // Antes, os imports, o resolveUserId, o wakeUpContext da memória e a árvore de
            // habilidades eram aguardados aqui fora — o stream só abria depois deles. Medido
            // no dev com a rota já quente: 5 segundos dos 15 de espera, um terço do total,
            // antes do primeiro sinal de vida. Narrar só as fases do harness e deixar esse
            // terço no escuro seria consertar pela metade.
            //
            // De quebra, um erro nessa preparação agora cai no catch do stream e vira
            // mensagem amigável, em vez de derrubar a requisição inteira.
            const rs = new ReadableStream<Uint8Array>({
                async start(controller) {
                    let enfileirar: ((chunk: string) => void) | null =
                        (chunk) => controller.enqueue(encoder.encode(chunk));
                    // Fora do try porque o catch depende dele: a mensagem de erro amigável não
                    // pode virar string à mão só porque o erro aconteceu cedo demais.
                    const { messageForError } = await import("@/lib/agent/errors");
                    // O primeiro sinal de vida sai ANTES de carregar o harness. Medido em dev
                    // com a rota quente, carregar os módulos e identificar o dono do turno leva
                    // uns segundos — em produção os módulos já vêm no bundle e isso encolhe,
                    // mas "encolhe" não é "some", e tela morta no primeiro segundo é o pedaço
                    // que o aluno mais sente: é o que ele olha logo depois de apertar enter.
                    const { serializarProgresso } = await import("@/lib/agent/progresso");
                    enfileirar(serializarProgresso({ fase: "acordar", rotulo: "Acordando a Aura" }));
                    try {
                        // O turno em si mora em lib/agent/runChatTurn.ts — o MESMO código que o
                        // worker da fila "chat" roda quando CHAT_BG=1. Aqui é o modo inline
                        // (turnId null: nada persiste), idêntico ao de antes da extração.
                        const [{ runChatTurn }, { resolveUserId }] = await Promise.all([
                            import("@/lib/agent/runChatTurn"),
                            import("@/lib/agent/transcript"),
                        ]);
                        const userId = await resolveUserId().catch(() => null); // dono do turno (memória filtra por isto)
                        const out = await runChatTurn(null, { ...turnParams(), userId }, (chunk) => { if (enfileirar) enfileirar(chunk); });
                        controller.enqueue(encoder.encode(outputToWire(out)));
                    } catch (e: any) {
                        // erro fatal → mensagem amigável (guardrail: nunca string à mão)
                        controller.enqueue(encoder.encode(messageForError(String(e?.message ?? e))));
                    }
                    enfileirar = null; // nada narra depois do fim
                    controller.close();
                },
            });
            return new Response(rs, {
                headers: {
                    "Content-Type": "text/plain; charset=utf-8",
                    "Cache-Control": "no-cache, no-transform",
                    "X-Accel-Buffering": "no",
                },
            });
        }

        // =================================================================
        // STREAMING (output aos poucos) — usado pelo co-working (agente aura,
        // sem tools → sem function-call, então é seguro streamar só texto).
        // O cliente lê o corpo como text/plain e vai concatenando os pedaços.
        // =================================================================
        if (stream === true) {
            const chatS = generativeModel.startChat({
                systemInstruction: { role: 'system', parts: [{ text: finalSystemInstruction }] },
                history: chatHistory,
            });
            const tIni = Date.now();
            const streamResult = await chatS.sendMessageStream(parts);
            const encoder = new TextEncoder();
            const rs = new ReadableStream<Uint8Array>({
                async start(controller) {
                    let call: any = null;   // functionCall detectada no stream (turno de tool)
                    try {
                        for await (const item of streamResult.stream) {
                            const partsArr = item?.candidates?.[0]?.content?.parts || [];
                            for (const p of partsArr) {
                                if (p?.functionCall) call = p.functionCall;
                                else if (p?.text) controller.enqueue(encoder.encode(p.text));
                            }
                        }
                    } catch { /* encerra o que tiver */ }
                    // C5: mede o turno legado (1 linha; usageMetadata vem na resposta agregada do stream).
                    streamResult.response.then((final) => import("@/lib/llm/medir").then(({ medirVertex }) => medirVertex(final, ledgerCtx, { model: GEMINI_MODEL_FLASH, ms: Date.now() - tIni }))).catch(() => undefined);
                    // TOOL-LOOP (Fase 0): studio_generate → AÇÃO pro cliente executar.
                    if (call?.name === "studio_generate") {
                        const a: any = call.args || {};
                        const kind = normalizeStudioKind(String(a.kind || ""));
                        const topic = typeof a.topic === "string" ? a.topic : "";
                        const text = topic
                            ? `Gerando ${studioLabel(kind)} sobre “${topic}” — já te mostro aqui.`
                            : `Gerando ${studioLabel(kind)} — já te mostro aqui.`;
                        controller.enqueue(encoder.encode(
                            STUDIO_SENTINEL + JSON.stringify({ type: "studio", kind, topic, text }),
                        ));
                    } else if (call?.name === "research_generate") {
                        const a: any = call.args || {};
                        const kind = String(a.kind || "artigo").toLowerCase();
                        const topic = typeof a.topic === "string" ? a.topic : "";
                        const text = `Gerando o trabalho sobre “${topic}” — vou encaixar no seu documento.`;
                        controller.enqueue(encoder.encode(
                            RESEARCH_SENTINEL + JSON.stringify({ type: "research", kind, topic, text }),
                        ));
                    }
                    controller.close();
                },
            });
            return new Response(rs, {
                headers: {
                    "Content-Type": "text/plain; charset=utf-8",
                    "Cache-Control": "no-cache, no-transform",
                    "X-Accel-Buffering": "no",
                },
            });
        }

        const chat = generativeModel.startChat({
            systemInstruction: { role: 'system', parts: [{ text: finalSystemInstruction }] },
            history: chatHistory, // 🔥 memória entre turnos (antes era ignorada → IA "esquecia" tudo)
        });

        const tIni = Date.now();
        const result = await chat.sendMessage(parts);
        const response = result.response;
        void import("@/lib/llm/medir").then(({ medirVertex }) => medirVertex(result, ledgerCtx, { model: GEMINI_MODEL_FLASH, ms: Date.now() - tIni })).catch(() => undefined);

        const functionCall = response.candidates?.[0]?.content?.parts?.[0]?.functionCall;
        if (functionCall) {
            if (functionCall.name === "summon_agent") {
                const args: any = functionCall.args || {};
                const skill = String(args.skill || "research").toLowerCase();
                const topic = typeof args.topic === "string" ? args.topic : "";
                const s = SUMMON_MAP[skill] || SUMMON_MAP.research;
                const route = s.route + (topic ? `&q=${encodeURIComponent(topic)}` : "");
                const text = topic
                    ? `Combinado! Vou te levar pra ${s.verb} sobre “${topic}” — chamei ${s.agent} pra ficar com você nessa.`
                    : `Pode deixar, vou chamar ${s.agent} pra te ajudar com isso.`;
                // Plano de passos VISÍVEIS (Fase 2): o cockpit mostra a Zaeon agindo.
                // Mesmo objeto pra texto/áudio/ligação → experiência uniforme.
                const plan = topic ? [
                    { kind: "navigate", label: `Abrindo ${s.agent.split("·").pop()?.trim() || s.cta}`, route },
                    { kind: "type", label: `Digitando o tema`, detail: topic },
                    { kind: "create", label: `${s.verb[0].toUpperCase()}${s.verb.slice(1)} sobre “${topic}”`, skill, topic, route },
                    { kind: "done", label: "Pronto — deixei tudo encaminhado pra você." },
                ] : [
                    { kind: "navigate", label: `Abrindo ${s.cta}`, route },
                    { kind: "done", label: "Pronto." },
                ];
                return NextResponse.json({ summon: { skill, topic, agent: s.agent, route, cta: s.cta }, plan, text });
            }
            if (functionCall.name === "studio_generate") {
                const args: any = functionCall.args || {};
                const kind = normalizeStudioKind(String(args.kind || ""));
                const topic = typeof args.topic === "string" ? args.topic : "";
                const text = topic
                    ? `Gerando ${studioLabel(kind)} sobre “${topic}” — já te mostro aqui.`
                    : `Gerando ${studioLabel(kind)} — já te mostro aqui.`;
                return NextResponse.json({ studioAction: { type: "studio", kind, topic, text }, text });
            }
            if (functionCall.name === "research_generate") {
                const args: any = functionCall.args || {};
                const kind = String(args.kind || "artigo").toLowerCase();
                const topic = typeof args.topic === "string" ? args.topic : "";
                const text = `Gerando o trabalho sobre “${topic}” — vou encaixar no seu documento.`;
                return NextResponse.json({ researchAction: { type: "research", kind, topic, text }, text });
            }
            if (functionCall.name === "open_room") {
                const args: any = functionCall.args || {};
                const key = String(args.room || "").toLowerCase().trim();
                const r = ROOM_MAP[key] || ROOM_MAP["pesquisa"];
                const route = `/research-lab?tab=${r.tab}`;
                const plan = [
                    { kind: "navigate", label: `Abrindo ${r.label}`, route, tab: r.tab },
                    { kind: "done", label: `Você está na ${r.label}.` },
                ];
                const text = `Pronto, te levei pra ${r.label}.`;
                return NextResponse.json({ navigate: { tab: r.tab, route, label: r.label }, plan, text });
            }
            return NextResponse.json({
                toolCall: { name: functionCall.name, args: functionCall.args },
                text: "Ação de agenda interceptada e processada via UI."
            });
        }

        const textResponse = response.candidates?.[0]?.content?.parts?.[0]?.text || "Sem resposta do núcleo.";
        return NextResponse.json({ text: textResponse });

    } catch (error: any) {
        console.error("Erro na API Neural:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}