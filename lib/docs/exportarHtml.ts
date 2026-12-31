/** A CONVERSA COMO UMA PÁGINA SÓ (PURO): um arquivo .html que abre em qualquer navegador, para mandar a alguém.
 *  Sem script, sem nada de fora: todo o texto é escapado e os endereços das fontes só entram se forem http(s). */
import type { MsgExport } from "./exportarMd";

export const escaparHtml = (t: string): string => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const enderecoSeguro = (u?: string | null): string | null => { try { const x = new URL(String(u)); return x.protocol === "http:" || x.protocol === "https:" ? x.href : null; } catch { return null; } };
const dia = (ms: number): string => new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export function conversaEmHtml(titulo: string, msgs: readonly MsgExport[], o: { agente?: string; feitoEm?: number } = {}): string {
  const t = escaparHtml(titulo.trim() || "Conversa");
  const corpo = msgs.filter((m) => m.text.trim()).map((m) => {
    const fontes = m.fontes?.length ? `<ol class="fontes">${m.fontes.map((f) => { const u = enderecoSeguro(f.url); return `<li>${u ? `<a href="${escaparHtml(u)}" rel="noopener noreferrer nofollow">${escaparHtml(f.titulo)}</a>` : escaparHtml(f.titulo)}</li>`; }).join("")}</ol>` : "";
    return `<article class="${m.role === "user" ? "voce" : "ia"}"><h2>${m.role === "user" ? "Você" : escaparHtml(o.agente ?? "Aura")}${m.at ? ` <time>${escaparHtml(dia(m.at))}</time>` : ""}</h2><div class="texto">${escaparHtml(m.text.trim())}</div>${fontes}</article>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${t}</title>
<style>
:root{color-scheme:light dark}
body{margin:0 auto;max-width:44rem;padding:2rem 1.25rem 4rem;font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;background:#f6f7f9;color:#14171c}
h1{font-size:1.6rem;line-height:1.25;margin:0 0 .25rem}
.nota{color:#5b6472;font-size:.875rem;margin:0 0 2rem}
article{margin:0 0 1.25rem;padding:1rem 1.125rem;border-radius:.75rem;background:#fff;border:1px solid #dfe3ea}
article.voce{background:#eaf3ff;border-color:#c9defa}
h2{font-size:.875rem;margin:0 0 .375rem;color:#3c4654}
time{font-weight:400;color:#6b7482}
.texto{white-space:pre-wrap;overflow-wrap:anywhere}
.fontes{margin:.75rem 0 0;padding-left:1.25rem;font-size:.875rem}
a{color:#0b5cad}
@media (prefers-color-scheme:dark){body{background:#0d1117;color:#e6e9ee}article{background:#161b22;border-color:#2a313c}article.voce{background:#13243a;border-color:#1f3a5c}h2{color:#aab3c0}.nota,time{color:#8b95a3}a{color:#7ab8ff}}
</style></head><body>
<h1>${t}</h1>
<p class="nota">Conversa feita na Zaeon${o.feitoEm ? `, guardada em ${escaparHtml(dia(o.feitoEm))}` : ""}. Esta página é uma cópia: não muda mais e não precisa de conta para abrir.</p>
${corpo}
</body></html>
`;
}

/** negrito, itálico, código e link http(s) numa linha já escapada */
function linhaEmHtml(cru: string): string {
  return escaparHtml(cru)
    .replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, r: string, u: string) => { const ok = enderecoSeguro(u.replace(/&amp;/g, "&")); return ok ? `<a href="${escaparHtml(ok)}" rel="noopener noreferrer nofollow">${r}</a>` : r; });
}
/** UM DOCUMENTO EM MARKDOWN (o estudo, um relatório) COMO UMA PÁGINA SÓ: títulos, listas, citações, código e parágrafos.
 *  Mesmo cuidado da conversa: tudo escapado, sem script, nada de fora. Tabela e fórmula ficam como texto. */
export function markdownEmPagina(titulo: string, md: string, o: { nota?: string } = {}): string {
  const t = escaparHtml(titulo.trim() || "Documento"), out: string[] = [];
  let lista: "ul" | "ol" | null = null, par: string[] = [], codigo: string[] | null = null;
  const fechaPar = () => { if (par.length) { out.push(`<p>${par.map(linhaEmHtml).join("<br>")}</p>`); par = []; } };
  const fechaLista = () => { if (lista) { out.push(`</${lista}>`); lista = null; } };
  for (const l of md.replace(/\r\n?/g, "\n").split("\n")) {
    if (codigo) { if (/^```/.test(l)) { out.push(`<pre><code>${escaparHtml(codigo.join("\n"))}</code></pre>`); codigo = null; } else codigo.push(l); continue; }
    if (/^```/.test(l)) { fechaPar(); fechaLista(); codigo = []; continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(l), li = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/.exec(l), cit = /^>\s?(.*)$/.exec(l);
    if (h) { fechaPar(); fechaLista(); const n = Math.min(6, h[1].length + 1); out.push(`<h${n}>${linhaEmHtml(h[2])}</h${n}>`); }
    else if (li) { fechaPar(); const tipo = li[1] ? "ul" : "ol"; if (lista !== tipo) { fechaLista(); out.push(`<${tipo}>`); lista = tipo; } out.push(`<li>${linhaEmHtml(li[3])}</li>`); }
    else if (cit) { fechaPar(); fechaLista(); out.push(`<blockquote>${linhaEmHtml(cit[1])}</blockquote>`); }
    else if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { fechaPar(); fechaLista(); out.push("<hr>"); }
    else if (!l.trim()) { fechaPar(); fechaLista(); }
    else { fechaLista(); par.push(l.trim()); }
  }
  if (codigo) out.push(`<pre><code>${escaparHtml(codigo.join("\n"))}</code></pre>`);
  fechaPar(); fechaLista();
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${t}</title>
<style>
:root{color-scheme:light dark}
body{margin:0 auto;max-width:42rem;padding:2.5rem 1.25rem 4rem;font:17px/1.65 Georgia,"Times New Roman",serif;background:#fbfaf7;color:#1b1d21}
h1,h2,h3,h4,h5,h6{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.25;margin:2rem 0 .5rem}
h1{font-size:1.9rem;margin-top:0}h2{font-size:1.4rem}h3{font-size:1.15rem}
.nota{font:.875rem/1.5 system-ui,sans-serif;color:#5d6570;margin:0 0 2rem}
p,ul,ol,blockquote,pre{margin:0 0 1rem}li{margin:.2rem 0}
blockquote{padding-left:1rem;border-left:3px solid #c9ced6;color:#4a525d}
pre{padding:.875rem 1rem;border-radius:.5rem;background:#eef0f3;overflow-x:auto;font:.875rem/1.5 ui-monospace,Menlo,monospace}
code{font-family:ui-monospace,Menlo,monospace;font-size:.9em}hr{border:0;border-top:1px solid #d5d9e0;margin:2rem 0}a{color:#0b5cad}
@media (prefers-color-scheme:dark){body{background:#0f1115;color:#e4e7ec}.nota{color:#8f98a5}blockquote{border-color:#333b47;color:#aab2be}pre{background:#181c23}hr{border-color:#2a313c}a{color:#7ab8ff}}
@media print{body{background:#fff;color:#000;max-width:none}}
</style></head><body>
<h1>${t}</h1>
${o.nota ? `<p class="nota">${escaparHtml(o.nota)}</p>` : ""}
${out.join("\n")}
</body></html>
`;
}
