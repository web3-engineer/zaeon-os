"use client";
// PRÉVIA LOCAL da aba Rigor da pesquisa, sem login nem banco: uma pesquisa de exemplo.
import { useEffect, useState } from "react";
import TriagemModule from "@/app/workstation/student/omega/modules/TriagemModule";
import { montarCaminho } from "@/lib/scholar/caminho";
import RigorModule from "@/app/workstation/student/omega/modules/RigorModule";
import type { EvidenceRecord, Paper } from "@/lib/scholar/types";

const p = (id: string, title: string, authors: string[], year: number, extra: Partial<Paper> = {}): Paper => ({ id, title, authors, year, openAccess: true, sources: ["crossref"], doi: `10.1000/${id}`, venue: "Journal of Physiology", ...extra });
const e = (paperId: string, claim: string, verified = true): EvidenceRecord => ({ paperId, claim, quote: "Filtration is driven by hydrostatic pressure across the glomerular capillaries.", locator: { kind: "pdf", page: 4, paragraph: 2 }, confidence: "high", verified, fullTextAvailable: true });
const REFS = [
  p("a", "Renal filtration under pressure: a review", ["Silva, Ana", "Costa, Bruno"], 2021, { license: "cc-by" }),
  p("b", "Renal filtration under pressure: a review", ["Silva, Ana", "Costa, Bruno"], 2020, { venue: "bioRxiv", doi: "10.1101/2020.01.01" }),
  p("c", "Independent replication of glomerular filtration", ["Okafor, Maria", "Pessoa, Joao"], 2023, { license: "cc-by-nc-nd" }),
  p("r", "RETRACTED: Urine is formed only in the glomerulus", ["Falso, F."], 2019),
  p("z", "Tubular reabsorption of sodium", ["Zed, Z."], 2018, { venue: undefined, doi: undefined }),
];
const EV = [e("a", "A filtração no glomérulo acontece por pressão."), e("b", "A filtração no glomérulo acontece por pressão.", false), e("c", "A filtração no glomérulo acontece por pressão."), e("a", "O néfron é a unidade funcional do rim.", false), e("r", "A urina é formada só no glomérulo."), e("c", "A filtração no glomérulo não acontece por pressão.")];

const CAMINHO = montarCaminho({ pergunta: "Como o rim filtra o sangue?", buscas: ["renal glomerular filtration pressure", "kidney filtration mechanism"], area: "fisiologia", catalogos: [{ source: "openalex", count: 9, status: "ok" }, { source: "crossref", count: 6, status: "ok" }, { source: "core", count: 0, status: "rate_limited" }], achados: 15, foraDoAssunto: ["Hepatic blood flow in sheep"], semLeitura: 6, limiteDeLeitura: 4, lidos: [{ titulo: "Renal filtration under pressure: a review", texto: "inteiro" }, { titulo: "Tubular reabsorption of sodium", texto: "resumo" }], citacoes: { tentadas: 6, confirmadas: 4, caidas: 2 } });

export default function PreviaRigor() {
  const [triagem, setTriagem] = useState(false);
  useEffect(() => { setTriagem(new URLSearchParams(window.location.search).get("vista") === "triagem"); }, []);
  return (
    <main className="dark" style={{ position: "fixed", inset: 0, zIndex: 110, overflowY: "auto", background: "#0b0b14", padding: "16px clamp(14px,4vw,40px) 60px" }}>
      <p style={{ margin: "0 0 16px", fontSize: 12, color: "#a3a3c2" }}>Prévia com dados de exemplo. Nada aqui é de uma pesquisa de verdade.</p>
      <div style={{ maxWidth: 860, margin: "0 auto" }}>
        {triagem ? <TriagemModule results={REFS} pergunta="Como o rim filtra o sangue?" /> : <RigorModule references={REFS} evidence={EV} pergunta="Como o rim filtra o sangue?" caminho={CAMINHO} />}
      </div>
    </main>
  );
}
