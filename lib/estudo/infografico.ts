/** INFOGRÁFICO DO ESTUDO (PURO): uma folha em pé, em SVG, com o que o estudo cobre e como a pessoa foi. Tudo sai dos
 *  números do Resumo; nenhum texto é inventado. Serve para guardar, imprimir ou mandar a alguém. */
import type { ResumoDoEstudo } from "./resultado";

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
/** quebra um texto em linhas de até `max` letras, no máximo `linhas`; a última ganha reticências se sobrar */
export function quebrar(texto: string, max: number, linhas: number): string[] {
  const out: string[] = []; let atual = "";
  for (const p of texto.replace(/\s+/g, " ").trim().split(" ")) {
    if ((atual ? atual.length + 1 : 0) + p.length <= max) atual = atual ? `${atual} ${p}` : p;
    else { if (atual) out.push(atual); atual = p.length > max ? `${p.slice(0, max - 1)}…` : p; }
  }
  if (atual) out.push(atual);
  return out.length > linhas ? [...out.slice(0, linhas - 1), `${out[linhas - 1].slice(0, max - 1).trimEnd()}…`] : out;
}
export const tempoEmPalavras = (seg: number): string => { const m = Math.round(seg / 60); return m < 1 ? "menos de 1 min" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
export type Numero = { valor: string; rotulo: string };
/** os números de cima: só entram os que existem (sem resposta, não há "acerto") */
export function numerosDoEstudo(r: ResumoDoEstudo): Numero[] {
  const n: Numero[] = [{ valor: `${r.feitas} de ${r.licoes}`, rotulo: r.licoes === 1 ? "lição feita" : "lições feitas" }];
  if (r.respondidas > 0) n.push({ valor: `${Math.round((r.dePrimeira / r.respondidas) * 100)}%`, rotulo: "de acerto de primeira" }, { valor: String(r.respondidas), rotulo: r.respondidas === 1 ? "pergunta respondida" : "perguntas respondidas" });
  if (r.seg >= 30) n.push({ valor: tempoEmPalavras(r.seg), rotulo: "de estudo" });
  return n;
}
export const MAX_FASES = 8;
export function infograficoDoEstudo(titulo: string, r: ResumoDoEstudo, o: { autor?: string; data?: string } = {}): string {
  const W = 800, nums = numerosDoEstudo(r), fases = r.fases.slice(0, MAX_FASES), sobra = r.fases.length - fases.length;
  const tit = quebrar(titulo || "Estudo", 30, 3), yNum = 150 + tit.length * 52, larg = (W - 96) / Math.max(1, nums.length);
  let y = yNum + 150; const partes: string[] = [];
  fases.forEach((f, i) => {
    const feitas = f.licoes.filter((l) => l.feita).length, total = f.licoes.length || 1, nome = quebrar(f.titulo, 52, 2);
    partes.push(`<text x="48" y="${y}" font-size="22" font-weight="700" fill="#101820">${i + 1}. ${esc(nome[0])}</text>${nome[1] ? `<text x="48" y="${y + 28}" font-size="22" font-weight="700" fill="#101820">${esc(nome[1])}</text>` : ""}`);
    const yb = y + (nome[1] ? 44 : 16);
    partes.push(`<rect x="48" y="${yb}" width="${W - 96}" height="10" rx="5" fill="#dfe6ee"/><rect x="48" y="${yb}" width="${Math.round((W - 96) * feitas / total)}" height="10" rx="5" fill="#0a7d8c"/><text x="48" y="${yb + 34}" font-size="16" fill="#52606d">${feitas} de ${f.licoes.length} ${f.licoes.length === 1 ? "lição" : "lições"}</text>`);
    y = yb + 78;
  });
  if (sobra > 0) { partes.push(`<text x="48" y="${y}" font-size="16" fill="#52606d">e mais ${sobra} ${sobra === 1 ? "parte" : "partes"}</text>`); y += 40; }
  const H = y + 70;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Helvetica,Arial,sans-serif">
<rect width="${W}" height="${H}" fill="#f7f9fb"/><rect width="${W}" height="14" fill="#0a7d8c"/>
<text x="48" y="78" font-size="18" fill="#52606d">Estudo na Zaeon</text>
${tit.map((l, i) => `<text x="48" y="${138 + i * 52}" font-size="44" font-weight="700" fill="#101820">${esc(l)}</text>`).join("")}
${nums.map((n, i) => `<text x="${48 + i * larg}" y="${yNum + 30}" font-size="40" font-weight="700" fill="#0a7d8c">${esc(n.valor)}</text><text x="${48 + i * larg}" y="${yNum + 58}" font-size="16" fill="#52606d">${esc(n.rotulo)}</text>`).join("")}
<rect x="48" y="${yNum + 92}" width="${W - 96}" height="1" fill="#cfd8e3"/>
${partes.join("\n")}
<text x="48" y="${H - 30}" font-size="14" fill="#7b8794">${esc([o.autor, o.data].filter(Boolean).join(", "))}</text>
</svg>
`;
}
