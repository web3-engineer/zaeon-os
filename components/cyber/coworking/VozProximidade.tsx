"use client";
/**
 * VozProximidade — o botão de VOZ do coworking vivo (fatia "voz"): microfone aberto, mudo e quem está falando.
 *  - o navegador só pergunta do microfone quando a pessoa clica em "Ligar voz";
 *  - o som de cada um sai do avatar dele e cai com a distância (áudio posicional do engine);
 *  - a conexão é só com quem está perto (lib/cyber/coworking/vozProximidade) e nada é gravado.
 * Quem não liga a voz ainda OUVE quem está perto (sem microfone nenhum pedido).
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { criarVoz, type VozHandle } from "@/components/cyber/Voz";
import type { CanalVoz } from "@/components/lounge/salaColyseus";
import { ROTULO_VOZ, escolherPares, quemFala, vozAtiva, type EstadoVoz, type Vizinho, type P3 } from "@/lib/cyber/coworking/vozProximidade";

/** o que o botão precisa do engine (components/cyber/engine `vizinhosDeVoz` e `vozDe`) */
export type MotorDaVoz = {
  vizinhosDeVoz(): { eu: P3; outros: (Vizinho & { nome: string; d: number; falando: boolean })[] };
  vozDe(userId: string, stream: MediaStream | null): void;
};

