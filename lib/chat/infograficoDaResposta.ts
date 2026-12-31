/** INFOGRÁFICO DE UMA RESPOSTA (PURO): uma folha em SVG montada por regra a partir do que a própria resposta traz: o título, os
 *  números com a frase em que aparecem e os tópicos. Nada é inventado nem resumido por modelo; resposta sem número nem tópico
 *  não rende infográfico. */
import { quebrar } from "@/lib/estudo/infografico";

export type InfoDaResposta = { titulo: string; numeros: { valor: string; frase: string }[]; pontos: string[] };
export const MAX_NUMEROS = 4, MAX_PONTOS = 5;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const semMarca = (t: string) => t.replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\$[^$\n]*\$/g, " ").replace(/[*_`>#]+/g, "").replace(/\s+/g, " ").trim();
const UNIDADE = "%|‰|°C|°F|mil(?:hões|hão)?|bilh(?:ões|ão)|trilh(?:ões|ão)|km²|km|cm|mm|kg|mg|g|ml|l|kWh|MW|GW|Hz|GB|MB|TB|anos?|meses|dias|horas?|h|min|vezes|x|pessoas|habitantes|reais|dólares|euros";
const RE_NUMERO = new RegExp(`(?:R\\$|US\\$|€)\\s?\\d[\\d.,]*(?:\\s(?:mil(?:hões|hão)?|bilh(?:ões|ão)))?|\\d[\\d.,]*\\s?(?:${UNIDADE})(?![\\wÀ-ú])`, "g");

export function infograficoDaResposta(md: string, tituloDaConversa = ""): InfoDaResposta | null {
  const semCodigo = md.replace(/```[\s\S]*?```/g, "\n"), linhasCruas = semCodigo.split("\n");
  const cabecalhos = linhasCruas.filter((l) => /^#{1,4}\s+\S/.test(l)).map(semMarca).filter(Boolean);
  const itens = linhasCruas.filter((l) => /^\s*(?:[-•*]|\d+[.)])\s+\S/.test(l)).map((l) => semMarca(l.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, ""))).filter((t) => t.length >= 8);
  const frases = linhasCruas.filter((l) => !/^\s*\|/.test(l)).map((l) => semMarca(l.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, ""))).flatMap((l) => l.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú0-9"“(])/)).filter(Boolean);
  const numeros: InfoDaResposta["numeros"] = [], vistos = new Set<string>();
  for (const f of frases) {
    for (const m of f.match(RE_NUMERO) ?? []) {
      const valor = m.replace(/\s+/g, " ").replace(/[.,]$/, "").trim(), k = valor.toLowerCase();
      if (vistos.has(k) || numeros.length >= MAX_NUMEROS) continue;
      vistos.add(k); numeros.push({ valor, frase: f.length > 120 ? `${f.slice(0, 119).replace(/\s+\S*$/, "")}…` : f });
      break; // uma frase, um número: a frase é a legenda dele
    }
  }
  const primeira = (t: string) => { const f = t.split(/(?<=[.!?])\s+/)[0] ?? t; return f.replace(/[:.]$/, "").trim(); };
  const pontos = [...new Set((itens.length >= 3 ? itens : cabecalhos.slice(1)).map(primeira).filter((t) => t.length >= 4))].slice(0, MAX_PONTOS);
  if (numeros.length < 2 && pontos.length < 3) return null;
  const titulo = cabecalhos[0] || tituloDaConversa.trim() || (frases[0] ? primeira(frases[0]) : "") || "Resumo";
  return { titulo: titulo.length > 110 ? `${titulo.slice(0, 109)}…` : titulo, numeros, pontos };
}

/** a folha: 800 de largura, altura conforme o conteúdo; todo texto passa por escape */
export function infograficoEmSvg(d: InfoDaResposta, o: { data?: string } = {}): string {
  const partes: string[] = []; let y = 96;
  for (const l of quebrar(d.titulo, 30, 3)) { partes.push(`<text x="48" y="${y}" font-size="42" font-weight="700" fill="#101820">${esc(l)}</text>`); y += 50; }
  y += 14;
  d.numeros.forEach((n, i) => {
    const col = i % 2, x = 48 + col * 364; if (col === 0 && i > 0) y += 168;
    partes.push(`<rect x="${x}" y="${y}" width="340" height="150" rx="14" fill="#eef4f7"/>`, `<text x="${x + 20}" y="${y + 58}" font-size="${n.valor.length > 12 ? 30 : 42}" font-weight="700" fill="#0b5c74">${esc(n.valor)}</text>`);
    quebrar(n.frase, 38, 3).forEach((l, k) => partes.push(`<text x="${x + 20}" y="${y + 88 + k * 20}" font-size="15" fill="#33424d">${esc(l)}</text>`));
  });
  if (d.numeros.length) y += 150 + 56;
  for (const p of d.pontos) {
    const ls = quebrar(p, 58, 2);
    partes.push(`<circle cx="58" cy="${y - 7}" r="6" fill="#0b5c74"/>`);
    ls.forEach((l, k) => partes.push(`<text x="78" y="${y + k * 28}" font-size="21" fill="#101820">${esc(l)}</text>`));
    y += ls.length * 28 + 16;
  }
  y += 20;
  partes.push(`<line x1="48" y1="${y}" x2="752" y2="${y}" stroke="#c9d3da"/>`, `<text x="48" y="${y + 30}" font-size="14" fill="#5a6772">Montado na Zaeon com trechos de uma resposta da Aura${o.data ? `, em ${esc(o.data)}` : ""}. Confira os números na resposta original.</text>`);
  const h = y + 56;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 ${h}" width="800" height="${h}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" role="img" aria-label="${esc(`Infográfico: ${d.titulo}`)}"><rect width="800" height="${h}" fill="#ffffff"/>${partes.join("")}</svg>`;
}
