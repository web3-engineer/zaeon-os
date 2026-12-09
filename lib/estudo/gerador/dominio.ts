/**
 * lib/estudo/gerador/dominio — de que tipo é o tema. `dominioPorPalavras` é PURA (o Cartão de missão usa no
 * navegador pra marcar o chip enquanto a pessoa digita); `detectarDominio` pergunta ao modelo curto e, se ele
 * falhar ou inventar, fica com as palavras.
 */
import type { GenJson } from "@/lib/map/gatekeeper";
import { DOMINIOS, ehDominio, type Dominio } from "./tipos";
import { dominioPorPalavras } from "./palavras";

export { dominioPorPalavras };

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
