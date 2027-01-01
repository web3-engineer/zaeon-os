/**
 * VALIDAÇÃO DE MÉTODO ANALÍTICO (PURO): as contas que um relatório de validação pede, a partir do que a pessoa mediu:
 *  - linearidade: reta de calibração por mínimos quadrados (inclinação, intercepto, r², desvio dos resíduos);
 *  - limites de detecção e de quantificação pela curva (3,3·s/S e 10·s/S, com s = desvio dos resíduos);
 *  - precisão: desvio padrão relativo das repetições;
 *  - exatidão: recuperação média frente ao valor esperado.
 * Os critérios de aceite são VALORES DE REFERÊNCIA comuns (ditos como tais); quem decide é a norma do ensaio.
 * Não cobre robustez, seletividade nem precisão intermediária, que dependem de desenho experimental próprio.
 */
import { numeroDe } from "./tabela";

export const CRITERIOS = { r2: 0.99, dpr: 2, recuperacao: [98, 102] as [number, number] };
export type Linearidade = { n: number; inclinacao: number; intercepto: number; r2: number; desvioDosResiduos: number; faixa: [number, number]; ld: number | null; lq: number | null; maiorResiduoPct: number };
export type Precisao = { n: number; media: number; desvio: number; dpr: number };
export type Exatidao = { esperado: number; recuperacao: number };
export type Validacao = { linearidade?: Linearidade; precisao?: Precisao; exatidao?: Exatidao; achados: { ok: boolean; texto: string }[]; avisos: string[] } | { erro: string };

const pct = (v: number) => (Number.isFinite(v) ? v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "sem valor");
const num = (v: number, casas = 4) => (Number.isFinite(v) ? Number(v.toPrecision(casas)).toLocaleString("pt-BR", { maximumFractionDigits: 8 }) : "sem valor");

/** pares (concentração, resposta) de uma tabela colada; a primeira linha pode ser cabeçalho */
export function lerCurva(texto: string): { pontos: [number, number][]; ignoradas: number } {
  const bruto = String(texto ?? "").slice(0, 200_000).trim(); if (!bruto) return { pontos: [], ignoradas: 0 };
  // por linha: ponto e vírgula ou tabulação separam; senão, dois campos com espaço; senão, a vírgula separa
  const t = { linhas: bruto.split(/\r?\n/).filter((l) => l.trim()).map((l) => (/[;\t]/.test(l) ? l.split(/[;\t]/) : /^\s*\S+\s+\S+\s*$/.test(l) ? l.trim().split(/\s+/) : l.split(",")).map((c) => c.trim())) };
  const pontos: [number, number][] = []; let ignoradas = 0;
  t.linhas.forEach((l, i) => { const x = numeroDe(l[0] ?? ""), y = numeroDe(l[1] ?? ""); if (x !== null && y !== null) pontos.push([x, y]); else if (i > 0 || l.some((c) => numeroDe(c) !== null)) ignoradas++; });
  return { pontos, ignoradas };
}
export function lerRepeticoes(texto: string): number[] { return String(texto ?? "").slice(0, 100_000).split(/[\s;]+|,(?=\s)/).map((c) => numeroDe(c)).filter((v): v is number => v !== null); }

