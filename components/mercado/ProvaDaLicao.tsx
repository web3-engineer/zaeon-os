"use client";
/**
 * ProvaDaLicao — a prova de UM módulo/lição de um curso comprado, corrigida no SERVIDOR (/api/studio/forja/prova).
 * Serve o curso de autor (CursoComprado, cursoId "autor:<id>") e o do estudo revisado (CursoDoEstudo, "estudo:<id>").
 * A tela só mostra certa/errada e a explicação que o servidor devolve; o gabarito nunca chega aqui.
 */
import { useState } from "react";
import type { QuestaoPublica } from "@/lib/quest/prova";
import "./mercado.css";

type Correcao = { acertos: number; total: number; aprovado: boolean; porQuestao: { i: number; certa: boolean; explicacao?: string }[] };
export type ResultadoProva = { aprovados: string[]; completou: boolean };

export default function ProvaDaLicao({ cursoId, noId, prova, unidade = "módulo", onCorrigida }: {
  cursoId: string; noId: string; prova: QuestaoPublica[];
  /** como a tela chama a parte do curso ("módulo" no de autor, "lição" no do estudo) */
  unidade?: "módulo" | "lição";
  onCorrigida: (r: ResultadoProva) => void;
}) {
  const [respostas, setRespostas] = useState<Record<number, { opcao?: number; texto?: string }>>({});
  const [correcao, setCorrecao] = useState<Correcao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const responde = (i: number, v: { opcao?: number; texto?: string }) => setRespostas((r) => ({ ...r, [i]: v }));

  async function enviar() {
    setErro(null); setEnviando(true);
    try {
      const rs = Object.entries(respostas).map(([i, v]) => ({ i: Number(i), ...v }));
      const r = await fetch("/api/studio/forja/prova", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cursoId, noId, respostas: rs }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(j.error ?? "Não consegui corrigir agora."); return; }
      setCorrecao(j.resultado);
      onCorrigida({ aprovados: j.aprovados ?? [], completou: !!j.completou });
    } catch {
      setErro("Não consegui corrigir agora.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      {prova.map((q, i) => {
        const pq = correcao?.porQuestao.find((x) => x.i === i);
        return (
          <div className="mk-q" key={i}>
            <div>{i + 1}. {q.enunciado}</div>
            {q.tipo === "escolha"
              ? q.opcoes.map((o, k) => (
                <label key={k}><input type="radio" name={`${noId}-${i}`} checked={respostas[i]?.opcao === k} onChange={() => responde(i, { opcao: k })} /> {o}</label>
              ))
              : <input className="mk-campo" aria-label={`Resposta ${i + 1}`} value={respostas[i]?.texto ?? ""} onChange={(e) => responde(i, { texto: e.target.value })} />}
            {pq && <div className={pq.certa ? "mk-certa" : "mk-errada"}>{pq.certa ? "certa" : "errada"}{pq.explicacao ? ` — ${pq.explicacao}` : ""}</div>}
          </div>
        );
      })}
      <button type="button" className="mk-btn" disabled={enviando} onClick={() => void enviar()}>Enviar a prova</button>
      {correcao && <div className={correcao.aprovado ? "mk-ok" : "mk-erro"}>{correcao.acertos}/{correcao.total} — {correcao.aprovado ? `aprovado ${unidade === "lição" ? "na lição" : "no módulo"}` : "precisa de 80%: revise e tente de novo"}</div>}
      {erro && <div className="mk-erro">{erro}</div>}
    </>
  );
}
