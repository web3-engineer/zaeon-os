"use client";
/**
 * ColunaTurma — a coluna da direita: quem está na sala e onde cada um está nos temas, as TAREFAS COLETIVAS (o teste em
 * grupo que o Examiner abriu) e a conversa da turma (o canal ao vivo, o mesmo do Escritório; @aura/@examiner chamam).
 */
import { useState, type ReactNode } from "react";
import type { SalaDTO } from "@/lib/coletivo/server";
import type { TemaNaSala } from "@/lib/coletivo/progresso";
import { P, ROTULO_STATUS } from "./estilo";

const COR: Record<TemaNaSala["status"], string> = {
  escondido: "#d9d6cf", liberado: "#9db7ee", pronto_pro_teste: P.ambar, aprovado: P.verde, validado: "#0f5c31",
};

export default function ColunaTurma({ sala, temasPorId, conversa, onConvidar }: {
  sala: SalaDTO;
  temasPorId: Map<string, string>;
  /** a conversa da turma (o canal); a prévia passa uma de mentira */
  conversa: ReactNode;
  onConvidar?: () => Promise<string | null>;
}) {
  const [link, setLink] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const nome = (id: string) => sala.turma.find((p) => p.id === id)?.nome ?? "Alguém";
  const coletivos = sala.tarefas.filter((t) => t.tipo === "coletivo");

  const convidar = async () => {
    const url = await onConvidar?.();
    if (!url) return;
    setLink(url);
    try { await navigator.clipboard.writeText(url); setCopiado(true); } catch { setCopiado(false); }
  };

  return (
    <aside aria-label="Turma" className="flex min-h-0 flex-col border-l" style={{ borderColor: P.linha, background: P.mesa }}>
      <section className="flex-none border-b p-3" style={{ borderColor: P.linha }}>
        <div className="mb-2 flex items-center">
          <h2 className="text-[13px] font-semibold" style={{ color: P.tinta }}>Turma</h2>
          {sala.souDono && onConvidar && (
            <button type="button" onClick={() => void convidar()} className="zc-foco ml-auto rounded-[6px] border px-2 py-0.5 text-[12px] font-semibold" style={{ borderColor: P.linha, color: P.caneta, background: P.papel }}>
              Convidar
            </button>
          )}
        </div>
        {link && (
          <p className="mb-2 break-all rounded-[6px] border p-2 text-[11.5px]" style={{ borderColor: P.linha, background: P.papel, color: P.suave }}>
            {copiado ? "Link copiado (vale 7 dias): " : "Mande este link (vale 7 dias): "}{link}
          </p>
        )}
        <ul className="space-y-2">
          {sala.turma.map((p) => {
            const abertos = p.temas.filter((t) => t.status !== "escondido");
            return (
              <li key={p.id}>
                <p className="text-[13px]" style={{ color: P.tinta }}>{p.nome}{p.dono && <span style={{ color: P.suave }}> · criou a sala</span>}</p>
                <div className="mt-0.5 flex flex-wrap gap-1" aria-label={`Onde ${p.nome} está`}>
                  {abertos.map((t) => (
                    <span key={t.id} title={`${temasPorId.get(t.id) ?? "um tema à frente"}: ${ROTULO_STATUS[t.status]}`} className="h-2.5 w-2.5 rounded-full" style={{ background: COR[t.status] }} />
                  ))}
                  <span className="sr-only">{abertos.map((t) => `${temasPorId.get(t.id) ?? "um tema à frente"}: ${ROTULO_STATUS[t.status]}`).join("; ")}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {coletivos.length > 0 && (
        <section aria-label="Tarefas coletivas" className="flex-none border-b p-3" style={{ borderColor: P.linha, background: "#fff8e6" }}>
          <h2 className="mb-1 text-[13px] font-semibold" style={{ color: P.ambar }}>Teste coletivo</h2>
          {coletivos.map((t) => (
            <p key={t.id} className="text-[12.5px] leading-snug" style={{ color: P.tinta }}>
              <strong>{temasPorId.get(t.nodeId) ?? "Tema"}</strong> com {t.participantes.map(nome).join(", ")}.{" "}
              {t.status === "aguardando"
                ? `Escreva "pronto" na conversa da turma. Prontos: ${t.prontos.length ? t.prontos.map(nome).join(", ") : "ninguém ainda"}.`
                : `Em andamento: pergunta ${Math.min(t.respondidas + 1, t.total)} de ${t.total}${t.daVez ? `, a vez é de ${nome(t.daVez.paraId)}` : ""}.`}
            </p>
          ))}
        </section>
      )}

      <section aria-label="Conversa da turma" className="flex min-h-[320px] flex-1 flex-col">{conversa}</section>
    </aside>
  );
}
