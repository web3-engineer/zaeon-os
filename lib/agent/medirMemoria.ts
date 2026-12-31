/**
 * MEDIÇÃO DA BUSCA NA MEMÓRIA (PURO): a pessoa traz casos de prova, um por linha, no formato
 *   pergunta; o que devia voltar; o que voltou (na ordem)
 * com identificadores separados por vírgula ou espaço. Saem as medidas usuais de busca, olhando os K primeiros:
 *  - acerto: parte dos casos em que pelo menos um esperado apareceu;
 *  - cobertura: quanto do esperado apareceu, em média (recall);
 *  - precisão: quanto do que apareceu era esperado, em média (sobre K);
 *  - posição: média de 1/posição do primeiro esperado na lista inteira (MRR);
 *  - ordem: nDCG, que premia esperado no topo.
 * Não roda a memória nem traz um conjunto de prova pronto: mede o que a pessoa colou. Compara identificadores exatos,
 * sem diferença de maiúscula; um trecho certo com outro identificador conta como erro.
 */
export const MAX_ENTRADA = 400_000, MAX_CASOS = 2000, K_PADRAO = 5, K_MAX = 50;
export type Caso = { linha: number; pergunta: string; esperados: string[]; devolvidos: string[]; achados: string[]; faltaram: string[]; posicao: number | null; cobertura: number; precisao: number; ndcg: number };
export type Medicao = { k: number; casos: Caso[]; acerto: number; cobertura: number; precisao: number; mrr: number; ndcg: number; semNada: number; ignoradas: { linha: number; motivo: string }[]; cortado: boolean };

const ids = (s: string) => [...new Set(s.split(/[\s,]+/).map((x) => x.trim().toLowerCase().slice(0, 120)).filter(Boolean))];
const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export function medirMemoria(texto: string, kPedido: number = K_PADRAO): Medicao {
  const k = Math.min(K_MAX, Math.max(1, Math.floor(Number.isFinite(kPedido) ? kPedido : K_PADRAO))), bruto = String(texto ?? ""), casos: Caso[] = [], ignoradas: Medicao["ignoradas"] = []; let cortado = bruto.length > MAX_ENTRADA;
  bruto.slice(0, MAX_ENTRADA).split(/\r?\n/).forEach((l, i) => {
    const t = l.trim(); if (!t || t.startsWith("#")) return; const p = t.split(/[;\t|]/).map((x) => x.trim());
    if (p.length < 2) { ignoradas.push({ linha: i + 1, motivo: "faltam os campos; use pergunta; esperado; devolvido" }); return; }
    const esperados = ids(p[1]), devolvidos = ids(p.slice(2).join(" "));
    if (!esperados.length) { ignoradas.push({ linha: i + 1, motivo: "não diz o que devia voltar" }); return; }
    if (casos.length >= MAX_CASOS) { cortado = true; return; }
    const topo = devolvidos.slice(0, k), quer = new Set(esperados), achados = topo.filter((d) => quer.has(d)), pos = devolvidos.findIndex((d) => quer.has(d));
    const dcg = topo.reduce((s, d, j) => s + (quer.has(d) ? 1 / Math.log2(j + 2) : 0), 0), ideal = Array.from({ length: Math.min(k, esperados.length) }, (_, j) => 1 / Math.log2(j + 2)).reduce((a, b) => a + b, 0);
    casos.push({ linha: i + 1, pergunta: p[0].replace(/[\u0000-\u001f]+/g, " ").slice(0, 200) || `caso da linha ${i + 1}`, esperados, devolvidos, achados, faltaram: esperados.filter((e) => !topo.includes(e)), posicao: pos < 0 ? null : pos + 1, cobertura: achados.length / esperados.length, precisao: achados.length / k, ndcg: ideal ? dcg / ideal : 0 });
  });
  return { k, casos, acerto: media(casos.map((c) => (c.achados.length ? 1 : 0))), cobertura: media(casos.map((c) => c.cobertura)), precisao: media(casos.map((c) => c.precisao)), mrr: media(casos.map((c) => (c.posicao ? 1 / c.posicao : 0))), ndcg: media(casos.map((c) => c.ndcg)), semNada: casos.filter((c) => !c.devolvidos.length).length, ignoradas, cortado };
}
export const pct = (x: number): string => `${(x * 100).toFixed(1).replace(/\.0$/, "").replace(".", ",")}%`;
/** Os casos que não trouxeram tudo, do pior para o melhor. */
export const piores = (m: Medicao): Caso[] => m.casos.filter((c) => c.cobertura < 1).sort((a, b) => a.cobertura - b.cobertura || (b.posicao ?? 1e9) - (a.posicao ?? 1e9) || a.linha - b.linha);
export function medicaoEmMarkdown(m: Medicao): string {
  const p = piores(m), l = [`# Medição da busca na memória`, "", `${m.casos.length} ${m.casos.length === 1 ? "caso" : "casos"}, olhando os ${m.k} primeiros resultados.`, "", "| Medida | Valor |", "|---|---|", `| Acerto (ao menos um esperado) | ${pct(m.acerto)} |`, `| Cobertura do esperado | ${pct(m.cobertura)} |`, `| Precisão | ${pct(m.precisao)} |`, `| Posição do primeiro esperado (MRR) | ${m.mrr.toFixed(3).replace(".", ",")} |`, `| Ordem (nDCG) | ${m.ndcg.toFixed(3).replace(".", ",")} |`];
  if (p.length) l.push("", "## Casos que não trouxeram tudo", "", ...p.map((c) => `- ${c.pergunta.replace(/[|\n]/g, " ")}: faltou ${c.faltaram.join(", ")}${c.posicao ? `; primeiro esperado na posição ${c.posicao}` : "; nenhum esperado voltou"}.`));
  return l.join("\n") + "\n";
}
