"use client";
/** Notas de margem da leitura (lib/obras/notasDeMargem): presas à página, guardadas só neste aparelho. Fechado por padrão. */
import { useEffect, useState } from "react";
import { MAX_TEXTO, chaveDasNotas, lerNotas, notasEmMarkdown, porNota, resumoDasNotas, tirarNota, type NotaDeMargem } from "@/lib/obras/notasDeMargem";

type Tintas = { folha: string; tinta: string; suave: string; linha: string };
export default function NotasDeMargem({ obraId, titulo, pagina, irPara, c }: { obraId: string; titulo: string; pagina?: number; irPara?: (p: number) => void; c: Tintas }) {
  const [notas, setNotas] = useState<NotaDeMargem[]>([]), [texto, setTexto] = useState(""), [recado, setRecado] = useState("");
  useEffect(() => { try { setNotas(lerNotas(window.localStorage.getItem(chaveDasNotas(obraId)))); } catch { setNotas([]); } }, [obraId]);
  const guardar = (n: NotaDeMargem[]) => {
    setNotas(n);
    try { if (n.length) window.localStorage.setItem(chaveDasNotas(obraId), JSON.stringify(n)); else window.localStorage.removeItem(chaveDasNotas(obraId)); setRecado(""); }
    catch { setRecado("Este navegador não deixou guardar: a nota vale só nesta visita."); }
  };
  const por = () => { const n = porNota(notas, texto, pagina ?? null); if (n.length === notas.length) return; guardar(n); setTexto(""); };
  const copiar = async () => { try { await navigator.clipboard.writeText(notasEmMarkdown(titulo, notas)); setRecado("Notas copiadas."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  const bt = { minHeight: 34, borderRadius: 10, border: `1px solid ${c.linha}`, background: "transparent", color: c.tinta, padding: "0 12px", fontSize: 13, cursor: "pointer" } as const;
  return (
    <details data-notas-de-margem style={{ marginTop: 14, color: c.tinta }}>
      <summary style={{ cursor: "pointer", fontSize: 13.5, color: c.suave, width: "fit-content" }}>Minhas notas{notas.length ? ` (${notas.length})` : ""}</summary>
      <div style={{ marginTop: 10, maxWidth: "68ch" }}>
        <label style={{ display: "grid", gap: 6, fontSize: 13, color: c.suave }}>
          {pagina ? `Nota para a página ${pagina}` : "Nova nota"}
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={MAX_TEXTO} style={{ borderRadius: 10, border: `1px solid ${c.linha}`, background: c.folha, color: c.tinta, padding: "8px 10px", fontSize: 14, lineHeight: 1.5, resize: "vertical" }} />
        </label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          <button type="button" style={bt} onClick={por} disabled={!texto.trim()}>Guardar a nota</button>
          {notas.length ? <button type="button" style={bt} onClick={() => void copiar()}>Copiar todas</button> : null}
        </div>
        <p role="status" style={{ margin: "10px 0 0", fontSize: 13, color: c.suave }}>{resumoDasNotas(notas)}</p>
        {notas.length ? (
          <ul data-notas style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "grid", gap: 10 }}>
            {notas.map((n) => (
              <li key={n.id} style={{ borderLeft: `2px solid ${c.linha}`, paddingLeft: 10 }}>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{n.texto}</p>
                <p style={{ margin: "4px 0 0", display: "flex", flexWrap: "wrap", gap: 10, fontSize: 12.5, color: c.suave }}>
                  {n.pagina ? (irPara ? <button type="button" onClick={() => irPara(n.pagina!)} style={{ background: "none", border: 0, padding: 0, color: "inherit", textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer", fontSize: "inherit" }}>página {n.pagina}</button> : <span>página {n.pagina}</span>) : <span>sem página</span>}
                  <button type="button" onClick={() => guardar(tirarNota(notas, n.id))} aria-label={`Apagar a nota${n.pagina ? ` da página ${n.pagina}` : ""}`} style={{ background: "none", border: 0, padding: 0, color: "inherit", textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer", fontSize: "inherit" }}>apagar</button>
                </p>
              </li>
            ))}
          </ul>
        ) : null}
        <p style={{ margin: "10px 0 0", fontSize: 12.5, color: c.suave }}>As notas ficam só neste aparelho e neste navegador; em outro aparelho elas não aparecem.</p>
        <p aria-live="polite" style={{ margin: "4px 0 0", fontSize: 12.5, color: c.suave }}>{recado}</p>
      </div>
    </details>
  );
}
