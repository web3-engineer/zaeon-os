/**
 * lib/quest/html.ts — o HTML da PROVA de um módulo de curso-TRILHA (P3). PURO. Diferente do quiz comum (que leva o
 * gabarito em data-ok/data-exp/data-resp), aqui não vai NADA da resposta: o navegador só junta o que a pessoa marcou e
 * manda pro servidor corrigir (/api/studio/forja/prova). Todo texto é escapado.
 */
import type { QuestaoPublica } from "./prova";

const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function provaQuestHtml(prova: QuestaoPublica[], noId: string): string {
  if (!prova?.length) return "";
  const qs = prova.map((q, i) => {
    const corpo = q.tipo === "escolha"
      ? '<div class="qv-opts">' + q.opcoes.map((o, j) => `<button type="button" class="qv-opt" data-q="${i}" data-op="${j}">${esc(o)}</button>`).join("") + "</div>"
      : `<input class="qv-txt" data-q="${i}" placeholder="Sua resposta" aria-label="${esc(q.enunciado)}" />`;
    return `<div class="qv-q" data-q="${i}"><p class="qv-enun">${i + 1}. ${esc(q.enunciado)}</p>${corpo}<div class="qv-exp"></div></div>`;
  }).join("");
  return '<h3>Prova (corrigida pelo servidor)</h3>' + qs +
    `<button type="button" class="qv-enviar" data-no="${esc(noId)}">Enviar respostas</button>` +
    '<div class="qv-resultado" aria-live="polite"></div>';
}

/** O CSS das classes .qv-* (prova da trilha) — embutido junto do CSS do curso. */
export const CSS_PROVA_QUEST = `.qv-q{margin:14px 0;padding:12px 14px;border:1px solid var(--chip-br);border-radius:12px;background:var(--chip)}
.qv-q.ok{border-color:rgba(52,211,153,.7)}.qv-q.no{border-color:rgba(248,113,113,.7)}
.qv-enun{margin:0 0 8px;font-weight:600}.qv-opts{display:flex;flex-direction:column;gap:6px}
.qv-opt{text-align:left;padding:8px 12px;border-radius:10px;border:1px solid var(--chip-br);background:transparent;color:inherit;cursor:pointer}
.qv-opt.sel{border-color:var(--accent);background:rgba(103,232,249,.12)}
.qv-txt{width:100%;padding:8px 12px;border-radius:10px;border:1px solid var(--chip-br);background:var(--code-bg);color:inherit}
.qv-exp{margin-top:6px;font-size:13px;color:var(--soft)}
.qv-enviar{margin-top:10px;padding:10px 18px;border-radius:999px;border:0;background:var(--flow);color:#fff;font-weight:700;cursor:pointer}
.qv-enviar[disabled]{opacity:.6;cursor:wait}.qv-resultado{margin-top:10px;font-weight:600}`;