export function validarMetodo(o: { curva?: string; repeticoes?: string; esperado?: number }): Validacao {
  const achados: { ok: boolean; texto: string }[] = [], avisos: string[] = []; let linearidade: Linearidade | undefined, precisao: Precisao | undefined, exatidao: Exatidao | undefined;
  const { pontos, ignoradas } = lerCurva(o.curva ?? ""), reps = lerRepeticoes(o.repeticoes ?? "");
  if (!pontos.length && !reps.length) return { erro: "Cole a curva de calibração (concentração e resposta) ou as repetições de uma mesma amostra." };
  if (ignoradas) avisos.push(`${ignoradas} ${ignoradas === 1 ? "linha da curva não tem dois números e foi ignorada" : "linhas da curva não têm dois números e foram ignoradas"}.`);
  if (pontos.length) {
    const n = pontos.length, mx = pontos.reduce((s, p) => s + p[0], 0) / n, my = pontos.reduce((s, p) => s + p[1], 0) / n;
    const sxx = pontos.reduce((s, p) => s + (p[0] - mx) ** 2, 0), sxy = pontos.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0), syy = pontos.reduce((s, p) => s + (p[1] - my) ** 2, 0);
    if (n < 3 || sxx === 0) avisos.push(n < 3 ? "A curva precisa de pelo menos 3 pontos para a reta ter sentido." : "Todos os pontos da curva têm a mesma concentração; não há reta a ajustar.");
    else {
      const b = sxy / sxx, a = my - b * mx, sqr = pontos.reduce((s, p) => s + (p[1] - (a + b * p[0])) ** 2, 0), s = Math.sqrt(sqr / (n - 2)), r2 = syy === 0 ? 1 : 1 - sqr / syy, xs = pontos.map((p) => p[0]);
      const maiorResiduoPct = Math.max(...pontos.map((p) => { const yy = a + b * p[0]; return yy === 0 ? 0 : Math.abs((p[1] - yy) / yy) * 100; }));
      linearidade = { n, inclinacao: b, intercepto: a, r2, desvioDosResiduos: s, faixa: [Math.min(...xs), Math.max(...xs)], ld: b !== 0 ? (3.3 * s) / Math.abs(b) : null, lq: b !== 0 ? (10 * s) / Math.abs(b) : null, maiorResiduoPct };
      achados.push({ ok: r2 >= CRITERIOS.r2, texto: `Linearidade: r² = ${num(r2, 5)} em ${n} pontos, de ${num(linearidade.faixa[0])} a ${num(linearidade.faixa[1])} (referência: pelo menos ${num(CRITERIOS.r2)}).` });
      if (n < 5) avisos.push(`A curva tem ${n} pontos; o usual são pelo menos 5 níveis de concentração.`);
      if (linearidade.lq !== null && linearidade.lq > linearidade.faixa[0] && linearidade.faixa[0] > 0) avisos.push(`O limite de quantificação estimado (${num(linearidade.lq)}) fica acima do menor ponto da curva (${num(linearidade.faixa[0])}); esse ponto está abaixo do que o método quantifica com confiança.`);
      if (new Set(xs).size < n) avisos.push("Há concentrações repetidas na curva; a reta foi ajustada com todos os pontos, sem tirar a média por nível.");
    }
  }
  if (reps.length) {
    if (reps.length < 2) avisos.push("Uma repetição só não dá precisão; o usual são pelo menos 6.");
    else {
      const n = reps.length, media = reps.reduce((s, v) => s + v, 0) / n, desvio = Math.sqrt(reps.reduce((s, v) => s + (v - media) ** 2, 0) / (n - 1));
      if (media === 0) avisos.push("A média das repetições é zero; o desvio padrão relativo não tem sentido.");
      else { const dpr = Math.abs(desvio / media) * 100; precisao = { n, media, desvio, dpr }; achados.push({ ok: dpr <= CRITERIOS.dpr, texto: `Precisão (repetibilidade): desvio padrão relativo de ${num(dpr, 3)}% em ${n} repetições (referência: até ${num(CRITERIOS.dpr)}%).` }); if (n < 6) avisos.push(`São ${n} repetições; o usual são pelo menos 6.`); }
      const esp = o.esperado;
      if (typeof esp === "number" && Number.isFinite(esp) && esp !== 0) { const rec = (media / esp) * 100; exatidao = { esperado: esp, recuperacao: rec }; achados.push({ ok: rec >= CRITERIOS.recuperacao[0] && rec <= CRITERIOS.recuperacao[1], texto: `Exatidão: recuperação média de ${pct(rec)}% frente ao valor esperado de ${num(esp)} (referência: de ${CRITERIOS.recuperacao[0]}% a ${CRITERIOS.recuperacao[1]}%).` }); }
    }
  }
  avisos.push("Os critérios são valores de referência comuns para doseamento. A norma do seu ensaio (farmacopeia, ICH, INMETRO, ANVISA) pode pedir outros.");
  return { linearidade, precisao, exatidao, achados, avisos };
}

export function relatorioDaValidacao(v: Exclude<Validacao, { erro: string }>, o: { agora?: Date; metodo?: string } = {}): string {
  const md = (s: string) => s.replace(/([\\`*_[\]<>|#])/g, "\\$1"), nome = String(o.metodo ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 120);
  const s = [`# Validação de método analítico${nome ? `: ${md(nome)}` : ""}`, "", `Contas feitas em ${(o.agora ?? new Date()).toISOString().slice(0, 10)}, na Zaeon.`, ""];
  if (v.linearidade) { const l = v.linearidade; s.push("## Linearidade", "", `- Reta: resposta = ${num(l.inclinacao, 5)} × concentração ${l.intercepto < 0 ? "−" : "+"} ${num(Math.abs(l.intercepto), 5)}`, `- r² = ${num(l.r2, 5)}; desvio padrão dos resíduos = ${num(l.desvioDosResiduos)}; maior resíduo = ${num(l.maiorResiduoPct, 3)}% da resposta prevista`, `- Faixa: de ${num(l.faixa[0])} a ${num(l.faixa[1])}, em ${l.n} pontos`, `- Limite de detecção estimado (3,3·s/S): ${l.ld === null ? "sem valor" : num(l.ld)}`, `- Limite de quantificação estimado (10·s/S): ${l.lq === null ? "sem valor" : num(l.lq)}`, ""); }
  if (v.precisao) s.push("## Precisão (repetibilidade)", "", `- ${v.precisao.n} repetições; média = ${num(v.precisao.media)}; desvio padrão = ${num(v.precisao.desvio)}; desvio padrão relativo = ${num(v.precisao.dpr, 3)}%`, "");
  if (v.exatidao) s.push("## Exatidão", "", `- Valor esperado = ${num(v.exatidao.esperado)}; recuperação média = ${pct(v.exatidao.recuperacao)}%`, "");
  if (v.achados.length) { s.push("## Frente aos valores de referência", ""); for (const a of v.achados) s.push(`- ${a.ok ? "Atende" : "Não atende"}. ${md(a.texto)}`); s.push(""); }
  s.push("## O que ter em conta", ""); for (const a of v.avisos) s.push(`- ${md(a)}`);
  s.push("- Não foram avaliadas seletividade, robustez nem precisão intermediária.");
  return s.join("\n") + "\n";
}
