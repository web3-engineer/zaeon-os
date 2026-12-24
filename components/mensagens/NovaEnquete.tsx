"use client";
/**
 * NovaEnquete — #991 PR 2 (item 9): a janelinha de criar enquete no grupo (como no WhatsApp e no Discord).
 * Pergunta + opções (começa com 2; "+ Adicionar opção" até 10; ✕ tira a partir da 3ª). As regras são as do servidor
 * (lib/mensagens/extras montarEnquete): o botão "Enviar" só acende quando a enquete é válida.
 */
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, X } from "lucide-react";
import { TXT, TXT_2, TXT_MUDO, VIDRO_INPUT, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";
import { ENQUETE_MAX_OPCAO, ENQUETE_MAX_OPCOES, ENQUETE_MAX_PERGUNTA, ENQUETE_MIN_OPCOES, montarEnquete } from "@/lib/mensagens/extras";

export default function NovaEnquete({ onFechar, onEnviar }: {
  onFechar: () => void;
  /** devolve o erro (fica a janela aberta) ou null (fecha) */
  onEnviar: (pergunta: string, opcoes: string[]) => Promise<string | null>;
}) {
  const tituloId = useId();
  const [pergunta, setPergunta] = useState("");
  const [opcoes, setOpcoes] = useState(["", ""]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const ultimaRef = useRef<HTMLInputElement>(null);
  const [focarUltima, setFocarUltima] = useState(false);
  useEffect(() => { if (focarUltima) { ultimaRef.current?.focus(); setFocarUltima(false); } }, [focarUltima]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onFechar(); } };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [onFechar]);
  const valida = montarEnquete(pergunta, opcoes);
  const ok = !("erro" in valida);
  const mudarOpcao = (i: number, v: string) => setOpcoes((os) => os.map((o, j) => (j === i ? v : o)));
  const adicionar = () => { if (opcoes.length < ENQUETE_MAX_OPCOES) { setOpcoes((os) => [...os, ""]); setFocarUltima(true); } };
  const enviar = async () => {
    if (!ok || enviando) { if (!ok) setErro(valida.erro); return; }
    setEnviando(true); setErro(null);
    const e = await onEnviar(valida.pergunta, valida.opcoes);
    setEnviando(false);
    if (e) setErro(e);
  };
  return createPortal(
    <div data-nova-enquete-fundo="" className="fixed inset-0 z-[600] flex items-start justify-center bg-slate-900/40 p-4 pt-[6vh] backdrop-blur-[2px] dark:bg-black/60" onClick={onFechar}>
      <form role="dialog" aria-modal="true" aria-labelledby={tituloId} data-nova-enquete="" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); void enviar(); }}
        className={`flex max-h-[min(640px,calc(100%-2rem))] w-full max-w-[440px] flex-col rounded-3xl p-4 ${VIDRO_POPOVER_SOLIDO}`}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id={tituloId} className={`text-[17px] font-bold ${TXT}`}>Nova enquete</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar"
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 hover:bg-slate-100 dark:border-white/15 dark:hover:bg-white/10 ${TXT_2}`}><X className="h-4 w-4" aria-hidden /></button>
        </div>
        <label className={`mb-1 text-[12px] font-semibold ${TXT_2}`} htmlFor={`${tituloId}-p`}>Pergunta</label>
        <input id={`${tituloId}-p`} autoFocus value={pergunta} maxLength={ENQUETE_MAX_PERGUNTA} onChange={(e) => setPergunta(e.target.value)} placeholder="Ex.: Que dia estudamos para a prova?"
          className={`mb-3 h-11 rounded-2xl px-3.5 text-[14px] outline-none ${VIDRO_INPUT} ${TXT}`} />
        <p className={`mb-1 text-[12px] font-semibold ${TXT_2}`}>Opções</p>
        <div className="-mx-1 flex min-h-0 flex-col gap-1.5 overflow-y-auto px-1 pb-1">
          {opcoes.map((o, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input ref={i === opcoes.length - 1 ? ultimaRef : undefined} value={o} maxLength={ENQUETE_MAX_OPCAO} aria-label={`Opção ${i + 1}`} placeholder={`Opção ${i + 1}`}
                onChange={(e) => mudarOpcao(i, e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && i === opcoes.length - 1 && o.trim() && opcoes.length < ENQUETE_MAX_OPCOES) { e.preventDefault(); adicionar(); } }}
                className={`h-11 min-w-0 flex-1 rounded-2xl px-3.5 text-[14px] outline-none ${VIDRO_INPUT} ${TXT}`} />
              {opcoes.length > ENQUETE_MIN_OPCOES && (
                <button type="button" onClick={() => setOpcoes((os) => os.filter((_, j) => j !== i))} aria-label={`Tirar a opção ${i + 1}`}
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}><X className="h-4 w-4" aria-hidden /></button>
              )}
            </div>
          ))}
        </div>
        {opcoes.length < ENQUETE_MAX_OPCOES ? (
          <button type="button" onClick={adicionar} className="mt-1 flex h-10 items-center gap-1.5 self-start rounded-full px-2 text-[13px] font-semibold text-cyan-800 hover:bg-cyan-500/10 dark:text-cyan-200">
            <Plus className="h-4 w-4" aria-hidden /> Adicionar opção
          </button>
        ) : <p className={`mt-1 text-[12px] ${TXT_MUDO}`}>Até {ENQUETE_MAX_OPCOES} opções.</p>}
        {erro && <p role="alert" className="mt-2 text-[13px] font-semibold text-rose-600 dark:text-rose-300">{erro}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={onFechar} className={`h-11 rounded-full px-4 text-[14px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}>Cancelar</button>
          <button type="submit" disabled={!ok || enviando} className="h-11 rounded-full bg-blue-600 px-5 text-[14px] font-bold text-white disabled:bg-slate-300 disabled:text-slate-600 dark:bg-cyan-400 dark:text-slate-900 dark:disabled:bg-cyan-400/40 dark:disabled:text-slate-900/70">
            {enviando ? "Enviando…" : "Enviar enquete"}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
