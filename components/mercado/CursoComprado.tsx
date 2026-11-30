"use client";
/**
 * CursoComprado — o curso de autor que a pessoa comprou: os módulos (estudo em markdown) e a prova de cada um, corrigida
 * no SERVIDOR (/api/studio/forja/prova, cursoId "autor:<id>"). Ao concluir todos, a credencial do curso sai na Solana.
 */
import { useEffect, useState } from "react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import type { QuestaoPublica } from "@/lib/quest/prova";
import "./mercado.css";

type Modulo = { id: string; titulo: string; estudo?: string; prova?: QuestaoPublica[] };
type Curso = { slug: string; titulo: string; cursoId: string; trilha: string; modulos: Modulo[] };
type Correcao = { acertos: number; total: number; aprovado: boolean; porQuestao: { i: number; certa: boolean; explicacao?: string }[] };

export default function CursoComprado({ slug, onFechar }: { slug: string; onFechar: () => void }) {
  const [curso, setCurso] = useState<Curso | null>(null);
  const [aprovados, setAprovados] = useState<string[]>([]);
  const [aberto, setAberto] = useState<string | null>(null);
  const [respostas, setRespostas] = useState<Record<string, Record<number, { opcao?: number; texto?: string }>>>({});
  const [correcao, setCorrecao] = useState<Record<string, Correcao>>({});
  const [completou, setCompletou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    void fetch(`/api/mercado/cursos/${slug}`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro("Não consegui abrir o curso."); return; }
      setCurso(j.curso); setAprovados(j.aprovados ?? []); setAberto(j.curso.modulos[0]?.id ?? null);
    });
  }, [slug]);

  const responde = (noId: string, i: number, v: { opcao?: number; texto?: string }) =>
    setRespostas((r) => ({ ...r, [noId]: { ...(r[noId] ?? {}), [i]: v } }));

  async function enviar(m: Modulo) {
    if (!curso) return;
    setErro(null);
    const rs = Object.entries(respostas[m.id] ?? {}).map(([i, v]) => ({ i: Number(i), ...v }));
    const r = await fetch("/api/studio/forja/prova", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cursoId: curso.cursoId, noId: m.id, respostas: rs }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(j.error ?? "Não consegui corrigir agora."); return; }
    setCorrecao((c) => ({ ...c, [m.id]: j.resultado }));
    setAprovados(j.aprovados ?? []);
    if (j.completou) setCompletou(true);
  }

  return (
    <div className="mk-fundo" role="dialog" aria-modal="true" aria-label={curso?.titulo ?? "Curso"} onClick={onFechar}>
      <div className="mk-caixa mk-larga" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mk-fechar" onClick={onFechar} aria-label="Fechar">✕</button>
        {!curso ? <p className="mk-sub">{erro ?? "Abrindo o curso…"}</p> : (
          <>
            <div className="mk-rot">Curso de autor verificado em {curso.trilha} · {aprovados.length}/{curso.modulos.length} módulos</div>
            <h3 className="mk-titulo">{curso.titulo}</h3>
            {completou && <div className="mk-ok">Curso concluído 🎉 Sua credencial de conclusão está sendo emitida na Solana.</div>}
            {curso.modulos.map((m) => {
              const feito = aprovados.includes(m.id);
              const c = correcao[m.id];
              return (
                <div className="mk-mod" key={m.id}>
                  <h4 style={{ cursor: "pointer" }} onClick={() => setAberto(aberto === m.id ? null : m.id)}>{feito ? "✓ " : ""}{m.titulo}</h4>
                  {aberto === m.id && m.estudo && (
                    <>
                      <ChatMarkdown text={m.estudo} />
                      {(m.prova ?? []).map((q, i) => {
                        const pq = c?.porQuestao.find((x) => x.i === i);
                        return (
                          <div className="mk-q" key={i}>
                            <div>{i + 1}. {q.enunciado}</div>
                            {q.tipo === "escolha"
                              ? q.opcoes.map((o, k) => (
                                <label key={k}><input type="radio" name={`${m.id}-${i}`} checked={respostas[m.id]?.[i]?.opcao === k} onChange={() => responde(m.id, i, { opcao: k })} /> {o}</label>
                              ))
                              : <input className="mk-campo" aria-label={`Resposta ${i + 1}`} value={respostas[m.id]?.[i]?.texto ?? ""} onChange={(e) => responde(m.id, i, { texto: e.target.value })} />}
                            {pq && <div className={pq.certa ? "mk-certa" : "mk-errada"}>{pq.certa ? "certa" : "errada"}{pq.explicacao ? ` — ${pq.explicacao}` : ""}</div>}
                          </div>
                        );
                      })}
                      <button type="button" className="mk-btn" onClick={() => void enviar(m)}>Enviar a prova</button>
                      {c && <div className={c.aprovado ? "mk-ok" : "mk-erro"}>{c.acertos}/{c.total} — {c.aprovado ? "aprovado no módulo" : "precisa de 80%: revise e tente de novo"}</div>}
                    </>
                  )}
                </div>
              );
            })}
            {erro && <div className="mk-erro">{erro}</div>}
          </>
        )}
      </div>
    </div>
  );
}
