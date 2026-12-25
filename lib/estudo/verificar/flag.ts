/**
 * lib/estudo/verificar/flag — a chave e os tetos do Conselho que VERIFICA os estudos (desligado por padrão).
 *   ESTUDO_VERIFICAR=1                liga (só vale com ESTUDO_ARTEFATO=1). Desligada, nada muda e nada é gasto.
 *   ESTUDO_VERIFICAR_MODELOS          os modelos do Hugging Face do especialista e do refutador, em ordem (padrão: GLM e Kimi)
 *   ESTUDO_VERIFICAR_TETO_LICAO       chamadas de modelo por lição (padrão 80; uma lição inteira gasta de 40 a 60)
 *   ESTUDO_VERIFICAR_TETO_ESTUDO_DIA  por estudo, por dia (padrão 1500)
 *   ESTUDO_VERIFICAR_TETO_DIA         de todos os estudos, por dia (padrão 8000)
 */
import { estudoArtefatoOn } from "@/lib/estudo/flag";

type Env = Record<string, string | undefined>;

export const verificarOn = (env: Env = process.env): boolean => env.ESTUDO_VERIFICAR === "1" && estudoArtefatoOn(env);

const inteiro = (v: string | undefined, padrao: number, min: number, max: number): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && v?.trim() ? Math.min(max, Math.max(min, n)) : padrao;
};

export type Tetos = { licao: number; estudoDia: number; dia: number };
export const tetosDaVerificacao = (env: Env = process.env): Tetos => ({
  licao: inteiro(env.ESTUDO_VERIFICAR_TETO_LICAO, 80, 8, 400),
  estudoDia: inteiro(env.ESTUDO_VERIFICAR_TETO_ESTUDO_DIA, 1_500, 8, 40_000),
  dia: inteiro(env.ESTUDO_VERIFICAR_TETO_DIA, 8_000, 8, 400_000),
});

/** famílias DIFERENTES da do modelo principal: três cópias do mesmo modelo erram juntas */
/** sem sufixo de provedor: o roteador do Hugging Face escolhe quem serve (dez/2026: ":nebius" não serve nenhum dos dois) */
export const MODELOS_PADRAO = ["zai-org/GLM-5.3", "moonshotai/Kimi-K3.1-Pro"] as const;
export function modelosDosMembros(env: Env = process.env): string[] {
  const l = (env.ESTUDO_VERIFICAR_MODELOS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return (l.length ? l : [...MODELOS_PADRAO]).slice(0, 2);
}
/** "zai-org/GLM-5.3:nebius" → "zai-org": quem fez o modelo */
export const familiaDe = (modelo: string): string => modelo.split("/")[0]!.trim().toLowerCase() || "?";
/** a família do modelo principal do gerador (hoje o gpt-oss) */
export const familiaPrincipal = (env: Env = process.env): string => env.ESTUDO_VERIFICAR_FAMILIA_PRINCIPAL?.trim().toLowerCase() || "openai";

/** quantas vezes a mesma lição é tentada antes de esperar gente */
export const MAX_TENTATIVAS = 3;
