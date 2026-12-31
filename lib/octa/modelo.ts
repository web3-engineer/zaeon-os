/**
 * lib/octa/modelo.ts — QUEM responde o Octa Code: o modelo de código da Contabo (qwen3-coder, grátis, CPU) com o
 * CLAUDE como reserva automática. Tudo por env de RUNTIME (sem rebuild): desligar = tirar OCTA_MODELO_LOCAL e recriar o web.
 * (Até dez/2026 a reserva era o Google; saiu — lib/octa/litellm.modeloReal agora devolve os grupos do Claude.)
 *
 *   OCTA_MODELO_LOCAL=1          liga o local (sem ele: o Octa segue 100% no Claude "forte")
 *   OCTA_MODELO_LOCAL_NOME       grupo do gateway (default zaeon-local-coder → litellm.config.yaml)
 *   OCTA_MODELO_RESERVA          reserva (default o Claude "padrão" = claude-sonnet)
 *   OCTA_LOCAL_TIMEOUT_MS        teto por passo no local (default 120 s)
 *   OCTA_LOCAL_ORCAMENTO_MS      teto de tempo no local por turno inteiro (default 240 s); estourou = resto no Claude
 *   OCTA_LOCAL_MAX_PROMPT_TOK    prompt estimado acima disso vai direto pro Claude (default 3000: o Ollama roda com 4096 de contexto)
 *   OCTA_LOCAL_PAUSA_MS          depois de uma falha do local, quanto tempo pular ele (default 120 s)
 *
 * Medido em 2026-10-21 (VPS → gateway → tailnet → Contabo, turno típico de revisão, ~550–700 tokens de prompt):
 * quente 19–61 s por passo (3–4 tok/s ponta a ponta); frio (carregar o coder) ~177 s no 1º passo.
 * Por isso: o 1º passo frio estoura os 120 s e cai no Claude, e o Ollama termina de carregar sozinho (o próximo pega quente).
 * Reserva = falha, timeout, resposta vazia ou prompt grande demais. Caiu uma vez → o resto do turno fica no Claude.
 *
 * Fluxo "landing" (montar e publicar a landing do aluno, até 24 passos): a ordem INVERTE. O primário (`local`) é o
 * Claude "padrão" e a reserva é a Contabo — o CPU não dá conta de 24 passos com DESIGN.md no prompt.
 * Sem teto de prompt no primário (proteção do CPU). Com OCTA_MODELO_LOCAL desligado a reserva NÃO aponta pra Contabo
 * (o kill switch vale aqui também): fica o Claude "forte". Diferenças do chamador no landing:
 *   - não gruda: cada passo tenta o primário de novo (a não ser que ele esteja em pausa por uma falha recente);
 *   - a reserva tem teto por passo (OCTA_LOCAL_TIMEOUT_MS) e o tempo dela conta no orçamento do turno
 *     (OCTA_LOCAL_ORCAMENTO_MS); orçamento gasto = o passo falha com erro claro em vez de esperar o CPU;
 *   - captura de tela (octa_ver_pagina): o Claude lê a imagem; a reserva da Contabo (qwen3-coder) NÃO é multimodal, então
 *     quando ela responde um passo a mensagem da captura vira a nota CAPTURA_OMITIDA (`reservaSemImagem`). O passo segue
 *     só com o texto, em vez de falhar o turno.
 */
import { semImagens, semPensamento, type ChamarModelo, type MsgModelo, type RespostaModelo } from "@/lib/octa/agente";
import { ehNomeClaude } from "@/lib/llm/modelos";
import { modeloReal } from "@/lib/octa/litellm";
import { ehProvedorTerceiro, semSegredos } from "@/lib/octa/noPii";

type Env = Record<string, string | undefined>;
const num = (v: string | undefined, d: number) => (Number(v) > 0 ? Number(v) : d);

