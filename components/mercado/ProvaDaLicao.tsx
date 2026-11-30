"use client";
/**
 * ProvaDaLicao — a prova de UM módulo/lição de um curso comprado, corrigida no SERVIDOR (/api/studio/forja/prova).
 * Serve o curso de autor (CursoComprado, cursoId "autor:<id>") e o do estudo revisado (CursoDoEstudo, "estudo:<id>").
 * A tela só mostra certa/errada e a explicação que o servidor devolve; o gabarito nunca chega aqui.
 * CONTROLADO: as respostas e a última correção moram no pai (por módulo/lição), então recolher o módulo ou trocar de
 * lição não apaga nada; o pai guarda com `onEstado(f)` (um atualizador, como o do setState).
 */
import { useState } from "react";
import type { QuestaoPublica } from "@/lib/quest/prova";
import "./mercado.css";

type Correcao = { acertos: number; total: number; aprovado: boolean; porQuestao: { i: number; certa: boolean; explicacao?: string }[] };
export type ResultadoProva = { aprovados: string[]; completou: boolean };
type Resposta = { opcao?: number; texto?: string };
/** o que o pai guarda de cada prova: as respostas (enviadas ou não) e a última correção */
export type EstadoProva = { respostas: Record<number, Resposta>; correcao: Correcao | null };
export const PROVA_VAZIA: EstadoProva = { respostas: {}, correcao: null };

/** o estado das provas por módulo/lição, pro pai: `[de(id), muda(id)]` */
export function useEstadosDaProva() {
  const [estados, setEstados] = useState<Record<string, EstadoProva>>({});
  const de = (id: string) => estados[id] ?? PROVA_VAZIA;
  const muda = (id: string) => (f: (e: EstadoProva) => EstadoProva) => setEstados((t) => ({ ...t, [id]: f(t[id] ?? PROVA_VAZIA) }));
  return [de, muda] as const;
}

export default function ProvaDaLicao({ cursoId, noId, prova, unidade = "módulo", estado, onEstado, onCorrigida }: {
  cursoId: string; noId: string; prova: QuestaoPublica[];
  /** como a tela chama a parte do curso ("módulo" no de autor, "lição" no do estudo) */
  unidade?: "módulo" | "lição";
  estado: EstadoProva;
  onEstado: (f: (e: EstadoProva) => EstadoProva) => void;
  onCorrigida: (r: ResultadoProva) => void;
}) {
  const { respostas, correcao } = estado;
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const responde = (i: number, v: Resposta) => onEstado((e) => ({ ...e, respostas: { ...e.respostas, [i]: v } }));

  async function enviar() {
    setErro(null); setEnviando(true);
    try {
      const rs = Object.entries(respostas).map(([i, v]) => ({ i: Number(i), ...v }));
      const r = await fetch("/api/studio/forja/prova", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cursoId, noId, respostas: rs }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(j.error ?? "Não consegui corrigir agora."); return; }
      onEstado((e) => ({ ...e, correcao: j.resultado }));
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
