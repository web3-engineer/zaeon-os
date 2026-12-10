"use client";
/**
 * ConversaDoBoard — a barra de FALAR no board compartilhado (canto de baixo, à esquerda): "Falar com quem está no
 * board…" (vira balão no cursor e no rosto de quem falou), o histórico da conversa (abre pra cima) e a VOZ ao vivo
 * (Entrar no áudio · Abrir/Fechar o microfone · Sair). O áudio dos outros toca por elementos <audio> escondidos.
 * Também exporta o BalaoDeFala que o board põe no cursor e no rosto.
 */
import { useEffect, useRef, useState } from "react";
import { Headphones, MessageCircle, Mic, MicOff, PhoneOff, X } from "lucide-react";
import type { FalaNoBoard } from "./useFalaNoBoard";

export function BalaoDeFala({ texto, lado = "cima" }: { texto: string; lado?: "cima" | "baixo" }) {
  const cima = lado === "cima";
  return (
    <div role="status" className={`pointer-events-none absolute z-[95] w-max max-w-[220px] rounded-2xl border border-sky-200/70 bg-white px-3 py-1.5 text-[12.5px] leading-snug text-slate-900 shadow-lg ${cima ? "bottom-full left-0 mb-2" : "right-0 top-full mt-2"}`}>
      <span className="line-clamp-3">{texto}</span>
      <span aria-hidden className={`absolute h-2 w-2 rotate-45 border-sky-200/70 bg-white ${cima ? "left-3 top-full -mt-1 border-b border-r" : "bottom-full right-3 -mb-1 border-l border-t"}`} />
    </div>
  );
}