export type EscolhaOcta = {
  local: string | null;
  reserva: string;
  timeoutMs: number;
  orcamentoMs: number;
  maxPromptTok: number;
  pausaMs: number;
  /** Fluxo landing: primário = Claude, sem grudar na reserva; `orcamentoMs` vale pra RESERVA (ver topo). */
  landing?: true;
  /** A reserva não lê imagem (qwen3-coder): as capturas viram texto antes de chamá-la. */
  reservaSemImagem?: boolean;
  /** O PRIMÁRIO não lê imagem (o coder local): as capturas viram texto antes de chamá-lo. */
  localSemImagem?: boolean;
};

const SEM_TETO = Number.MAX_SAFE_INTEGER;

export function escolhaModeloOcta(
  env: Env = process.env,
  fluxo?: "landing",
  escolhido?: { grupo: string; multimodal: boolean; tipo?: "premium" | "local" },
): EscolhaOcta {
  const ligado = env.OCTA_MODELO_LOCAL === "1";
  // LOCAL escolhido pelo aluno (plano plus+, lib/octa/modelosLocais): o coder da Contabo FORÇADO como
  // primário, independente do OCTA_MODELO_LOCAL (que é o "padrão" global do dono). GRÁTIS, então ganha
  // as mesmas proteções do CPU do fluxo local comum — orçamento/turno, teto de prompt, pausa por falha —
  // e a reserva é o Claude "padrão", que LÊ imagem: o coder não, então a captura da IDE
  // vira texto antes de ir pro local (localSemImagem).
  if (escolhido?.tipo === "local") {
    return {
      local: escolhido.grupo,
      reserva: env.OCTA_MODELO_RESERVA || modeloReal("padrao", env as NodeJS.ProcessEnv),
      timeoutMs: num(env.OCTA_LOCAL_TIMEOUT_MS, 120_000),
      orcamentoMs: num(env.OCTA_LOCAL_ORCAMENTO_MS, 240_000),
      maxPromptTok: num(env.OCTA_LOCAL_MAX_PROMPT_TOK, 3000),
      pausaMs: num(env.OCTA_LOCAL_PAUSA_MS, 120_000),
      localSemImagem: !escolhido.multimodal,
    };
  }
  // Premium (o Claude escolhido pelo aluno, lib/octa/modelosPremium): o PRIMÁRIO é o grupo
  // pedido; a reserva é o Claude "forte", rede de segurança se o grupo falhar (o `servidoPor` da rota
  // mostra quem serviu de fato). Sem teto de prompt nem de tempo — o teto real é o budget da virtual key.
  // Vale igual dentro ou fora do fluxo landing: o aluno escolheu o modelo, ele dirige o turno.
  if (escolhido) {
    return {
      local: escolhido.grupo,
      reserva: modeloReal("forte", env as NodeJS.ProcessEnv),
      timeoutMs: num(env.OCTA_PREMIUM_TIMEOUT_MS, 120_000),
      orcamentoMs: SEM_TETO,
      maxPromptTok: SEM_TETO,
      pausaMs: num(env.OCTA_LOCAL_PAUSA_MS, 120_000),
      localSemImagem: !escolhido.multimodal,
    };
  }
  if (fluxo === "landing") {
    return {
      local: modeloReal("padrao", env as NodeJS.ProcessEnv),
      reserva: ligado ? env.OCTA_MODELO_LOCAL_NOME || "zaeon-local-coder" : modeloReal("forte", env as NodeJS.ProcessEnv),
      timeoutMs: num(env.OCTA_LOCAL_TIMEOUT_MS, 120_000),
      orcamentoMs: num(env.OCTA_LOCAL_ORCAMENTO_MS, 240_000),
      maxPromptTok: SEM_TETO,
      pausaMs: num(env.OCTA_LOCAL_PAUSA_MS, 120_000),
      landing: true,
      reservaSemImagem: ligado,
    };
  }
  return {
    local: ligado ? env.OCTA_MODELO_LOCAL_NOME || "zaeon-local-coder" : null,
    // flag desligada = o modelo de sempre do Octa (o "forte"); ligada = o Claude padrão de reserva
    reserva: ligado ? env.OCTA_MODELO_RESERVA || modeloReal("padrao", env as NodeJS.ProcessEnv) : modeloReal("forte", env as NodeJS.ProcessEnv),
    timeoutMs: num(env.OCTA_LOCAL_TIMEOUT_MS, 120_000),
    orcamentoMs: num(env.OCTA_LOCAL_ORCAMENTO_MS, 240_000),
    maxPromptTok: num(env.OCTA_LOCAL_MAX_PROMPT_TOK, 3000),
    pausaMs: num(env.OCTA_LOCAL_PAUSA_MS, 120_000),
  };
}

