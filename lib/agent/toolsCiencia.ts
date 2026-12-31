/** As ferramentas de ciência do agente (contas de lib/agent/ciencia): `estatistica`, `sequencia` e `massa_molar`.
 *  Puras como as básicas: sem rede, sempre registradas. Só TIPOS do runtime, para não fechar ciclo de import. */
import type { Finding, ToolDef, ToolResult } from "@/lib/agent/runtime";
import { MATERIAIS, calcularViga } from "@/lib/cad/viga";
import { compararMedias, conteudoGC, correlacao, descrever, limparSeq, massaDaProteina, massaMolar, reversoComplementar, tamanhoDaAmostra, tipoDaSeq, tmDoIniciador, traduzir, transcrever } from "./ciencia";

const ok = (claim: string, titulo: string): ToolResult => ({ ok: true, findings: [{ claim, source: { title: titulo }, confidence: "alta" } as Finding], provenance: { at: new Date().toISOString() } });
const falha = (error: string, code = "bad_args"): ToolResult => ({ ok: false, error, code, provenance: {} });
const n = (v: number, c = 4): string => Number.isFinite(v) ? String(Number(v.toPrecision(c))) : "indefinido";
const p = (v: number): string => v < 0.001 ? "p < 0,001" : `p = ${n(v, 2)}`;
const lista = (v: unknown): number[] => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[;\s]+|,(?=\s)/) : []).map((x) => typeof x === "string" ? Number(x.replace(",", ".")) : Number(x)).filter(Number.isFinite).slice(0, 5000);
const esquema = (name: string, description: string, props: Record<string, unknown>, required: string[]) => ({ name, description, parameters: { type: "OBJECT" as any, properties: props as any, required } });

