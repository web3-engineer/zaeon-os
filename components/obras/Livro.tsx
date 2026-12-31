"use client";
/**
 * O LIVRO EM PÉ: capa, lombada, folhas e contracapa em CSS 3D (components/obras/estilo). Com capa de verdade quando a
 * obra tem; senão, a capa desenhada (título e autoria sobre a cor da encadernação, que sai da chave da obra).
 * A fita marca o quanto a pessoa já leu; os pontos no pé da capa dizem quantas memórias se apoiam aqui, e como.
 */
import type { EstadoLigacao } from "@/lib/obras/tipos";
import { COR_SUSTENTO, SERIFA } from "./estilo";

/** A grossura da lombada sai do número de páginas (18 a 44 px; 28 quando não se sabe). */
export function lombada(paginas?: number): number {
  return paginas && paginas > 0 ? Math.max(18, Math.min(44, Math.round(14 + paginas / 6))) : 28;
}

type Props = {
  titulo: string; autoria?: string; cor: string; capaUrl?: string; paginas?: number; progresso?: number;
  apoios?: Record<EstadoLigacao, number>; escolhido?: boolean; onClick?: () => void;
};

export default function Livro({ titulo, autoria, cor, capaUrl, paginas, progresso = 0, apoios, escolhido, onClick }: Props) {
  const d = lombada(paginas);
  const marca = apoios ? (apoios.contestada ? COR_SUSTENTO.contestada : apoios.conferida ? COR_SUSTENTO.conferida : apoios.citada ? COR_SUSTENTO.citada : undefined) : undefined;
  const total = apoios ? apoios.conferida + apoios.citada + apoios.contestada : 0;
  const rotulo = [titulo, autoria, total ? `${total} ${total === 1 ? "memória se apoia" : "memórias se apoiam"} nesta obra` : "", progresso > 0 ? `${Math.round(progresso * 100)}% lido` : ""].filter(Boolean).join(". ");
  return (
    <span className="ob-cena">
      <button type="button" className="ob-livro" aria-pressed={!!escolhido} aria-label={rotulo} onClick={onClick}
        style={{ ["--cor" as string]: cor, ["--d" as string]: `${d}px`, ...(marca ? { ["--marca" as string]: marca } : {}) }}>
        <span className="ob-face ob-costas" />
        <span className="ob-face ob-folhas" />
        <span className="ob-face ob-lombada"><span style={{ fontFamily: SERIFA }}>{titulo}</span></span>
        <span className="ob-face ob-frente">
          <span className="ob-capa" style={{ fontFamily: SERIFA }}>
            <b>{titulo}</b>
            {autoria ? <small>{autoria}</small> : null}
            {/* a capa vem de catálogo aberto (https, conferida no servidor); se não carregar, fica a capa desenhada */}
            {/* eslint-disable-next-line @next/next/no-img-element -- capa de catálogo de fora, sem otimizador */}
            {capaUrl ? <img src={capaUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : null}
          </span>
        </span>
        {progresso > 0 ? <span className="ob-fita" style={{ height: `${Math.round(14 + progresso * 46)}%` }} /> : null}
        {apoios && total ? (
          <span className="ob-selo" aria-hidden>
            {(["conferida", "citada", "contestada"] as const).filter((e) => apoios[e] > 0).map((e) => <i key={e} style={{ color: COR_SUSTENTO[e] }} />)}
          </span>
        ) : null}
      </button>
    </span>
  );
}
