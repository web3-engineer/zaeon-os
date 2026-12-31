/**
 * COMPARAR DUAS VERSÕES DE UM TEXTO (PURO): os parágrafos das duas versões são alinhados (maior sequência em comum);
 * o que ficou entre dois parágrafos iguais é pareado sem trocar a ordem: cada parágrafo antigo procura, dali em diante,
 * o primeiro novo parecido (palavras em comum somando metade do tamanho médio dos dois, e ao menos duas); o par vira
 * "mudou", com a diferença palavra a palavra; o resto vira "saiu" ou "novo". Parágrafo que só trocou de lugar aparece
 * como saiu de um ponto e novo em outro: a comparação não reconhece mudança de posição.
 */
export const MAX_ENTRADA = 600_000, MAX_PARAGRAFOS = 3000, MAX_CELULAS = 4_000_000;
export type Parte = { t: string; tipo: "=" | "+" | "-" };
export type Bloco = { tipo: "igual"; texto: string } | { tipo: "novo"; texto: string } | { tipo: "saiu"; texto: string } | { tipo: "mudou"; antes: string; depois: string; partes: Parte[] };
export type Comparacao = { blocos: Bloco[]; iguais: number; novos: number; sairam: number; mudaram: number; palavrasAntes: number; palavrasDepois: number; cortado: boolean };

const paragrafos = (t: string) => String(t ?? "").slice(0, MAX_ENTRADA).replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
const palavras = (t: string) => t.split(" ").filter(Boolean);
/** Pares (i, j) da maior sequência em comum; null quando a tabela ficaria grande demais. */
function emComum<T>(a: T[], b: T[]): [number, number][] | null {
  const n = a.length, m = b.length; if ((n + 1) * (m + 1) > MAX_CELULAS) return null;
  const w = m + 1, d = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i * w + j] = a[i] === b[j] ? d[(i + 1) * w + j + 1] + 1 : Math.max(d[(i + 1) * w + j], d[i * w + j + 1]);
  const pares: [number, number][] = []; let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { pares.push([i, j]); i++; j++; } else if (d[(i + 1) * w + j] >= d[i * w + j + 1]) i++; else j++; }
  return pares;
}
export function diferencaDePalavras(antes: string, depois: string): Parte[] {
  const a = palavras(antes), b = palavras(depois), pares = emComum(a, b); if (!pares) return [{ t: antes, tipo: "-" }, { t: depois, tipo: "+" }];
  const partes: Parte[] = [], poe = (t: string[], tipo: Parte["tipo"]) => { if (!t.length) return; const u = partes[partes.length - 1]; if (u && u.tipo === tipo) u.t += " " + t.join(" "); else partes.push({ t: t.join(" "), tipo }); };
  let i = 0, j = 0; for (const [pi, pj] of [...pares, [a.length, b.length] as [number, number]]) { poe(a.slice(i, pi), "-"); poe(b.slice(j, pj), "+"); if (pi < a.length) poe([a[pi]], "="); i = pi + 1; j = pj + 1; }
  return partes;
}
function parecidos(x: string, y: string): boolean { const a = new Set(palavras(x.toLowerCase())), b = new Set(palavras(y.toLowerCase())); let c = 0; for (const p of a) if (b.has(p)) c++; return c >= 2 && c * 4 >= a.size + b.size; }
export function compararVersoes(antes: string, depois: string): Comparacao {
  const A = paragrafos(antes), B = paragrafos(depois), cortado = A.length > MAX_PARAGRAFOS || B.length > MAX_PARAGRAFOS, a = A.slice(0, MAX_PARAGRAFOS), b = B.slice(0, MAX_PARAGRAFOS);
  const pares = emComum(a, b) ?? [], blocos: Bloco[] = [];
  const meio = (xs: string[], ys: string[]) => { let k = 0; for (const x of xs) { let q = k; while (q < ys.length && !parecidos(x, ys[q])) q++; if (q < ys.length) { for (; k < q; k++) blocos.push({ tipo: "novo", texto: ys[k] }); blocos.push({ tipo: "mudou", antes: x, depois: ys[q], partes: diferencaDePalavras(x, ys[q]) }); k = q + 1; } else blocos.push({ tipo: "saiu", texto: x }); } for (; k < ys.length; k++) blocos.push({ tipo: "novo", texto: ys[k] }); };
  let i = 0, j = 0; for (const [pi, pj] of [...pares, [a.length, b.length] as [number, number]]) { meio(a.slice(i, pi), b.slice(j, pj)); if (pi < a.length) blocos.push({ tipo: "igual", texto: a[pi] }); i = pi + 1; j = pj + 1; }
  const conta = (t: Bloco["tipo"]) => blocos.filter((x) => x.tipo === t).length, np = (xs: string[]) => xs.reduce((n, p) => n + palavras(p).length, 0);
  return { blocos, iguais: conta("igual"), novos: conta("novo"), sairam: conta("saiu"), mudaram: conta("mudou"), palavrasAntes: np(a), palavrasDepois: np(b), cortado };
}
const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
/** Só o que mudou, em Markdown: riscado o que saiu, em negrito o que entrou. */
export function comparacaoEmMarkdown(c: Comparacao, rotuloAntes = "", rotuloDepois = ""): string {
  const r = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 80), ra = r(rotuloAntes) || "versão anterior", rd = r(rotuloDepois) || "versão nova", dif = c.palavrasDepois - c.palavrasAntes;
  const l = [`# Mudanças de “${ra}” para “${rd}”`, "", `${n(c.mudaram, "parágrafo reescrito", "parágrafos reescritos")}, ${n(c.novos, "novo", "novos")}, ${n(c.sairam, "retirado", "retirados")}, ${n(c.iguais, "igual", "iguais")}. Palavras: ${c.palavrasAntes} antes, ${c.palavrasDepois} depois (${dif > 0 ? "+" : ""}${dif}).`];
  for (const b of c.blocos) { if (b.tipo === "igual") continue; l.push("", b.tipo === "novo" ? `Novo: **${b.texto}**` : b.tipo === "saiu" ? `Retirado: ~~${b.texto}~~` : `Reescrito: ${b.partes.map((p) => (p.tipo === "=" ? p.t : p.tipo === "+" ? `**${p.t}**` : `~~${p.t}~~`)).join(" ")}`); }
  return l.join("\n") + "\n";
}