export function rodarEstatistica(args: Record<string, unknown>): ToolResult {
  const op = String(args?.operacao ?? "descrever"), a = lista(args?.a), b = lista(args?.b);
  if (op === "tamanho_amostra") { const d = Number(args?.efeito), r = tamanhoDaAmostra(d, { alfa: Number(args?.alfa) || undefined, poder: Number(args?.poder) || undefined }); return r === null ? falha("diga o efeito esperado (d de Cohen, maior que zero)") : ok(`Para detectar um efeito d = ${n(d)} com poder de ${n((Number(args?.poder) || 0.8) * 100)}% e alfa de ${n(Number(args?.alfa) || 0.05)}, são cerca de ${r} por grupo (${2 * r} no total), por aproximação normal.`, "estatística local"); }
  if (op === "comparar") { const r = compararMedias(a, b); return r ? ok(`Teste t de Welch: diferença das médias = ${n(r.diferenca)} (IC 95% ${n(r.ic95[0])} a ${n(r.ic95[1])}), t = ${n(r.t)}, gl = ${n(r.gl)}, ${p(r.p)}, d de Cohen = ${n(r.d)}. ${r.leitura}`, "estatística local") : falha("preciso de dois grupos com pelo menos 2 valores cada e alguma variação"); }
  if (op === "correlacao") { const r = correlacao(a, b); return r ? ok(`Correlação de Pearson: r = ${n(r.r)} (r² = ${n(r.r2)}), n = ${r.n}, ${p(r.p)}. Correlação não diz o que causa o quê.`, "estatística local") : falha("preciso de duas listas do mesmo tamanho, com pelo menos 3 pares e alguma variação"); }
  const r = descrever(a);
  return r ? ok(`n = ${r.n}; média = ${n(r.media)}; mediana = ${n(r.mediana)}; desvio padrão = ${n(r.desvio)}; mínimo = ${n(r.min)}; máximo = ${n(r.max)}; quartis = ${n(r.q1)} e ${n(r.q3)}${r.ic95 ? `; IC 95% da média = ${n(r.ic95[0])} a ${n(r.ic95[1])}` : ""}.`, "estatística local") : falha("lista de números vazia");
}
export function rodarSequencia(args: Record<string, unknown>): ToolResult {
  const s = limparSeq(String(args?.sequencia ?? "")).slice(0, 200_000), tipo = tipoDaSeq(s), op = String(args?.operacao ?? "resumo");
  if (!tipo) return falha("não reconheci a sequência: use letras de DNA (ACGT), RNA (ACGU) ou aminoácidos de uma letra");
  const curto = (x: string) => x.length > 600 ? `${x.slice(0, 600)}… (${x.length} no total)` : x;
  if (tipo === "proteina") { const m = massaDaProteina(s); return m === null ? falha("há letra que não é aminoácido padrão") : ok(`Proteína de ${s.replace(/\*/g, "").length} aminoácidos, massa média de ${n(m, 7)} Da (${n(m / 1000, 4)} kDa).`, "sequência local"); }
  const dna = s.replace(/U/g, "T");
  if (op === "reverso_complementar") return ok(`Reverso complementar (5'→3'): ${curto(reversoComplementar(dna))}`, "sequência local");
  if (op === "transcrever") return ok(`RNA: ${curto(transcrever(dna))}`, "sequência local");
  if (op === "traduzir") { const q = Math.min(2, Math.max(0, Math.round(Number(args?.quadro) || 0))), prot = traduzir(dna, q, args?.ate_parada === true); return ok(`Tradução no quadro ${q + 1}: ${curto(prot)} (${prot.length} aminoácidos; * é parada, X é códon com base desconhecida).`, "sequência local"); }
  if (op === "tm") return dna.length > 60 ? falha("a temperatura de fusão aqui vale para iniciadores de até 60 bases") : ok(`Iniciador de ${dna.length} bases, GC de ${n(conteudoGC(dna) * 100, 3)}%, Tm aproximada de ${n(tmDoIniciador(dna), 3)} °C (${dna.length < 14 ? "regra de Wallace" : "fórmula de GC"}; sem correção de sal).`, "sequência local");
  return ok(`${tipo === "rna" ? "RNA" : "DNA"} de ${s.length} bases, GC de ${n(conteudoGC(dna) * 100, 3)}%. A=${dna.match(/A/g)?.length ?? 0}, C=${dna.match(/C/g)?.length ?? 0}, G=${dna.match(/G/g)?.length ?? 0}, T/U=${dna.match(/T/g)?.length ?? 0}, N=${dna.match(/N/g)?.length ?? 0}.`, "sequência local");
}
export function rodarMassaMolar(args: Record<string, unknown>): ToolResult {
  const f = String(args?.formula ?? "").trim().slice(0, 200), r = massaMolar(f);
  if ("erro" in r) return falha(`não consegui ler a fórmula: ${r.erro}`);
  const g = Number(args?.gramas);
  return ok(`${f}: ${n(r.massa, 7)} g/mol. Composição em massa: ${r.composicao.map((c) => `${c.elemento} ${n(c.pct, 4)}%`).join(", ")}.${g > 0 ? ` ${n(g)} g são ${n(g / r.massa, 5)} mol.` : ""}`, "massas atômicas padrão");
}

const base = { runtime: "ts", risk: "read", minPlan: "free" } as const;
export const estatisticaDef: ToolDef = { ...base, name: "estatistica", schema: esquema("estatistica", "Faz contas de estatística com precisão: descrever uma lista (média, mediana, desvio, quartis, IC 95%), comparar dois grupos (teste t de Welch com p e d de Cohen), correlação de Pearson e tamanho de amostra por grupo. Use sempre que houver números de um experimento; nunca estime p ou desvio de cabeça.", {
  operacao: { type: "STRING" as any, description: "descrever | comparar | correlacao | tamanho_amostra" }, a: { type: "ARRAY" as any, items: { type: "NUMBER" as any }, description: "primeira lista de números" }, b: { type: "ARRAY" as any, items: { type: "NUMBER" as any }, description: "segunda lista (comparar, correlacao)" },
  efeito: { type: "NUMBER" as any, description: "d de Cohen esperado (tamanho_amostra)" }, poder: { type: "NUMBER" as any, description: "poder desejado, padrão 0.8" }, alfa: { type: "NUMBER" as any, description: "nível de significância, padrão 0.05" } }, ["operacao"]), async run(args) { return rodarEstatistica(args ?? {}); } };
