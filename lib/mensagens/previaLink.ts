/**
 * lib/mensagens/previaLink.ts — a prévia de link das Mensagens (#988, ideia 8). PURO (servidor e tela).
 * O primeiro endereço da mensagem vira um cartão com o título, a descrição curta e a imagem do site (as etiquetas
 * og:* / twitter:* que os sites põem para isso, como o WhatsApp lê). Quem busca a página é o servidor
 * (lib/mensagens/previaLink.server.ts), com as proteções de sempre contra endereço interno.
 */
import { urlsDoTexto } from "@/lib/agent/urls";

export type PreviaDeLink = { url: string; site: string; titulo: string; descricao: string | null; imagem: string | null };

/** o endereço que ganha prévia: o primeiro público da mensagem (ou nenhum) */
export const linkDaMensagem = (texto: string): string | null => urlsDoTexto(texto, 1)[0] ?? null;

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };
function desfazerEntidades(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { const n = parseInt(h, 16); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; })
    .replace(/&#(\d+);/g, (_, d) => { const n = Number(d); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; })
    .replace(/&([a-z#0-9]+);/gi, (m, k) => ENTIDADES[k.toLowerCase()] ?? m);
}
const limpar = (s: string | null | undefined, max: number): string | null => {
  const t = desfazerEntidades(String(s ?? "")).replace(/\s+/g, " ").trim();
  return t ? (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t) : null;
};

/** o valor de uma <meta property|name="…" content="…"> (em qualquer ordem dos atributos) */
function meta(html: string, nomes: string[]): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const chave = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    if (!chave || !nomes.includes(chave)) continue;
    const conteudo = /\bcontent\s*=\s*"([^"]*)"/i.exec(tag)?.[1] ?? /\bcontent\s*=\s*'([^']*)'/i.exec(tag)?.[1];
    if (conteudo?.trim()) return conteudo;
  }
  return null;
}

/** o endereço absoluto (relativo à página); só http(s) */
function absoluto(u: string | null, base: string): string | null {
  if (!u) return null;
  try {
    const x = new URL(desfazerEntidades(u.trim()), base);
    return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : null;
  } catch { return null; }
}

/** lê a prévia do HTML da página (só o <head> importa). Sem título, não tem prévia (null). */
export function lerPrevia(html: string, url: string): PreviaDeLink | null {
  const cabeca = html.slice(0, 200_000);
  const titulo = limpar(meta(cabeca, ["og:title", "twitter:title"]) ?? /<title[^>]*>([\s\S]*?)<\/title>/i.exec(cabeca)?.[1], 120);
  if (!titulo) return null;
  let site: string;
  try { site = new URL(url).hostname.replace(/^www\./, ""); } catch { return null; }
  return {
    url,
    site: limpar(meta(cabeca, ["og:site_name"]), 60) ?? site,
    titulo,
    descricao: limpar(meta(cabeca, ["og:description", "twitter:description", "description"]), 200),
    imagem: absoluto(meta(cabeca, ["og:image", "og:image:url", "twitter:image", "twitter:image:src"]), url),
  };
}
