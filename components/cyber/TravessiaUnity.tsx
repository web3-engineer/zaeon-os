"use client";
/**
 * TravessiaUnity — a fase de moto (Unity) por cima do cyberespaço (lib/cyber/travessia). Só existe enquanto está aberta:
 * nada dela baixa antes. A cena 3D fica PAUSADA e o som dela calado (`onAberta`); fechar pede pro jogo encerrar (solta a
 * memória da placa de vídeo) e só então tira o iframe, e a viagem segue (chega no destino, volta pra nave, ou, se não abriu, vai direto ao destino).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ENCERRAR_TRAVESSIA, lerEventoTravessia, urlDaTravessia, type FimDaTravessia } from "@/lib/cyber/travessia";

export default function TravessiaUnity({ moto, traje, onAberta, onFechar }: { moto?: string | null; traje?: string | null; onAberta(aberta: boolean): void; onFechar(fim: FimDaTravessia): void }) {
  const quadro = useRef<HTMLIFrameElement>(null), cb = useRef({ onAberta, onFechar }), saindo = useRef(false);
  cb.current = { onAberta, onFechar };
  const [pronto, setPronto] = useState(false), [src] = useState(() => urlDaTravessia({ moto, traje }));

  const fechar = useCallback((fim: FimDaTravessia) => {
    if (saindo.current) return; saindo.current = true;
    quadro.current?.contentWindow?.postMessage(ENCERRAR_TRAVESSIA, location.origin);
    setTimeout(() => cb.current.onFechar(fim), 250);
  }, []);

  useEffect(() => {
    if (document.pointerLockElement) document.exitPointerLock();
    cb.current.onAberta(true);
    const ouvir = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== quadro.current?.contentWindow) return;
      const m = lerEventoTravessia(e.data);
      if (m?.evento === "pronto") { setPronto(true); quadro.current?.focus(); }
      else if (m?.evento === "sair") fechar(m.seguir ? "seguir" : "nave");
      else if (m?.evento === "erro") fechar("erro");
    };
    addEventListener("message", ouvir);
    return () => { removeEventListener("message", ouvir); cb.current.onAberta(false); };
  }, [fechar]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Travessia" className="absolute inset-0 z-[80] bg-black">
      <iframe ref={quadro} src={src} title="Travessia: a corrida de moto até o buraco negro" allow="autoplay; fullscreen; gamepad" className="h-full w-full border-0" />
      {/* enquanto carrega dá pra pular; depois, quem pula é o menu do próprio jogo (Esc ou o botão de pausa) */}
      {!pronto && <button type="button" onClick={() => fechar("seguir")} className="absolute left-3 top-3 min-h-[44px] rounded-full border border-white/20 bg-black/60 px-4 text-xs font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400">Pular a travessia</button>}
    </div>
  );
}
