"use client";

import { EVT_MARKETPLACE, HREF_DO_ITEM, ROTA_MARKETPLACE, estaNoMarketplace, itemAtivo, pedirSairDoMarketplace, type ItemMenu } from "@/lib/ui/marketplaceRota";
import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";
import LogoZaeonVetor from "./LogoZaeonVetor";
import ThemeToggle from "@/components/sub/ThemeToggle";
import ConfigMenu from "@/components/sub/ConfigMenu";
import { ehRotaImersiva } from "@/lib/ui/loungeHub";
import { musica } from "@/lib/audio/musica";
import { useNotificacoes } from "@/components/notificacoes/NotificacoesProvider";
import { numeroNoLinkLab, textoDoSelo } from "@/lib/notificacoes/central";
import "../../src/i18n";

const TRACKS = [
  "/assets/sounds/boot-track.mp3",
  "/assets/sounds/zaeon-theme-chill.mp3",
  "/assets/sounds/zaeon-theme-uplift.mp3"
];

// --- A MÚSICA tem DONO ÚNICO: lib/audio/musica.ts (play/fade/parar). O navbar só pede e mostra. ---
const audioEl = () => musica().elemento(TRACKS[0]) as unknown as HTMLAudioElement;
let globalAudioCtx: AudioContext | null = null;
let globalAnalyser: AnalyserNode | null = null;
let globalSource: MediaElementAudioSourceNode | null = null;

const NUM_BARS = 12;

