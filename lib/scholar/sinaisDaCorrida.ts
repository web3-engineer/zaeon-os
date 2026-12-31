/**
 * SINAIS DE UMA CORRIDA DE EXPERIMENTO (PURO): lê o registro de um treino (linhas com pares `nome=valor` ou
 * `nome: valor`) e aponta o que devia ter feito a corrida parar cedo: valor que virou NaN ou infinito, perda que
 * explodiu, métrica de 0 a 1 fora da faixa; e o que pede atenção: perda subindo várias vezes seguidas, série que não
 * muda. Para cada achado diz a linha, para a pessoa saber quanto tempo de máquina foi perdido depois dela.
 * Só lê o registro. Não roda o experimento, não o conserta nem tenta de novo.
 */
export const MAX_ENTRADA = 2_000_000, MAX_SERIES = 40;
export type Gravidade = "barra" | "atencao";
export type Sinal = { serie: string; gravidade: Gravidade; linha: number; texto: string };
export type Leitura = { series: { nome: string; pontos: number }[]; sinais: Sinal[]; pararNaLinha: number | null; linhas: number };

const PAR = /([A-Za-z_][\w./-]{0,40})\s*[=:]\s*([-+]?(?:nan|inf(?:inity)?|\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?))(?![\w.])/gi;
const ehPerda = (n: string) => /loss|perda|erro|error|mse|mae|rmse/i.test(n), ehFracao = (n: string) => /acc|acur|precis|recall|f1|auc|revoca/i.test(n), ehContagem = (n: string) => /^(step|passo|epoch|epoca|iter|iteration|batch|lr|time|tempo|seed)$/i.test(n);
const num = (v: number) => (Math.abs(v) >= 1000 || (v !== 0 && Math.abs(v) < 0.001) ? v.toExponential(2) : String(Number(v.toPrecision(4)))).replace(".", ",");
export function lerCorrida(texto: string): Leitura {
  const series = new Map<string, { v: number; linha: number }[]>(), linhas = String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/);
  linhas.forEach((l, i) => { for (const m of l.matchAll(PAR)) { const nome = m[1].toLowerCase(), t = m[2].toLowerCase(), v = t.includes("nan") ? NaN : t.includes("inf") ? (t.startsWith("-") ? -Infinity : Infinity) : Number(t); if (!series.has(nome)) { if (series.size >= MAX_SERIES) continue; series.set(nome, []); } series.get(nome)!.push({ v, linha: i + 1 }); } });
  const sinais: Sinal[] = [];
  for (const [nome, ps] of series) {
    if (ehContagem(nome)) continue; const ruim = ps.find((p) => !Number.isFinite(p.v));
    if (ruim) sinais.push({ serie: nome, gravidade: "barra", linha: ruim.linha, texto: `${nome} virou ${Number.isNaN(ruim.v) ? "NaN" : "infinito"}. Daqui em diante os números não valem.` });
    const bons = ps.filter((p) => Number.isFinite(p.v)); if (bons.length < 2) continue;
    if (ehPerda(nome)) {
      let menor = bons[0].v, seguidas = 0, avisou = false;
      for (let i = 1; i < bons.length; i++) {
        const p = bons[i]; if (menor > 0 && p.v > 10 * menor && p.v > bons[0].v) { sinais.push({ serie: nome, gravidade: "barra", linha: p.linha, texto: `${nome} explodiu: chegou a ${num(p.v)}, mais de dez vezes o menor valor visto (${num(menor)}).` }); break; }
        seguidas = p.v > bons[i - 1].v ? seguidas + 1 : 0; if (seguidas >= 5 && !avisou) { avisou = true; sinais.push({ serie: nome, gravidade: "atencao", linha: p.linha, texto: `${nome} subiu cinco vezes seguidas.` }); }
        menor = Math.min(menor, p.v);
      }
    }
    if (ehFracao(nome)) { const emPorcento = bons.some((p) => p.v > 1) && bons.every((p) => p.v >= 0 && p.v <= 100), fora = emPorcento ? undefined : bons.find((p) => p.v < 0 || p.v > 1); if (fora) sinais.push({ serie: nome, gravidade: "barra", linha: fora.linha, texto: `${nome} deu ${num(fora.v)}, fora da faixa de 0 a 1. A conta da métrica está errada.` }); }
    if (bons.length >= 5 && bons.every((p) => p.v === bons[0].v)) sinais.push({ serie: nome, gravidade: "atencao", linha: bons[4].linha, texto: `${nome} não mudou em ${bons.length} leituras (${num(bons[0].v)}). O modelo pode não estar aprendendo.` });
  }
  sinais.sort((a, b) => a.linha - b.linha || (a.gravidade === b.gravidade ? 0 : a.gravidade === "barra" ? -1 : 1));
  return { series: [...series].map(([nome, ps]) => ({ nome, pontos: ps.length })), sinais, pararNaLinha: sinais.find((s) => s.gravidade === "barra")?.linha ?? null, linhas: linhas.length - (linhas[linhas.length - 1] === "" ? 1 : 0) };
}
export function leituraEmTexto(l: Leitura): string {
  if (!l.series.length) return "Não achei nenhum par nome=valor no registro.\n";
  const topo = l.pararNaLinha ? `A corrida devia ter parado na linha ${l.pararNaLinha} de ${l.linhas}; ${l.linhas - l.pararNaLinha} ${l.linhas - l.pararNaLinha === 1 ? "linha veio" : "linhas vieram"} depois.` : l.sinais.length ? "Nada que barre a corrida, mas há pontos de atenção." : "Nenhum sinal de problema nas séries lidas.";
  return [topo, `Séries lidas: ${l.series.map((s) => `${s.nome} (${s.pontos})`).join(", ")}.`, ...(l.sinais.length ? ["", ...l.sinais.map((s) => `- Linha ${s.linha} [${s.gravidade === "barra" ? "barra" : "atenção"}]: ${s.texto}`)] : [])].join("\n") + "\n";
}
