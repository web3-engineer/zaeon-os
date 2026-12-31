"use client";
/**
 * A BIBLIOTECA: os livros de fato. Estantes por prateleira, busca, "continuar lendo" (o aparelho lembra a última obra
 * aberta) e, ao tocar num livro, a ficha dele com o caminho para a leitura. A memória dos agentes mora em outro lugar
 * (components/obras/Memoria); aqui ela só aparece como um número na ficha ("N memórias suas se apoiam nesta obra").
 * Não busca nada: recebe a estante pronta (a página viva usa BibliotecaViva; a prévia, dados de exemplo).
 */
import { useEffect, useMemo, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import LiquidGlassButton from "@/components/ui/LiquidGlassButton";
import { NOME_FORMA, type Forma } from "@/lib/obras/formas";
import { NOME_PRATELEIRA, PRATELEIRAS, type EstadoLigacao, type LivroNaEstante, type Prateleira } from "@/lib/obras/tipos";
import Livro from "./Livro";
import { lerUltimaLeitura, type UltimaLeitura } from "./leituraPrefs";
import { COR_SUSTENTO, CSS_OBRAS, SERIFA, T } from "./estilo";

type Props = {
  livros: LivroNaEstante[];
  hrefMemoria?: string;
  hrefLer?: (obraId: string) => string;
  aoMover?: (obraId: string, prateleira: Prateleira) => void;
  aoTirar?: (obraId: string) => void;
};

const autoria = (o: { autores: string[]; ano?: number }): string =>
  [o.autores.length > 2 ? `${o.autores[0]} et al.` : o.autores.join(" e "), o.ano ? String(o.ano) : ""].filter(Boolean).join(", ");
const fonteDe = (o: LivroNaEstante): string | undefined => o.lerUrl ?? o.pdfUrl ?? (o.doi ? `https://doi.org/${o.doi}` : o.url);
const ESTADO_OBRA = { identificada: "Achada em catálogo", declarada: "Citada pela IA, ainda sem registro em catálogo", retratada: "Retratada pela revista" } as const;
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** A busca da estante: todas as palavras digitadas precisam estar no título, na autoria ou em onde saiu. */
export function casa(l: LivroNaEstante, busca: string): boolean {
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean);
  if (!palavras.length) return true;
  const onde = semAcento([l.titulo, l.autores.join(" "), l.veiculo ?? "", l.ano ? String(l.ano) : ""].join(" "));
  return palavras.every((p) => onde.includes(p));
}

const PILULA = { border: `1px solid ${T.linha}`, borderRadius: 999, padding: "7px 14px", color: T.tinta, fontSize: 13, textDecoration: "none", background: "rgba(255,255,255,0.04)" } as const;

