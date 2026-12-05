"use client";
/**
 * RodaDaTurma — a faixa no alto do board: o rosto de cada um (aceso = está na sala agora), o BALÃO DE FALA com a
 * última coisa que disse pra turma, os agentes quando falam, o campo "Falar com a turma…" e o ÁUDIO (entrar,
 * abrir/fechar o microfone, sair). 🎧 = está no áudio; anel verde = microfone aberto.
 */
import { useEffect, useRef, useState } from "react";
import { Headphones, Mic, MicOff, PhoneOff } from "lucide-react";
import type { PessoaDTO } from "@/lib/coletivo/server";
import type { SalaAoVivo } from "./useSalaAoVivo";
import { P } from "./estilo";

const NOME_AGENTE: Record<string, string> = { examiner: "Examiner", aura: "Aura" };
const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";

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

function Balao({ texto }: { texto: string }) {
  return (
    <div role="status" className="absolute bottom-full left-1/2 z-10 mb-2 w-max max-w-[164px] -translate-x-1/2 rounded-[14px] border px-2.5 py-1.5 text-[12.5px] leading-snug shadow-sm"
      style={{ background: P.papel, borderColor: P.linha, color: P.tinta }}>
      <span className="line-clamp-3">{texto}</span>
      <span aria-hidden className="absolute left-1/2 top-full -mt-px h-2 w-2 -translate-x-1/2 rotate-45 border-b border-r" style={{ background: P.papel, borderColor: P.linha }} />
    </div>
  );
}

function Rosto({ nome, avatar, aceso, balao, naVoz, mic, eu }: { nome: string; avatar: string | null; aceso: boolean; balao?: string; naVoz: boolean; mic: boolean; eu: boolean }) {
  return (
    <li className={`relative flex ${balao ? "w-[172px]" : "w-[72px]"} flex-none flex-col items-center pt-1`} aria-label={`${nome}${eu ? " (você)" : ""}: ${aceso ? "na sala" : "fora da sala"}${naVoz ? ", no áudio" : ""}${mic ? ", microfone aberto" : ""}`}>
      {balao && <Balao texto={balao} />}
      <span className={`relative flex h-11 w-11 items-center justify-center rounded-full text-[14px] font-semibold ${mic ? "zc-falando" : ""}`}
        style={{ background: aceso ? "#e8eefc" : "#eeece7", color: aceso ? P.caneta : P.suave, opacity: aceso ? 1 : 0.55, boxShadow: mic ? `0 0 0 3px ${P.verde}` : undefined }}>
        {avatar && /^https?:\/\//.test(avatar)
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={avatar} alt="" className="h-11 w-11 rounded-full object-cover" />
          : iniciais(nome)}
        {aceso && <span aria-hidden className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2" style={{ background: P.verde, borderColor: P.papel }} />}
        {naVoz && <Headphones aria-hidden className="absolute -right-1 -top-1 h-4 w-4 rounded-full p-0.5" style={{ background: P.papel, color: P.caneta }} />}
      </span>
      <span className="mt-1 w-full truncate text-center text-[11.5px]" style={{ color: aceso ? P.tinta : P.suave }}>{eu ? "Você" : nome}</span>
    </li>
  );
}

export default function RodaDaTurma({ turma, euId, vivo }: { turma: (PessoaDTO & { dono: boolean })[]; euId: string; vivo: SalaAoVivo }) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const agentes = Object.entries(vivo.baloes).filter(([k]) => k.startsWith("agente:"));
  const naVoz = new Set(vivo.voz.naVoz), mic = new Set(vivo.voz.mic);

  const mandar = async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true); setErro(null);
    const ok = await vivo.falar(t);
    setEnviando(false);
    if (ok) setTexto(""); else setErro("Não consegui mandar agora. Tente de novo.");
  };

  return (
    <section aria-label="Roda da turma" className="flex-none border-b px-3 pb-2 pt-1" style={{ borderColor: P.linha, background: P.papel }}>
      <ul className="flex items-end gap-1 overflow-x-auto pb-1 pt-20">
        {turma.map((p) => (
          <Rosto
            key={p.id} nome={p.nome} avatar={p.avatar} eu={p.id === euId}
            aceso={p.id === euId || vivo.online.has(p.id)} balao={vivo.baloes[p.id]?.texto}
            naVoz={p.id === euId ? vivo.euNaVoz : naVoz.has(p.id)} mic={p.id === euId ? vivo.meuMic : mic.has(p.id)}
          />
        ))}
        {agentes.map(([k, b]) => (
          <Rosto key={k} nome={NOME_AGENTE[k.slice(7)] ?? b.nome} avatar={null} aceso balao={b.texto} naVoz={false} mic={false} eu={false} />
        ))}
      </ul>

      <div className="mt-1 flex flex-wrap items-center gap-2">
        <form className="flex min-w-[220px] flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); void mandar(); }}>
          <input
            value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={4000} aria-label="Falar com a turma"
            placeholder="Falar com a turma…" className="zc-foco min-w-0 flex-1 rounded-full border px-3 py-1.5 text-[13.5px]" style={{ borderColor: P.linha, color: P.tinta }}
          />
          <button type="submit" disabled={!texto.trim() || enviando} className="zc-foco rounded-full px-3 text-[13px] font-semibold text-white disabled:opacity-40" style={{ background: P.caneta }}>Falar</button>
        </form>
        {vivo.aoVivo && (vivo.euNaVoz ? (
          <>
            <button type="button" onClick={() => void vivo.alternarMic()} aria-pressed={vivo.meuMic} className="zc-foco flex items-center gap-1 rounded-full border px-3 py-1.5 text-[13px] font-semibold" style={{ borderColor: vivo.meuMic ? P.verde : P.linha, color: vivo.meuMic ? P.verde : P.tinta }}>
              {vivo.meuMic ? <Mic className="h-4 w-4" aria-hidden /> : <MicOff className="h-4 w-4" aria-hidden />}
              {vivo.meuMic ? "Fechar o microfone" : "Abrir o microfone"}
            </button>
            <button type="button" onClick={vivo.sairAudio} className="zc-foco flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px]" style={{ color: P.coral }}>
              <PhoneOff className="h-4 w-4" aria-hidden /> Sair do áudio
            </button>
          </>
        ) : (
          <button type="button" onClick={() => void vivo.entrarAudio()} disabled={vivo.entrandoNoAudio} className="zc-foco flex items-center gap-1 rounded-full border px-3 py-1.5 text-[13px] font-semibold disabled:opacity-50" style={{ borderColor: P.linha, color: P.caneta }}>
            <Headphones className="h-4 w-4" aria-hidden /> {vivo.entrandoNoAudio ? "Entrando…" : "Entrar no áudio"}
          </button>
        ))}
      </div>
      {(erro || vivo.erroVoz) && <p role="alert" className="mt-1 text-[12.5px]" style={{ color: P.coral }}>{erro ?? vivo.erroVoz}</p>}
      <div hidden>{Object.entries(vivo.audios).map(([id, s]) => <AudioRemoto key={id} stream={s} />)}</div>
    </section>
  );
}