/** Caracteres "equivalentes" de uma imagem na estimativa (≈1 000 tokens). */
const CHARS_POR_IMAGEM = 3_500;
const charsDe = (c: MsgModelo["content"]) =>
  typeof c === "string" ? c.length : Array.isArray(c) ? c.reduce((n, p) => n + (p.type === "text" ? p.text.length : CHARS_POR_IMAGEM), 0) : 0;
/** Estimativa barata de tokens do prompt (≈3,5 caracteres/token em pt/código). */
export const tokensDe = (msgs: MsgModelo[]) =>
  Math.ceil(msgs.reduce((n, m) => n + charsDe(m.content) + ("tool_calls" in m ? JSON.stringify(m.tool_calls ?? []).length : 0), 0) / 3.5);

/** Uma chamada ao gateway. `modeloId` = header x-litellm-model-id (ex.: "contabo-coder", "anthropic-sonnet-chat"). */
export type ChamarGateway = (modelo: string, msgs: MsgModelo[], signal?: AbortSignal) => Promise<RespostaModelo & { modeloId?: string | null }>;

export type Servido = { modelo: string; modeloId?: string | null; ms: number; motivo?: string };

// Falha do primário vale pro processo inteiro por `pausaMs`: Contabo fora não pode custar 120 s em todo turno.
// Por modelo: o Claude caindo no fluxo landing não pausa a Contabo dos outros turnos (e vice-versa).
const pausadoAte = new Map<string, number>();
export const _resetPausaOcta = () => { pausadoAte.clear(); };

const vazia = (r: RespostaModelo) => !r.tool_calls?.length && !(r.content ?? "").trim();

/**
 * Monta o ChamarModelo de UM turno. `servidos` registra quem respondeu cada passo (vai pro log e pra resposta da rota).
 * Erro de orçamento (virtual key estourada) não cai pra reserva: é recusa, não falha do modelo.
 */
