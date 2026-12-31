"use client";
/**
 * O CÉREBRO DA MEMÓRIA: cada ponto é uma memória de verdade, cada lombada embaixo é uma obra de verdade.
 * Nada aqui é enfeite: a cor do neurônio diz em que ele se apoia; o fio que desce (axônio) vai até a obra; o fio fino
 * entre dois neurônios quer dizer que os dois se apoiam na mesma obra; o fio quase invisível é a ordem em que vieram.
 * As posições saem de lib/obras/grafo (dispor) e são sempre as mesmas para as mesmas memórias.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { dispor, ROTULO_SUSTENTO, vizinhanca, type GrafoDaMemoria, type Sustento } from "@/lib/obras/grafo";
import { COR_SUSTENTO, T } from "./estilo";

export type Escolha = { tipo: "neuronio" | "livro"; id: string } | null;
type Props = { grafo: GrafoDaMemoria; escolha: Escolha; aoEscolher: (e: Escolha) => void; filtro: Sustento | null };

const MAX_AXONIOS_APAGADOS = 500;

/** O contorno de um cérebro visto de lado: uma elipse com sulcos, mais achatada embaixo. */
function contorno(cx: number, cy: number, rx: number, ry: number): string {
  const pts: string[] = [];
  for (let i = 0; i <= 96; i++) {
    const t = (i / 96) * Math.PI * 2;
    const sulco = 1 + 0.035 * Math.sin(t * 7 + 0.6) + 0.022 * Math.sin(t * 13 + 2.1);
    const baixo = Math.sin(t) > 0 ? 1 - 0.1 * Math.sin(t) : 1;
    pts.push(`${(cx + Math.cos(t) * rx * 1.06 * sulco).toFixed(1)},${(cy + Math.sin(t) * ry * 1.1 * sulco * baixo).toFixed(1)}`);
  }
  return `M${pts.join("L")}Z`;
}

