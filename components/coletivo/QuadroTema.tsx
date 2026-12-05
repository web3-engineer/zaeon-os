"use client";
/**
 * QuadroTema — o quadro do tema em foco: os blocos que a IA montou (grade de 1–3 colunas, folha branca) e, embaixo, o
 * que a turma acrescentou (notas, trechos fixados da conversa), com autor. Qualquer um da sala escreve uma nota.
 */
import { useCallback, useEffect, useState } from "react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import { linksDeBusca, type Bloco } from "@/lib/coletivo/quadro";
import type { ApiColetivo, BlocoTurma } from "./api";
import { P } from "./estilo";

const cls = (largura: number) => (largura === 3 ? "zc-l3" : largura === 2 ? "zc-l2" : "zc-l1");

function CartaoBloco({ b }: { b: Bloco }) {
  return (
    <article className={`${cls(b.largura)} rounded-[10px] border p-3`} style={{ borderColor: P.linha, background: P.papel }}>
      <h3 className="mb-1.5 text-[13px] font-semibold" style={{ color: P.tinta }}>{b.titulo}</h3>
      {b.texto && <p className="text-[13.5px] leading-relaxed" style={{ color: P.tinta }}>{b.texto}</p>}
      {b.itens && (
        <ul className="list-disc space-y-1 pl-4 text-[13px] leading-snug" style={{ color: P.tinta }}>
          {b.itens.map((i) => <li key={i}>{i}</li>)}
        </ul>
      )}
      {b.pergunta && (
        <>
          <p className="text-[13.5px] leading-relaxed" style={{ color: P.tinta }}>{b.pergunta}</p>
          <details className="mt-2 text-[13px]">
            <summary className="zc-foco cursor-pointer font-semibold" style={{ color: P.caneta }}>Ver a resposta</summary>
            <p className="mt-1 leading-relaxed" style={{ color: P.suave }}>{b.resposta}</p>
          </details>
        </>
      )}
      {b.mermaid && <div className="text-[13px]"><ChatMarkdown text={"```mermaid\n" + b.mermaid + "\n```"} /></div>}
      {b.termos && (
        <ul className="space-y-1 text-[13px]">
          {linksDeBusca(b.termos).map((l) => (
            <li key={l.url}><a className="zc-foco underline underline-offset-2" style={{ color: P.caneta }} href={l.url} target="_blank" rel="noopener noreferrer">{l.rotulo}</a></li>
          ))}
        </ul>
      )}
    </article>
  );
}

export default function QuadroTema({ api, nodeId, tema }: { api: ApiColetivo; nodeId: string; tema: string }) {
  const [dados, setDados] = useState<{ blocos: Bloco[]; daTurma: BlocoTurma[]; gerado: boolean } | null | "erro">(null);
  const [nota, setNota] = useState("");
  const [largura, setLargura] = useState(1);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const d = await api.quadro(nodeId);
    setDados(d ?? "erro");
  }, [api, nodeId]);
  useEffect(() => { setDados(null); void carregar(); }, [carregar]);

  const escrever = async () => {
    const t = nota.trim();
    if (!t || salvando) return;
    setSalvando(true);
    const ok = await api.acrescentar(nodeId, "nota", t, largura);
    setSalvando(false);
    if (ok) { setNota(""); void carregar(); }
  };

  if (dados === null) return <p role="status" className="p-6 text-[13px]" style={{ color: P.suave }}>Montando o quadro de {tema}…</p>;
  if (dados === "erro") {
    return (
      <p role="alert" className="p-6 text-[13px]" style={{ color: P.suave }}>
        Não consegui abrir o quadro agora.{" "}
        <button type="button" onClick={() => void carregar()} className="zc-foco font-semibold underline">Tentar de novo</button>
      </p>
    );
  }
  return (
    <div className="space-y-6 p-4 sm:p-6">
      {dados.blocos.length > 0 ? (
        <section aria-label={`Quadro de ${tema}`} className="zc-grade">
          {dados.blocos.map((b) => <CartaoBloco key={b.id} b={b} />)}
        </section>
      ) : (
        <p className="text-[13px]" style={{ color: P.suave }}>O quadro deste tema ainda não ficou pronto. Enquanto isso, a conversa já sabe o tema.</p>
      )}

      <section aria-label="Da turma">
        <h2 className="mb-2 text-[13px] font-semibold" style={{ color: P.suave }}>Da turma</h2>
        {dados.daTurma.length > 0 && (
          <div className="zc-grade mb-3">
            {dados.daTurma.map((b) => (
              <article key={b.id} className={`${cls(b.largura)} rounded-[10px] border p-3`} style={{ borderColor: P.linha, background: b.tipo === "nota" ? "#fffbea" : P.papel }}>
                <p className="mb-1 text-[11.5px]" style={{ color: P.suave }}>{b.tipo === "nota" ? "Nota" : "Da conversa"} · {b.autor}</p>
                <div className="text-[13px] leading-relaxed" style={{ color: P.tinta }}><ChatMarkdown text={b.conteudo} /></div>
              </article>
            ))}
          </div>
        )}
        <div className="rounded-[10px] border p-3" style={{ borderColor: P.linha, background: P.papel }}>
          <label htmlFor="zc-nota" className="mb-1 block text-[12px] font-semibold" style={{ color: P.suave }}>Escrever uma nota pra turma</label>
          <textarea
            id="zc-nota" value={nota} onChange={(e) => setNota(e.target.value)} rows={2} maxLength={4000}
            className="zc-foco w-full resize-y rounded-[6px] border p-2 text-[13px]" style={{ borderColor: P.linha, color: P.tinta }}
            placeholder="Ex.: isso cai na prova; um exemplo que me ajudou…"
          />
          <div className="mt-2 flex items-center gap-2">
            <label className="text-[12px]" style={{ color: P.suave }}>
              Largura{" "}
              <select value={largura} onChange={(e) => setLargura(Number(e.target.value))} className="zc-foco rounded border px-1 py-0.5" style={{ borderColor: P.linha }}>
                <option value={1}>1 coluna</option><option value={2}>2 colunas</option><option value={3}>3 colunas</option>
              </select>
            </label>
            <button type="button" onClick={() => void escrever()} disabled={!nota.trim() || salvando} className="zc-foco ml-auto rounded-[6px] px-3 py-1 text-[13px] font-semibold text-white disabled:opacity-40" style={{ background: P.caneta }}>
              {salvando ? "Salvando…" : "Pôr no quadro"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