export function criarChamadorOcta(
  chamar: ChamarGateway,
  escolha: EscolhaOcta = escolhaModeloOcta(),
  agora: () => number = Date.now,
): ChamarModelo & { servidos: Servido[] } {
  const servidos: Servido[] = [];
  let caiu = false;
  let gastoLocal = 0;

  // Trava de segredo, camada 2 (lib/octa/noPii): quando o passo vai pra um provedor de FORA
  // (o Claude, da Anthropic), as mensagens saem com os segredos redigidos — rede de
  // segurança pra credencial CHUMBADA num arquivo legítimo, que a camada 1 (por caminho) libera.
  // Só a Contabo passa intacta: é o nosso servidor.
  // Os blocos de pensamento do Claude voltam SÓ para o Claude (o gateway exige); o coder local recebe sem eles.
  const chamarSeguro: ChamarGateway = (modelo, msgs, signal) => {
    const m = ehNomeClaude(modelo) ? msgs : semPensamento(msgs);
    return chamar(modelo, ehProvedorTerceiro(modelo) ? semSegredos(m) : m, signal);
  };

  const f = (async (msgs: MsgModelo[]) => {
    if (escolha.landing) return passoLanding(msgs);
    let motivo: string | undefined;
    const t0 = agora();
    if (escolha.local && !caiu) {
      const resta = escolha.orcamentoMs - gastoLocal;
      if (t0 < (pausadoAte.get(escolha.local) ?? 0)) motivo = "local_em_pausa";
      else if (resta <= 0) motivo = "orcamento_local";
      else if (tokensDe(msgs) > escolha.maxPromptTok) motivo = "prompt_grande";
      else {
        try {
          const r = await chamarSeguro(escolha.local, escolha.localSemImagem ? semImagens(msgs) : msgs, AbortSignal.timeout(Math.min(escolha.timeoutMs, resta)));
          gastoLocal += agora() - t0;
          if (!vazia(r)) { servidos.push({ modelo: escolha.local, modeloId: r.modeloId, ms: agora() - t0 }); return r; }
          motivo = "resposta_vazia";
        } catch (e: any) {
          gastoLocal += agora() - t0;
          if (/orçamento/.test(String(e?.message))) throw e;
          motivo = e?.name === "TimeoutError" || e?.name === "AbortError" ? "timeout" : `erro: ${String(e?.message ?? e).slice(0, 120)}`;
        }
        if (motivo !== "resposta_vazia") pausadoAte.set(escolha.local, agora() + escolha.pausaMs);
      }
      caiu = true;
    }
    const t1 = agora();
    const r = await chamarSeguro(escolha.reserva, msgs);
    servidos.push({ modelo: escolha.reserva, modeloId: r.modeloId, ms: agora() - t1, motivo });
    return r;
  }) as ChamarModelo & { servidos: Servido[] };

  // Landing: Claude a cada passo; a reserva (CPU) com teto por passo e orçamento de tempo do turno.
  let gastoReserva = 0;
  async function passoLanding(msgs: MsgModelo[]) {
    let motivo: string | undefined;
    const primario = escolha.local;
    if (primario && agora() < (pausadoAte.get(primario) ?? 0)) motivo = "local_em_pausa";
    else if (primario) {
      const t0 = agora();
      try {
        const r = await chamarSeguro(primario, msgs, AbortSignal.timeout(escolha.timeoutMs));
        if (!vazia(r)) { servidos.push({ modelo: primario, modeloId: r.modeloId, ms: agora() - t0 }); return r; }
        motivo = "resposta_vazia";
      } catch (e: any) {
        if (/orçamento/.test(String(e?.message))) throw e;
        motivo = e?.name === "TimeoutError" || e?.name === "AbortError" ? "timeout" : `erro: ${String(e?.message ?? e).slice(0, 120)}`;
        pausadoAte.set(primario, agora() + escolha.pausaMs);
      }
    }
    const resta = escolha.orcamentoMs - gastoReserva;
    // sem a palavra "orçamento": a rota trata essa como virtual key estourada (402)
    if (resta <= 0) throw new Error(`reserva esgotada neste turno: o modelo principal falhou (${motivo}) e o tempo da reserva acabou`);
    const t1 = agora();
    try {
      const r = await chamarSeguro(escolha.reserva, escolha.reservaSemImagem ? semImagens(msgs) : msgs, AbortSignal.timeout(Math.min(escolha.timeoutMs, resta)));
      servidos.push({ modelo: escolha.reserva, modeloId: r.modeloId, ms: agora() - t1, motivo });
      return r;
    } finally { gastoReserva += agora() - t1; }
  }
  f.servidos = servidos;
  return f;
}

/** Rótulos amigáveis dos grupos premium (espelha MODELOS_PREMIUM[].grupo em lib/octa/modelosPremium). */
const NOMES_PREMIUM: Record<string, string> = { "zaeon-claude": "claude" };
/** Nome pra tela: "claude-sonnet" fica como está, "zaeon-local-coder" → "qwen3-coder". */
export const nomeDoModelo = (m: string) =>
  NOMES_PREMIUM[m] ?? (m === "zaeon-local-coder" ? "qwen3-coder" : m.replace(/^(vertex_ai|anthropic)\//, ""));
