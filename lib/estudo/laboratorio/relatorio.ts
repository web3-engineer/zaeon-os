/**
 * O RELATÓRIO do laboratório (PURO: resultados → HTML). Lado a lado: o gerador de prod (main) e o novo, com a tabela de
 * números, a trilha por módulo, cada lição renderizada, os cards de vídeo próprio (roteiro) e os da curadoria do YouTube.
 */
import { marked } from "marked";
import { somar, type Metricas } from "./metricas";

export type LicaoLab = { n: number; noId: string; fase: string; titulo: string; chave: boolean; ms: number; ok: boolean; erro?: string; metricas: Metricas; quiz: number; arquivos: { nome: string; tipo: string; lang?: string | null; chave: string; conteudo: string }[] };
export type ResultadoLab = {
  rotulo: string; commit: string; tema: string; dominio: string; inicio: number; fim: number; msEsqueleto: number;
  chaves: string[]; licoes: LicaoLab[]; avisos: { licao?: string; texto: string }[];
  videos: Record<string, { titulo?: string; slides?: { titulo: string; topicos: { texto: string }[]; frases: { legenda: string }[] }[]; erro?: string }>;
  curadoria: Record<string, { videos: { id: string; titulo: string; canal: string; duracaoS: number; nota: number; porque: string; trechos: string[] }[]; motivo?: string }>;
};

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const min = (ms: number) => `${(ms / 60000).toFixed(1).replace(".", ",")} min`;
const num = (n: number) => n.toLocaleString("pt-BR");
const dur = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** o HTML que o modelo escreve vira texto, menos as tags inofensivas que a lição usa (o gabarito em <details>) */
const TAG_OK = /^<\/?(details|summary|br|sub|sup|kbd)\s*\/?>/i;
const semHtml = (t: string) => t.split(/(```[\s\S]*?```)/g).map((p, i) => (i % 2 ? p : p.replace(/<[^\n]*?>|</g, (m) => (TAG_OK.test(m) ? m : m.replace(/</g, "&lt;"))))).join("");

function md(texto: string): string {
  const html = marked.parse(semHtml(texto), { async: false, gfm: true }) as string;
  // o bloco ```mermaid vira um <pre class="mermaid"> (o mermaid do CDN desenha no navegador)
  return html.replace(/<pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre>/g, (_, c) => `<pre class="mermaid">${c}</pre>`);
}

export type Linha = { rotulo: string; valores: (r: ResultadoLab) => string; melhorMaior?: boolean };
export function totais(r: ResultadoLab) {
  const ok = r.licoes.filter((l) => l.ok);
  const m = somar(ok.map((l) => l.metricas));
  const modeloFalhou = r.avisos.filter((x) => /modelo falhou|modelo voltou vazio/.test(x.texto)).length;
  return { ok: ok.length, total: r.licoes.length, m, mediaPalavras: ok.length ? Math.round(m.palavras / ok.length) : 0, quiz: ok.reduce((s, l) => s + l.quiz, 0), tempo: r.fim - r.inicio, mediaLicao: ok.length ? ok.reduce((s, l) => s + l.ms, 0) / ok.length : 0, modeloFalhou, videos: Object.values(r.videos).filter((v) => v.slides?.length).length, yt: Object.values(r.curadoria).reduce((s, c) => s + c.videos.length, 0) };
}

