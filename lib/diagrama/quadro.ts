/**
 * QUADRO DE DIAGRAMA (PURO): blocos e ligações que a pessoa move e edita. Entra por um fluxograma Mermaid simples
 * (blocos, setas, rótulos de seta, cadeias) ou do zero; sai de volta em Mermaid e em SVG. O Mermaid não guarda
 * posição: ao exportar para Mermaid a arrumação feita à mão fica só no SVG. Grupos, estilos e formas especiais do
 * Mermaid não são lidos, e a leitura avisa cada linha que ficou de fora.
 */
export type No = { id: string; texto: string; x: number; y: number };
export type Liga = { de: string; para: string; rotulo: string };
export type Quadro = { nos: No[]; ligas: Liga[] };
export const L_NO = 170, A_NO = 56, PASSO = 10, MAX_NOS = 80, MAX_LIGAS = 200, MAX_TEXTO = 80, CAMPO = 4000;
export const VAZIO: Quadro = { nos: [], ligas: [] };
const txt = (v: unknown) => (typeof v === "string" ? v.replace(/<br\s*\/?>/gi, " ").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_TEXTO) : "");
const grade = (v: number) => Math.min(CAMPO, Math.max(0, Math.round((Number.isFinite(v) ? v : 0) / PASSO) * PASSO));

