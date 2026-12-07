/**
 * scripts/revisao-roteamento/aplicar-propostas.mjs — junta as PROPOSTAS de uma revisão noturna do roteamento
 * (GET /api/agent/revisao-roteamento) no lib/agent/roteadorKnn.aprendidos.json, pro workflow abrir um PR.
 *   node scripts/revisao-roteamento/aplicar-propostas.mjs <resposta.json> <aprendidos.json> <data>
 * Escreve o arquivo e imprime quantos exemplos ENTRARAM (0 = nada a propor). Repetido não entra.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** PURA: devolve o JSON novo e quantos entraram */
export function aplicar(aprendidos, propostas, data) {
  const exemplos = Array.isArray(aprendidos?.exemplos) ? [...aprendidos.exemplos] : [];
  const ja = new Set(exemplos.map((e) => String(e.exemplo ?? "").toLowerCase().trim()));
  let entraram = 0;
  for (const p of Array.isArray(propostas) ? propostas : []) {
    const exemplo = typeof p?.exemplo === "string" ? p.exemplo.trim() : "";
    if (!exemplo || typeof p.intent !== "string" || ja.has(exemplo.toLowerCase())) continue;
    exemplos.push({ intent: p.intent, exemplo, cue: String(p.cue ?? ""), confianca: String(p.confianca ?? "baixa"), origem: `revisao-noturna ${data}` });
    ja.add(exemplo.toLowerCase()); entraram++;
  }
  return { json: { ...aprendidos, exemplos }, entraram };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [resp, arq, data] = process.argv.slice(2);
  const r = JSON.parse(readFileSync(resp, "utf8"));
  const atual = JSON.parse(readFileSync(arq, "utf8"));
  const { json, entraram } = aplicar(atual, r.propostas, data);
  if (entraram) writeFileSync(arq, JSON.stringify(json, null, 2) + "\n");
  console.log(entraram);
}
