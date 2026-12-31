"use client";
/**
 * JanelaDaAura — a conversa com a Aura como a janelinha de qualquer pessoa do estudo (JanelasDeChat), não mais uma coluna
 * presa na tela: barra com o ✦, minimizar, fechar e EXPANDIR (resposta longa vira uma folha larga de leitura). A conversa
 * continua montada enquanto a janela existe, mesmo minimizada: a resposta em andamento não se perde.
 * No celular ela ocupa a tela, como antes.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Maximize2, Minimize2, Minus, Sparkles, X } from "lucide-react";
import type { Tamanho } from "@/lib/estudo/paineis";
import { C, LETRA } from "./estilo";

export const LARGURA_AURA = 360;
/** a barra vertical da sala (48 px) + a folga: a janela da Aura é a da ponta direita */
const DIREITA = 64;

/** no estudo a janela fica embaixo, à ESQUERDA (depois dos botões de som), e mais baixa: o visualizador da direita fica
 *  livre (pedido do dono, 30/12). ALTURA_AURA_NO_ESTUDO é o que ela cobre dos cards; FOLGA_DO_SOM, os botões de som. */
export const ALTURA_AURA_NO_ESTUDO = 340, FOLGA_DO_SOM = 112;

const BOTAO = "z-foco h-8 w-8 place-items-center rounded-[4px]";

export default function JanelaDaAura({ tamanho, onTamanho, onFechar, licao, novidade = false, noEstudo = false, children }: {
  tamanho: Tamanho; onTamanho: (t: Tamanho) => void; onFechar: () => void;
  /** a lição em que a conversa salva */ licao?: string | null;
  /** respondeu enquanto estava minimizada */ novidade?: boolean;
  /** no modo de estudo: embaixo, à esquerda, sem tampar o que a lição mostra */ noEstudo?: boolean;
  children: ReactNode;
}) {
  const mini = tamanho === "mini", grande = tamanho === "expandido";
  // onde o centro da sala começa na tela (a barra do app e a da sala mudam de largura): a janela encosta ali
  const [esq, setEsq] = useState<number | null>(null);
  useEffect(() => {
    if (!noEstudo) { setEsq(null); return; }
    const centro = document.querySelector("[data-centro]");
    if (!centro) return;
    const medir = () => setEsq(Math.round(centro.getBoundingClientRect().left) + FOLGA_DO_SOM);
    medir();
    const o = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    o?.observe(centro); o?.observe(document.documentElement);
    window.addEventListener("resize", medir);
    return () => { o?.disconnect(); window.removeEventListener("resize", medir); };
  }, [noEstudo]);
  const naEsquerda = noEstudo && esq !== null;
  return (
    <section aria-label="Conversa da lição" data-tamanho={tamanho}
      className="z-aura fixed inset-0 z-30 flex min-h-0 flex-col overflow-hidden md:inset-auto md:bottom-0 md:left-[var(--aura-esq)] md:right-[var(--aura-dir)] md:z-[56] md:h-[var(--aura-alt)] md:w-[var(--aura-larg)] md:rounded-t-[10px] md:border md:border-b-0 md:shadow-[0_-12px_40px_-16px_rgba(0,0,0,.75)]"
      style={{
        fontFamily: LETRA, background: C.fundo, borderColor: C.fio, ["--aura-dir" as string]: naEsquerda ? "auto" : `${DIREITA}px`, ["--aura-esq" as string]: naEsquerda ? `${esq}px` : "auto",
        ["--aura-larg" as string]: grande ? (naEsquerda ? `min(780px, calc(100% - ${esq! + 16}px))` : "min(780px, calc(100% - 96px))") : `${mini ? 240 : LARGURA_AURA}px`,
        ["--aura-alt" as string]: mini ? "44px" : grande ? "calc(100% - 72px)" : `min(${noEstudo ? ALTURA_AURA_NO_ESTUDO : 520}px, calc(100% - 56px))`,
      }}>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b pl-2 pr-1" style={{ borderColor: C.linha, background: C.folha }}>
        <Rosto />
        <h2 className="min-w-0 flex-1 text-[13.5px] font-semibold leading-tight md:hidden">Aura<Sub licao={licao} /></h2>
        <button type="button" onClick={() => onTamanho(mini ? "normal" : "mini")} aria-expanded={!mini}
          aria-label={mini ? `Abrir a janela da Aura${novidade ? " (resposta nova)" : ""}` : "Recolher a janela da Aura"}
          className="z-foco hidden min-w-0 flex-1 rounded-[4px] py-1 text-left text-[13.5px] font-semibold leading-tight md:block">
          Aura<Sub licao={licao} />
        </button>
        {mini && novidade && <span aria-hidden className="hidden h-2.5 w-2.5 rounded-full md:block" style={{ background: C.ambar }} />}
        {!mini && (
          <>
            <button type="button" onClick={() => onTamanho(grande ? "normal" : "expandido")} aria-label={grande ? "Voltar a conversa ao tamanho normal" : "Expandir a conversa"} title={grande ? "Tamanho normal" : "Expandir"} className={`${BOTAO} hidden md:grid`} style={{ color: C.suave }}>
              {grande ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
            </button>
            <button type="button" onClick={() => onTamanho("mini")} aria-label="Minimizar a conversa" title="Minimizar" className={`${BOTAO} hidden md:grid`} style={{ color: C.suave }}>
              <Minus className="h-4 w-4" aria-hidden />
            </button>
          </>
        )}
        <button type="button" onClick={onFechar} aria-label="Fechar a conversa" title="Fechar" className={`${BOTAO} z-icone grid`} style={{ color: C.suave }}><X className="h-4 w-4" aria-hidden /></button>
      </div>
      <div className={`flex min-h-0 flex-1 flex-col ${mini ? "md:hidden" : ""}`}>{children}</div>
    </section>
  );
}

const Rosto = () => (
  <span aria-hidden className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full border-[1.5px]" style={{ borderColor: C.ambar, color: C.ambarTexto, background: C.fundo }}>
    <Sparkles className="h-3.5 w-3.5" />
  </span>
);
const Sub = ({ licao }: { licao?: string | null }) => <span className="block truncate text-[11px] font-normal" style={{ color: C.suave }}>{licao ? `estudando ${licao} com você` : "estudando com você"}</span>;