const NO = /^\s*([A-Za-z_][\w-]*)\s*(\[\[.*?\]\]|\(\(.*?\)\)|\[.*?\]|\(.*?\)|\{.*?\})?\s*/;
const SETA = /^(?:--\s+([^|>-][^|>]*?)\s+-->|(-\.->|==>|-->|---|--o|--x)\s*(?:\|([^|]*)\|)?)\s*/;
const IGNORADAS = /^(subgraph\b|end$|classDef\b|class\b|style\b|linkStyle\b|direction\b|click\b)/;
const miolo = (forma: string | undefined, id: string) => { if (!forma) return id; const t = forma.replace(/^(\[\[|\(\(|\[|\(|\{)/, "").replace(/(\]\]|\)\)|\]|\)|\})$/, "").trim().replace(/^"(.*)"$/, "$1"); return txt(t.replace(/#quot;/g, '"')) || id; };
/** camadas de cima para baixo: cada bloco fica uma linha abaixo do mais fundo dos que apontam para ele */
export function arrumar(q: Quadro): Quadro {
  const nivel = new Map(q.nos.map((n) => [n.id, 0]));
  for (let volta = 0; volta < q.nos.length; volta++) { let mudou = false; for (const l of q.ligas) { const a = nivel.get(l.de), b = nivel.get(l.para); if (a === undefined || b === undefined || l.de === l.para) continue; if (b < a + 1 && a + 1 < q.nos.length) { nivel.set(l.para, a + 1); mudou = true; } } if (!mudou) break; }
  const conta = new Map<number, number>();
  return { ...q, nos: q.nos.map((n) => { const k = nivel.get(n.id) ?? 0, i = conta.get(k) ?? 0; conta.set(k, i + 1); return { ...n, x: grade(40 + i * (L_NO + 50)), y: grade(40 + k * (A_NO + 64)) }; }) };
}
export function lerMermaid(texto: string): { quadro: Quadro; avisos: string[] } {
  const nos = new Map<string, No>(), ligas: Liga[] = [], avisos: string[] = [];
  const por = (id: string, forma?: string) => { const ja = nos.get(id); if (ja) { if (forma) ja.texto = miolo(forma, id); return true; } if (nos.size >= MAX_NOS) return false; nos.set(id, { id, texto: miolo(forma, id), x: 0, y: 0 }); return true; };
  const linhas = String(texto ?? "").slice(0, 60_000).split(/\r?\n/);
  linhas.forEach((bruta, i) => {
    let l = bruta.replace(/%%.*$/, "").trim().replace(/;$/, ""); if (!l || /^(flowchart|graph)\b/i.test(l)) return;
    if (IGNORADAS.test(l)) { avisos.push(`Linha ${i + 1} ficou de fora (grupo ou estilo): ${l.slice(0, 60)}`); return; }
    let m = l.match(NO); if (!m) { avisos.push(`Linha ${i + 1} não foi entendida: ${l.slice(0, 60)}`); return; }
    if (!por(m[1], m[2])) { avisos.push(`Passou de ${MAX_NOS} blocos: o resto ficou de fora.`); return; }
    let anterior = m[1]; l = l.slice(m[0].length);
    while (l) {
      const s = l.match(SETA); if (!s) { avisos.push(`Linha ${i + 1}: parei em “${l.slice(0, 40)}”.`); return; }
      l = l.slice(s[0].length); m = l.match(NO); if (!m) { avisos.push(`Linha ${i + 1}: seta sem destino.`); return; }
      if (!por(m[1], m[2])) { avisos.push(`Passou de ${MAX_NOS} blocos: o resto ficou de fora.`); return; }
      if (ligas.length < MAX_LIGAS && !ligas.some((x) => x.de === anterior && x.para === m![1])) ligas.push({ de: anterior, para: m[1], rotulo: txt(s[1] ?? s[3] ?? "") });
      anterior = m[1]; l = l.slice(m[0].length);
    }
  });
  return { quadro: arrumar({ nos: [...nos.values()], ligas }), avisos: [...new Set(avisos)].slice(0, 20) };
}
const novoId = (q: Quadro) => { let i = q.nos.length + 1; while (q.nos.some((n) => n.id === `b${i}`)) i++; return `b${i}`; };
export function porNo(q: Quadro, texto = "Novo bloco"): Quadro {
  if (q.nos.length >= MAX_NOS) return q;
  const baixo = q.nos.length ? Math.max(...q.nos.map((n) => n.y)) + A_NO + 44 : 40;
  return { ...q, nos: [...q.nos, { id: novoId(q), texto: txt(texto) || "Novo bloco", x: 40, y: grade(baixo) }] };
}
export const moverNo = (q: Quadro, id: string, x: number, y: number): Quadro => ({ ...q, nos: q.nos.map((n) => (n.id === id ? { ...n, x: grade(x), y: grade(y) } : n)) });
/** move a partir de onde o bloco está agora (para teclas em sequência não perderem passo) */
export const deslocarNo = (q: Quadro, id: string, dx: number, dy: number): Quadro => ({ ...q, nos: q.nos.map((n) => (n.id === id ? { ...n, x: grade(n.x + dx), y: grade(n.y + dy) } : n)) });
export const renomearNo = (q: Quadro, id: string, texto: string): Quadro => ({ ...q, nos: q.nos.map((n) => (n.id === id ? { ...n, texto: txt(texto) } : n)) });
export const tirarNo = (q: Quadro, id: string): Quadro => ({ nos: q.nos.filter((n) => n.id !== id), ligas: q.ligas.filter((l) => l.de !== id && l.para !== id) });
export function ligar(q: Quadro, de: string, para: string, rotulo = ""): Quadro {
  if (de === para || q.ligas.length >= MAX_LIGAS || !q.nos.some((n) => n.id === de) || !q.nos.some((n) => n.id === para) || q.ligas.some((l) => l.de === de && l.para === para)) return q;
  return { ...q, ligas: [...q.ligas, { de, para, rotulo: txt(rotulo) }] };
}
export const tirarLiga = (q: Quadro, de: string, para: string): Quadro => ({ ...q, ligas: q.ligas.filter((l) => !(l.de === de && l.para === para)) });
/** onde a seta sai e chega: na borda de cada bloco, na reta entre os centros */
export function pontas(a: No, b: No): { x1: number; y1: number; x2: number; y2: number } {
  const ca = { x: a.x + L_NO / 2, y: a.y + A_NO / 2 }, cb = { x: b.x + L_NO / 2, y: b.y + A_NO / 2 }, dx = cb.x - ca.x, dy = cb.y - ca.y;
  if (!dx && !dy) return { x1: ca.x, y1: ca.y, x2: cb.x, y2: cb.y };
  const t = 1 / Math.max(Math.abs(dx) / (L_NO / 2), Math.abs(dy) / (A_NO / 2)), r = (v: number) => Math.round(v * 10) / 10;
  return { x1: r(ca.x + dx * t), y1: r(ca.y + dy * t), x2: r(cb.x - dx * t), y2: r(cb.y - dy * t) };
}
export function moldura(q: Quadro): { l: number; a: number } { return { l: Math.max(720, ...q.nos.map((n) => n.x + L_NO + 40)), a: Math.max(360, ...q.nos.map((n) => n.y + A_NO + 40)) }; }
const escM = (s: string) => s.replace(/"/g, "#quot;").replace(/\|/g, "/");
export function paraMermaid(q: Quadro): string {
  const id = new Map(q.nos.map((n, i) => [n.id, `n${i + 1}`]));
  return ["flowchart TD", ...q.nos.map((n) => `  ${id.get(n.id)}["${escM(n.texto || n.id)}"]`), ...q.ligas.filter((l) => id.has(l.de) && id.has(l.para)).map((l) => `  ${id.get(l.de)} -->${l.rotulo ? `|${escM(l.rotulo)}|` : ""} ${id.get(l.para)}`)].join("\n") + "\n";
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const curto = (s: string, max = 22) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
export function paraSvg(q: Quadro): string {
  const { l, a } = moldura(q), por = new Map(q.nos.map((n) => [n.id, n]));
  const setas = q.ligas.map((g) => { const de = por.get(g.de), para = por.get(g.para); if (!de || !para) return ""; const p = pontas(de, para), mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2; return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="#334155" stroke-width="1.6" marker-end="url(#ponta)"/>${g.rotulo ? `<text x="${mx}" y="${my - 5}" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#334155" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(g.rotulo)}</text>` : ""}`; }).join("");
  const blocos = q.nos.map((n) => `<g><title>${esc(n.texto)}</title><rect x="${n.x}" y="${n.y}" width="${L_NO}" height="${A_NO}" rx="8" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/><text x="${n.x + L_NO / 2}" y="${n.y + A_NO / 2}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="14" fill="#0f172a">${esc(curto(n.texto || n.id))}</text></g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l} ${a}" width="${l}" height="${a}" role="img"><title>Diagrama</title><defs><marker id="ponta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#334155"/></marker></defs><rect width="${l}" height="${a}" fill="#fff"/>${setas}${blocos}</svg>`;
}
export function resumoDoQuadro(q: Quadro): string {
  if (!q.nos.length) return "Quadro vazio. Ponha um bloco ou traga um fluxograma.";
  const soltos = q.nos.filter((n) => !q.ligas.some((l) => l.de === n.id || l.para === n.id)).length;
  return `${q.nos.length} ${q.nos.length === 1 ? "bloco" : "blocos"} e ${q.ligas.length} ${q.ligas.length === 1 ? "ligação" : "ligações"}${soltos && q.nos.length > 1 ? `; ${soltos} ${soltos === 1 ? "bloco solto" : "blocos soltos"}` : ""}.`;
}
