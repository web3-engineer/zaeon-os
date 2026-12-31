/**
 * HTML → MARKDOWN simples (PURO, sem DOM): títulos, parágrafos, listas, links e tabelas viram texto que a IA lê.
 * Script, estilo e o que não é conteúdo saem. Não executa nada do arquivo.
 */
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", copy: "©" };
export const semEntidades = (t: string): string => t.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; }
  return ENT[e.toLowerCase()] ?? m;
});
export function tituloDoHtml(html: string): string {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) ?? /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  return m ? semEntidades(m[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim() : "";
}
export function htmlParaMarkdown(html: string): string {
  let t = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg|template|head|nav|footer|form|iframe)\b[\s\S]*?<\/\1>/gi, "");
  t = t.replace(/\s*\n\s*/g, " ");
  t = t.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n: string, c: string) => `\n\n${"#".repeat(Number(n))} ${c.replace(/<[^>]+>/g, "").trim()}\n\n`);
  t = t.replace(/<a\b[^>]*href=["']?(https?:[^"'\s>]+)["']?[^>]*>([\s\S]*?)<\/a>/gi, (_, u: string, c: string) => { const x = c.replace(/<[^>]+>/g, "").trim(); return x ? `[${x}](${u})` : ""; });
  t = t.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**").replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*");
  t = t.replace(/<li\b[^>]*>/gi, "\n- ").replace(/<\/(td|th)>/gi, " | ").replace(/<tr\b[^>]*>/gi, "\n| ");
  t = t.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|section|article|ul|ol|table|blockquote|pre|tr|header|main)>/gi, "\n\n");
  t = semEntidades(t.replace(/<[^>]+>/g, ""));
  return t.split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
