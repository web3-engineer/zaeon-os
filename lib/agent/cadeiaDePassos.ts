/**
 * CADEIA DE PASSOS SEM MODELO (PURO): passos simples ligados por "|" transformam um texto linha a linha, cada um
 * recebendo a saída do anterior, sem nenhuma chamada a modelo:
 *   filtrar erro | coluna 2 | contar | primeiros 5
 * Passos: filtrar T, excluir T, coluna N [SEP], trocar A B, minusculas, maiusculas, aparar, ordenar, inverter,
 * unicos, contar, primeiros N, ultimos N, numerar. Texto literal, sem expressão regular; o resultado guarda quantas
 * linhas saíram de cada passo. Não chama as ferramentas do agente nem roda passos em paralelo.
 */
export const MAX_ENTRADA = 2_000_000, MAX_PASSOS = 20;
export type Etapa = { passo: string; linhas: number };
export type ResultadoDaCadeia = { ok: true; linhas: string[]; etapas: Etapa[] } | { ok: false; erro: string; etapas: Etapa[] };
export const PASSOS = ["filtrar", "excluir", "coluna", "trocar", "minusculas", "maiusculas", "aparar", "ordenar", "inverter", "unicos", "contar", "primeiros", "ultimos", "numerar"] as const;

const palavras = (s: string) => [...s.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
const inteiro = (s: string | undefined) => (s && /^\d{1,7}$/.test(s) ? Number(s) : null);
function aplicar(ls: string[], nome: string, a: string[]): string[] | string {
  switch (nome) {
    case "filtrar": case "excluir": { if (!a[0]) return `${nome}: diga o texto.`; const t = a[0].toLowerCase(), quer = nome === "filtrar"; return ls.filter((l) => l.toLowerCase().includes(t) === quer); }
    case "coluna": { const n = inteiro(a[0]); if (!n) return "coluna: diga o número da coluna, a partir de 1."; const sep = a[1]; return ls.map((l) => (sep ? l.split(sep) : l.trim().split(/\s+/))[n - 1]?.trim() ?? "").filter(Boolean); }
    case "trocar": { if (!a[0]) return "trocar: diga o texto a trocar e o novo."; return ls.map((l) => l.split(a[0]).join(a[1] ?? "")); }
    case "minusculas": return ls.map((l) => l.toLowerCase());
    case "maiusculas": return ls.map((l) => l.toUpperCase());
    case "aparar": return ls.map((l) => l.trim()).filter(Boolean);
    case "ordenar": return [...ls].sort((x, y) => x.localeCompare(y, "pt-BR", { numeric: true }));
    case "inverter": return [...ls].reverse();
    case "unicos": return [...new Set(ls)];
    case "contar": { const m = new Map<string, number>(); for (const l of ls) m.set(l, (m.get(l) ?? 0) + 1); return [...m].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "pt-BR")).map(([l, n]) => `${n}\t${l}`); }
    case "primeiros": case "ultimos": { const n = inteiro(a[0]); if (n === null) return `${nome}: diga quantas linhas.`; return nome === "primeiros" ? ls.slice(0, n) : n ? ls.slice(-n) : []; }
    case "numerar": return ls.map((l, i) => `${i + 1}\t${l}`);
    default: return `Não conheço o passo ${nome.slice(0, 40)}. Passos: ${PASSOS.join(", ")}.`;
  }
}
export function rodarCadeia(texto: string, cadeia: string): ResultadoDaCadeia {
  const passos = String(cadeia ?? "").slice(0, 2000).split("|").map((p) => p.trim()), etapas: Etapa[] = [];
  if (!passos.some(Boolean)) return { ok: false, erro: "Escreva ao menos um passo.", etapas }; if (passos.some((p) => !p)) return { ok: false, erro: "Há um passo vazio entre duas barras.", etapas };
  if (passos.length > MAX_PASSOS) return { ok: false, erro: `São passos demais; o limite é ${MAX_PASSOS}.`, etapas };
  let ls = String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/); if (ls.length && ls[ls.length - 1] === "") ls.pop();
  for (const p of passos) { const [nome, ...a] = palavras(p), r = aplicar(ls, nome.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), a); if (typeof r === "string") return { ok: false, erro: r, etapas }; ls = r; etapas.push({ passo: p, linhas: ls.length }); }
  return { ok: true, linhas: ls, etapas };
}
