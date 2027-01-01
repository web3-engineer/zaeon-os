/**
 * CONFERIR OS NÚMEROS DE UM TEXTO CONTRA A FONTE (PURO): tira os números do texto escrito (resumo, resposta, relatório)
 * e procura cada um no texto da fonte. Três saídas por número: consta (o mesmo valor está na fonte), arredondado (a
 * fonte tem um valor que, arredondado para as casas do texto, dá o número) e não consta. Vírgula e ponto são lidos
 * nos dois costumes (12,5 e 12.5; 1.234 e 1,234), e porcentagem só casa com porcentagem.
 * O número constar na fonte não quer dizer que a frase diz a mesma coisa que a fonte: confere o valor, não o sentido.
 * Número por extenso ("doze") e inteiros de um algarismo sem % ficam de fora; citação numerada ([3]) também.
 */
export const MAX_ENTRADA = 400_000, MAX_NUMEROS = 400;
export type Numero = { escrito: string; valores: number[]; casas: number; pct: boolean; frase: string };
export type Achado = Numero & { estado: "consta" | "arredondado" | "nao_consta"; naFonte: string | null };
export type Conferencia = { achados: Achado[]; constam: number; arredondados: number; naoConstam: number; numerosNaFonte: number };

const RE = /(?<![\w[])(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(\s?%)?(?![\w\]])/g;
/** Valores possíveis de um número escrito e quantas casas decimais ele mostra. */
function ler(s: string): { valores: number[]; casas: number } {
  const seps = [...s].filter((c) => c === "," || c === "."); if (!seps.length) return { valores: [Number(s)], casas: 0 };
  const ult = Math.max(s.lastIndexOf(","), s.lastIndexOf(".")), depois = s.length - ult - 1, milhar = Number(s.replace(/[.,]/g, ""));
  if (new Set(seps).size === 2) return { valores: [Number(s.slice(0, ult).replace(/[.,]/g, "") + "." + s.slice(ult + 1))], casas: depois };
  if (seps.length > 1) return { valores: [milhar], casas: 0 };
  const decimal = Number(s.replace(",", ".")); return depois === 3 && !s.startsWith("0") ? { valores: [milhar, decimal], casas: 0 } : { valores: [decimal], casas: depois };
}
export function numerosDe(texto: string): Numero[] {
  const t = String(texto ?? "").slice(0, MAX_ENTRADA).replace(/\s+/g, " "), frases = t.split(/(?<=[.!?;])\s+(?=[A-ZÀ-Ú(“"])/), out: Numero[] = [];
  for (const f of frases) for (const m of f.matchAll(RE)) {
    const { valores, casas } = ler(m[1]), pct = !!m[2]; if (!pct && casas === 0 && valores.every((v) => v < 10)) continue;
    out.push({ escrito: m[1] + (pct ? "%" : ""), valores, casas, pct, frase: f.length > 220 ? f.slice(0, 220) + "…" : f }); if (out.length >= MAX_NUMEROS) return out;
  }
  return out;
}
const perto = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
export function conferirNumeros(texto: string, fonte: string): Conferencia {
  const nf = numerosDe(fonte), achados: Achado[] = [];
  for (const n of numerosDe(texto)) {
    const cand = nf.filter((f) => f.pct === n.pct), igual = cand.find((f) => f.valores.some((v) => n.valores.some((w) => perto(v, w))));
    if (igual) { achados.push({ ...n, estado: "consta", naFonte: igual.escrito }); continue; }
    const p = 10 ** n.casas, arr = cand.find((f) => f.casas > n.casas && f.valores.some((v) => n.valores.some((w) => perto(Math.round(v * p) / p, w))));
    achados.push(arr ? { ...n, estado: "arredondado", naFonte: arr.escrito } : { ...n, estado: "nao_consta", naFonte: null });
  }
  const c = (e: Achado["estado"]) => achados.filter((a) => a.estado === e).length;
  return { achados, constam: c("consta"), arredondados: c("arredondado"), naoConstam: c("nao_consta"), numerosNaFonte: nf.length };
}
export function resumoDaConferencia(c: Conferencia): string {
  const t = c.achados.length, n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
  return `${n(t, "número no texto", "números no texto")}: ${n(c.constam, "consta na fonte", "constam na fonte")}, ${n(c.arredondados, "arredondado", "arredondados")}, ${n(c.naoConstam, "não consta", "não constam")}.`;
}
export function conferenciaEmTexto(c: Conferencia): string {
  const l = [resumoDaConferencia(c)], nao = c.achados.filter((a) => a.estado === "nao_consta"), arr = c.achados.filter((a) => a.estado === "arredondado");
  if (nao.length) l.push("", "Não constam na fonte:", ...nao.map((a) => `- ${a.escrito}: “${a.frase}”`));
  if (arr.length) l.push("", "Arredondados:", ...arr.map((a) => `- ${a.escrito} (na fonte: ${a.naFonte}): “${a.frase}”`));
  return l.join("\n") + "\n";
}
