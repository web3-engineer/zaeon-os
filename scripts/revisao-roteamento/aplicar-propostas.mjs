/**
 * scripts/revisao-roteamento/aplicar-propostas.mjs — junta as PROPOSTAS de uma revisão noturna do roteamento
 * (GET /api/agent/revisao-roteamento) no lib/agent/roteadorKnn.aprendidos.json, pro workflow abrir um PR.
 *   node scripts/revisao-roteamento/aplicar-propostas.mjs <resposta.json> <aprendidos.json> <data> [casos.json]
 * Escreve o(s) arquivo(s) e imprime quantos exemplos ENTRARAM (0 = nada a propor). Repetido não entra.
 * Com casos.json, cada exemplo que entrou vira também um caso de REPLAY (lib/agent/replayRoteamento): a troca que o
 * juiz confirmou não pode desandar depois — o CI confere a parte sem rede, a revisão da noite seguinte o kNN e o modelo.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const chave = (s) => String(s ?? "").toLowerCase().trim();

/** PURA: devolve o JSON novo, quantos entraram e quais propostas entraram */
export function aplicar(aprendidos, propostas, data) {
  const exemplos = Array.isArray(aprendidos?.exemplos) ? [...aprendidos.exemplos] : [];
  const ja = new Set(exemplos.map((e) => chave(e.exemplo)));
  const novas = [];
  for (const p of Array.isArray(propostas) ? propostas : []) {
    const exemplo = typeof p?.exemplo === "string" ? p.exemplo.trim() : "";
    if (!exemplo || typeof p.intent !== "string" || ja.has(chave(exemplo))) continue;
    exemplos.push({ intent: p.intent, exemplo, cue: String(p.cue ?? ""), confianca: String(p.confianca ?? "baixa"), origem: `revisao-noturna ${data}` });
    ja.add(chave(exemplo)); novas.push({ ...p, exemplo });
  }
  return { json: { ...aprendidos, exemplos }, entraram: novas.length, novas };
}

/** PURA: acrescenta um caso de replay por proposta que entrou (mensagem repetida não entra) */
export function aplicarCasos(arquivo, novas, data) {
  const casos = Array.isArray(arquivo?.casos) ? [...arquivo.casos] : [];
  const ids = new Set(casos.map((c) => c.id));
  const ja = new Set(casos.map((c) => chave(c.mensagem)));
  let n = 0;
  for (const p of novas) {
    if (ja.has(chave(p.exemplo))) continue;
    let id = `noite-${data}-${++n}`;
    while (ids.has(id)) id = `noite-${data}-${++n}`;
    const naoPode = typeof p.intentAntes === "string" && p.intentAntes !== p.intent ? { naoPode: [p.intentAntes] } : {};
    casos.push({ id, mensagem: p.exemplo, esperado: p.intent, ...naoPode, origem: `revisão noturna ${data}` });
    ids.add(id); ja.add(chave(p.exemplo));
  }
  return { ...arquivo, casos };
}

/** o formato do casos.json: um caso por linha (diff legível no PR) */
export function formatarCasos(arquivo) {
  const { casos = [], ...resto } = arquivo;
  const topo = Object.entries(resto).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  const valor = (v) => (Array.isArray(v) ? `[${v.map((x) => JSON.stringify(x)).join(", ")}]` : JSON.stringify(v));
  const linha = (c) => `{${Object.entries(c).map(([k, v]) => `${JSON.stringify(k)}: ${valor(v)}`).join(", ")}}`;
  const linhas = casos.map((c, i) => `    ${linha(c)}${i < casos.length - 1 ? "," : ""}`);
  return ["{", ...topo, '  "casos": [', ...linhas, "  ]", "}", ""].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [resp, arq, data, arqCasos] = process.argv.slice(2);
  const r = JSON.parse(readFileSync(resp, "utf8"));
  const atual = JSON.parse(readFileSync(arq, "utf8"));
  const { json, entraram, novas } = aplicar(atual, r.propostas, data);
  if (entraram) {
    writeFileSync(arq, JSON.stringify(json, null, 2) + "\n");
    if (arqCasos) writeFileSync(arqCasos, formatarCasos(aplicarCasos(JSON.parse(readFileSync(arqCasos, "utf8")), novas, data)));
  }
  console.log(entraram);
}
