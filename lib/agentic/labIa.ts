/**
 * lib/agentic/labIa.ts — #883 (parte 3a): a IA dos LABORATÓRIOS AGÊNTICOS (BioSim 3D, CodeLab, QuantumLab).
 *
 * O texto passa pelo ENVELOPE (lib/llm/envelope), o mesmo do chat da Aura. Dez/2026: só Claude — o degrau RÁPIDO
 * (haiku), que cabe no prazo curto destas rotas. Cada chamada vai pro TokenLedger como `lab:<laboratório>`.
 *
 * Fica de fora (etapa 2 da troca de provedores, visão): a FOTO enviada no BioSim ainda vai ao Gemini.
 */
import { MODELO_RAPIDO } from "@/lib/llm/modelos";
import type { Deps } from "@/lib/llm/envelope";

export type Laboratorio = "biosim" | "codelab" | "quantum";

/**
 * O tempo de cada laboratório (#883, revisão): `tentativaMs` é o prazo da chamada ao modelo (hoje UMA: não há segundo
 * provedor atrás); `totalMs` é o prazo do pedido INTEIRO, abaixo do `maxDuration` da rota, para a resposta (ou o erro)
 * sair antes de a rota ser cortada.
 */
export const PRAZOS_LAB: Readonly<Record<Laboratorio, { tentativaMs: number; totalMs: number }>> = {
  codelab: { tentativaMs: 20_000, totalMs: 25_000 },   // rota com maxDuration 30
  quantum: { tentativaMs: 20_000, totalMs: 25_000 },   // rota com maxDuration 30
  biosim: { tentativaMs: 45_000, totalMs: 50_000 },    // rota com maxDuration 60 (o voxel é longo)
};

/** o id do aluno na sessão (o ledger soma o uso por aluno; sem id, o uso some do relatório dele) */
export function idDoAluno(session: { user?: unknown } | null | undefined): string | null {
  const id = (session?.user as { id?: unknown } | undefined)?.id;
  return typeof id === "string" && id ? id : null;
}

/** a IA do laboratório: devolve o TEXTO (JSON) da resposta; quem chama faz o parse, como antes */
export async function iaDoLaboratorio(
  lab: Laboratorio,
  system: string,
  user: string,
  o: { temperature: number; maxOutputTokens: number; userId: string | null },
  deps?: Deps,
): Promise<string> {
  const { gerar } = await import("@/lib/llm/envelope");
  const prazo = PRAZOS_LAB[lab];
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const estouro = new Promise<never>((_, falhar) => {
    relogio = setTimeout(() => falhar(new Error(`a IA do laboratório passou de ${prazo.totalMs / 1000} s`)), prazo.totalMs);
  });
  try {
    const r = await Promise.race([
      gerar(
        {
          system, user, json: true, model: MODELO_RAPIDO,
          temperature: o.temperature, maxOutputTokens: o.maxOutputTokens, timeoutMs: prazo.tentativaMs,
          ctx: { agentKey: `lab:${lab}`, surface: "estudos", userId: o.userId },
        },
        deps,
      ),
      estouro,
    ]);
    return r.texto;
  } finally {
    clearTimeout(relogio);
  }
}