export const Navbar = () => {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [showTrackName, setShowTrackName] = useState(false);
  
  // --- NOVO: Estado do Modo Foco ---
  const [isFocusMode, setIsFocusMode] = useState(false);

  const barsRef = useRef<(HTMLDivElement | null)[]>([]);
  const isPlayingRef = useRef(false);

  const isHome = pathname === "/";

  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);

  const visualize = () => {
    if (!globalAnalyser) return;
    const dataArray = new Uint8Array(globalAnalyser.frequencyBinCount);
    const render = () => {
      requestAnimationFrame(render);
      if (isPlayingRef.current && globalAnalyser) {
        globalAnalyser.getByteFrequencyData(dataArray);
        barsRef.current.forEach((bar, i) => {
          if (!bar) return;
          const val = dataArray[i * 2] || 0;
          const h = Math.min(100, Math.max(15, (val / 255) * 100 * 1.5));
          bar.style.height = `${h}%`;
        });
      }
    };
    render();
  };

  const initAudioEngine = useCallback(() => {
    const globalAudio = audioEl();
    
    if (!globalAudioCtx) {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      globalAudioCtx = new AudioContext();
    }

    if (!globalSource && globalAudioCtx) {
      globalAnalyser = globalAudioCtx.createAnalyser();
      globalAnalyser.fftSize = 128;
      
      try {
        globalSource = globalAudioCtx.createMediaElementSource(globalAudio);
        globalSource.connect(globalAnalyser);
        globalAnalyser.connect(globalAudioCtx.destination);
      } catch (err) {
        console.warn("Fonte de áudio já conectada pelo navegador.");
      }
    }

    if (globalAudioCtx.state === "suspended") globalAudioCtx.resume();
    visualize(); 
  }, []);

  useEffect(() => {
    setMounted(true);
    
    const m = musica(); audioEl();   // garante o elemento (window.zaeonAudio)
    setIsPlaying(m.estado !== "parado");
    if (m.estado !== "parado" && !isHome) initAudioEngine();
  }, [isHome, initAudioEngine]);

  // Na home, a faixa volta pro início — MAS só se a música estiver PARADA. Tocando ou em fade (a intro), nada
  // de pause()/currentTime=0: era esse corte seco que fazia a música "parar do nada".
  useEffect(() => {
    if (isHome && musica().rebobinarSeParado(TRACKS[0])) setCurrentTrackIndex(0);
  }, [pathname, isHome]);

  // o estado da música vem do dono único (a intro toca/fadeia por ele)
  useEffect(() => musica().inscrever((e) => { setIsPlaying(e !== "parado"); if (e === "tocando") initAudioEngine(); }), [initAudioEngine]);

  // --- NOVO: ESCUTA O SINAL DE MODO FOCO DAS SALAS ---
  useEffect(() => {
    const handleFocusMode = (e: any) => {
      setIsFocusMode(e.detail);
    };
    window.addEventListener("zaeon-focus-mode", handleFocusMode);
    
    // Resetar se mudar de rota
    return () => {
      window.removeEventListener("zaeon-focus-mode", handleFocusMode);
    };
  }, []);

  const togglePlay = () => {
    const m = musica(); m.destravar(); initAudioEngine();
    if (m.estado !== "parado") void m.parar(800);   // pausa com fade, nunca seco
    else void m.tocar(TRACKS[currentTrackIndex]);
  };

  const trocarFaixa = (i: number) => {
    const m = musica(); m.destravar(); initAudioEngine();
    setCurrentTrackIndex(i);
    void m.tocar(TRACKS[i]);   // fade-out da atual → troca → fade-in
  };
  const handleNextTrack = () => trocarFaixa((currentTrackIndex + 1) % TRACKS.length);
  const handlePrevTrack = () => trocarFaixa((currentTrackIndex - 1 + TRACKS.length) % TRACKS.length);

  const getTrackName = () => TRACKS[currentTrackIndex].split('/').pop()?.replace('.mp3', '') || 'Track';
  // #824: dentro do laboratório, o Marketplace é uma aba (não muda a página) — ele avisa, e o menu acende o item certo
  const [noMarketplace, setNoMarketplace] = useState(false);
  useEffect(() => {
    setNoMarketplace(estaNoMarketplace());
    const f = (e: Event) => setNoMarketplace((e as CustomEvent<boolean>).detail);
    window.addEventListener(EVT_MARKETPLACE, f);
    return () => window.removeEventListener(EVT_MARKETPLACE, f);
  }, []);
  const { t } = useTranslation();
  const ativo = itemAtivo(pathname, noMarketplace);
  // "Laboratório" com a vitrine aberta: o link vai pra MESMA página — o laboratório precisa do pedido pra sair dela
  const irAoLaboratorio = () => { if (ativo === "marketplace" && pathname.startsWith("/research-lab")) pedirSairDoMarketplace(); };
  const itens: { id: ItemMenu; href: string; rotulo: string; aoClicar?: () => void }[] = [
    { id: "docs", href: "/docs", rotulo: t("siteNav.docs") },
    { id: "about", href: "/about", rotulo: t("siteNav.about") },
    { id: "laboratorio", href: "/research-lab", rotulo: t("siteNav.lab"), aoClicar: irAoLaboratorio },
    { id: "marketplace", href: ROTA_MARKETPLACE, rotulo: t("siteNav.market") },
    { id: "news", href: "/news", rotulo: t("siteNav.news") },
    // a seção de download da página inicial (components/main/BaixarApp.tsx)
    { id: "app", href: HREF_DO_ITEM.app, rotulo: t("siteNav.app") },
  ];
  // #917: fora do Laboratório o pop-up de notificação não abre (cobria o título da landing); fica um número no link
  // LABORATÓRIO, e o pop-up abre colado no ícone Perfil quando a pessoa entra. No Laboratório o número já está no Perfil.
  const { contador: notificacoes } = useNotificacoes();
  const numeroNoLab = numeroNoLinkLab(notificacoes, pathname);
  const getLinkClassName = (item: ItemMenu) => {
    const active = ativo === item;
    return `transition-all uppercase tracking-[0.2em] text-[0.625rem] font-black ${active ? "text-cyan-500 scale-110" : "text-foreground/50 hover:text-cyan-400"}`;
  };


  if (!mounted) return null;
  // Lounge Cósmico é tela cheia imersiva: sem chrome global.
  if (ehRotaImersiva(pathname)) return null;
  // ferramentas internas de dev (ex.: estúdio de avatar /dev/avatares) — tela cheia, sem o menu do site
  if (pathname?.startsWith("/dev/")) return null;

  return (
    <div
      className={`w-full fixed top-0 z-[100] pt-[env(safe-area-inset-top)] pointer-events-none font-sans transition-all duration-700 ease-in-out ${
        isFocusMode ? "-translate-y-full opacity-0" : "translate-y-0 opacity-100"
      }`}
    >
      {/* Navbar CHAPADA: barra full-width, hairline embaixo, sem pílula/borda redonda/sombra pesada. */}
      {/* A barra usa a COR DO TEMA (var(--background)) com leve transparência + blur — nada de tingir de roxo
          por cima do fundo da landing (o `backdrop-saturate` fazia o branco translúcido puxar pro lavanda). */}
      {/* #947 PR 2: no celular DEITADO (tela baixa + toque) a barra desce para 44 px — com 64 ela levava ~1/4 dos
          ~390 px de altura. Os botões continuam com 44 px de toque. */}
      <div className="pointer-events-auto w-full h-[64px] [@media(max-height:500px)_and_(pointer:coarse)]:h-[44px] flex items-center backdrop-blur-md
          bg-background/80
          border-b border-black/10 dark:border-white/[0.12]
          shadow-[inset_0_1px_0_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14)]">
        <div className="w-full zaeon-borda flex items-center justify-between">

          <Link href="/" className="flex min-h-[44px] items-center transition-opacity hover:opacity-80">
            <LogoZaeonVetor recorte="barra" role="img" aria-label="Zaeon" className="my-[0.6875rem] h-[0.875rem] [@media(max-height:500px)_and_(pointer:coarse)]:my-2 [@media(max-height:500px)_and_(pointer:coarse)]:h-3 w-auto text-slate-900 dark:text-white" />
          </Link>

          <nav aria-label={t("siteNav.site")} className="hidden lg:flex items-center gap-7">
            {itens.map(({ id, href, rotulo, aoClicar }) => (
              <Link key={id} href={href} onClick={aoClicar} className={`${getLinkClassName(id)} ${id === "laboratorio" && numeroNoLab ? "relative" : ""}`} aria-current={ativo === id ? "page" : undefined}
                aria-label={id === "laboratorio" && numeroNoLab ? `${rotulo} (${numeroNoLab} notificações novas)` : undefined}>
                {rotulo}
                {id === "laboratorio" && numeroNoLab > 0 && <NumeroNotificacoes n={numeroNoLab} className="absolute -right-4 -top-2.5" />}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <MenuLinks atual={ativo ? HREF_DO_ITEM[ativo] : null} itens={itens} numeroNoLab={numeroNoLab} />
            <ThemeToggle />
            {/* engrenagem: voz, idioma, convite, Modo CEO (founder), sair — as opções do menu principal */}
            <ConfigMenu />
          </div>
        </div>
      </div>
    </div>
  );
};
/** #917: o número de notificações novas no link LABORATÓRIO (o mesmo azul do selo do Perfil) */
function NumeroNotificacoes({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span aria-hidden data-testid="numero-lab" className={`min-w-[16px] h-[16px] px-1 grid place-items-center rounded-full bg-blue-600 text-[9px] font-bold leading-none tracking-normal text-white normal-case ${className}`}>
      {textoDoSelo(n)}
    </span>
  );
}

/** #713: os links do topo no celular (abaixo de lg a barra não tem espaço pra eles) */
function MenuLinks({ itens, atual, numeroNoLab = 0 }: { itens: { href: string; rotulo: string; aoClicar?: () => void }[]; atual: string | null; numeroNoLab?: number }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();
  const pathname = usePathname();
  useEffect(() => { setAberto(false); }, [pathname]);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    document.addEventListener("pointerdown", fora); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", esc); };
  }, [aberto]);
  return (
    <div ref={raiz} className="relative lg:hidden">
      <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} aria-controls="menu-links-site" aria-label={t(aberto ? "siteNav.close" : "siteNav.open")}
        className="relative w-11 h-11 rounded-full flex items-center justify-center text-[20px] leading-none text-slate-700 dark:text-white/85 hover:bg-slate-900/5 dark:hover:bg-white/10">
        ☰
        {numeroNoLab > 0 && !aberto && <NumeroNotificacoes n={numeroNoLab} className="absolute right-0.5 top-0.5" />}
      </button>
      {aberto && (
        <nav id="menu-links-site" aria-label={t("siteNav.site")}
          className="absolute right-0 top-12 w-56 overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-skpopover/95 backdrop-blur-xl shadow-2xl py-1">
          {itens.map((i) => (
            <Link key={i.href} href={i.href} onClick={() => { i.aoClicar?.(); setAberto(false); }} aria-current={atual === i.href ? "page" : undefined}
              className="flex min-h-[44px] items-center px-4 text-[14px] font-semibold text-slate-700 dark:text-white/85 hover:bg-slate-900/5 dark:hover:bg-white/10 aria-[current=page]:text-cyan-600 dark:aria-[current=page]:text-cyan-300">
              {i.rotulo}
              {i.href === "/research-lab" && numeroNoLab > 0 && <NumeroNotificacoes n={numeroNoLab} className="ml-2" />}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