export default function Estantes({ livros, hrefMemoria = "/memoria", hrefLer = (id) => `/biblioteca/ler/${id}`, aoMover, aoTirar }: Props) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  // o aparelho lembra a última obra aberta no leitor (lido depois de montar, para o servidor e o navegador concordarem)
  const [ultima, setUltima] = useState<UltimaLeitura | null>(null);
  useEffect(() => setUltima(lerUltimaLeitura()), []);

  const achados = useMemo(() => livros.filter((l) => casa(l, busca)), [livros, busca]);
  const livro = aberto ? livros.find((l) => l.id === aberto) : undefined;
  const continuar = ultima ? livros.find((l) => l.id === ultima.id) : livros.find((l) => l.prateleira === "lendo");
  const apoios = livro ? livro.apoios.conferida + livro.apoios.citada + livro.apoios.contestada : 0;

  return (
    <div style={{ color: T.tinta, maxWidth: 1240, margin: "0 auto", padding: "clamp(18px,4vw,40px) clamp(14px,3vw,28px) 80px" }}>
      <style dangerouslySetInnerHTML={{ __html: CSS_OBRAS }} />

      <header style={{ marginBottom: 8, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <h1 style={{ fontFamily: SERIFA, fontSize: "clamp(28px,5vw,44px)", fontWeight: 500, lineHeight: 1.05, margin: 0, letterSpacing: "-0.01em" }}>Biblioteca</h1>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {livros.length > 6 ? (
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: T.suave }}>
              Buscar
              <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ ...PILULA, width: "min(220px, 50vw)", outlineOffset: 2 }} />
            </label>
          ) : null}
          <a href={hrefMemoria} style={PILULA}>Memória</a>
        </div>
      </header>

      {livros.length === 0 ? (
        <GlassPanel variant="shell" style={{ padding: "36px 28px", maxWidth: 560, marginTop: 20 }}>
          <p style={{ margin: 0, fontSize: 16 }}>A sua estante ainda está vazia.</p>
          <p style={{ margin: "8px 0 0", color: T.suave, fontSize: 14, lineHeight: 1.5 }}>Peça um livro à Aura no chat e toque em “Guardar na estante”. As obras que os seus estudos e pesquisas citam também chegam aqui sozinhas.</p>
        </GlassPanel>
      ) : (
        <div className={`ob-grade${livro ? " ob-com-painel" : ""}`} style={{ marginTop: 14 }}>
          <div style={{ minWidth: 0 }}>
            {continuar && !busca ? (
              <a href={hrefLer(continuar.id!)} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14, textDecoration: "none", color: T.tinta, padding: "14px 18px", borderRadius: 16, border: `1px solid ${T.linha}`, background: "rgba(255,255,255,0.04)" }}>
                <span aria-hidden style={{ width: 10, height: 38, borderRadius: 3, background: continuar.capaCor, flex: "none" }} />
                <span style={{ minWidth: 0, flex: "1 1 220px" }}>
                  <span style={{ display: "block", fontSize: 12.5, color: T.suave }}>Continuar lendo</span>
                  <span style={{ display: "block", fontFamily: SERIFA, fontSize: 18, lineHeight: 1.25 }}>{continuar.titulo}</span>
                </span>
                {continuar.progresso > 0 ? <span style={{ fontSize: 12.5, color: T.suave, fontVariantNumeric: "tabular-nums" }}>{Math.round(continuar.progresso * 100)}% lido</span> : null}
              </a>
            ) : null}

            {busca && !achados.length ? <p role="status" style={{ margin: "26px 0 0", color: T.suave, fontSize: 14.5 }}>Nenhum livro da sua estante combina com “{busca}”.</p> : null}

            {PRATELEIRAS.map((p) => {
              const daqui = achados.filter((l) => l.prateleira === p);
              if (!daqui.length) return null;
              return (
                <section key={p} aria-label={NOME_PRATELEIRA[p]} style={{ marginTop: 36 }}>
                  <h2 style={{ margin: 0, fontSize: 15, fontWeight: 500, color: T.suave }}>{NOME_PRATELEIRA[p]} <span style={{ color: T.fraca }}>{daqui.length}</span></h2>
                  <div className="ob-prateleira">
                    {daqui.map((l) => (
                      <Livro key={l.id} titulo={l.titulo} autoria={autoria(l)} cor={l.capaCor} capaUrl={l.capaUrl} paginas={l.paginas} progresso={l.progresso}
                        apoios={l.apoios as Record<EstadoLigacao, number>} escolhido={aberto === l.id} onClick={() => setAberto(aberto === l.id ? null : l.id!)} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>

          {livro ? (
            <GlassPanel variant="shell" as="aside" aria-label="A obra escolhida" aria-live="polite" style={{ padding: 22, minWidth: 0, position: "sticky", top: 16 }}>
              <button type="button" aria-label="Fechar" onClick={() => setAberto(null)} style={{ position: "absolute", top: 10, right: 12, background: "none", border: 0, color: T.fraca, fontSize: 18, lineHeight: 1, cursor: "pointer", padding: 4 }}>×</button>
              <h2 style={{ fontFamily: SERIFA, fontSize: 22, fontWeight: 500, lineHeight: 1.2, margin: 0, paddingRight: 18 }}>{livro.titulo}</h2>
              <p style={{ margin: "6px 0 0", fontSize: 13, color: T.suave }}>{[autoria(livro), livro.veiculo].filter(Boolean).join(" · ")}</p>
              <p style={{ margin: "10px 0 0", fontSize: 12.5, color: livro.estado === "retratada" ? COR_SUSTENTO.contestada : livro.estado === "identificada" ? COR_SUSTENTO.conferida : COR_SUSTENTO.citada }}>
                {ESTADO_OBRA[livro.estado]}{livro.catalogos.length ? ` (${livro.catalogos.join(", ")})` : ""}
              </p>
              <dl style={{ margin: "12px 0 0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", fontSize: 12.5, color: T.suave }}>
                {livro.paginas ? <><dt>Páginas</dt><dd style={{ margin: 0, color: T.tinta }}>{livro.paginas}</dd></> : null}
                {livro.licenca ? <><dt>Licença</dt><dd style={{ margin: 0, color: T.tinta }}>{livro.licenca}</dd></> : null}
                {livro.progresso > 0 ? <><dt>Lido</dt><dd style={{ margin: 0, color: T.tinta }}>{Math.round(livro.progresso * 100)}%</dd></> : null}
              </dl>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, margin: "18px 0 0", alignItems: "center" }}>
                <a href={hrefLer(livro.id!)} style={{ textDecoration: "none" }}><LiquidGlassButton tom="destaque" superficie="escura">{livro.progresso > 0 ? "Continuar a leitura" : "Ler"}</LiquidGlassButton></a>
                {fonteDe(livro) ? <a href={fonteDe(livro)} target="_blank" rel="noopener noreferrer" style={{ color: T.suave, fontSize: 12.5, textUnderlineOffset: 3 }}>Abrir na fonte</a> : null}
              </div>
              {/* as outras formas de estudar a mesma obra, todas dentro do leitor */}
              <div role="group" aria-label="Outras formas de estudar esta obra" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "14px 0 0" }}>
                {(["ouvir", "podcast", "video"] as Forma[]).map((f) => (
                  <a key={f} href={`${hrefLer(livro.id!)}${hrefLer(livro.id!).includes("?") ? "&" : "?"}modo=${f}`} style={{ ...PILULA, fontSize: 12.5, padding: "6px 12px" }}>{NOME_FORMA[f]}</a>
                ))}
              </div>

              {apoios ? (
                <p style={{ margin: "18px 0 0", fontSize: 13, color: T.suave, lineHeight: 1.5 }}>
                  {apoios === 1 ? "Uma memória sua se apoia nesta obra." : `${apoios} memórias suas se apoiam nesta obra.`}{" "}
                  <a href={hrefMemoria} style={{ color: T.tinta, textUnderlineOffset: 3 }}>Ver na Memória</a>
                </p>
              ) : null}

              {aoMover || aoTirar ? (
                <div style={{ margin: "18px 0 0", paddingTop: 14, borderTop: `1px solid ${T.linha}`, display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
                  {aoMover ? (
                    <label style={{ fontSize: 12.5, color: T.suave, display: "inline-flex", alignItems: "center", gap: 6 }}>
                      Prateleira
                      <select value={livro.prateleira} onChange={(e) => aoMover(livro.id!, e.target.value as Prateleira)}
                        style={{ background: "rgba(255,255,255,0.06)", color: T.tinta, border: `1px solid ${T.linha}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5 }}>
                        {PRATELEIRAS.map((p) => <option key={p} value={p} style={{ color: "#111" }}>{NOME_PRATELEIRA[p]}</option>)}
                      </select>
                    </label>
                  ) : null}
                  {aoTirar ? <button type="button" onClick={() => { aoTirar(livro.id!); setAberto(null); }} style={{ background: "none", border: 0, color: T.fraca, fontSize: 12.5, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}>Tirar da estante</button> : null}
                </div>
              ) : null}
            </GlassPanel>
          ) : null}
        </div>
      )}
    </div>
  );
}
