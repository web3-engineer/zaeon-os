"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import type { AvatarManifest } from "@/lib/avatars/estados";
import SpriteAvatar from "@/components/agents/avatar/SpriteAvatar";
import { useAmbienteAvatar, useManifesto, usePresenca } from "@/components/agents/avatar/hooks";
import {
  EVT_ZAEON_ATIVIDADE,
  atividadeAtual,
  type AtividadeDiretora,
  EVT_ZAEON_ESCREVENDO,
  EVT_ZAEON_MICROFONE,
  gerandoAgora,
  nomeDaPersona,
  type DetalheMicrofone,
  type PersonaId,
} from "@/lib/research/zaeonEventos";

// Quadros faciais alinhados aos dois uniformes da diretora.
type PoseDiretora = "clasp" | "think" | "present" | "type" | "left" | "right";
const manifestoDiretora = (tema: "light" | "dark", pose: PoseDiretora): AvatarManifest => {
  const quadro = (estado: string) => {
    if (pose === "left") return `/avatars/aura/director-${tema}-clasp-${estado}.webp`;
    if (pose === "right") return `/avatars/aura/director-${tema}-right-idle.webp`;
    return `/avatars/aura/director-${tema}-front-${pose}-${estado}.webp`;
  };
  const estados = pose === "present"
    ? { idle: quadro("idle"), blink: quadro("blink"), talk: quadro("talk"), talk_half: quadro("idle") }
    : { idle: quadro("idle"), blink: quadro("blink") };
  return { agentId: "aura", versao: "director-3", motor: "sprite", estados, pequeno: estados };
};
const POSES: readonly PoseDiretora[] = ["clasp", "think", "present", "type", "left", "right"];
const DIRETORA = {
  light: Object.fromEntries(POSES.map(p => [p, manifestoDiretora("light", p)])) as Record<PoseDiretora, AvatarManifest>,
  dark: Object.fromEntries(POSES.map(p => [p, manifestoDiretora("dark", p)])) as Record<PoseDiretora, AvatarManifest>,
};