export default function CerebroDaMemoria({ grafo, escolha, aoEscolher, filtro }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(960);
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setLargura(Math.max(320, Math.round(el.clientWidth)));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const altura = Math.round(Math.max(380, Math.min(680, largura * 0.6)));
  const d = useMemo(() => dispor(grafo, largura, altura), [grafo, largura, altura]);
  const viz = useMemo(() => (escolha ? vizinhanca(grafo, escolha.id) : null), [grafo, escolha]);
  const aceso = useMemo(() => {
    if (!escolha || !viz) return null;
    return new Set<string>([escolha.id, ...viz.neuronios, ...viz.livros]);
  }, [escolha, viz]);
  const porId = useMemo(() => new Map(grafo.neuronios.map((n) => [n.id, n])), [grafo]);

  const visivel = (id: string, sustento?: Sustento): number => {
    if (aceso) return aceso.has(id) ? 1 : 0.12;
    if (filtro && sustento && sustento !== filtro) return 0.1;
    return 1;
  };
  const tecla = (e: React.KeyboardEvent, alvo: Escolha) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); aoEscolher(alvo); } };

  const apoios = grafo.sinapses.filter((s) => s.tipo === "apoio");
  const doEscolhido = (s: { de: string; para: string }) => !!escolha && (s.de === escolha.id || s.para === escolha.id);
  const apagados = apoios.filter((s) => !doEscolhido(s)).slice(0, MAX_AXONIOS_APAGADOS);
  const vivos = apoios.filter(doEscolhido);

  const axonio = (de: string, para: string): string | null => {
    const a = d.neuronios[de], b = d.livros[para];
    if (!a || !b) return null;
    const topo = b.y - b.h;
    const meio = (a.y + topo) / 2;
    return `M${a.x.toFixed(1)},${a.y.toFixed(1)}C${a.x.toFixed(1)},${meio.toFixed(1)} ${b.x.toFixed(1)},${meio.toFixed(1)} ${b.x.toFixed(1)},${topo.toFixed(1)}`;
  };

  return (
    <div ref={caixa} style={{ width: "100%" }}>
      <svg viewBox={`0 0 ${largura} ${altura}`} width="100%" height={altura} role="group" aria-label={`Cérebro da memória: ${grafo.neuronios.length} memórias e ${grafo.livros.length} obras`}
        onClick={(e) => { if (e.target === e.currentTarget) aoEscolher(null); }} style={{ display: "block" }}>
        <defs>
          <radialGradient id="ob-massa" cx="50%" cy="42%" r="62%">
            <stop offset="0" stopColor="#8b5cf6" stopOpacity="0.20" />
            <stop offset="0.6" stopColor="#22d3ee" stopOpacity="0.06" />
            <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
          </radialGradient>
        </defs>

        <path d={contorno(d.cerebro.x, d.cerebro.y, d.cerebro.rx, d.cerebro.ry)} fill="url(#ob-massa)" stroke="rgba(180,170,255,0.22)" strokeWidth={1} onClick={() => aoEscolher(null)} />

        {/* os lobos: um por assunto (estudo, conversa) */}
        {grafo.lobos.map((l) => {
          const p = d.lobos[l.id];
          if (!p) return null;
          return (
            <g key={l.id} opacity={aceso ? 0.35 : 1} pointerEvents="none">
              <ellipse cx={p.x} cy={p.y} rx={p.rx * 1.06} ry={p.ry * 1.06} fill="rgba(255,255,255,0.018)" stroke="rgba(255,255,255,0.07)" strokeDasharray="2 5" />
              {grafo.lobos.length > 1 && largura > 520 ? (
                <text x={p.x} y={p.y > d.cerebro.y + 4 ? p.y + p.ry * 1.06 + 14 : p.y - p.ry * 1.06 - 6} textAnchor="middle" fontSize={11} fill={T.suave}
                  stroke="#0b0b16" strokeWidth={3} paintOrder="stroke">
                  {l.nome.length > 34 ? `${l.nome.slice(0, 33)}…` : l.nome}
                </text>
              ) : null}
            </g>
          );
        })}

        {/* o fio do tempo e as vizinhas (mesma obra) */}
        <g pointerEvents="none" fill="none">
          {grafo.sinapses.map((s, i) => {
            if (s.tipo === "apoio") return null;
            const a = d.neuronios[s.de], b = d.neuronios[s.para];
            if (!a || !b) return null;
            const forte = !!aceso && aceso.has(s.de) && aceso.has(s.para) && s.tipo !== "sequencia";
            const base = s.tipo === "sequencia" ? 0.07 : s.tipo === "substitui" ? 0.35 : 0.1 + s.forca * 0.22;
            return (
              <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke={s.tipo === "substitui" ? COR_SUSTENTO.contestada : forte ? "#fff" : "rgba(190,180,255,1)"}
                strokeOpacity={aceso ? (forte ? 0.7 : base * 0.35) : base} strokeWidth={s.tipo === "vizinhas" ? 0.9 : 0.6}
                strokeDasharray={s.tipo === "substitui" ? "3 3" : undefined} />
            );
          })}
        </g>

        {/* os axônios: de cada memória até a obra em que ela se apoia */}
        <g pointerEvents="none" fill="none">
          {apagados.map((s, i) => {
            const p = axonio(s.de, s.para);
            return p ? <path key={i} d={p} stroke={COR_SUSTENTO[s.tipo === "apoio" ? s.estado : "solta"]} strokeOpacity={aceso ? 0.03 : filtro && s.tipo === "apoio" && s.estado !== filtro ? 0.03 : 0.13} strokeWidth={0.8} /> : null;
          })}
          {vivos.map((s, i) => {
            const p = axonio(s.de, s.para);
            const cor = COR_SUSTENTO[s.tipo === "apoio" ? s.estado : "solta"];
            return p ? (
              <g key={`v${i}`}>
                <path d={p} stroke={cor} strokeOpacity={0.35} strokeWidth={2.2} />
                <path d={p} stroke={cor} strokeWidth={1.4} className="ob-axonio-vivo" />
              </g>
            ) : null;
          })}
        </g>

        {/* a prateleira e as lombadas */}
        {grafo.livros.length ? (
          <line x1={d.prateleira.x1} x2={d.prateleira.x2} y1={d.prateleira.y + 1.5} y2={d.prateleira.y + 1.5} stroke="rgba(255,255,255,0.28)" strokeWidth={3} strokeLinecap="round" pointerEvents="none" />
        ) : null}
        {grafo.livros.map((b) => {
          const p = d.livros[b.id];
          if (!p) return null;
          const meu = escolha?.tipo === "livro" && escolha.id === b.id;
          const total = b.apoios.conferida + b.apoios.citada + b.apoios.contestada;
          const cor = b.apoios.contestada ? COR_SUSTENTO.contestada : b.apoios.conferida ? COR_SUSTENTO.conferida : COR_SUSTENTO.citada;
          return (
            <g key={b.id} className="ob-lombadinha" role="button" tabIndex={0} opacity={visivel(b.id)}
              aria-label={`Obra: ${b.titulo}${b.autoria ? `, ${b.autoria}` : ""}. ${total} ${total === 1 ? "memória se apoia" : "memórias se apoiam"} nela.`}
              aria-pressed={meu} onClick={() => aoEscolher(meu ? null : { tipo: "livro", id: b.id })} onKeyDown={(e) => tecla(e, meu ? null : { tipo: "livro", id: b.id })}>
              <title>{b.titulo}</title>
              <rect x={p.x - p.w / 2} y={p.y - p.h} width={p.w} height={p.h} rx={1.5} fill={b.cor} stroke={meu ? "#fff" : "rgba(255,255,255,0.22)"} strokeWidth={meu ? 1.5 : 0.7} />
              <rect x={p.x - p.w / 2} y={p.y - p.h} width={Math.max(2, p.w * 0.22)} height={p.h} fill="rgba(0,0,0,0.28)" />
              <rect x={p.x - p.w / 2 + 2} y={p.y - p.h + 6} width={p.w - 4} height={1.2} fill="rgba(255,255,255,0.4)" />
              <rect x={p.x - p.w / 2 + 2} y={p.y - 9} width={p.w - 4} height={1.2} fill="rgba(255,255,255,0.4)" />
              <circle cx={p.x} cy={p.y - p.h - 5} r={2.4} fill={cor} />
              {b.estado === "retratada" ? <text x={p.x} y={p.y - p.h / 2} textAnchor="middle" fontSize={10} fill="#fff">!</text> : null}
            </g>
          );
        })}

        {/* os neurônios */}
        {grafo.neuronios.map((n) => {
          const p = d.neuronios[n.id];
          if (!p) return null;
          const meu = escolha?.tipo === "neuronio" && escolha.id === n.id;
          const cor = COR_SUSTENTO[n.sustento];
          const op = visivel(n.id, n.sustento) * (n.aposentado ? 0.45 : 1);
          return (
            <g key={n.id} className="ob-neuronio" role="button" tabIndex={-1} opacity={op} aria-pressed={meu}
              aria-label={`Memória: ${n.texto.slice(0, 140)}. ${ROTULO_SUSTENTO[n.sustento]}.`}
              onClick={() => aoEscolher(meu ? null : { tipo: "neuronio", id: n.id })} onKeyDown={(e) => tecla(e, meu ? null : { tipo: "neuronio", id: n.id })}>
              <title>{n.texto.slice(0, 160)}</title>
              {/* área de toque maior do que o ponto */}
              <circle cx={p.x} cy={p.y} r={Math.max(9, p.r + 5)} fill="transparent" />
              {n.sustento === "conferida" || meu ? <circle cx={p.x} cy={p.y} r={p.r * 2.1} fill={cor} opacity={0.16} className={meu ? "ob-respira" : undefined} pointerEvents="none" /> : null}
              <circle cx={p.x} cy={p.y} r={meu ? p.r + 1.5 : p.r} fill={n.sustento === "solta" ? "transparent" : cor} stroke={cor} strokeWidth={n.sustento === "solta" ? 1.1 : 0}
                strokeDasharray={n.aposentado ? "2 2" : undefined} />
            </g>
          );
        })}
        {escolha?.tipo === "neuronio" && porId.has(escolha.id) && d.neuronios[escolha.id] ? (
          <circle cx={d.neuronios[escolha.id].x} cy={d.neuronios[escolha.id].y} r={d.neuronios[escolha.id].r + 5} fill="none" stroke="#fff" strokeWidth={1} pointerEvents="none" />
        ) : null}
      </svg>
    </div>
  );
}
