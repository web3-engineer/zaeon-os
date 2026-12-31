"use client";
/** Quadro de diagrama (lib/diagrama/quadro): blocos que a pessoa arrasta, renomeia e liga; entra e sai em Mermaid, sai em SVG. Fechado por padrão. */
import { useRef, useState } from "react";
import { A_NO, L_NO, PASSO, VAZIO, curto, deslocarNo, lerMermaid, ligar, moldura, moverNo, paraMermaid, paraSvg, pontas, porNo, renomearNo, resumoDoQuadro, tirarLiga, tirarNo, type Quadro } from "@/lib/diagrama/quadro";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
export default function QuadroDeDiagrama() {
  const [q, setQ] = useState<Quadro>(VAZIO), [sel, setSel] = useState(""), [para, setPara] = useState(""), [rotulo, setRotulo] = useState(""), [fonte, setFonte] = useState(""), [avisos, setAvisos] = useState<string[]>([]), [recado, setRecado] = useState("");
  const svg = useRef<SVGSVGElement>(null), arrasto = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const { l, a } = moldura(q), por = new Map(q.nos.map((n) => [n.id, n])), no = por.get(sel), outros = q.nos.filter((n) => n.id !== sel);
  const noQuadro = (e: { clientX: number; clientY: number }) => { const r = svg.current?.getBoundingClientRect(); return r && r.width > 0 ? { x: ((e.clientX - r.left) / r.width) * l, y: ((e.clientY - r.top) / r.height) * a } : null; };
  const trazer = () => { const r = lerMermaid(fonte); setAvisos(r.avisos); if (r.quadro.nos.length) { setQ(r.quadro); setSel(""); setRecado(""); } else setRecado("Não achei nenhum bloco neste texto."); };
  const copiar = async () => { try { await navigator.clipboard.writeText(paraMermaid(q)); setRecado("Copiado em Mermaid. A posição dos blocos não vai junto: ela fica só no SVG."); } catch { setRecado("Não consegui copiar agora."); } };
  const baixar = () => { const u = URL.createObjectURL(new Blob([paraSvg(q)], { type: "image/svg+xml" })); const x = document.createElement("a"); x.href = u; x.download = "diagrama.svg"; x.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  const tecla = (e: React.KeyboardEvent, id: string) => { const d = { ArrowLeft: [-PASSO, 0], ArrowRight: [PASSO, 0], ArrowUp: [0, -PASSO], ArrowDown: [0, PASSO] }[e.key]; if (!d) return; e.preventDefault(); setQ((v) => deslocarNo(v, id, d[0], d[1])); };
  return (
    <details data-quadro-de-diagrama>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Quadro de diagrama</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Monte um diagrama de blocos e setas, ou traga um fluxograma em Mermaid, e arrume com a mão: arraste os blocos, troque os textos, ligue e desligue.</p>
      <details className="mt-3 max-w-4xl">
        <summary className="w-fit cursor-pointer select-none rounded text-[13px] text-slate-600 dark:text-white/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Trazer de Mermaid</summary>
        <label className={`${rot} mt-2`}>Fluxograma em Mermaid<textarea value={fonte} onChange={(e) => setFonte(e.target.value)} rows={5} spellCheck={false} className={`${campo} font-mono text-[13px]`} /></label>
        <button type="button" className={`${bt} mt-2`} disabled={!fonte.trim()} onClick={trazer}>Pôr no quadro</button>
        {q.nos.length ? <p className="mt-1 text-[13px] text-slate-600 dark:text-white/60">Trazer de novo troca o que está no quadro.</p> : null}
        {avisos.length ? <ul data-avisos className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-amber-700 dark:text-amber-300">{avisos.map((x) => <li key={x}>{x}</li>)}</ul> : null}
      </details>
      <div className="mt-3 flex max-w-4xl flex-wrap gap-2">
        <button type="button" className={bt} onClick={() => setQ((v) => { const n = porNo(v); setSel(n.nos[n.nos.length - 1]?.id ?? ""); return n; })}>Novo bloco</button>
        <button type="button" className={bt} disabled={!q.nos.length} onClick={() => void copiar()}>Copiar em Mermaid</button>
        <button type="button" className={bt} disabled={!q.nos.length} onClick={baixar}>Baixar em SVG</button>
      </div>
      <p role="status" className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{resumoDoQuadro(q)}</p>
      {q.nos.length ? (
        <div className="mt-2 max-w-4xl overflow-auto rounded border border-slate-300 bg-white dark:border-white/15">
          <svg ref={svg} data-quadro viewBox={`0 0 ${l} ${a}`} style={{ width: "100%", minWidth: Math.min(l, 720), touchAction: "none" }} role="group" aria-label="Quadro do diagrama"
            onPointerMove={(e) => { const g = arrasto.current, p = g && noQuadro(e); if (g && p) setQ((v) => moverNo(v, g.id, p.x - g.dx, p.y - g.dy)); }} onPointerUp={() => { arrasto.current = null; }} onPointerLeave={() => { arrasto.current = null; }}>
            <defs><marker id="quadro-ponta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#334155" /></marker></defs>
            {q.ligas.map((g) => { const de = por.get(g.de), ate = por.get(g.para); if (!de || !ate) return null; const p = pontas(de, ate); return <g key={`${g.de}>${g.para}`} data-liga><line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke="#334155" strokeWidth={1.6} markerEnd="url(#quadro-ponta)" />{g.rotulo ? <text x={(p.x1 + p.x2) / 2} y={(p.y1 + p.y2) / 2 - 5} textAnchor="middle" fontSize={12} fill="#334155" stroke="#fff" strokeWidth={3} paintOrder="stroke">{g.rotulo}</text> : null}</g>; })}
            {q.nos.map((n) => (
              <g key={n.id} data-no={n.id} tabIndex={0} role="button" aria-label={`Bloco ${n.texto || n.id}. Setas do teclado movem.`} aria-pressed={sel === n.id} style={{ cursor: "grab", outline: "none" }} onFocus={() => setSel(n.id)} onKeyDown={(e) => tecla(e, n.id)}
                onPointerDown={(e) => { const p = noQuadro(e); if (!p) return; setSel(n.id); arrasto.current = { id: n.id, dx: p.x - n.x, dy: p.y - n.y }; }}>
                <title>{n.texto}</title>
                <rect x={n.x} y={n.y} width={L_NO} height={A_NO} rx={8} fill={sel === n.id ? "#e0f2fe" : "#f8fafc"} stroke={sel === n.id ? "#0891b2" : "#334155"} strokeWidth={sel === n.id ? 2.4 : 1.6} />
                <text x={n.x + L_NO / 2} y={n.y + A_NO / 2} textAnchor="middle" dominantBaseline="central" fontSize={14} fill="#0f172a" style={{ pointerEvents: "none", userSelect: "none" }}>{curto(n.texto || n.id)}</text>
              </g>
            ))}
          </svg>
        </div>
      ) : null}
      {no ? (
        <div data-painel className="mt-3 grid max-w-4xl gap-3 text-sm text-slate-700 dark:text-white/75">
          <div className="flex flex-wrap items-end gap-3">
            <label className={rot}>Texto do bloco<input value={no.texto} maxLength={80} onChange={(e) => setQ((v) => renomearNo(v, no.id, e.target.value))} className={campo} /></label>
            <button type="button" className={bt} onClick={() => { setQ((v) => tirarNo(v, no.id)); setSel(""); }}>Tirar o bloco</button>
          </div>
          {outros.length ? (
            <div className="flex flex-wrap items-end gap-3">
              <label className={rot}>Ligar a<select value={para} onChange={(e) => setPara(e.target.value)} className={campo}><option value="">Escolha um bloco</option>{outros.map((o) => <option key={o.id} value={o.id}>{o.texto || o.id}</option>)}</select></label>
              <label className={rot}>Texto da seta<input value={rotulo} maxLength={80} onChange={(e) => setRotulo(e.target.value)} className={campo} /></label>
              <button type="button" className={bt} disabled={!para || q.ligas.some((g) => g.de === no.id && g.para === para)} onClick={() => { setQ((v) => ligar(v, no.id, para, rotulo)); setRotulo(""); setPara(""); }}>Ligar</button>
            </div>
          ) : null}
          {q.ligas.some((g) => g.de === no.id || g.para === no.id) ? (
            <ul data-ligas-do-bloco className="space-y-1">{q.ligas.filter((g) => g.de === no.id || g.para === no.id).map((g) => <li key={`${g.de}>${g.para}`} className="flex flex-wrap items-center gap-2"><span>{por.get(g.de)?.texto || g.de} para {por.get(g.para)?.texto || g.para}{g.rotulo ? ` (${g.rotulo})` : ""}</span><button type="button" aria-label={`Tirar a ligação de ${por.get(g.de)?.texto || g.de} para ${por.get(g.para)?.texto || g.para}`} onClick={() => setQ((v) => tirarLiga(v, g.de, g.para))} className="rounded px-1 text-[13px] underline focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Tirar</button></li>)}</ul>
          ) : null}
        </div>
      ) : q.nos.length ? <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Toque num bloco para mudar o texto, ligar ou tirar. Arraste para mover; no teclado, as setas movem o bloco em foco.</p> : null}
      {q.nos.length ? <p className="mt-3 max-w-2xl text-[13px] text-slate-600 dark:text-white/60">O quadro vale só enquanto esta página está aberta: baixe o SVG ou copie o Mermaid para guardar. Do Mermaid, só blocos e setas simples são lidos.</p> : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