export const sequenciaDef: ToolDef = { ...base, name: "sequencia", schema: esquema("sequencia", "Analisa uma sequência biológica (DNA, RNA ou proteína; aceita FASTA): resumo com conteúdo GC, reverso complementar, transcrição, tradução pelo código genético padrão, temperatura de fusão de iniciador e massa de proteína.", {
  sequencia: { type: "STRING" as any, description: "a sequência, com ou sem cabeçalho FASTA" }, operacao: { type: "STRING" as any, description: "resumo | reverso_complementar | transcrever | traduzir | tm" }, quadro: { type: "NUMBER" as any, description: "quadro de leitura 0, 1 ou 2 (traduzir)" }, ate_parada: { type: "BOOLEAN" as any, description: "parar no primeiro códon de parada" } }, ["sequencia"]), async run(args) { return rodarSequencia(args ?? {}); } };
export const massaMolarDef: ToolDef = { ...base, name: "massa_molar", schema: esquema("massa_molar", "Calcula a massa molar e a composição em massa de uma fórmula química (ex.: C6H12O6, Ca(OH)2, CuSO4·5H2O) e, se vier a massa em gramas, quantos mols são.", {
  formula: { type: "STRING" as any, description: "a fórmula química" }, gramas: { type: "NUMBER" as any, description: "massa da amostra em gramas (opcional)" } }, ["formula"]), async run(args) { return rodarMassaMolar(args ?? {}); } };
export function rodarViga(args: Record<string, unknown>): ToolResult {
  const num = (k: string) => Number(args?.[k]), mat = MATERIAIS[String(args?.material ?? "aco").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()];
  if (!mat) return falha(`material desconhecido; use um destes: ${Object.keys(MATERIAIS).join(", ")}`);
  const forma = String(args?.secao ?? "retangular");
  const secao = forma === "circular" ? { tipo: "circular" as const, diametro: num("diametro") } : forma === "tubo" ? { tipo: "tubo" as const, externo: num("diametro"), interno: num("diametro_interno") } : { tipo: "retangular" as const, largura: num("largura"), altura: num("altura") };
  const r = calcularViga({ apoio: String(args?.apoio) === "biapoiada" ? "biapoiada" : "engastada", vao: num("vao"), secao, carga: num("carga_por_mm") > 0 ? { tipo: "distribuida", porMm: num("carga_por_mm") } : { tipo: "pontual", forca: num("forca") }, material: mat });
  if ("erro" in r) return falha(`não consegui calcular a viga: ${r.erro}`);
  return ok(`Viga de ${mat.nome}: tensão máxima de ${n(r.tensao)} MPa ${r.onde} (escoamento em ${mat.escoamento} MPa), coeficiente de segurança ${n(r.seguranca, 3)}, flecha máxima de ${n(r.flecha)} mm. ${r.leitura}`, "resistência dos materiais");
}
export const vigaDef: ToolDef = { ...base, name: "viga", schema: esquema("viga", "Calcula tensão máxima, flecha e coeficiente de segurança de uma viga reta (engastada ou biapoiada) pelas fórmulas da resistência dos materiais. Medidas em mm e N. É uma primeira estimativa, não análise por elementos finitos.", {
  apoio: { type: "STRING" as any, description: "engastada (carga na ponta) | biapoiada (carga no meio)" }, vao: { type: "NUMBER" as any, description: "comprimento do vão, mm" }, secao: { type: "STRING" as any, description: "retangular | circular | tubo" },
  largura: { type: "NUMBER" as any, description: "mm (retangular)" }, altura: { type: "NUMBER" as any, description: "mm, na direção da carga (retangular)" }, diametro: { type: "NUMBER" as any, description: "mm (circular; externo no tubo)" }, diametro_interno: { type: "NUMBER" as any, description: "mm (tubo)" },
  forca: { type: "NUMBER" as any, description: "carga pontual, N" }, carga_por_mm: { type: "NUMBER" as any, description: "carga distribuída, N/mm (se vier, vale no lugar da pontual)" }, material: { type: "STRING" as any, description: "aco | inox | aluminio | pla | abs | madeira" } }, ["apoio", "vao", "secao"]), async run(args) { return rodarViga(args ?? {}); } };
export const TOOLS_CIENCIA: readonly ToolDef[] = [estatisticaDef, sequenciaDef, massaMolarDef, vigaDef];
