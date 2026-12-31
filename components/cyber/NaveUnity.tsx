"use client";
/**
 * NaveUnity — a nave do coworking em Unity (lib/cyber/naveUnity), o começo do cyberespaço. O "Ir para" dela abre a TRAVESSIA:
 * a nave é encerrada antes (dois jogos abertos não cabem na memória de um celular) e volta se a pessoa escolher "Voltar à
 * nave". Com a fatia "bordo" ligada, a sala, a conversa, os estudos, a Zaeon e a voz entram por cima dela (coworking/ABordoUnity).
 * Os botões da página ficam sempre à vista, mesmo se o jogo não carregar. Se ela não abrir, `onErro`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import TravessiaUnity from "./TravessiaUnity";
import { ENCERRAR_NAVE, ROTA_CHEGADA, ROTA_NAVE_ATUAL, lerEventoNave, urlDaNave } from "@/lib/cyber/naveUnity";
import { lookDaVaga } from "@/lib/cyber/motos";
import { LAB_ENTRADA } from "@/lib/ui/loungeHub";
import { fatiaLigada } from "@/lib/cyber/coworking/flags";
import ABordoUnity from "./coworking/ABordoUnity";

const BOTAO = "flex min-h-[44px] items-center rounded-full border border-white/20 bg-black/60 px-4 text-xs font-medium text-white hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400";

const MOTO = lookDaVaga(0).cor;

export default function NaveUnity({ traje, onErro, irPara = (rota) => window.location.assign(rota) }: { traje?: string | null; onErro(): void; irPara?(rota: string): void }) {
  const quadro = useRef<HTMLIFrameElement>(null), cb = useRef({ onErro, irPara });
  cb.current = { onErro, irPara };
  const bordo = fatiaLigada("bordo"), [pronto, setPronto] = useState(false), [estudar, setEstudar] = useState(0);
  const [onde, setOnde] = useState<"nave" | "travessia">("nave"), [src] = useState(() => urlDaNave({ moto: MOTO, traje }));

  /** pede pro jogo soltar a memória da placa de vídeo e só então segue */
  const encerrar = useCallback((depois: () => void) => {
    quadro.current?.contentWindow?.postMessage(ENCERRAR_NAVE, location.origin);
    setTimeout(depois, 250);
  }, []);

  useEffect(() => {
    if (onde !== "nave") return;
    setPronto(false);
    let saindo = false;
    const ouvir = (e: MessageEvent) => {
      if (saindo || e.origin !== location.origin || e.source !== quadro.current?.contentWindow) return;
      const evento = lerEventoNave(e.data);
      if (evento === "pronto") { setPronto(true); quadro.current?.focus(); }
      else if (evento === "estudos" && bordo) setEstudar((n) => n + 1);
      else if (evento === "erro") { saindo = true; cb.current.onErro(); }
      else if (evento === "portal") { saindo = true; encerrar(() => setOnde("travessia")); }
      else if (evento === "estudos") { saindo = true; encerrar(() => cb.current.irPara(LAB_ENTRADA)); }
    };
    addEventListener("message", ouvir);
    return () => removeEventListener("message", ouvir);
  }, [onde, encerrar, bordo]);

  if (onde === "travessia") {
    return <TravessiaUnity moto={MOTO} traje={traje} onAberta={() => {}} onFechar={(fim) => { if (fim === "nave") setOnde("nave"); else cb.current.irPara(ROTA_CHEGADA); }} />;
  }
  return (
    <div className="absolute inset-0 bg-[#03030a]">
      <iframe ref={quadro} src={src} title="Nave do coworking no fundo do mar" allow="autoplay; fullscreen; gamepad" className="h-full w-full border-0" />
      {bordo ? <ABordoUnity quadro={quadro} pronto={pronto} estudar={estudar} botao={BOTAO} /> : <nav aria-label="Outros lugares" className="absolute left-[max(0.75rem,env(safe-area-inset-left))] top-3 flex gap-2">
        <button type="button" onClick={() => encerrar(() => irPara(LAB_ENTRADA))} className={BOTAO}>Estudar</button>
        <button type="button" onClick={() => encerrar(() => irPara(ROTA_NAVE_ATUAL))} title="A nave com convites, conversa e voz" className={BOTAO}>Nave com amigos</button>
      </nav>}
    </div>
  );
}