export default function VozProximidade({ euId, canal, motor, avisar, tecla = "g", microfone }: {
  euId: string;
  canal: CanalVoz;
  motor: MutableRefObject<MotorDaVoz | null>;
  avisar: (msg: string) => void;
  /** a tecla do mudo (G; V pra quem tem habilidade no G) */
  tecla?: string;
  /** só na prévia: um tom no lugar do microfone */
  microfone?: () => Promise<MediaStream>;
}) {
  const [estado, setEstado] = useState<EstadoVoz>("desligada");
  const [euFalando, setEuFalando] = useState(false);
  const [falando, setFalando] = useState<{ id: string; nome: string }[]>([]);
  const [aberto, setAberto] = useState(false);
  const voz = useRef<VozHandle | null>(null), barra = useRef<HTMLSpanElement>(null), estadoRef = useRef(estado);
  estadoRef.current = estado;

  useEffect(() => {
    const v = criarVoz({
      euId, canal, microfone,
      aoAudio: (id, s) => motor.current?.vozDe(id, s),
      aoErro: avisar,
      aoFalando: setEuFalando,
      aoNivel: (n) => { if (barra.current) barra.current.style.transform = `scaleX(${Math.min(1, n * 4).toFixed(2)})`; },   // (direto no DOM: 12×/s não re-renderiza a cena)
    });
    voz.current = v;
    // a cada meio segundo: com quem manter conexão (os vizinhos) e quem está falando
    let chave = "";
    const relogio = setInterval(() => {
      const viz = motor.current?.vizinhosDeVoz(); if (!viz) return;
      v.pares(escolherPares(viz.eu, viz.outros, v.conectados()));
      const f = quemFala(viz.outros), k = f.map((x) => x.id).join(",");
      if (k !== chave) { chave = k; setFalando(f); }
    }, 500);
    return () => { clearInterval(relogio); v.dispose(); voz.current = null; setEstado("desligada"); setEuFalando(false); setFalando([]); };
  }, [euId, canal, motor, avisar, microfone]);

  const ligar = useCallback(async () => {
    const v = voz.current; if (!v) return;
    setEstado("pedindo");
    const ok = await v.abrir(true);
    if (voz.current !== v) return;
    setEstado(ok ? "aberta" : "sem-microfone");
  }, []);
  const desligar = useCallback(() => { void voz.current?.abrir(false); setEstado("desligada"); setEuFalando(false); setAberto(false); }, []);
  const mudo = useCallback((on: boolean) => { if (!vozAtiva(estadoRef.current)) return; voz.current?.mudo(on); setEstado(on ? "muda" : "aberta"); if (on) setEuFalando(false); }, []);

  // a tecla do mudo (fora de campo de texto)
  useEffect(() => {
    const baixo = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== tecla) return;
      const a = document.activeElement;
      if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || (a as HTMLElement).isContentEditable)) return;
      if (!vozAtiva(estadoRef.current)) return;
      e.preventDefault(); mudo(estadoRef.current === "aberta");
    };
    window.addEventListener("keydown", baixo);
    return () => window.removeEventListener("keydown", baixo);
  }, [tecla, mudo]);

  const ativa = vozAtiva(estado), muda = estado === "muda";
  const cor = estado === "aberta" ? (euFalando ? "border-emerald-300 bg-emerald-400/25 text-emerald-50" : "border-emerald-300/50 bg-black/50 text-emerald-100")
    : muda ? "border-rose-300/60 bg-rose-500/15 text-rose-100" : "border-white/15 bg-black/50 text-white/85";
  return (
    <div className="relative flex items-center gap-2" data-voz={estado}>
      {falando.length > 0 && (
        <p role="status" aria-live="polite" className="pointer-events-none hidden max-w-[220px] truncate rounded-full border border-emerald-300/40 bg-[#062018]/85 px-3 py-1.5 text-xs font-semibold text-emerald-100 sm:block">
          <span aria-hidden>🔊 </span>{falando.map((f) => f.nome).join(", ")}
        </p>
      )}
      <button type="button" aria-expanded={aberto} aria-label={`Voz: ${ROTULO_VOZ[estado]}`} title={ativa ? `Voz (${tecla.toUpperCase()} = mudo)` : "Voz por proximidade"}
        onClick={() => { if (estado !== "pedindo") setAberto((v) => !v); }}
        className={`relative flex h-[44px] items-center gap-1.5 overflow-hidden rounded-full border px-3.5 text-xs font-semibold backdrop-blur focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 ${cor}`}>
        <span aria-hidden>{muda ? "🔇" : "🎙"}</span>
        <span>{estado === "aberta" && euFalando ? "Falando…" : ROTULO_VOZ[estado]}</span>
        {/* o nível do microfone (só com a voz aberta) */}
        <span ref={barra} aria-hidden className={`absolute bottom-0 left-0 h-[3px] w-full origin-left bg-emerald-300 ${estado === "aberta" ? "" : "hidden"}`} style={{ transform: "scaleX(0)" }} />
      </button>
      {aberto && (
        <div className="absolute right-0 top-[52px] z-30 w-[250px] rounded-2xl border border-white/15 bg-[#070c22]/95 p-3 text-xs text-white/85 backdrop-blur">
          {!ativa ? (
            <>
              <p className="leading-relaxed">Fale com quem está perto de você. Quanto mais longe, mais baixo. <strong className="font-semibold text-white">Nada é gravado.</strong></p>
              {estado === "sem-microfone" && <p className="mt-2 text-amber-200">Não consegui usar o microfone. Libere nas permissões do navegador e tente de novo.</p>}
              <button type="button" disabled={estado === "pedindo"} onClick={() => void ligar()} className="mt-3 min-h-[40px] w-full rounded-full bg-emerald-400 px-4 font-semibold text-slate-950 disabled:opacity-60">{estado === "pedindo" ? "Pedindo o microfone…" : "Ligar voz"}</button>
              <p className="mt-2 text-[11px] text-white/55">O navegador vai pedir o microfone só agora.</p>
            </>
          ) : (
            <>
              <button type="button" onClick={() => mudo(!muda)} aria-pressed={muda} className={`min-h-[40px] w-full rounded-full border px-4 font-semibold ${muda ? "border-rose-300/60 bg-rose-500/20 text-rose-50" : "border-white/20 bg-white/5 text-white"}`}>{muda ? "Sair do mudo" : "Ficar no mudo"} <kbd className="ml-1 rounded border border-white/25 px-1 font-mono text-[10px]">{tecla.toUpperCase()}</kbd></button>
              <button type="button" onClick={desligar} className="mt-2 min-h-[40px] w-full rounded-full border border-white/15 px-4 text-white/80">Desligar a voz</button>
              <p className="mt-2 text-[11px] leading-relaxed text-white/55">Só quem está perto ouve você. Desligar solta o microfone. Nada é gravado.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
