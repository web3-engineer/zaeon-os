/**
 * lib/onboarding/perfilExtraido.ts — os seis campos que o onboarding da landing extrai da conversa. PURO.
 * A rota (/api/onboarding-extract) é SEM LOGIN: só estes campos entram no pedido ao modelo e só eles voltam à tela.
 */
export const CAMPOS_DO_PERFIL = ["name", "age", "studyArea", "institution", "activityType", "gender"] as const;
export type PerfilExtraido = Partial<Record<(typeof CAMPOS_DO_PERFIL)[number], string | number | null>>;

/** Só os campos conhecidos, com texto curto: nada solto do cliente vai para o modelo nem volta para a tela. */
export function perfilLimpo(bruto: unknown): PerfilExtraido {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const out: PerfilExtraido = {};
  for (const c of CAMPOS_DO_PERFIL) {
    const v = o[c];
    if (typeof v === "number" && Number.isFinite(v)) out[c] = v;
    else if (typeof v === "string" && v.trim()) out[c] = v.trim().slice(0, 120);
    else out[c] = null;
  }
  return out;
}
