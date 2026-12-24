/**
 * lib/chat/codigoPassos — o bloco ```codigo-passos: um trecho de código (ou de assembly, pseudocódigo do Ghidra, terminal)
 * explicado parte por parte, com as linhas de cada passo acesas. Vale para programação e para engenharia reversa. PURO.
 *
 *   {"titulo":"Busca binária","lang":"python","codigo":"def busca(…):\n  …","passos":[{"linhas":[1,2],"explica":"Recebe a lista já ordenada."}]}
 *
 * Só passa se cada passo aponta para linhas que existem e têm código.
 */
export type PassoDeCodigo = { de: number; ate: number; explica: string };
export type CodigoPassos = { titulo: string; lang: string; linhas: string[]; passos: PassoDeCodigo[] };

export const MAX_LINHAS = 40;
const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseCodigoPassos(json: string): { ok: true; spec: CodigoPassos } | { ok: false; erro: string } {
  const nao = (erro: string) => ({ ok: false as const, erro });
  let o: any;
  try { o = JSON.parse(json); } catch { return nao("JSON do código inválido"); }
  if (typeof o?.codigo !== "string" || !o.codigo.trim()) return nao("falta o código");
  const linhas: string[] = o.codigo.replace(/\r\n?/g, "\n").replace(/\t/g, "  ").replace(/^\n+|\s+$/g, "").split("\n");
  if (linhas.length > MAX_LINHAS) return nao(`o código passou de ${MAX_LINHAS} linhas`);
  const passos: PassoDeCodigo[] = [];
  for (const p of (Array.isArray(o.passos) ? o.passos : []).slice(0, 8)) {
    const ls: unknown[] = Array.isArray(p?.linhas) ? p.linhas : [p?.linhas];
    if (!ls.length || ls.some((l) => !Number.isInteger(l))) return nao("cada passo precisa das linhas que ele explica");
    const de = Math.min(...(ls as number[])), ate = Math.max(...(ls as number[])), explica = txt(p.explica, 400);
    if (de < 1 || ate > linhas.length) return nao(`o passo aponta para a linha ${de < 1 ? de : ate}, e o código tem ${linhas.length}`);
    if (!linhas.slice(de - 1, ate).some((l) => l.trim())) return nao(`a linha ${de} está vazia`);
    if (!explica) return nao("falta a explicação de um passo");
    passos.push({ de, ate, explica });
  }
  if (passos.length < 2) return nao("o código precisa de pelo menos dois passos");
  return { ok: true, spec: { titulo: txt(o.titulo, 80), lang: txt(o.lang, 16).toLowerCase(), linhas, passos } };
}
