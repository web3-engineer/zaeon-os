/**
 * lib/estudo/gerador/dominio — de que tipo é o tema. `dominioPorPalavras` é PURA (o Cartão de missão usa no
 * navegador pra marcar o chip enquanto a pessoa digita); `detectarDominio` pergunta ao modelo curto e, se ele
 * falhar ou inventar, fica com as palavras.
 */
import type { GenJson } from "@/lib/map/gatekeeper";
import { DOMINIOS, ehDominio, type Dominio } from "./tipos";

const semAcento = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const PALAVRAS: Record<Exclude<Dominio, "geral">, string[]> = {
  codigo: ["api", "app", "site", "react", "next", "python", "javascript", "typescript", "backend", "frontend", "banco de dados", "programa", "software", "codigo", "solana", "smart contract"],
  hardware: ["arduino", "esp32", "raspberry", "circuito", "sensor", "sensores", "robo", "drone", "impressora 3d", "solda", "placa"],
  saude: ["anatomia", "medicina", "fisiologia", "clinica", "enfermagem", "farmacologia", "doenca", "cranio", "coracao", "paciente"],
  pesquisa: ["pesquisa", "artigo", "tcc", "revisao sistematica", "hipotese", "experimento", "estatistica", "dissertacao"],
  projeto: ["comunidade", "comunitaria", "comunitario", "evento", "ong", "campanha", "horta", "mutirao", "coletivo"],
};
const REGEX = Object.fromEntries(Object.entries(PALAVRAS).map(([d, ps]) => [d, ps.map((p) => new RegExp(`(^|[^a-z0-9])${p.replace(/ /g, "\\s+")}($|[^a-z0-9])`))])) as Record<keyof typeof PALAVRAS, RegExp[]>;

/** o domínio com mais palavras no tema; empate ou nenhuma → "geral" */
export function dominioPorPalavras(tema: string): Dominio {
  const t = semAcento(tema);
  let melhor: Dominio = "geral", max = 0, empate = false;
  for (const d of Object.keys(REGEX) as (keyof typeof REGEX)[]) {
    const n = REGEX[d].filter((r) => r.test(t)).length;
    if (n > max) { melhor = d; max = n; empate = false; } else if (n > 0 && n === max) empate = true;
  }
  return max === 0 || empate ? "geral" : melhor;
}

const SYSTEM = `Classifique o TEMA de um estudo em UM destes domínios: ${DOMINIOS.join(", ")}. ` +
  "codigo = software; hardware = eletrônica/peças físicas; saude = medicina, anatomia, clínica; pesquisa = trabalho científico; " +
  "projeto = obra em comunidade; geral = o resto. Responda SOMENTE JSON: {\"dominio\":\"...\"}";

async function genPadrao(): Promise<GenJson> {
  const { gerarPapelJson } = await import("@/lib/llm/papeis");
  return async <T,>(system: string, user: string, opts?: { temperature?: number; timeoutMs?: number }) =>
    (await gerarPapelJson<T>("curto", { system, user, temperature: opts?.temperature, timeoutMs: opts?.timeoutMs ?? 8_000, ctx: { agentKey: "aura", surface: "estudos", userId: "estudo", phase: "estudo-dominio" } })).valor;
}

export async function detectarDominio(tema: string, gen?: GenJson): Promise<Dominio> {
  try {
    const g = gen ?? (await genPadrao());
    const r = await g<{ dominio?: unknown }>(SYSTEM, `Tema: ${tema.slice(0, 200)}`, { temperature: 0, timeoutMs: 8_000 });
    return ehDominio(r?.dominio) ? r.dominio : dominioPorPalavras(tema);
  } catch { return dominioPorPalavras(tema); }
}
