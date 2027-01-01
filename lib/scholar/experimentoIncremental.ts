/**
 * EXPERIMENTO INCREMENTAL (PURO): a pessoa descreve a grade (um fator por linha, "lr: 0.1, 0.01") e as corridas que já
 * fez ("lr=0.1, lote=32"); sai o que falta rodar, sem repetir o que está pronto. Quando um fator novo entra na grade,
 * as corridas antigas não o mencionam: elas contam como feitas no PRIMEIRO nível desse fator (o valor que já valia
 * antes), e isso é dito no resultado. Corrida fora da grade é guardada à parte, não descartada em silêncio.
 * Só faz a conta das combinações: não roda nada e não sabe se uma corrida antiga ainda vale depois de mudar o código.
 */
export const MAX_ENTRADA = 200_000, MAX_COMBINACOES = 5000, MAX_FATORES = 12;
export type Fator = { nome: string; niveis: string[] };
export type Corrida = Record<string, string>;
export type Plano = { fatores: Fator[]; total: number; feitas: Corrida[]; faltam: Corrida[]; fora: { linha: number; texto: string; motivo: string }[]; assumidos: { fator: string; nivel: string; corridas: number }[]; repetidas: number; avisos: string[]; grande: boolean };

const limpa = (s: string) => s.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 60), chave = (s: string) => limpa(s).toLowerCase();
const valor = (s: string) => { const t = limpa(s).replace(/^["']|["']$/g, ""), n = t.replace(",", "."); return /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(n) ? String(Number(n)) : t.toLowerCase(); };
export function lerFatores(texto: string): { fatores: Fator[]; avisos: string[] } {
  const fatores: Fator[] = [], avisos: string[] = [];
  String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/).forEach((l, i) => {
    const t = l.trim(); if (!t || t.startsWith("#")) return; const m = /^([^:=]{1,60})[:=]\s*(.+)$/.exec(t);
    if (!m) { avisos.push(`Linha ${i + 1} da grade: não entendi. Escreva o fator, dois-pontos e os níveis separados por ponto e vírgula ou vírgula.`); return; }
    const nome = chave(m[1]), niveis = [...new Set(m[2].split(m[2].includes(";") ? ";" : /,(?!\d)|,(?=\s)/).map(valor).filter(Boolean))];
    if (fatores.some((f) => f.nome === nome)) { avisos.push(`O fator ${nome} aparece duas vezes; fiquei com a primeira.`); return; }
    if (fatores.length >= MAX_FATORES) { avisos.push(`A grade tem mais de ${MAX_FATORES} fatores; li só os primeiros.`); return; }
    if (niveis.length) fatores.push({ nome, niveis });
  });
  return { fatores, avisos };
}
const assinatura = (c: Corrida, fs: Fator[]) => fs.map((f) => c[f.nome]).join("\u0001");
export function planoIncremental(grade: string, feitasTexto: string): Plano | null {
  const { fatores, avisos } = lerFatores(grade); if (!fatores.length) return null;
  const total = fatores.reduce((s, f) => s * f.niveis.length, 1), grande = total > MAX_COMBINACOES, fora: Plano["fora"] = [], feitas: Corrida[] = [], vistas = new Set<string>(), assume = new Map<string, number>(); let repetidas = 0;
  String(feitasTexto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/).forEach((l, i) => {
    const t = l.trim(); if (!t || t.startsWith("#")) return; const c: Corrida = {}; let ruim = "";
    for (const p of t.split(t.includes(";") ? ";" : /,(?!\d)|,(?=\s)/)) { const m = /^\s*([^=:]{1,60})[=:]\s*(.+?)\s*$/.exec(p); if (!m) { if (p.trim()) ruim = `não entendi "${limpa(p)}"`; continue; } c[chave(m[1])] = valor(m[2]); }
    if (!ruim && !Object.keys(c).length) ruim = "não tem nenhum fator=valor";
    for (const k of Object.keys(c)) { const f = fatores.find((x) => x.nome === k); if (!f) { ruim ||= `o fator ${k} não está na grade`; } else if (!f.niveis.includes(c[k])) ruim ||= `${k}=${c[k]} não é um nível da grade`; }
    if (ruim) { fora.push({ linha: i + 1, texto: limpa(t), motivo: ruim }); return; }
    const faltou = fatores.filter((f) => !(f.nome in c)); for (const f of faltou) { c[f.nome] = f.niveis[0]; assume.set(f.nome, (assume.get(f.nome) ?? 0) + 1); }
    const a = assinatura(c, fatores); if (vistas.has(a)) { repetidas++; return; } vistas.add(a); feitas.push(c);
  });
  const faltam: Corrida[] = [];
  if (!grande) { const idx = fatores.map(() => 0); for (;;) { const c: Corrida = {}; fatores.forEach((f, k) => { c[f.nome] = f.niveis[idx[k]]; }); if (!vistas.has(assinatura(c, fatores))) faltam.push(c); let k = fatores.length - 1; while (k >= 0 && ++idx[k] === fatores[k].niveis.length) idx[k--] = 0; if (k < 0) break; } }
  else avisos.push(`A grade inteira tem ${total} combinações, mais do que consigo listar (${MAX_COMBINACOES}). Reduza os níveis ou divida em grades menores.`);
  return { fatores, total, feitas, faltam, fora, assumidos: [...assume].map(([fator, corridas]) => ({ fator, nivel: fatores.find((f) => f.nome === fator)!.niveis[0], corridas })), repetidas, avisos, grande };
}
export const corridaEmTexto = (c: Corrida, fs: Fator[]): string => fs.map((f) => `${f.nome}=${c[f.nome]}`).join(", ");
export function planoEmTexto(p: Plano): string {
  const l = [`Grade de ${p.total} ${p.total === 1 ? "combinação" : "combinações"} (${p.fatores.map((f) => `${f.nome}: ${f.niveis.length}`).join(", ")}). ${p.feitas.length} ${p.feitas.length === 1 ? "pronta" : "prontas"}, ${p.grande ? "o resto não foi listado" : `${p.faltam.length} ${p.faltam.length === 1 ? "falta" : "faltam"}`}.`];
  for (const a of p.assumidos) l.push(`${a.corridas} ${a.corridas === 1 ? "corrida antiga não diz" : "corridas antigas não dizem"} o valor de ${a.fator}; contei como ${a.fator}=${a.nivel}.`);
  if (p.faltam.length) l.push("", "Falta rodar:", ...p.faltam.map((c) => corridaEmTexto(c, p.fatores)));
  if (p.fora.length) l.push("", "Fora da grade:", ...p.fora.map((f) => `linha ${f.linha}: ${f.texto} (${f.motivo})`));
  return l.join("\n");
}
