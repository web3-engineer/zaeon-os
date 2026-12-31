"use client";
/**
 * Montagem — a bancada de eletrônica no palco da lição: as peças de verdade (desenhos do pacote @wokwi/elements, MIT)
 * e os fios entre os pinos. A lição só traz QUAIS peças e O QUE liga em quê (lib/montagem); o lugar de cada peça e o
 * caminho dos fios saem de lib/montagem/arranjo, com as medidas tiradas aqui, no navegador.
 * Acompanha o card que a pessoa lê: as peças de que o card fala ficam acesas e o resto recua; na pergunta, os nomes somem.
 * O pacote dos desenhos só é baixado quando uma montagem aparece.
 */
import { createElement, useContext, useEffect, useMemo, useRef, useState } from "react";
import { liso, temTrecho } from "@/lib/estudo/passos";
import { arrumar, fio, type Medida } from "@/lib/montagem/arranjo";
import { PLACAS, lugarDoPino, tamanhoDe } from "@/lib/montagem/catalogo";
import { TAGS } from "@/lib/montagem/pecas";
import { rotuloDaPeca, type DadosDaMontagem } from "@/lib/montagem/tipos";
import { C } from "./estilo";
import { CardDoPalcoCtx, Espera } from "./Ilustracao";

type Pinos = Record<string, { x: number; y: number }>;
type DoPacote = HTMLElement & { pinInfo?: { name: string; x: number; y: number }[]; updateComplete?: Promise<unknown> };

