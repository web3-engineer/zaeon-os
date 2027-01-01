"use client";
/**
 * PlayerVideoDoc — o VÍDEO do documento tocando AO VIVO (pedido do dono: "o importante é assistir"; nada de MP4): à
 * esquerda o SLIDE (estética blueprint; os tópicos aparecem frase a frase; o DESTAQUE acende o tópico de que a Zaeon está
 * falando — o "cursor" do Paper2Video, sem modelo; legenda embaixo), à direita a ZAEON HOLOGRAMA com a boca pelo volume
 * da narração. Tudo sincronizado pelos tempos das frases (lib/videodoc/roteiro `posicaoNoVideo`).
 * Play/pausa (espaço), slide anterior/próximo (← →), legenda liga/desliga, Esc fecha.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { posicaoNoVideo } from "@/lib/videodoc/roteiro";
import { inicioDoAlvo, perguntaSobreOPonto } from "@/lib/videodoc/ponteiro";
import PalcoDoSlide from "./PalcoDoSlide";
import { deixas, legendasSrt, legendasVtt } from "@/lib/videodoc/legendas";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";
import { MOTIVO_ERRO, duracaoTexto, useVideoDoc } from "./useVideoDoc";

const HoloZaeonCena = dynamic(() => import("./HoloZaeonCena"), { ssr: false });
const CIANO = "#7fe0ff";

export default function PlayerVideoDoc({ videoId, onFechar, tela, titulo, aoPerguntar }: { videoId: string; onFechar: () => void; /** o nome do vídeo, para citar na pergunta */ titulo?: string; /** recebe o começo de uma pergunta sobre o ponto que está na tela; sem isto o botão “Perguntar” não aparece */ aoPerguntar?: (texto: string) => void; /** por cima da tela inteira (no chat) em vez de por cima da prancha */ tela?: boolean }) {
  const { video, falhou } = useVideoDoc(videoId);
  const audio = useRef<HTMLAudioElement>(null);
  const analisador = useRef<AnalyserNode | null>(null), dados = useRef<Uint8Array | null>(null), ctxAudio = useRef<AudioContext | null>(null);
  useEffect(() => () => { void ctxAudio.current?.close().catch(() => null); }, []);   // fechar o player solta o áudio
  const [t, setT] = useState(0), [tocando, setTocando] = useState(false), [legenda, setLegenda] = useState(true), [ponteiro, setPonteiro] = useState(true);
  const pronto = video?.status === "done" && !!video.roteiro && !!video.tempos;
  const pos = useMemo(() => (pronto ? posicaoNoVideo(video!.roteiro!, video!.tempos!, t) : null), [pronto, video, t]);

  // o volume da voz → a boca do holograma (o AnalyserNode nasce no 1º play: o navegador exige um gesto)
  const ligarAnalisador = useCallback(() => {
    if (analisador.current || !audio.current) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx(), src = ctx.createMediaElementSource(audio.current), an = ctx.createAnalyser();
      an.fftSize = 512; src.connect(an); an.connect(ctx.destination);
      ctxAudio.current = ctx; void ctx.resume().catch(() => null);
      analisador.current = an; dados.current = new Uint8Array(an.fftSize);
    } catch { /* sem WebAudio: a boca cai no sorteio do holograma */ }
  }, []);
  const nivel = useCallback((): number | null => {
    const an = analisador.current, d = dados.current; if (!an || !d) return null;
    an.getByteTimeDomainData(d as Uint8Array<ArrayBuffer>);
    let s = 0; for (let i = 0; i < d.length; i++) { const v = (d[i]! - 128) / 128; s += v * v; }
    return Math.min(1, Math.sqrt(s / d.length) * 4.5);
  }, []);

  const tocar = useCallback(() => { const a = audio.current; if (!a) return; ligarAnalisador(); if (a.paused) void a.play(); else a.pause(); }, [ligarAnalisador]);
  const irSlide = useCallback((d: number) => {
    const a = audio.current; if (!a || !pos) return;
    const alvo = Math.max(0, Math.min(pos.inicioSlide.length - 1, pos.slide + d));
    a.currentTime = (pos.inicioSlide[alvo] ?? 0) + 0.01; setT(a.currentTime);
  }, [pos]);
  // os tópicos que têm fala no slide da vez (só esses levam a algum lugar ao clicar) e o salto até a fala de um deles
  const slideAtual = pos?.slide ?? -1;
  const falados = useMemo(() => new Set(pronto && slideAtual >= 0 ? video!.roteiro!.slides[slideAtual]!.frases.map((f) => f.alvo) : []), [pronto, video, slideAtual]);
  const irAlvo = useCallback((alvo: string) => {
    const a = audio.current; if (!a || !pronto || slideAtual < 0) return;
    const quando = inicioDoAlvo(video!.roteiro!, video!.tempos!, slideAtual, alvo); if (quando === null) return;
    a.currentTime = quando + 0.01; setT(a.currentTime);
  }, [pronto, video, slideAtual]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      // digitando em outro campo (o composer do chat), as teclas são do campo
      const alvo = e.target as HTMLElement | null;
      if (alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable)) return;
      if (e.key === "Escape") onFechar();
      else if (e.key === " ") { e.preventDefault(); tocar(); }
      else if (e.key === "ArrowRight") irSlide(1);
      else if (e.key === "ArrowLeft") irSlide(-1);
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onFechar, tocar, irSlide]);

  const baixarLegendas = (ext: "srt" | "vtt") => {
    if (!pronto) return;
    const ds = deixas(video!.roteiro!, video!.tempos!, video!.duracao ?? 0), u = URL.createObjectURL(new Blob([ext === "srt" ? legendasSrt(ds) : legendasVtt(ds)], { type: ext === "srt" ? "application/x-subrip" : "text/vtt" }));
    const a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo(video?.documento?.titulo ?? video?.titulo ?? "video", ext); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  const slide = pronto && pos ? video!.roteiro!.slides[pos.slide]! : null;
  const total = video?.duracao ?? 0;
  return (
    <div className={`${tela ? "fixed z-[1000]" : "absolute z-[120]"} inset-0 flex items-center justify-center bg-[#020c18]/80 p-3 backdrop-blur-sm md:p-6`} onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onFechar(); }}>
      <div className="relative flex h-full max-h-[720px] w-full max-w-[1180px] flex-col overflow-hidden rounded-[4px] border" style={{ borderColor: CIANO, background: "#0b2c4d", boxShadow: "0 0 40px rgba(127,224,255,.18)" }}>
        {/* o cabeçalho de prancha */}
        <div className="flex flex-none items-center gap-3 border-b px-4 py-2 font-mono text-[11px] tracking-[0.16em]" style={{ borderColor: "rgba(127,224,255,.3)", color: CIANO }}>
          <span>VÍDEO · ZAEON</span><span className="h-px flex-1" style={{ background: `${CIANO}55` }} />
          <span className="max-w-[50%] truncate normal-case tracking-normal text-sky-100/80">{video?.documento?.titulo ?? video?.titulo ?? ""}</span>
          <button type="button" onClick={onFechar} className="text-sky-100/70 hover:text-white" aria-label="Fechar">✕</button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* o SLIDE */}
          <div className="relative min-h-0 flex-1 p-6 md:p-10" style={{ backgroundImage: "linear-gradient(rgba(150,205,255,.1) 1px,transparent 1px),linear-gradient(90deg,rgba(150,205,255,.1) 1px,transparent 1px)", backgroundSize: "40px 40px" }}>
            {!video && !falhou && <Aviso>carregando…</Aviso>}
            {falhou && <Aviso>não consegui abrir este vídeo</Aviso>}
            {video && (video.status === "queued" || video.status === "running") && <Aviso><span className="animate-pulse">▮</span> a Zaeon está preparando o vídeo deste documento — lendo, roteirizando e gravando a voz…</Aviso>}
            {video?.status === "error" && <Aviso>{MOTIVO_ERRO[video.erro ?? ""] ?? `não deu pra gerar: ${video.erro ?? "erro"}`}</Aviso>}
            {slide && pos && (
              <PalcoDoSlide slide={slide} numero={pos.slide + 1} total={video!.roteiro!.slides.length} alvo={pos.alvo} revelados={pos.revelados}
                legenda={legenda ? pos.legenda : null} ponteiro={ponteiro} falados={falados} aoIr={irAlvo} />
            )}
          </div>
          {/* a ZAEON holograma */}
          <div className="relative h-[220px] flex-none border-t md:h-auto md:w-[36%] md:border-l md:border-t-0" style={{ borderColor: "rgba(127,224,255,.25)", background: "radial-gradient(ellipse at 50% 70%, rgba(40,140,255,.18), transparent 70%)" }}>
            <HoloZaeonCena nivel={nivel} falando={tocando} />
          </div>
        </div>
        {/* os CONTROLES */}
        <div className="flex flex-none items-center gap-3 border-t px-4 py-2 font-mono text-[11px] text-sky-100" style={{ borderColor: "rgba(127,224,255,.3)" }}>
          <Botao onClick={() => irSlide(-1)} desab={!pronto} titulo="Slide anterior (←)">⏮</Botao>
          <Botao onClick={tocar} desab={!pronto} titulo="Tocar/pausar (espaço)">{tocando ? "❚❚ pausar" : "▶ assistir"}</Botao>
          <Botao onClick={() => irSlide(1)} desab={!pronto} titulo="Próximo slide (→)">⏭</Botao>
          <div className="relative h-1.5 flex-1 cursor-pointer overflow-hidden rounded bg-sky-950/70" onClick={(e) => { const a = audio.current; if (!a || !total) return; const r = e.currentTarget.getBoundingClientRect(); a.currentTime = ((e.clientX - r.left) / r.width) * total; setT(a.currentTime); }}>
            <div className="h-full" style={{ width: `${total ? (t / total) * 100 : 0}%`, background: `linear-gradient(90deg, ${CIANO}, #7dffb0)` }} />
            {pos?.inicioSlide.map((s, i) => <span key={i} className="absolute top-0 h-full w-px bg-white/30" style={{ left: `${total ? (s / total) * 100 : 0}%` }} />)}
          </div>
          <span className="w-20 text-right text-sky-200/70">{duracaoTexto(t || 0.001)} / {duracaoTexto(total)}</span>
          {aoPerguntar && slide && pos ? <Botao onClick={() => { audio.current?.pause(); aoPerguntar(perguntaSobreOPonto({ video: titulo, slide, alvo: pos.alvo })); onFechar(); }} desab={!pronto} titulo="Fecha o vídeo e começa, na caixa de mensagem, uma pergunta sobre o ponto que está na tela">Perguntar</Botao> : null}
          <Botao onClick={() => setPonteiro((v) => !v)} titulo="Ponteiro: um ponto de luz acompanha o que está sendo falado e o resto recua">{ponteiro ? "Ponteiro ✓" : "Ponteiro"}</Botao>
          <Botao onClick={() => setLegenda((v) => !v)} titulo="Legenda">{legenda ? "CC ✓" : "CC"}</Botao>
          <Botao onClick={() => baixarLegendas("srt")} desab={!pronto} titulo="Baixar a legenda (SRT), para usar em qualquer player">SRT</Botao>
          <Botao onClick={() => baixarLegendas("vtt")} desab={!pronto} titulo="Baixar a legenda (VTT), o formato da web">VTT</Botao>
        </div>
        {pronto && <audio ref={audio} src={`/api/videodoc/${videoId}/audio`} preload="auto" onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} onPlay={() => setTocando(true)} onPause={() => setTocando(false)} onEnded={() => setTocando(false)} />}
      </div>
    </div>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full items-center justify-center text-center font-mono text-[13px] leading-relaxed text-sky-100/75">{children}</div>;
}
function Botao({ children, onClick, desab, titulo }: { children: React.ReactNode; onClick: () => void; desab?: boolean; titulo?: string }) {
  return <button type="button" title={titulo} disabled={desab} onClick={onClick} className="rounded-sm border px-2 py-1 transition hover:bg-white/10 disabled:opacity-40" style={{ borderColor: `${CIANO}88`, color: CIANO }}>{children}</button>;
}