function AudioRemoto({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    a.srcObject = stream;
    void a.play().catch(() => undefined);
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline />;
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/**
 * #926 PR 2: em tela estreita a conversa fica RECOLHIDA num botão "Conversa" (antes a barra ficava fixa por cima dos
 * cards, quase 1/6 da tela do celular). Tocar abre a barra; o × recolhe de novo.
 * - lugar "board" (canvas): recolhida abaixo de 1024 px (lg)
 * - lugar "forum": recolhida abaixo de 1360 px, e aberta com 260 px de largura, para caber ao lado do feed
 * #947 PR 2: tocar em "Conversa" já mostra as mensagens (antes só a barra abria e os balões ficavam atrás de um
 * segundo toque no 💬). E um × só por vez: com as mensagens à vista, o × delas recolhe tudo.
 */
const CLASSES = {
  board: { botao: "lg:hidden", barra: "lg:flex", fechar: "lg:hidden", largura: "w-[min(92vw,380px)]" },
  forum: { botao: "min-[1360px]:hidden", barra: "min-[1360px]:flex", fechar: "min-[1360px]:hidden", largura: "w-[min(92vw,380px)] min-[1360px]:w-[260px]" },
} as const;

export default function ConversaDoBoard({ fala, euId, lugar = "board" }: { fala: FalaNoBoard; euId: string | null; lugar?: "board" | "forum" }) {
  const k = CLASSES[lugar];
  const [expandida, setExpandida] = useState(false);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState(false);
  const fimRef = useRef<HTMLLIElement>(null);
  useEffect(() => { if (aberta) fimRef.current?.scrollIntoView?.({ block: "end" }); }, [aberta, fala.falas.length]);

  const mandar = async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true); setErro(null);
    const ok = await fala.falar(t);
    setEnviando(false);
    if (ok) setTexto(""); else setErro("Não consegui mandar agora. Tente de novo.");
  };

  const botao = "flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12.5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300";
  const naoVaza = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation(), onWheel: (e: React.WheelEvent) => e.stopPropagation(), onDoubleClick: (e: React.MouseEvent) => e.stopPropagation() };
  return (<>
    {!expandida && (
      <button type="button" onClick={() => { setExpandida(true); setAberta(true); }} {...naoVaza} aria-label={`Abrir a conversa do board${fala.falas.length ? ` (${fala.falas.length})` : ""}`}
        className={`absolute bottom-3 left-3 z-[92] flex h-10 items-center gap-1.5 rounded-full border border-cyan-600/50 dark:border-cyan-300/50 bg-white dark:bg-[#03182d] px-3.5 text-[12.5px] text-slate-900 dark:text-sky-50 shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300 ${k.botao}`}>
        <MessageCircle size={15} aria-hidden /> Conversa{fala.falas.length ? <span className="text-slate-600 dark:text-sky-200/70">{fala.falas.length}</span> : null}
      </button>
    )}
    <div
      aria-label="Conversa do board" role="region"
      className={`absolute bottom-3 left-3 z-[92] ${k.largura} flex-col gap-2 ${expandida ? "flex" : `hidden ${k.barra}`}`}
      {...naoVaza}
    >
      {aberta && (
        <div className="custom-scrollbar max-h-[42vh] overflow-y-auto rounded-xl border border-sky-900/20 dark:border-sky-300/30 bg-white dark:bg-[#03182d] p-2 text-[13px] text-slate-900 dark:text-sky-50 shadow-xl">
          <div className="mb-1 flex items-center">
            <span className="px-1 text-[12px] font-semibold text-slate-700 dark:text-sky-200/90">Conversa do board</span>
            <button type="button" onClick={() => { setAberta(false); setExpandida(false); }} aria-label="Fechar a conversa" className="ml-auto rounded p-1 text-slate-700 dark:text-sky-200/80 hover:bg-sky-900/5 dark:hover:bg-sky-300/10"><X size={14} /></button>
          </div>
          {fala.erroHistorico && (
            <p role="alert" className="mb-1 px-1 text-[12px] text-amber-800 dark:text-amber-200">
              Não consegui carregar as mensagens antigas.{" "}
              <button type="button" onClick={fala.recarregarHistorico} className="font-semibold underline">Tentar de novo</button>
            </p>
          )}
          {fala.falas.length === 0 ? (
            <p className="px-1 py-2 text-[12.5px] text-slate-600 dark:text-sky-200/70">Ninguém falou ainda. O que você escrever aparece num balão pra quem estiver no board.</p>
          ) : (
            <ul className="space-y-1.5">
              {fala.falas.map((f) => (
                <li key={f.id} className={f.userId === euId ? "text-right" : ""}>
                  <span className="block text-[11px] text-slate-600 dark:text-sky-200/60">{f.userId === euId ? "Você" : f.nome} · {hora(f.em)}</span>
                  <span className={`inline-block max-w-[90%] whitespace-pre-wrap rounded-2xl px-2.5 py-1 text-left ${f.userId === euId ? "bg-sky-500/25" : "bg-slate-900/5 dark:bg-white/10"}`}>{f.texto}</span>
                </li>
              ))}
              <li ref={fimRef} aria-hidden />
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5 rounded-2xl border border-sky-900/25 dark:border-sky-300/35 bg-white dark:bg-[#03182d] p-1.5 text-slate-800 dark:text-sky-100 shadow-lg">
        <div className="flex items-center gap-1.5">
        {expandida && !aberta && <button type="button" onClick={() => setExpandida(false)} aria-label="Recolher a conversa" className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-700 dark:text-sky-200/80 hover:bg-sky-900/5 dark:hover:bg-sky-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-300 ${k.fechar}`}><X size={15} aria-hidden /></button>}
        <button type="button" onClick={() => setAberta((a) => !a)} aria-pressed={aberta} aria-label={aberta ? "Esconder a conversa" : "Ver a conversa"} className={`${botao} border-sky-900/25 dark:border-sky-300/35`}>
          <MessageCircle size={15} aria-hidden /> {fala.falas.length || ""}
        </button>
        <form className="flex min-w-0 flex-1 gap-1.5" onSubmit={(e) => { e.preventDefault(); void mandar(); }}>
          <input
            value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} aria-label="Falar com quem está no board"
            placeholder="Falar com o board…" className="h-9 min-w-0 flex-1 rounded-full border border-sky-900/25 dark:border-sky-300/35 bg-white dark:bg-black/20 px-3 text-[13px] text-slate-900 dark:text-white outline-none placeholder:text-slate-500 dark:placeholder:text-sky-200/50 focus:border-cyan-600 dark:focus:border-cyan-300"
          />
          <button type="submit" disabled={!texto.trim() || enviando} className={`${botao} border-cyan-600/80 dark:border-cyan-300/80 bg-cyan-600/15 dark:bg-cyan-700/40 font-semibold disabled:opacity-40`}>Falar</button>
        </form>
        </div>
        {fala.aoVivo && <div className="flex flex-wrap items-center gap-1.5">{fala.euNaVoz ? (
          <>
            <button type="button" onClick={() => void fala.alternarMic()} aria-pressed={fala.meuMic} className={`${botao} ${fala.meuMic ? "border-emerald-600 dark:border-emerald-300 text-emerald-800 dark:text-emerald-200" : "border-sky-900/25 dark:border-sky-300/35"}`}>
              {fala.meuMic ? <Mic size={15} aria-hidden /> : <MicOff size={15} aria-hidden />}
              {fala.meuMic ? "Fechar o microfone" : "Abrir o microfone"}
            </button>
            <button type="button" onClick={fala.sairAudio} className={`${botao} border-rose-600/50 dark:border-rose-300/50 text-rose-700 dark:text-rose-200`}><PhoneOff size={15} aria-hidden /> Sair do áudio</button>
          </>
        ) : (
          <button type="button" onClick={() => void fala.entrarAudio()} disabled={fala.entrandoNoAudio} className={`${botao} border-sky-900/25 dark:border-sky-300/35 disabled:opacity-50`}>
            <Headphones size={15} aria-hidden /> {fala.entrandoNoAudio ? "Entrando…" : "Entrar no áudio"}
          </button>
        )}</div>}
      </div>
      {(erro || fala.erroVoz) && <p role="alert" className="rounded-lg bg-amber-50 dark:bg-[#211e1a] px-3 py-1.5 text-[12px] text-amber-900 dark:text-amber-100">{erro ?? fala.erroVoz}</p>}
    </div>
    {/* o áudio fica FORA da barra: recolher a conversa não pode calar quem está falando */}
    <div hidden>{Object.entries(fala.audios).map(([id, s]) => <AudioRemoto key={id} stream={s} />)}</div>
  </>);
}
