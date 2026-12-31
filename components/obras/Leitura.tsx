"use client";
/**
 * LEITURA — a obra aberta DENTRO da Zaeon. À esquerda, os trechos em que as memórias da pessoa se apoiam; tocar num
 * deles leva o leitor à página do trecho. À direita, o PDF livre da obra, pelo proxy da casa (/api/ai/scholar/pdf, com
 * login e guarda contra endereço interno). Obra sem cópia livre: os trechos continuam aqui e a fonte abre em outra aba.
 */
import { useEffect, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import LiquidGlassButton from "@/components/ui/LiquidGlassButton";
import { ROTULO_SUSTENTO } from "@/lib/obras/grafo";
import type { Ligacao, Obra } from "@/lib/obras/tipos";
import { COR_SUSTENTO, SERIFA, T } from "./estilo";

type Apoio = Omit<Ligacao, "userId">;
type Estado = { fase: "carregando" } | { fase: "erro"; recado: string } | { fase: "pronto"; obra: Obra; apoios: Apoio[] };

const autoria = (o: Obra): string => [o.autores.length > 2 ? `${o.autores[0]} et al.` : o.autores.join(" e "), o.ano ? String(o.ano) : "", o.veiculo ?? ""].filter(Boolean).join(", ");
/** a fonte, fora da Zaeon: a leitura livre, depois o DOI, depois a página */
export const fonteDe = (o: Obra): string | undefined => o.lerUrl ?? o.pdfUrl ?? (o.doi ? `https://doi.org/${o.doi}` : o.url);
/** o endereço do PDF dentro da casa, já na página pedida */
export const pdfNaCasa = (pdfUrl: string, pagina?: number): string =>
  `/api/ai/scholar/pdf?url=${encodeURIComponent(pdfUrl)}${pagina && pagina > 0 ? `#page=${Math.floor(pagina)}` : ""}`;
/** os trechos na ordem do livro: primeiro os que têm página, da menor para a maior */
export const naOrdemDoLivro = (apoios: Apoio[]): Apoio[] =>
  [...apoios].sort((a, b) => (a.localizador?.pagina ?? Infinity) - (b.localizador?.pagina ?? Infinity));

export default function Leitura({ obraId, dados }: { obraId: string; dados?: { obra: Obra; apoios: Apoio[] } }) {
  const [e, setE] = useState<Estado>(dados ? { fase: "pronto", ...dados } : { fase: "carregando" });
  const [pagina, setPagina] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (dados) return;
    let vivo = true;
    fetch(`/api/obras/${obraId}`).then(async (r) => {
      if (!vivo) return;
      if (r.status === 401) return setE({ fase: "erro", recado: "Entre na sua conta para ler esta obra." });
      if (r.status === 404) return setE({ fase: "erro", recado: "Esta obra não está na sua biblioteca." });
      if (!r.ok) return setE({ fase: "erro", recado: "A obra não respondeu agora. Tente de novo em instantes." });
      const d = await r.json();
      setE({ fase: "pronto", obra: d.obra, apoios: d.apoios ?? [] });
    }).catch(() => vivo && setE({ fase: "erro", recado: "Sem conexão. Confira a internet e tente de novo." }));
    return () => { vivo = false; };
  }, [obraId, dados]);

  if (e.fase !== "pronto") {
    return <div role="status" style={{ minHeight: "60vh", display: "grid", placeItems: "center", color: T.suave, fontSize: 15, padding: 24, textAlign: "center" }}>{e.fase === "carregando" ? "Abrindo a obra…" : e.recado}</div>;
  }
  const { obra } = e, apoios = naOrdemDoLivro(e.apoios), fonte = fonteDe(obra);
  return (
    <div style={{ maxWidth: 1500, margin: "0 auto", padding: "20px clamp(14px, 3vw, 32px) 40px", color: T.tinta }}>
      <style dangerouslySetInnerHTML={{ __html: ".ob-leitura{display:grid;gap:18px;grid-template-columns:minmax(0,1fr)}@media(min-width:1000px){.ob-leitura{grid-template-columns:380px minmax(0,1fr);align-items:start}}" }} />
      <a href="/biblioteca" style={{ color: T.suave, fontSize: 13, textDecoration: "underline", textUnderlineOffset: 3 }}>Voltar à biblioteca</a>
      <h1 style={{ fontFamily: SERIFA, fontSize: "clamp(24px, 3vw, 34px)", fontWeight: 500, lineHeight: 1.15, margin: "10px 0 0" }}>{obra.titulo}</h1>
      <p style={{ margin: "6px 0 18px", fontSize: 13.5, color: T.suave }}>{autoria(obra)}</p>

      <div className="ob-leitura">
        <GlassPanel variant="shell" as="section" aria-label="Trechos em que você se apoia" style={{ padding: 18, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 13, fontWeight: 500, color: T.suave }}>{apoios.length === 0 ? "Nenhuma memória sua se apoia nesta obra ainda" : apoios.length === 1 ? "O trecho em que você se apoia" : `Os ${apoios.length} trechos em que você se apoia`}</h2>
          <ol style={{ listStyle: "none", margin: "12px 0 0", padding: 0, display: "grid", gap: 12 }}>
            {apoios.map((a, i) => {
              const p = a.localizador?.pagina, vai = Boolean(obra.pdfUrl && p);
              const corpo = (
                <>
                  {a.trecho ? <span style={{ display: "block", fontFamily: SERIFA, fontSize: 14.5, lineHeight: 1.5, color: "#ded9c9" }}>“{a.trecho}”</span> : null}
                  <span style={{ display: "block", marginTop: a.trecho ? 6 : 0, fontSize: 13.5, lineHeight: 1.45 }}>{a.afirmacao}</span>
                  <span style={{ display: "block", marginTop: 4, fontSize: 12, color: T.fraca }}>{[p ? `página ${p}` : "", a.localizador?.secao ?? "", ROTULO_SUSTENTO[a.estado]].filter(Boolean).join(" · ")}</span>
                </>
              );
              const caixa = { display: "block", width: "100%", textAlign: "left" as const, background: pagina === p && vai ? "rgba(255,255,255,0.07)" : "transparent", border: 0, borderLeft: `2px solid ${COR_SUSTENTO[a.estado]}`, padding: "4px 0 4px 12px", color: T.tinta };
              return (
                <li key={a.id ?? i}>
                  {vai ? <button type="button" onClick={() => setPagina(p)} aria-label={`Ir à página ${p}`} style={{ ...caixa, cursor: "pointer" }}>{corpo}</button> : <div style={caixa}>{corpo}</div>}
                </li>
              );
            })}
          </ol>
        </GlassPanel>

        <GlassPanel variant="shell" as="section" aria-label="A obra" style={{ padding: 0, minWidth: 0, overflow: "hidden" }}>
          {obra.pdfUrl ? (
            <>
              <iframe key={pagina ?? 0} title={obra.titulo} src={pdfNaCasa(obra.pdfUrl, pagina)} style={{ display: "block", width: "100%", height: "min(82vh, 1100px)", border: 0, background: "#1b1b22" }} />
              {fonte ? <p style={{ margin: 0, padding: "10px 16px", fontSize: 12.5, color: T.fraca }}>Se a obra não aparecer acima, <a href={fonte} target="_blank" rel="noopener noreferrer" style={{ color: T.suave }}>abra na fonte</a>.</p> : null}
            </>
          ) : (
            <div style={{ padding: 28 }}>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: T.suave, maxWidth: "52ch" }}>
                Esta obra não tem uma cópia livre em PDF, então ela não abre aqui dentro. Os trechos em que você se apoia continuam ao lado.
              </p>
              {fonte ? <a href={fonte} target="_blank" rel="noopener noreferrer" style={{ display: "inline-block", marginTop: 16, textDecoration: "none" }}><LiquidGlassButton tom="destaque" superficie="escura">Abrir na fonte</LiquidGlassButton></a> : null}
            </div>
          )}
        </GlassPanel>
      </div>
    </div>
  );
}
