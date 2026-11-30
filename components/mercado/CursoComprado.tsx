"use client";
/**
 * CursoComprado — o curso de autor que a pessoa comprou: os módulos (estudo em markdown) e a prova de cada um, corrigida
 * no SERVIDOR (/api/studio/forja/prova, cursoId "autor:<id>"). Ao concluir todos, a credencial do curso sai na Solana.
 */
import { useEffect, useState } from "react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import type { QuestaoPublica } from "@/lib/quest/prova";
import ProvaDaLicao, { useEstadosDaProva } from "./ProvaDaLicao";
import "./mercado.css";

type Modulo = { id: string; titulo: string; estudo?: string; prova?: QuestaoPublica[] };
type Curso = { slug: string; titulo: string; cursoId: string; trilha: string; modulos: Modulo[] };

export default function CursoComprado({ slug, onFechar }: { slug: string; onFechar: () => void }) {
  const [curso, setCurso] = useState<Curso | null>(null);
  const [aprovados, setAprovados] = useState<string[]>([]);
  const [aberto, setAberto] = useState<string | null>(null);
  const [completou, setCompletou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // as respostas e a última correção de cada módulo ficam aqui: recolher o módulo não apaga
  const [provaDe, mudaProva] = useEstadosDaProva();

  useEffect(() => {
    void fetch(`/api/mercado/cursos/${slug}`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro("Não consegui abrir o curso."); return; }
      setCurso(j.curso); setAprovados(j.aprovados ?? []); setAberto(j.curso.modulos[0]?.id ?? null);
    });
  }, [slug]);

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
              return (
                <div className="mk-mod" key={m.id}>
                  <h4 style={{ cursor: "pointer" }} onClick={() => setAberto(aberto === m.id ? null : m.id)}>{feito ? "✓ " : ""}{m.titulo}</h4>
                  {aberto === m.id && m.estudo && (
                    <>
                      <ChatMarkdown text={m.estudo} />
                      <ProvaDaLicao
                        cursoId={curso.cursoId} noId={m.id} prova={m.prova ?? []}
                        estado={provaDe(m.id)} onEstado={mudaProva(m.id)}
                        onCorrigida={(r) => { setAprovados(r.aprovados); if (r.completou) setCompletou(true); }}
                      />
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