export default function Montagem({ dados, palco }: { dados: DadosDaMontagem; palco?: boolean }) {
  const ctx = useContext(CardDoPalcoCtx), card = palco ? ctx?.card : undefined;
  const [situacao, setSituacao] = useState<"carregando" | "pronta" | "erro">("carregando");
  // antes de medir: o palpite do catálogo (a bancada já nasce quase no lugar)
  const [medidas, setMedidas] = useState<Record<string, Medida>>(() => Object.fromEntries(dados.pecas.map((p) => [p.id, tamanhoDe(p.tipo)])));
  const [pinos, setPinos] = useState<Record<string, Pinos>>({});
  const els = useRef(new Map<string, DoPacote>());
  const [sobre, setSobre] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        await import("@wokwi/elements");
        // um quadro para o React pôr as peças na página, e cada peça terminar de se desenhar
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        await Promise.all([...els.current.values()].map((el) => el.updateComplete));
        if (!vivo) return;
        const m: Record<string, Medida> = {}, p: Record<string, Pinos> = {};
        for (const [id, el] of els.current) {
          if (el.offsetWidth > 0 && el.offsetHeight > 0) m[id] = { largura: el.offsetWidth, altura: el.offsetHeight };
          p[id] = Object.fromEntries((el.pinInfo ?? []).map((x) => [x.name, { x: x.x, y: x.y }]));
        }
        setMedidas((antes) => ({ ...antes, ...m })); setPinos(p); setSituacao("pronta");
      } catch { if (vivo) setSituacao("erro"); }
    })();
    return () => { vivo = false; };
  }, [dados]);

  const arranjo = useMemo(() => arrumar(dados, medidas), [dados, medidas]);
  const caixa = useRef<HTMLDivElement>(null), [escala, setEscala] = useState(1);
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setEscala(Math.min(el.clientWidth / arranjo.largura, el.clientHeight / arranjo.altura, 1.7) || 1);
    medir();
    const o = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    o?.observe(el);
    return () => o?.disconnect();
  }, [arranjo.largura, arranjo.altura]);

  // as peças de que o card fala: pelo passo que o gerador prendeu ao trecho; sem ele, pelo nome da peça no texto
  const naPergunta = card?.tipo === "pergunta";
  const foco = useMemo(() => {
    if (sobre) return new Set([sobre]);
    if (!card || card.tipo !== "texto") return null;
    const t = liso(card.texto), ids = new Set(dados.pecas.map((p) => p.id));
    // com passos, só eles mandam (um card que não é de nenhum passo mostra a bancada inteira)
    const passo = dados.passos?.find((p) => temTrecho(card.texto, p.trecho));
    const achadas = dados.passos?.length ? (passo?.pecas ?? []).filter((id) => ids.has(id)) : dados.pecas.filter((p) => ` ${t} `.includes(` ${liso(p.nome)} `)).map((p) => p.id);
    return achadas.length && achadas.length < dados.pecas.length ? new Set(achadas) : null;
  }, [card, dados, sobre]);

  const ponta = (s: string) => {
    const [id = "", pino = ""] = s.split(":"), peca = dados.pecas.find((p) => p.id === id), l = arranjo.lugares[id];
    const p = pinos[id]?.[pino] ?? (peca ? lugarDoPino(peca.tipo, pino) : undefined);
    return l && p ? { id, x: l.x + p.x, y: l.y + p.y } : null;
  };
  const pronta = situacao === "pronta";
  return (
    <figure data-montagem="" aria-label={`Montagem: ${dados.pecas.map((p) => p.nome).join(", ")}`}
      className={`relative m-0 overflow-hidden ${palco ? "h-full w-full" : "aspect-[16/10] w-full max-w-[920px] rounded-[6px] border"}`}
      style={{ borderColor: C.linha, background: C.folha, backgroundImage: `radial-gradient(${C.linha} 1px, transparent 1.4px)`, backgroundSize: "18px 18px" }}>
      <div ref={caixa} className="absolute inset-3 bottom-9">
        <div className="absolute left-1/2 top-1/2" style={{ width: arranjo.largura, height: arranjo.altura, transform: `translate(-50%, -50%) scale(${escala})`, opacity: pronta ? 1 : 0, transition: "opacity .5s ease" }}>
          {dados.pecas.map((p) => {
            const l = arranjo.lugares[p.id]!, m = medidas[p.id]!, apagada = !!foco && !foco.has(p.id);
            return (
              <div key={p.id} data-na-bancada={p.id} tabIndex={0} aria-label={p.nome} onMouseEnter={() => setSobre(p.id)} onMouseLeave={() => setSobre(null)} onFocus={() => setSobre(p.id)} onBlur={() => setSobre(null)}
                className="z-foco absolute rounded-[4px]" style={{ left: l.x, top: l.y, width: m.largura, opacity: apagada ? 0.28 : 1, transition: "opacity .35s ease" }}>
                {createElement(TAGS[p.tipo], { ref: (el: DoPacote | null) => { if (el) els.current.set(p.id, el); else els.current.delete(p.id); }, style: { display: "block" },
                  ...(p.cor ? { color: p.cor } : {}), ...(p.valor ? { value: String(p.valor) } : {}) })}
                {!naPergunta && <span className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[12px] font-medium ${PLACAS.has(p.tipo) ? "top-full mt-1" : "bottom-full mb-1"}`} style={{ color: C.tinta, opacity: 0.86 }}>
                  {rotuloDaPeca(p)}</span>}
              </div>
            );
          })}
          <svg className="pointer-events-none absolute inset-0 overflow-visible" width={arranjo.largura} height={arranjo.altura} fill="none" strokeLinecap="round" aria-hidden>
            {dados.ligacoes.map((lig, i) => {
              const a = ponta(lig.de), b = ponta(lig.para);
              if (!a || !b) return null;
              // no passo da lição, acende só o fio entre duas peças do passo; com o mouse, todos os fios da peça
              const d = fio(a, b, i), apagado = !!foco && (sobre ? !foco.has(a.id) && !foco.has(b.id) : !foco.has(a.id) || !foco.has(b.id));
              return (
                <g key={`${lig.de} ${lig.para}`} opacity={apagado ? 0.16 : 1} style={{ transition: "opacity .35s ease" }}>
                  <path d={d} stroke="rgba(255,255,255,.55)" strokeWidth={4.6} />
                  <path d={d} stroke={lig.cor} strokeWidth={2.8} />
                  <circle cx={a.x} cy={a.y} r={3.2} fill={lig.cor} stroke="rgba(255,255,255,.7)" strokeWidth={0.8} />
                  <circle cx={b.x} cy={b.y} r={3.2} fill={lig.cor} stroke="rgba(255,255,255,.7)" strokeWidth={0.8} />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      {/* para quem não vê a bancada: as ligações em palavras */}
      <ul className="sr-only">{dados.ligacoes.map((l) => <li key={`${l.de} ${l.para}`}>{l.de.replace(":", ", pino ")} ligado a {l.para.replace(":", ", pino ")}</li>)}</ul>
      <Espera fim={pronta} falhou={situacao === "erro"} recado="Montando a bancada…" falha="Não consegui montar esta bancada." />
      {dados.explica && pronta && <figcaption className="pointer-events-none absolute bottom-2 left-3 right-3 text-[12.5px]" style={{ color: C.suave }}>{dados.explica}</figcaption>}
    </figure>
  );
}
