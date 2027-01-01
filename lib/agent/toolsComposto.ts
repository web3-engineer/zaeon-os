/**
 * lib/agent/toolsComposto.ts — `consultar_composto`: a ficha de um composto químico no PubChem (lib/scholar/composto).
 * Sai para a rede (host fixo do PubChem), então entra na lista do ajuste “Não buscar na internet”.
 */
import type { Finding, ToolDef } from "@/lib/agent/runtime";
import { buscarComposto, compostoEmFrase } from "@/lib/scholar/composto";

export const consultarCompostoDef: ToolDef = {
  name: "consultar_composto",
  runtime: "ts",
  risk: "read",
  minPlan: "free",
  timeoutMs: 15_000,
  schema: {
    name: "consultar_composto",
    description: "Consulta a ficha de UM composto químico no PubChem pelo nome (de preferência em inglês: caffeine, ibuprofen, sodium chloride) e devolve fórmula, massa molar, nome IUPAC, SMILES, InChIKey e logP calculado, com o link para citar. Use em vez de lembrar esses dados de cabeça.",
    parameters: { type: "OBJECT" as any, properties: { nome: { type: "STRING" as any, description: "nome do composto, ex.: 'caffeine'" } }, required: ["nome"] },
  },
  async run(args) {
    const at = new Date().toISOString();
    const r = await buscarComposto(String(args?.nome ?? args?.query ?? ""));
    if (r.status !== "ok") return { ok: false, error: r.motivo, code: r.status === "vazio" ? "bad_args" : r.status === "nao_achado" ? "no_results" : "web_error", provenance: { toolsUsed: ["consultar_composto"], at } };
    const fonte = { title: `${r.composto.nome} (PubChem CID ${r.composto.cid})`, url: r.composto.url };
    const achado: Finding = { claim: compostoEmFrase(r.composto), source: fonte, confidence: "alta" };
    return { ok: true, findings: [achado], provenance: { toolsUsed: ["consultar_composto"], at, sources: [fonte] } };
  },
};
