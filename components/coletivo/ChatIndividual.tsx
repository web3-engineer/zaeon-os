"use client";
/**
 * ChatIndividual — o BOARD PRINCIPAL: cada pessoa conversa sozinha com a Aura sobre o tema em foco (o chat de sempre,
 * useAuraChat). O turno recebe o tema (skillTopic/skillNodeId → o juiz sobe o domínio) e o recado da sala: só os temas
 * liberados, nada do que está escondido. Cada resposta pode ser fixada no quadro do tema (a turma vê).
 */
import { useMemo, useState } from "react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import { useAuraChat, type MsgAura } from "@/lib/chat/useAuraChat";
import type { TemaNaSala } from "@/lib/coletivo/progresso";
import { P } from "./estilo";

/** o que a resposta diz, em markdown (a resposta estruturada vira núcleo + desenvolvimento + conceitos) */
export function textoDa(m: MsgAura): string {
  const a = m.answer;
  if (!a) return m.text;
  const conceitos = a.conceitos?.length ? `\n\n**Conceitos:** ${a.conceitos.join(" · ")}` : "";
  return [a.nucleo, a.desenvolvimento].filter(Boolean).join("\n\n") + conceitos;
}

export function recadoDaSala(topico: string, foco: TemaNaSala, liberados: TemaNaSala[]): string {
  return [
    `ESTUDO COLETIVO — trilha "${topico}". O aluno estuda AGORA o tema "${foco.title}" (${foco.summary}).`,
    `Temas que ele já pode estudar: ${liberados.map((t) => t.title).join("; ")}.`,
    "Ensine só o tema em foco, com pistas e perguntas (não a resposta pronta). NÃO ensine nem cite temas que não estão",
    "nessa lista: eles destravam depois do teste. Quando ele mostrar domínio (explicar, resolver, prever), diga que o botão",
    '"Fazer o teste deste tema" já está liberado em cima da conversa.',
  ].join("\n");
}

export default function ChatIndividual({ salaId, topicSlug, topico, foco, liberados, onFixar, onTurno }: {
  salaId: string; topicSlug: string; topico: string; foco: TemaNaSala; liberados: TemaNaSala[];
  onFixar: (texto: string) => Promise<boolean>;
  /** um turno acabou: o domínio pode ter subido (a sala relê) */
  onTurno?: () => void;
}) {
  const agentContext = useMemo(() => ({ skillTopic: topicSlug, skillNodeId: foco.id }), [topicSlug, foco.id]);
  const systemContext = useMemo(() => recadoDaSala(topico, foco, liberados), [topico, foco, liberados]);
  const { mensagens, enviar, enviando } = useAuraChat({ scopeId: `coletivo-${salaId}`, agentContext, systemContext });
  const [texto, setTexto] = useState("");
  const [fixados, setFixados] = useState<Set<string>>(new Set());

  const mandar = async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    setTexto("");
    await enviar(t);
    onTurno?.();
  };
  const fixar = async (id: string, t: string) => {
    if (await onFixar(t)) setFixados((s) => new Set(s).add(id));
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
        {mensagens.length === 0 && (
          <p className="mx-auto max-w-[520px] pt-8 text-center text-[14px] leading-relaxed" style={{ color: P.suave }}>
            Comece por aqui: conte o que você já sabe de <strong style={{ color: P.tinta }}>{foco.title}</strong> ou peça uma explicação.
            A Aura acompanha quanto você domina o tema.
          </p>
        )}
        {mensagens.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
            {m.role === "user" ? (
              <p className="max-w-[80%] rounded-[14px] px-3 py-2 text-[14px]" style={{ background: "#eef2fb", color: P.tinta }}>{m.text}</p>
            ) : (
              <div className="max-w-[92%] text-[14px] leading-relaxed" style={{ color: P.tinta }}>
                {m.fase && !m.text && <p role="status" className="text-[13px]" style={{ color: P.suave }}>{m.fase}…</p>}
                {textoDa(m) ? <ChatMarkdown text={textoDa(m)} /> : null}
                {!m.chegando && !m.erro && textoDa(m) && (
                  <button type="button" disabled={fixados.has(m.id)} onClick={() => void fixar(m.id, textoDa(m))} className="zc-foco mt-1 text-[12px] underline underline-offset-2 disabled:no-underline" style={{ color: fixados.has(m.id) ? P.verde : P.suave }}>
                    {fixados.has(m.id) ? "No quadro ✓" : "Fixar no quadro"}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <form className="flex flex-none gap-2 border-t p-3" style={{ borderColor: P.linha }} onSubmit={(e) => { e.preventDefault(); void mandar(); }}>
        <textarea
          value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} aria-label={`Mensagem para a Aura sobre ${foco.title}`}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void mandar(); } }}
          className="zc-foco min-h-[40px] flex-1 resize-none rounded-[10px] border px-3 py-2 text-[14px]" style={{ borderColor: P.linha, color: P.tinta }}
          placeholder={`Pergunte ou explique ${foco.title}…`}
        />
        <button type="submit" disabled={!texto.trim() || enviando} className="zc-foco rounded-[10px] px-4 text-[14px] font-semibold text-white disabled:opacity-40" style={{ background: P.caneta }}>
          {enviando ? "…" : "Enviar"}
        </button>
      </form>
    </div>
  );
}
