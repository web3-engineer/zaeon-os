"use client";
/**
 * ConviteTravessia — a página pública do jogo (/travessia): convida, abre o jogo e recebe quem sai dele. O fim do jogo
 * DENTRO do cyberespaço leva a um destino que pede login; aqui ele volta para esta tela. O jogo só baixa no "Jogar agora".
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import TravessiaUnity from "@/components/cyber/TravessiaUnity";
import { ROTA_TRAVESSIA, tempoLegivel, textoDoConvite } from "@/lib/cyber/travessiaConvite";
import type { FimDaTravessia } from "@/lib/cyber/travessia";

type Tela = "convite" | "jogo" | "chegou" | "saiu" | "erro";

const TEXTOS: Record<Exclude<Tela, "jogo">, { titulo: string; texto: string; jogar: string }> = {
  convite: { titulo: "Relaxa um pouco do trabalho e joga.", texto: "Suba na moto e chegue ao buraco negro. No caminho tem asteroides, drones, serafins e um monstro que dorme no Vazio.", jogar: "Jogar agora" },
  chegou: { titulo: "Você chegou ao buraco negro.", texto: "Pausa bem aproveitada. Agora manda para alguém que também precisa de uma.", jogar: "Jogar de novo" },
  saiu: { titulo: "O buraco negro continua lá.", texto: "Quando o trabalho apertar de novo, a moto está pronta.", jogar: "Tentar de novo" },
  erro: { titulo: "O jogo não abriu.", texto: "Confira a internet e tente de novo. Se continuar assim, atualize o navegador ou abra o link em outro aparelho.", jogar: "Tentar de novo" },
};

const TECLAS: [string, string][] = [["WASD ou setas", "pilotar"], ["Espaço", "acelerar"], ["F", "atirar"], ["Q", "girar e escapar"], ["G", "laser"], ["Esc", "pausar"]];

const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2ef2ff]";

/** no celular o jogo é na horizontal: tela cheia e deitada, onde o navegador deixa (no iPhone o próprio jogo pede para girar) */
async function deitarTela() {
  if (!matchMedia("(pointer: coarse)").matches) return;
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    await (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> })?.lock?.("landscape");
  } catch { /* o navegador não deixa: segue sem */ }
}
const soltarTela = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };

export default function ConviteTravessia() {
  const [tela, setTela] = useState<Tela>("convite"), [ms, setMs] = useState<number | null>(null);
  const [envio, setEnvio] = useState<"copiado" | "manual" | null>(null);
  useEffect(() => soltarTela, []);

  const jogar = () => { setMs(null); setEnvio(null); setTela("jogo"); void deitarTela(); };
  const fechar = (fim: FimDaTravessia) => { soltarTela(); setTela(fim === "erro" ? "erro" : ms !== null ? "chegou" : "saiu"); };

  const compartilhar = async () => {
    const url = `${location.origin}${ROTA_TRAVESSIA}`, text = textoDoConvite(ms);
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: "Travessia", text, url }); return; }
      catch (e) { if ((e as Error)?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(`${text} ${url}`); setEnvio("copiado"); } catch { setEnvio("manual"); }
  };

  if (tela === "jogo") {
    return (
      <div className="fixed inset-0 z-[310] bg-black">
        <TravessiaUnity textoPular="Voltar" onAberta={() => {}} onFim={(f) => { if (f.venceu) setMs(f.ms); }} onFechar={fechar} />
      </div>
    );
  }

  const t = TEXTOS[tela];
  return (
    <main className="fixed inset-0 z-[200] overflow-y-auto bg-[#020304] text-[#e8ffff]">
      <div className="relative flex min-h-full flex-col justify-end sm:justify-center landscape:justify-center">
        <picture>
          <source media="(orientation: portrait)" srcSet="/travessia-convite/capa-cel.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element -- a capa troca de recorte pela orientação da tela */}
          <img src="/travessia-convite/capa.webp" alt="" fetchPriority="high" className="absolute inset-x-0 top-0 h-[64svh] w-full object-cover landscape:h-full landscape:object-[72%_50%]" />
        </picture>
        <div aria-hidden className="absolute inset-x-0 top-0 h-[64.1svh] bg-gradient-to-t from-[#020304] via-transparent to-transparent landscape:h-full landscape:bg-gradient-to-r landscape:from-[#020304] landscape:from-30% landscape:via-[#020304]/50 landscape:via-45% landscape:to-60%" />

        <div className="relative w-full max-w-[600px] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[44svh] landscape:max-w-[min(600px,56vw)] landscape:py-3 landscape:pr-0 landscape:pl-[max(1.5rem,6vw)]">
          <h1 className="font-display text-balance text-[clamp(1.75rem,min(1.2rem+3.2vw,10svh),3.75rem)] font-semibold leading-[1.05] tracking-[-0.03em]">{t.titulo}</h1>
          {tela === "chegou" && ms !== null && <p className="mt-4 text-xl font-medium text-[#f0d9b8]">Seu tempo: {tempoLegivel(ms)}</p>}
          <p className="mt-4 max-w-[46ch] text-pretty text-base leading-relaxed text-[#e8ffff]/85 lg:text-lg">{t.texto}</p>

          <div className="mt-6 flex flex-wrap items-center gap-2 lg:gap-3">
            <button type="button" onClick={jogar} className={`min-h-[52px] rounded-md bg-[#2ef2ff] px-5 lg:px-8 text-base font-semibold text-[#02181c] transition-colors hover:bg-[#8af8ff] ${FOCO}`}>{t.jogar}</button>
            <button type="button" onClick={compartilhar} className={`min-h-[52px] rounded-md border border-[#e8ffff]/35 bg-[#020304]/50 px-5 lg:px-6 text-base font-medium transition-colors hover:border-[#e8ffff]/80 ${FOCO}`}>{tela === "chegou" ? "Desafiar alguém" : "Mandar para alguém"}</button>
          </div>
          <p role="status" className="select-text text-sm [&:not(:empty)]:mt-3 text-[#f0d9b8]">{envio === "copiado" ? "Convite copiado. É só colar na conversa." : envio === "manual" ? `Copie o link: ${location.origin}${ROTA_TRAVESSIA}` : ""}</p>

          {tela === "convite" ? (
            <>
              <p className="mt-3 text-sm leading-relaxed text-[#e8ffff]/75">Grátis e sem login. Baixa cerca de 14 MB. Tem sangue e monstros assustadores.</p>
              <dl className="mt-5 hidden flex-wrap gap-x-5 gap-y-2 text-sm [@media(pointer:fine)]:flex">
                {TECLAS.map(([tecla, faz]) => <div key={tecla} className="flex gap-1.5"><dt className="font-semibold">{tecla}</dt><dd className="text-[#e8ffff]/75">{faz}</dd></div>)}
              </dl>
            </>
          ) : (
            <Link href="/" className={`mt-3 inline-flex min-h-[44px] items-center text-sm font-medium underline decoration-[#e8ffff]/40 underline-offset-4 hover:decoration-current ${FOCO}`}>Conhecer a Zaeon, que fez este jogo</Link>
          )}
        </div>
      </div>
    </main>
  );
}
