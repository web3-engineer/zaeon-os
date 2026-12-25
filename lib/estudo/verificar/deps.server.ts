/**
 * lib/estudo/verificar/deps.server — as dependências REAIS da verificação: o banco, o modelo principal (a cadeia forte do
 * gerador, pensando como a conferência), a mesa de três membros em famílias de modelo diferentes, as buscas e o aviso à sala.
 * O membro cujo modelo não responde cai no principal (e a família dele passa a ser a principal: o acordo "de famílias
 * diferentes" deixa de valer para aquele voto, ver ./debate apurar).
 */
import type { GenConferencia } from "@/lib/estudo/gerador/conferencia";
import type { GerarReq } from "@/lib/llm/envelope";
import type { MembroVerificador, RespostaMembro } from "./debate";
import { familiaDe, familiaPrincipal, modelosDosMembros } from "./flag";
import type { DepsVerificar, VerificarDb } from "./motor";
import type { EventoVerificacao } from "./tipos";

type Env = Record<string, string | undefined>;

export function genPrincipal(userId: string): GenConferencia {
  return async <T,>(s: string, u: string, o?: { temperature?: number; timeoutMs?: number }) => {
    const { gerarForte } = await import("@/lib/estudo/gerador/modelo");
    return gerarForte<T>(s, u, { timeoutMs: o?.timeoutMs ?? 90_000, userId, fase: "verificar", temperature: o?.temperature, maxOutputTokens: 12_000, pensar: "medium" });
  };
}

/** quem veste cada papel na mesa (o rosto que o coworking vai mostrar) */
const ROSTOS = { verificador: { agentKey: "aura", nome: "Aura" }, especialista: { agentKey: "psicologia", nome: "Mentor do domínio" }, refutador: { agentKey: "critico", nome: "Crítico Científico" } } as const;

/** o especialista e o refutador, cada um num modelo de OUTRA família (o verificador é o modelo principal) */
export function membrosReais(userId: string, env: Env = process.env): MembroVerificador[] {
  const principal = genPrincipal(userId), [m2, m3] = modelosDosMembros(env);
  const doPrincipal = async (s: string, u: string, o?: { temperature?: number; timeoutMs?: number }): Promise<RespostaMembro> =>
    ({ valor: await principal<unknown>(s, u, o), modelo: "principal", familia: familiaPrincipal(env) });
  // o modelo do membro; se ele cair, o do OUTRO membro (ainda é outra família que a do principal); só no fim o principal,
  // e aí o acordo deixa de valer (./debate: cópias do mesmo modelo erram juntas)
  const noHf = (modelos: string[], agentKey: string) => async (s: string, u: string, o?: { temperature?: number; timeoutMs?: number }): Promise<RespostaMembro> => {
    const { gerarJsonNoHf } = await import("@/lib/llm/envelope");
    const ctx = { agentKey, surface: "estudos", userId, phase: "estudo-verificar-mesa" } as GerarReq["ctx"];
    for (const modelo of modelos) {
      try {
        const { valor, res } = await gerarJsonNoHf<unknown>({ system: s, user: u, temperature: o?.temperature ?? 0.1, timeoutMs: Math.max(o?.timeoutMs ?? 0, 120_000), maxOutputTokens: 16_000, extra: { reasoning_effort: "medium" }, ctx }, modelo);
        return { valor, modelo: res.modelo, familia: familiaDe(modelo) };
      } catch (e) {
        console.warn("[estudo-verificar] membro sem o modelo dele:", modelo, (e as Error)?.message?.slice(0, 160));
      }
    }
    return doPrincipal(s, u, o);
  };
  return [
    { ...ROSTOS.especialista, papel: "especialista", gen: m2 ? noHf(m3 ? [m2, m3] : [m2], ROSTOS.especialista.agentKey) : doPrincipal },
    { ...ROSTOS.refutador, papel: "refutador", gen: m3 ? noHf(m2 ? [m3, m2] : [m3], ROSTOS.refutador.agentKey) : doPrincipal },
  ];
}
export const verificadorReal = (env: Env = process.env) => ({ nome: ROSTOS.verificador.nome, familia: familiaPrincipal(env) });

export async function dbVerificar(): Promise<VerificarDb> {
  return (await import("@/src/lib/prisma")).prisma as unknown as VerificarDb;
}

export async function depsReais(estudoId: string): Promise<DepsVerificar> {
  const [db, { provasComEstado, artigosDaBusca, acervoDaLicao }, { triggerSafe }, { canalDoEstudo }] = await Promise.all([
    dbVerificar(), import("./provas"), import("@/lib/collab/realtime"), import("@/lib/estudo/gente"),
  ]);
  const estudo = await db.estudo.findUnique({ where: { id: estudoId } });
  const userId = estudo?.ownerId ?? "sistema";
  return {
    db, gen: genPrincipal(userId), verificador: verificadorReal(), membros: membrosReais(userId), provas: (b) => provasComEstado(b), acervo: (bs) => acervoDaLicao(bs), artigos: artigosDaBusca,
    // a sala (e, na V4, a mesa do coworking) acompanha ao vivo; o voto vai sem o texto inteiro da prova
    emitir: (e: EventoVerificacao) => void triggerSafe(canalDoEstudo(estudoId), "verificacao", e).catch(() => undefined),
  };
}
