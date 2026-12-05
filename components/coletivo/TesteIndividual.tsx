"use client";
/**
 * TesteIndividual — o teste do tema, no board (não no chat): pergunta da vez → resposta → nota e comentário do Examiner
 * → a próxima. No fim, o resultado: aprovado destrava os próximos temas (e pode abrir o teste coletivo no canal).
 */
import { useState } from "react";
import type { TesteSalaDTO } from "@/lib/coletivo/server";
import type { ApiColetivo } from "./api";
import { P } from "./estilo";

export default function TesteIndividual({ api, teste: inicial, tema, onFim, onFechar }: {
  api: ApiColetivo; teste: TesteSalaDTO; tema: string; onFim: (aprovado: boolean) => void; onFechar: () => void;
}) {
  const [teste, setTeste] = useState(inicial);
  const [resposta, setResposta] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [ultima, setUltima] = useState<{ nota: number; comentario: string } | null>(null);
  const [fim, setFim] = useState<{ aprovado: boolean; soma: number } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async () => {
    const t = resposta.trim();
    if (!t || enviando) return;
    setEnviando(true); setErro(null);
    const r = await api.responder(teste.id, t);
    setEnviando(false);
    if (r.erro || !r.teste) { setErro(r.erro ?? "Não consegui corrigir agora. Tente de novo."); return; }
    setTeste(r.teste);
    setUltima({ nota: r.nota ?? 0, comentario: r.comentario ?? "" });
    setResposta("");
    if (r.fim) { setFim(r.fim); onFim(r.fim.aprovado); }
  };

  return (
    <section aria-label={`Teste de ${tema}`} className="mx-auto max-w-[640px] p-4 sm:p-6">
      <div className="mb-3 flex items-baseline gap-2">
        <h2 className="text-[16px] font-semibold" style={{ color: P.tinta }}>Teste de {tema}</h2>
        <span className="text-[12.5px]" style={{ color: P.suave }}>{Math.min(teste.respondidas + (fim ? 0 : 1), teste.total)} de {teste.total}</span>
        <button type="button" onClick={onFechar} className="zc-foco ml-auto text-[12.5px] underline" style={{ color: P.suave }}>{fim ? "Voltar à conversa" : "Continuar depois"}</button>
      </div>

      {ultima && (
        <p role="status" className="mb-3 rounded-[8px] border p-2.5 text-[13px] leading-relaxed" style={{ borderColor: P.linha, color: P.tinta }}>
          <strong>Nota {ultima.nota}/2.</strong> {ultima.comentario}
        </p>
      )}

      {fim ? (
        <div role="status" className="rounded-[10px] border p-4" style={{ borderColor: fim.aprovado ? P.verde : P.ambar }}>
          <p className="text-[15px] font-semibold" style={{ color: fim.aprovado ? P.verde : P.ambar }}>
            {fim.aprovado ? `Aprovado: ${fim.soma} de 6.` : `Ainda não: ${fim.soma} de 6 (precisa de 4).`}
          </p>
          <p className="mt-1 text-[13px]" style={{ color: P.suave }}>
            {fim.aprovado
              ? "O próximo tema destravou. Se alguém da turma também dominou este tema, o teste coletivo aparece na coluna da turma."
              : "Revise no chat com a Aura e tente de novo (até 3 vezes por dia)."}
          </p>
        </div>
      ) : teste.daVez ? (
        <>
          <p className="mb-2 text-[14.5px] leading-relaxed" style={{ color: P.tinta }}>{teste.daVez.texto}</p>
          <textarea
            value={resposta} onChange={(e) => setResposta(e.target.value)} rows={5} maxLength={1500} aria-label="Sua resposta"
            className="zc-foco w-full resize-y rounded-[8px] border p-2.5 text-[13.5px]" style={{ borderColor: P.linha, color: P.tinta }}
            placeholder="Responda com as suas palavras (2 a 4 frases)."
          />
          {erro && <p role="alert" className="mt-1 text-[12.5px]" style={{ color: P.coral }}>{erro}</p>}
          <button type="button" onClick={() => void enviar()} disabled={!resposta.trim() || enviando} className="zc-foco mt-2 rounded-[8px] px-4 py-1.5 text-[13.5px] font-semibold text-white disabled:opacity-40" style={{ background: P.caneta }}>
            {enviando ? "Corrigindo…" : "Enviar resposta"}
          </button>
        </>
      ) : null}
    </section>
  );
}