/** O painel acompanha a conversa usando os retratos 2D próprios de cada persona. */
export default function ZaeonDocumentos({ persona, lendo = false, reagir = 0, atividadeSimulada }: {
  persona: PersonaId;
  lendo?: boolean;
  reagir?: number;
  atividadeSimulada?: AtividadeDiretora | null;
}) {
  const { resolvedTheme } = useTheme();
  const nome = nomeDaPersona(persona);
  const manifest = useManifesto(persona);
  const presenca = usePresenca(persona);
  const { reduzido, lite } = useAmbienteAvatar();
  const [atividadeReal, setAtividadeReal] = useState<AtividadeDiretora | null>(null);
  const [escrevendo, setEscrevendo] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [reagindo, setReagindo] = useState(false);
  const ultimaReacao = useRef(reagir);
  const [virada, setVirada] = useState<"left" | "right" | null>(null);
  const [gestoLivre, setGestoLivre] = useState(false);
  const [olhar, setOlhar] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setEscrevendo(gerandoAgora());
    setAtividadeReal(atividadeAtual());
    const aoAtividade = (e: Event) => setAtividadeReal((e as CustomEvent<AtividadeDiretora | null>).detail);
    window.addEventListener(EVT_ZAEON_ATIVIDADE, aoAtividade);
    const aoEscrever = (e: Event) => setEscrevendo(!!(e as CustomEvent<boolean>).detail);
    const aoMicrofone = (e: Event) => setOuvindo(!!(e as CustomEvent<DetalheMicrofone>).detail?.ligado);
    window.addEventListener(EVT_ZAEON_ESCREVENDO, aoEscrever);
    window.addEventListener(EVT_ZAEON_MICROFONE, aoMicrofone);
    return () => {
      window.removeEventListener(EVT_ZAEON_ATIVIDADE, aoAtividade);
      window.removeEventListener(EVT_ZAEON_ESCREVENDO, aoEscrever);
      window.removeEventListener(EVT_ZAEON_MICROFONE, aoMicrofone);
    };
  }, []);

  useEffect(() => {
    if (ultimaReacao.current === reagir) return;
    ultimaReacao.current = reagir;
    setReagindo(true);
    const timer = window.setTimeout(() => setReagindo(false), 1800);
    return () => window.clearTimeout(timer);
  }, [reagir]);

  const atividade = atividadeSimulada ?? atividadeReal;
  const sinal = ouvindo ? "ouvindo" : lendo || reagindo ? "pensando" :
    presenca.sinal !== "idle" ? presenca.sinal : atividade === "perguntando" ? "falando" :
    atividade === "escrevendo" || atividade === "pesquisando" || atividade === "pensando" ? "pensando" :
    escrevendo ? "pensando" : "idle";
  const status = ouvindo ? "Ouvindo você" : lendo ? "Lendo seu documento" : reagindo ? "Olhando seu documento" :
    atividade === "pesquisando" ? "Pesquisando na web" : atividade === "escrevendo" ? "Escrevendo" :
    atividade === "perguntando" ? "Fazendo uma pergunta" : sinal === "pensando" ? "Pensando" :
    sinal === "falando" ? "Respondendo" : "Pronta para conversar";

  useEffect(() => {
    if (persona !== "aura" || sinal !== "idle" || reduzido || lite) {
      setGestoLivre(false);
      return;
    }
    const timer = window.setTimeout(() => setGestoLivre(v => !v),
      gestoLivre ? 5500 : 18000 + Math.random() * 10000);
    return () => window.clearTimeout(timer);
  }, [persona, sinal, reduzido, lite, gestoLivre]);

  // As viradas acontecem em intervalos variáveis e sempre retornam ao centro.
  useEffect(() => {
    if (persona !== "aura" || sinal !== "idle" || reduzido || lite || gestoLivre) {
      setVirada(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setVirada(virada ? null : Math.random() < .5 ? "left" : "right");
    }, virada ? 1800 + Math.random() * 2600 : 9000 + Math.random() * 15000);
    return () => window.clearTimeout(timer);
  }, [persona, sinal, reduzido, lite, gestoLivre, virada]);

  const pose: PoseDiretora = !ouvindo && !lendo && !reagindo && (atividade === "pesquisando" || atividade === "escrevendo") ? "type" :
    !ouvindo && !lendo && !reagindo && atividade === "perguntando" ? "present" :
    sinal === "pensando" ? "think" :
    sinal === "falando" || (sinal === "idle" && gestoLivre) ? "present" :
    sinal === "idle" && virada ? virada : "clasp";

  if (persona === "aura") return (
    <section aria-label="Aura, assistente" className="relative flex h-full min-h-[380px] flex-col overflow-hidden rounded-2xl bg-[#eee8f6] text-[#292039] dark:bg-[#151322] dark:text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_52%,#ffffff_0%,#e5daf3_45%,#d1c2e5_85%)] dark:bg-[radial-gradient(ellipse_at_50%_52%,#594171_0%,#29223c_42%,#151322_78%)]" />
      <div className="relative z-10 flex items-center justify-between px-5 pt-5">
        <div><p className="text-base font-semibold">Aura</p><p className="text-xs text-violet-700 dark:text-violet-200/80" aria-live="polite">{status}</p></div>
        <span className="h-2 w-2 rounded-full bg-emerald-300" />
      </div>
      <div className="relative flex min-h-0 flex-1 items-end justify-center overflow-hidden">
        <div className="aura-stage relative w-full" data-sinal={sinal} data-reduzido={reduzido}
          onPointerMove={e => {
            if (reduzido || lite || e.pointerType !== "mouse") return;
            const r = e.currentTarget.getBoundingClientRect();
            setOlhar({ x: ((e.clientX - r.left) / r.width - .5) * 4, y: ((e.clientY - r.top) / r.height - .5) * 3 });
          }} onPointerLeave={() => setOlhar({ x: 0, y: 0 })}>
          <div className="aura-parallax" style={{ transform: `translate(${olhar.x}%, ${olhar.y}%)` }}>
            <div className="aura-frame relative" role="img" aria-label="Aura, personagem anime">
              {POSES.map(p => (
                <div key={p} className="aura-pose absolute inset-0" data-posa={p} data-ativa={p === pose} aria-hidden>
                  <SpriteAvatar manifest={DIRETORA[resolvedTheme === "dark" ? "dark" : "light"][p]}
                    sinal={p === "type" ? "idle" : p === pose ? sinal : "idle"} hover={false} vivo={p === pose && !lite}
                    reduzido={reduzido} pequeno={false} boca={p === pose ? presenca.boca : null} />
                  {p === "type" && p === pose && !reduzido && !lite && (
                    <span aria-hidden className="aura-typing-motion absolute inset-0" />
                  )}
                </div>
              ))}
              {(pose === "type") && <TecladoHolografico pesquisar={atividade === "pesquisando"} animar={!reduzido && !lite} />}
            </div>
          </div>
        </div>
      </div>
      <style>{`
        .aura-stage { max-width: min(100%, 490px, calc(min(65vh, 650px) * 1086 / 1448)); transform-origin: 50% 95%; }
        .aura-frame { aspect-ratio:1086 / 1448; width:100%; }
        .aura-parallax { transition: transform 140ms ease-out; transform-origin: 50% 90%; }
        .aura-pose { opacity:0; transition:opacity 180ms ease-in-out; pointer-events:none; }
        .aura-pose[data-ativa="true"] { opacity:1; }
        .aura-pose[data-posa="type"][data-ativa="true"] .zav-quadros { animation:auraTeclas .72s ease-in-out infinite; }
        @keyframes auraTeclas { 0%,100%{transform:translateY(0)} 25%{transform:translateY(1px) rotate(.12deg)} 65%{transform:translateY(-1px) rotate(-.12deg)} }
        .aura-holo { pointer-events:none; position:absolute; color:#bfa4ff; border:1px solid #bfa4ff88; background:#60439424; box-shadow:0 0 12px #a78bfa55; }
        .aura-keys { bottom:12%; left:18%; width:68%; height:8%; border-radius:6px; transform:perspective(180px) rotateX(48deg); background-image:repeating-linear-gradient(90deg,transparent 0 8%,#c4b5fd77 8% 9%),repeating-linear-gradient(0deg,transparent 0 27%,#c4b5fd77 27% 30%); }
        .aura-search { bottom:29%; left:3%; width:41%; height:13%; border-radius:6px; padding:5%; }
        .aura-search i { display:block; height:2px; margin:6% 0; background:#c4b5fd99; border-radius:4px; }
        .aura-search i:nth-child(2) { width:72%; }
        .aura-scan { position:absolute; inset:0; background:linear-gradient(transparent 85%,#c4b5fd99); animation:auraScan 2s linear infinite; }
        @keyframes auraScan { from{transform:translateY(-30%);opacity:0} 20%,80%{opacity:1} to{transform:translateY(30%);opacity:0} }
        .aura-stage[data-reduzido="false"] { animation: auraBreath 5s ease-in-out infinite; }
        .aura-stage[data-reduzido="false"][data-sinal="pensando"] { animation: auraThink 2.8s ease-in-out infinite; }
        .aura-stage[data-reduzido="false"][data-sinal="ouvindo"] { animation: auraListen 3s ease-in-out infinite; }
        .aura-stage[data-reduzido="false"][data-sinal="falando"] { animation: auraTalk 1.2s ease-in-out infinite; }
        @keyframes auraBreath { 0%,100%{transform:translateY(0) scale(1)} 50%{transform:translateY(-4px) scale(1.008)} }
        @keyframes auraThink { 0%,100%{transform:rotate(-1deg)} 50%{transform:rotate(1deg) translateY(-3px)} }
        @keyframes auraListen { 0%,100%{transform:rotate(0)} 45%{transform:rotate(-1.5deg) translateY(2px)} }
        @keyframes auraTalk { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-5px) rotate(.35deg)} }
        @media(prefers-reduced-motion:reduce){.aura-stage{animation:none!important}.aura-parallax{transform:none!important;transition:none!important}.aura-pose{transition:none!important}.aura-pose[data-posa="type"][data-ativa="true"] .zav-quadros,.aura-scan{animation:none!important}}
      `}</style>
    </section>
  );

  return (
    <section aria-label={`${nome}, assistente de estudos`} className="relative flex h-full min-h-[320px] flex-col overflow-hidden rounded-2xl bg-[#15152c] text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,rgba(184,145,246,0.24),transparent_60%)]" />
      <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-5">
        <div>
          <p className="text-sm font-semibold tracking-wide text-white">{nome}</p>
          <p className="mt-1 text-xs text-violet-100/75" aria-live="polite">{status}</p>
        </div>
        <span aria-hidden className="h-2 w-2 rounded-full bg-[#a6e4da] shadow-[0_0_12px_#a6e4da]" />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 py-3">
        <div className="relative aspect-square w-full max-w-[360px] overflow-hidden rounded-[35%_35%_18%_18%] shadow-[0_22px_70px_rgba(6,5,25,0.38)]" role="img" aria-label={`Retrato de ${nome}`}>
          {manifest ? (
            <SpriteAvatar manifest={manifest} sinal={sinal} hover={false} vivo={!lite && !ouvindo} reduzido={reduzido || ouvindo} pequeno={false} boca={presenca.boca} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/avatars/${persona}/idle.webp`} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
        </div>
      </div>
      <p className="relative px-5 pb-5 text-center text-xs leading-relaxed text-violet-100/60">Sua companhia para conversar e estudar.</p>
    </section>
  );
}

function TecladoHolografico({ pesquisar, animar }: { pesquisar: boolean; animar: boolean }) {
  return <div aria-hidden className="pointer-events-none absolute inset-0">
    <div className="aura-holo aura-keys" />
    {pesquisar && <div className="aura-holo aura-search">
      <i /><i /><i />
      {animar && <span className="aura-scan" />}
    </div>}
  </div>;
}