function tabela(rs: ResultadoLab[]): string {
  const ts = rs.map(totais);
  const linhas: [string, (i: number) => string][] = [
    ["Lições prontas", (i) => `${ts[i]!.ok} de ${ts[i]!.total}`],
    ["Palavras (total)", (i) => num(ts[i]!.m.palavras)],
    ["Palavras por lição (média)", (i) => num(ts[i]!.mediaPalavras)],
    ["Seções", (i) => num(ts[i]!.m.secoes)],
    ["Esquemas (mermaid)", (i) => num(ts[i]!.m.esquemas)],
    ["Tabelas", (i) => num(ts[i]!.m.tabelas)],
    ["Fórmulas", (i) => num(ts[i]!.m.formulas)],
    ["Blocos de código", (i) => num(ts[i]!.m.blocosCodigo)],
    ["Citações [n] no texto (distintas, somadas)", (i) => num(ts[i]!.m.citacoes)],
    ["Referências reais (itens)", (i) => num(ts[i]!.m.referencias)],
    ["Exercícios com resposta", (i) => num(ts[i]!.m.exercicios)],
    ["Perguntas de quiz", (i) => num(ts[i]!.quiz)],
    ["Vídeos próprios (roteiros)", (i) => num(ts[i]!.videos)],
    ["Vídeos do YouTube curados", (i) => num(ts[i]!.yt)],
    ["Tempo total", (i) => min(ts[i]!.tempo)],
    ["Tempo por lição (média)", (i) => min(ts[i]!.mediaLicao)],
    ["Falhas de modelo (cadeia caiu pro próximo)", (i) => num(ts[i]!.modeloFalhou)],
  ];
  return `<table class="t"><thead><tr><th></th>${rs.map((r) => `<th>${esc(r.rotulo)} <small>@${esc(r.commit)}</small></th>`).join("")}</tr></thead><tbody>${linhas.map(([n, f]) => `<tr><td>${esc(n)}</td>${rs.map((_, i) => `<td>${f(i)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function cardVideo(v: ResultadoLab["videos"][string] | undefined): string {
  if (!v) return "";
  if (!v.slides?.length) return `<div class="card video erro">🎬 vídeo próprio: ${esc(v.erro ?? "não saiu")}</div>`;
  const frases = v.slides.reduce((s, x) => s + x.frases.length, 0);
  return `<details class="card video"><summary>🎬 <b>Vídeo da Zaeon</b> · ${v.slides.length} slides · ${frases} falas · ~${Math.max(1, Math.round(frases * 9 / 60))} min</summary>${v.slides.map((s, i) => `<div class="slide"><b>${i + 1}. ${esc(s.titulo)}</b><ul>${s.topicos.map((t) => `<li>${esc(t.texto)}</li>`).join("")}</ul><p class="fala">${s.frases.map((f) => esc(f.legenda)).join(" ")}</p></div>`).join("")}</details>`;
}

function cardsYoutube(c: ResultadoLab["curadoria"][string] | undefined): string {
  if (!c) return "";
  if (!c.videos.length) return `<div class="card yt vazio">▶︎ YouTube: ${esc({ sem_chave: "sem YOUTUBE_API_KEY aqui", chave_recusada: "a chave do YouTube foi recusada (API desligada no projeto ou chave restrita)", cota: "cota do dia acabou", erro: "a API não respondeu" }[c.motivo ?? ""] ?? "nada achado")}</div>`;
  return `<div class="yts">${c.videos.slice(0, 3).map((v, i) => `<a class="card yt" href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg" alt="" loading="lazy"><div><b>${i === 0 ? "★ " : ""}${esc(v.titulo)}</b><small>${esc(v.canal)} · ${dur(v.duracaoS)} · nota ${v.nota}</small><small>${esc(v.porque)}</small>${v.trechos.map((t) => `<q>${esc(t)}</q>`).join("")}</div></a>`).join("")}</div>`;
}

function coluna(r: ResultadoLab): string {
  const fases = [...new Set(r.licoes.map((l) => l.fase))];
  return `<section class="col"><h2>${esc(r.rotulo)} <small>${esc(r.dominio)} · esqueleto em ${Math.round(r.msEsqueleto / 1000)} s</small></h2>${r.rotulo === "main" ? `<p class="nota">Na sala de hoje, cada lição ganha o 1º vídeo da busca do YouTube, sem curadoria. O laboratório não fez essa busca, para poupar cota.</p>` : ""}${fases.map((f) => `<h3>${esc(f)}</h3>${r.licoes.filter((l) => l.fase === f).map((l) => {
    const texto = l.arquivos.find((a) => a.chave.endsWith(":texto"))?.conteudo ?? "";
    const quiz = l.arquivos.find((a) => a.chave.endsWith(":quiz"))?.conteudo ?? "";
    const codigo = l.arquivos.find((a) => a.chave.endsWith(":codigo"));
    const m = l.metricas;
    return `<details class="licao${l.chave ? " chave" : ""}${l.ok ? "" : " falhou"}"><summary><span>${l.n}. ${esc(l.titulo)}${l.chave ? " <i>chave</i>" : ""}</span><small>${l.ok ? `${num(m.palavras)} palavras · ${m.esquemas} esq. · ${m.citacoes} cit. · ${m.exercicios} exerc. · ${Math.round(l.ms / 1000)} s` : `falhou: ${esc(l.erro)}`}</small></summary>${cardVideo(r.videos[l.noId])}${cardsYoutube(r.curadoria[l.noId])}<article>${md(texto)}</article>${codigo ? `<details><summary>Exemplo (${esc(codigo.lang)})</summary><pre><code>${esc(codigo.conteudo)}</code></pre></details>` : ""}${quiz ? `<details><summary>Quiz (${l.quiz})</summary><article>${md(quiz)}</article></details>` : ""}</details>`;
  }).join("")}`).join("")}</section>`;
}

export function relatorioHtml(rs: ResultadoLab[]): string {
  const tema = rs[0]?.tema ?? "";
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laboratório — ${esc(tema)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<style>
:root{--f:#111;--m:#666;--b:#e5e5e5;--c:#f7f7f5;--a:#6b4eff}
*{box-sizing:border-box}body{margin:0;font:15px/1.6 system-ui,-apple-system,sans-serif;color:var(--f);background:#fff}
header{padding:28px 32px 8px}h1{margin:0 0 4px;font-size:24px}header p{margin:0;color:var(--m)}
.t{border-collapse:collapse;margin:16px 32px;font-variant-numeric:tabular-nums}.t td,.t th{border-bottom:1px solid var(--b);padding:6px 14px;text-align:right}.t td:first-child,.t th:first-child{text-align:left;color:var(--m)}
.cols{display:grid;grid-template-columns:repeat(${rs.length},minmax(0,1fr));gap:24px;padding:8px 32px 64px}
h2{font-size:18px;border-bottom:2px solid var(--f);padding-bottom:6px}h2 small,h3{color:var(--m);font-weight:500}h3{font-size:13px;text-transform:uppercase;letter-spacing:.06em;margin:22px 0 6px}
.licao{border:1px solid var(--b);border-radius:10px;margin:6px 0;background:#fff}.licao>summary{cursor:pointer;padding:10px 12px;display:flex;flex-direction:column;gap:2px}.licao>summary small{color:var(--m)}
.licao.chave{border-color:var(--a)}.licao i{font-style:normal;font-size:11px;background:var(--a);color:#fff;border-radius:99px;padding:1px 7px;margin-left:6px}.licao.falhou{background:#fff5f5}
article{padding:4px 16px 12px;overflow-x:auto}article pre{background:var(--c);padding:10px;border-radius:8px;overflow:auto}article table{border-collapse:collapse}article td,article th{border:1px solid var(--b);padding:4px 8px}
.card{display:block;margin:8px 12px;border:1px solid var(--b);border-radius:10px;padding:8px 10px;background:var(--c);color:inherit;text-decoration:none;font-size:13px}
.video summary{cursor:pointer}.slide{border-top:1px solid var(--b);padding:6px 0}.slide ul{margin:2px 0}.fala{color:var(--m);margin:2px 0}
.yts{display:grid;gap:0}.yt{display:flex;gap:10px}.yt img{width:120px;height:68px;object-fit:cover;border-radius:6px;flex:none}.yt small{display:block;color:var(--m)}.yt q{display:block;font-style:italic;color:#333;margin-top:2px}
.nota{color:var(--m);font-size:13px}.erro,.vazio{color:var(--m)}
</style></head><body>
<header><h1>Laboratório do estudo — ${esc(tema)}</h1><p>Gerado fora de produção, com banco em memória. Lições-chave em roxo: a introdução e um conceito difícil por módulo, onde entram o vídeo próprio e a curadoria do YouTube.</p></header>
${tabela(rs)}
<div class="cols">${rs.map(coluna).join("")}</div>
<script type="module">import m from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";m.initialize({startOnLoad:false,securityLevel:"strict"});document.querySelectorAll("details").forEach(d=>d.addEventListener("toggle",()=>m.run({nodes:d.querySelectorAll("pre.mermaid:not([data-processed])")})));</script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script><script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js" onload="renderMathInElement(document.body,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}]})"></script>
</body></html>`;
}
