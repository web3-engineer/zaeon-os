"use client";

import { useEffect, useRef } from "react";
import { CICLO_S, GLIFOS, abertura, cobertura, grade } from "@/lib/ui/matrixVeu";
import { useModoLeve } from "@/lib/ui/useModoLeve";
import { useReduzMovimento } from "@/lib/ui/useReduzMovimento";

/**
 * O véu de caracteres por cima das cenas de fundo do topo (CiclosAquario + MarCardumes, que continuam intactas).
 *
 * Duas coisas num canvas só:
 *  - a CAPA: a cor do fundo com um caractere vazado em cada célula. Com a capa fechada, a cena de trás só aparece
 *    por dentro dos caracteres, nas cores dela; quando a capa abre, fica a cena original inteira;
 *  - a CHUVA: caracteres caindo só enquanto a capa está fechada; somem junto com ela (cena aberta = tela limpa).
 *
 * O relógio é o da própria animação em CSS (lido dela), então o véu acompanha as cenas até quando elas pausam.
 * Com "reduzir movimento" as cenas não animam e o véu não aparece.
 */
const NIVEIS = 6;

export default function MatrixVeu() {
  const tela = useRef<HTMLCanvasElement>(null);
  const leve = useModoLeve();
  const reduz = useReduzMovimento();

  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext("2d");
    const fundo = canvas?.parentElement;
    if (!canvas || !ctx || !fundo) return;
    if (reduz) return;

    let vivo = true, quadro = 0, relogio = 0, ultimo = 0, inicio = 0, mostrado = 0;
    let g = grade(1, 1), larg = 0, alt = 0, dpr = 1;
    let brilho = new Float32Array(0), glifo = new Uint8Array(0), cabeca = new Float32Array(0), passo = new Float32Array(0);
    let capa: HTMLCanvasElement | null = null, capaCtx: CanvasRenderingContext2D | null = null, corDaCapa = "";
    let ciclo: Animation | null = null;

    const fonte = () => `700 ${Math.round(g.celH * 1.02)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    /** a cor sólida que está atrás do fundo (sobe pelos pais até achar uma que não seja transparente) */
    const corDoFundo = () => {
      for (let el: Element | null = fundo; el; el = el.parentElement) {
        const c = getComputedStyle(el).backgroundColor;
        if (c && !/^rgba\(.*,\s*0\)$/.test(c) && c !== "transparent") return c;
      }
      return document.documentElement.classList.contains("dark") ? "#030014" : "#ffffff";
    };

    /** o instante do ciclo das cenas (s), lido da animação em CSS; null enquanto ela não existe */
    const instante = (): number | null => {
      if (!ciclo || ciclo.playState === "idle") {
        ciclo = fundo.getAnimations({ subtree: true }).find((a) => {
          const t = a.effect?.getComputedTiming();
          return !!t && t.duration === CICLO_S * 1000 && t.delay === 0 && t.iterations === Infinity;
        }) ?? null;
      }
      const agora = ciclo?.currentTime;
      return typeof agora === "number" ? (agora / 1000) % CICLO_S : null;
    };

    const furar = (i: number) => {
      if (!capaCtx) return;
      const x = (i % g.cols) * g.celW, y = ((i / g.cols) | 0) * g.celH;
      capaCtx.globalCompositeOperation = "source-over";
      capaCtx.clearRect(x, y, g.celW, g.celH); capaCtx.fillStyle = corDaCapa; capaCtx.fillRect(x, y, g.celW, g.celH);
      capaCtx.globalCompositeOperation = "destination-out";
      capaCtx.fillText(GLIFOS[glifo[i]], x + g.celW / 2, y);
    };

    const fazerCapa = () => {
      capa = document.createElement("canvas"); capa.width = canvas.width; capa.height = canvas.height;
      capaCtx = capa.getContext("2d");
      if (!capaCtx) return;
      corDaCapa = corDoFundo();
      capaCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      capaCtx.font = fonte(); capaCtx.textBaseline = "top"; capaCtx.textAlign = "center";
      capaCtx.fillStyle = corDaCapa; capaCtx.fillRect(0, 0, larg, alt);
      capaCtx.globalCompositeOperation = "destination-out";
      for (let i = 0; i < glifo.length; i++) capaCtx.fillText(GLIFOS[glifo[i]], ((i % g.cols) + 0.5) * g.celW, ((i / g.cols) | 0) * g.celH);
    };

    const medir = () => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, leve ? 1 : 1.5);
      larg = r.width; alt = r.height;
      canvas.width = Math.round(larg * dpr); canvas.height = Math.round(alt * dpr);
      g = grade(larg, alt, leve);
      const n = g.cols * g.rows;
      brilho = new Float32Array(n); glifo = new Uint8Array(n);
      for (let i = 0; i < n; i++) glifo[i] = (Math.random() * GLIFOS.length) | 0;
      cabeca = new Float32Array(g.cols); passo = new Float32Array(g.cols);
      for (let c = 0; c < g.cols; c++) { cabeca[c] = Math.random() * g.rows * 2 - g.rows; passo[c] = 0.45 + Math.random() * 0.75; }
      fazerCapa();
    };

    const quadroNovo = (fechado: number) => {
      const escuro = document.documentElement.classList.contains("dark");
      if (corDoFundo() !== corDaCapa) fazerCapa();   // a pessoa trocou o tema
      // a capa: troca alguns caracteres por quadro, para a cena "tremer" em letras enquanto nasce
      if (fechado > 0.01) for (let k = Math.ceil(glifo.length * 0.012); k > 0; k--) { const i = (Math.random() * glifo.length) | 0; glifo[i] = (Math.random() * GLIFOS.length) | 0; furar(i); }
      // a chuva
      for (let i = 0; i < brilho.length; i++) brilho[i] *= 0.9;
      for (let c = 0; c < g.cols; c++) {
        const antes = Math.floor(cabeca[c]); cabeca[c] += passo[c];
        const agora = Math.floor(cabeca[c]);
        for (let y = Math.max(0, antes + 1); y <= agora && y < g.rows; y++) brilho[y * g.cols + c] = 1;
        if (cabeca[c] > g.rows + 6 && Math.random() < 0.06) { cabeca[c] = -Math.random() * g.rows * 0.5; passo[c] = 0.45 + Math.random() * 0.75; }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // no tema claro o fundo das cenas é um degradê (aparece em todo caractere): a capa fica mais leve para não brigar com o título
      if (fechado > 0.01 && capa) { ctx.globalAlpha = fechado * (escuro ? 1 : 0.62); ctx.drawImage(capa, 0, 0); ctx.globalAlpha = 1; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = fonte(); ctx.textBaseline = "top"; ctx.textAlign = "center";
      const forca = fechado * (escuro ? 1 : 0.6);   // com a cena aberta não sobra caractere nenhum: só a animação original
      if (forca < 0.02) return;   // com a cena aberta a chuva quase some: quem manda é a animação original
      const [r, gg, b] = escuro ? [114, 216, 255] : [14, 116, 144];
      for (let nivel = 1; nivel <= NIVEIS; nivel++) {
        const topo = nivel === NIVEIS;
        ctx.fillStyle = topo ? (escuro ? `rgba(236,252,255,${0.95 * forca})` : `rgba(8,64,84,${0.95 * forca})`) : `rgba(${r},${gg},${b},${Math.pow(nivel / NIVEIS, 1.5) * 0.9 * forca})`;
        for (let i = 0; i < brilho.length; i++) {
          const v = brilho[i];
          if (v < 0.09 || (v >= 0.97 ? NIVEIS : Math.min(NIVEIS - 1, Math.ceil(v * (NIVEIS - 1)))) !== nivel) continue;
          ctx.fillText(GLIFOS[glifo[i]], ((i % g.cols) + 0.5) * g.celW, ((i / g.cols) | 0) * g.celH);
        }
      }
    };

    const laco = (agora: number) => {
      if (!vivo) return;
      quadro = requestAnimationFrame(laco);
      if (agora - ultimo < (leve ? 95 : 55)) return;
      ultimo = agora;
      if (document.hidden || canvas.closest("[data-fundo-pausado]")) return;
      const t = instante();
      if (t === null) return;   // as cenas ainda não começaram (ou não animam): nada por cima delas
      if (!inicio) inicio = agora;
      // durante o mergulho no cérebro o ciclo está parado: nada de véu por cima dele
      const alvo = fundo.hasAttribute("data-interludio") ? 0 : Math.max(cobertura(t), abertura((agora - inicio) / 1000));
      // o véu nunca dá salto (o ciclo pode retomar já dentro de uma passagem)
      mostrado += Math.max(-0.22, Math.min(0.22, alvo - mostrado));
      quadroNovo(mostrado);
    };

    medir();
    quadro = requestAnimationFrame(laco);
    const obs = "ResizeObserver" in window ? new ResizeObserver(() => { clearTimeout(relogio); relogio = window.setTimeout(medir, 140); }) : null;
    obs?.observe(canvas);
    return () => {
      vivo = false; cancelAnimationFrame(quadro); clearTimeout(relogio); obs?.disconnect();
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);   // não deixa quadro congelado
    };
  }, [leve, reduz]);

  return <canvas ref={tela} data-matrix-veu="" className="absolute inset-0 z-[2] h-full w-full" aria-hidden="true" />;
}
