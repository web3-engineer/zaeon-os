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
