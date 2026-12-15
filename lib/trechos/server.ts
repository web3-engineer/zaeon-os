/**
 * lib/trechos/server.ts — a skill de trechos com as peças REAIS da casa: envelope (Flash, ledger), a busca híbrida da
 * base (`baseParaTurno`, consulta larga) e a leitura do documento inteiro (`trechosDoDocumento`, permissão no WHERE).
 * Só servidor. Flag `TRECHOS_EM_PAPEL` (padrão desligado).
 */
import type { LedgerCtx } from "@/lib/llm/ledger";
import { acharTrechos, type Opcoes, type Resultado } from "@/lib/trechos/achar";

const DESLIGADO = /^(0|off|false|nao|não|no)$/i;

/** #499 Parte 5: ligado por padrão (`TRECHOS_EM_PAPEL=0` desliga). */
export function trechosEmPapelLigado(env: Record<string, string | undefined> = process.env): boolean {
  return !DESLIGADO.test(env.TRECHOS_EM_PAPEL?.trim() ?? "");
}

export async function acharTrechosDaPessoa(
  e: { userId?: string | null; pergunta: string; areas?: string[]; ledger?: Partial<LedgerCtx>; anexos?: import("@/lib/trechos/achar").AnexoParaTrechos[] },
  o: Opcoes = {},
): Promise<Resultado> {
  const [{ gerar }, { GEMINI_MODEL_FLASH }, { baseParaTurno, escopoDaPessoa }, { K_AMPLO }, { ragPg }, { trechosDoDocumento, marcasDosTrechos }, { paginaNoOffset }] = await Promise.all([
    import("@/lib/llm/envelope"), import("@/lib/ai/model"), import("@/lib/rag/turno"), import("@/lib/rag/porDocumento"),
    import("@/lib/rag/pg"), import("@/lib/rag/store"), import("@/lib/agent/anexos"),
  ]);
  const uid = e.userId?.trim() || "";
  /** A página EXATA de uma posição no trecho (marcas gravadas no corte); sem marcas, a folha fica com a faixa do trecho. */
  const comPaginaExata = async <T extends { trechoId: string; paginaIni: number }>(ts: T[]): Promise<Array<T & { paginaEm?: (i: number) => number }>> => {
    const marcas = await marcasDosTrechos(ragPg(), ts.map((t) => t.trechoId)).catch(() => new Map<string, Array<[number, number]>>());
    return ts.map((t) => {
      const m = marcas.get(t.trechoId);
      return m ? { ...t, paginaEm: (i: number) => paginaNoOffset(m, i) || t.paginaIni } : t;
    });
  };
  const escopo = uid ? escopoDaPessoa(uid, e.areas ?? []) : Promise.resolve({ userId: "", areas: e.areas ?? [] } as any);
  return acharTrechos(e.pergunta, {
    llm: async (p) => (await gerar({
      system: p.system, user: p.user, json: true, temperature: p.fase === "juiz" ? 0.1 : 0.3,
      model: process.env.TRECHOS_MODELO?.trim() || GEMINI_MODEL_FLASH, pensar: "low",
      timeoutMs: p.fase === "juiz" ? 20_000 : 8_000,
      ctx: { agentKey: "zaeon", surface: "estudos", ...e.ledger, userId: uid || null, phase: `trechos-${p.fase}` },
    })).texto,
    buscar: async (consulta) => {
      if (!uid) return [];
      const b = await baseParaTurno({ userId: uid, pergunta: consulta, areas: e.areas, k: K_AMPLO });
      return b.status === "ok" ? comPaginaExata(b.trechos) : [];
    },
    ...(uid ? { lerDocumento: async (documentoId: string) => comPaginaExata(await trechosDoDocumento(ragPg(), documentoId, await escopo)) } : {}),
    ...(e.anexos?.length ? { anexos: e.anexos } : {}),
  }, o);
}
