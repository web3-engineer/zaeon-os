"use client";

import { useEffect, useRef } from "react";
import { CICLO_MS } from "@/lib/ui/cicloFundo";
import { DURACAO_S, GATILHO, JANELA_FIM, alvosDosAgentes, celulasDoAgente, redeEmCamadas, sorteio, suave } from "@/lib/ui/interludioNeural";
import { GLIFOS } from "@/lib/ui/matrixVeu";
import { useReduzMovimento } from "@/lib/ui/useReduzMovimento";

/**
 * O mergulho no cérebro: neurônios → rede neural → agentes de caracteres → nós quebrados → energia até o átomo.
 * Enquanto roda, o ciclo das cenas fica parado (`data-interludio` no fundo; a regra está em hero-aquario.module.css)
 * e este canvas cobre a tela; no fim, o ciclo segue de onde parou. Com "reduzir movimento" não acontece.
 */
const AZUL = "#359ed4", CLARO = "#9fe6ff", VERDE = "#61f7bc", ROXO = "#a579ef";
/** tamanho de um caractere do agente (px): menor em tela estreita, para os três caberem lado a lado */
const celDoAgente = (largura: number) => Math.max(5, Math.min(15, largura / 78));

export default function InterludioNeural() {
  const tela = useRef<HTMLCanvasElement>(null);
  const reduz = useReduzMovimento();

  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext("2d");
    const fundo = canvas?.parentElement;
    if (!canvas || !ctx || !fundo) return;
    if (reduz) return;

    let vivo = true, quadro = 0, ultimo = 0, t = -1, jaRodou = false, larg = 0, alt = 0, dpr = 1;
    let ciclo: Animation | null = null;

    // a cena é sempre a mesma: tudo sorteado uma vez, em frações da tela
    const r = sorteio(20270102);
    const neuronios = Array.from({ length: 13 }, () => ({
      x: 0.08 + r() * 0.84, y: 0.1 + r() * 0.8, raio: 5 + r() * 5,
      ramos: Array.from({ length: 5 + ((r() * 3) | 0) }, () => { const a = r() * Math.PI * 2; return Array.from({ length: 4 }, (_, k) => ({ a: a + (r() - 0.5) * 0.9, d: 0.035 + r() * 0.03 + k * 0.004 })); }),
    }));
    const { nos, fios } = redeEmCamadas();
    const alvos = alvosDosAgentes(nos);
    const fase = fios.map(() => r()), pressa = fios.map(() => 0.5 + r() * 0.9);
    const celulas = celulasDoAgente();
    const agentes = alvos.map((a) => ({ ...a, cel: celulas.map((c) => ({ ...c, sai: 3.9 + r() * 0.9, g: (r() * GLIFOS.length) | 0 })), cacos: Array.from({ length: 16 }, () => ({ a: r() * Math.PI * 2, v: 70 + r() * 150, g: (r() * GLIFOS.length) | 0 })) }));

    const relogio = (): number | null => {
      if (!ciclo || ciclo.playState === "idle") ciclo = fundo.getAnimations({ subtree: true }).find((a) => { const c = a.effect?.getComputedTiming(); return !!c && c.duration === CICLO_MS && c.delay === 0 && c.iterations === Infinity; }) ?? null;
      const agora = ciclo?.currentTime;
      return typeof agora === "number" ? (agora % CICLO_MS) / CICLO_MS : null;
    };
    const medir = () => {
      const b = canvas.getBoundingClientRect();
      if (!b.width || !b.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5); larg = b.width; alt = b.height;
      canvas.width = Math.round(larg * dpr); canvas.height = Math.round(alt * dpr);
    };
    const corDoFundo = () => {
      for (let el: Element | null = fundo; el; el = el.parentElement) { const c = getComputedStyle(el).backgroundColor; if (c && c !== "transparent" && !/^rgba\(.*,\s*0\)$/.test(c)) return c; }
      return "#030014";
    };

    const pintar = () => {
      const X = (x: number) => x * larg, Y = (y: number) => y * alt, menor = Math.min(larg, alt), CEL = celDoAgente(larg);
      const geral = suave(t / 0.45) * (1 - suave((t - (DURACAO_S - 0.8)) / 0.8));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, larg, alt);
      ctx.globalAlpha = geral; ctx.fillStyle = corDoFundo(); ctx.fillRect(0, 0, larg, alt);
      ctx.lineCap = "round";

      // 1) neurônios: os ramos crescem enquanto a câmera entra
      const aNeuro = geral * (1 - suave((t - 2.0) / 1.3));
      if (aNeuro > 0.01) {
        const zoom = 0.75 + t * 0.42, cresce = suave(t / 1.7);
        ctx.save(); ctx.translate(larg / 2, alt / 2); ctx.scale(zoom, zoom); ctx.translate(-larg / 2, -alt / 2);
        ctx.strokeStyle = AZUL; ctx.fillStyle = CLARO;
        for (const n of neuronios) {
          for (const ramo of n.ramos) {
            let x = X(n.x), y = Y(n.y);
            ctx.beginPath(); ctx.moveTo(x, y);
            ramo.forEach((seg, k) => { const parte = Math.min(1, Math.max(0, cresce * ramo.length - k)); x += Math.cos(seg.a) * seg.d * menor * parte; y += Math.sin(seg.a) * seg.d * menor * parte; ctx.lineTo(x, y); });
            ctx.globalAlpha = aNeuro * 0.7; ctx.lineWidth = 1.3; ctx.stroke();
          }
          ctx.globalAlpha = aNeuro * (0.75 + 0.25 * Math.sin(t * 5 + n.x * 40));
          ctx.beginPath(); ctx.arc(X(n.x), Y(n.y), n.raio, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      // 2) a rede neural, com a energia correndo pelos fios (pisca forte depois das quebras)
      const aRede = geral * suave((t - 2.1) / 1.1) * (1 - suave((t - 7.9) / 1.1));
      const aceso = suave((t - 6.1) / 0.6);
      const quebrado = (i: number) => { const a = alvos.find((q) => q.no === i); return a ? t - a.quebra : -1; };
      if (aRede > 0.01) {
        ctx.lineWidth = 1;
        fios.forEach(([a, b], k) => {
          const pisca = aceso * (0.5 + 0.5 * Math.sin(t * 19 + fase[k] * 50));
          ctx.globalAlpha = aRede * (0.24 + 0.45 * pisca); ctx.strokeStyle = pisca > 0.6 ? CLARO : AZUL;
          ctx.beginPath(); ctx.moveTo(X(nos[a].x), Y(nos[a].y)); ctx.lineTo(X(nos[b].x), Y(nos[b].y)); ctx.stroke();
          const onde = (t * pressa[k] * (1 + aceso * 1.6) + fase[k]) % 1;
          ctx.globalAlpha = aRede * (0.35 + 0.65 * aceso); ctx.fillStyle = aceso > 0.5 ? VERDE : CLARO;
          ctx.beginPath(); ctx.arc(X(nos[a].x + (nos[b].x - nos[a].x) * onde), Y(nos[a].y + (nos[b].y - nos[a].y) * onde), 1.6 + aceso * 1.4, 0, Math.PI * 2); ctx.fill();
        });
        nos.forEach((n, i) => {
          const q = quebrado(i);
          if (q >= 0) {   // o clarão da quebra
            ctx.globalAlpha = aRede * Math.max(0, 1 - q / 0.7); ctx.strokeStyle = VERDE; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(X(n.x), Y(n.y), 10 + q * 130, 0, Math.PI * 2); ctx.stroke();
            return;
          }
          ctx.globalAlpha = aRede; ctx.fillStyle = "#0b2a44"; ctx.strokeStyle = CLARO; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(X(n.x), Y(n.y), 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        });
      }

      // 3) os agentes: caracteres caem e montam cada um em cima do seu nó; depois pulam nele e o nó se parte
      if (t > 3.9 && aRede > 0.01) {
        ctx.font = `700 ${CEL + 2}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        const troca = Math.floor(t * 7);
        for (const ag of agentes) {
          const n = nos[ag.no], antes = ag.quebra - t;
          const pulo = antes > 0 && antes < 0.5 ? -Math.sin((1 - antes / 0.5) * Math.PI) * 26 : 0;
          const x0 = X(n.x) - 5.5 * CEL, y0 = Y(n.y) - 9 * CEL - (antes > 0 ? 16 : 4) + pulo;
          for (const c of ag.cel) {
            const chega = suave((t - c.sai) / 0.75);
            if (chega <= 0) continue;
            const y = (y0 + c.y * CEL) * chega + (-20 - c.y * 30) * (1 - chega);
            ctx.globalAlpha = aRede * (0.35 + 0.65 * chega); ctx.fillStyle = chega < 1 ? CLARO : VERDE;
            ctx.fillText(GLIFOS[(c.g + (((troca + c.x * 3 + c.y) % 9) === 0 ? troca : 0)) % GLIFOS.length], x0 + (c.x + 0.5) * CEL, y);
          }
          if (antes <= 0) for (const caco of ag.cacos) {   // os cacos do nó, em caracteres
            const q = -antes, some = Math.max(0, 1 - q / 1.1);
            ctx.globalAlpha = aRede * some; ctx.fillStyle = CLARO;
            ctx.fillText(GLIFOS[caco.g], X(n.x) + Math.cos(caco.a) * caco.v * q, Y(n.y) + Math.sin(caco.a) * caco.v * q + 60 * q * q);
          }
        }
      }

      // 4) o átomo: a energia dos nós quebrados converge e pisca nas órbitas
      const aAtomo = geral * suave((t - 7.5) / 0.9);
      if (aAtomo > 0.01) {
        const cx = larg / 2, cy = alt / 2, tam = menor * (0.16 + 0.2 * suave((t - 7.5) / 2.4)), pisca = 0.62 + 0.38 * Math.sin(t * 23);
        ctx.lineWidth = 1.4;
        for (const ag of agentes) {
          const n = nos[ag.no], vai = suave((t - 7.5) / 1.0);
          ctx.globalAlpha = aAtomo * (1 - suave((t - 8.6) / 0.8)) * pisca; ctx.strokeStyle = VERDE;
          ctx.beginPath(); ctx.moveTo(X(n.x), Y(n.y)); ctx.lineTo(X(n.x) + (cx - X(n.x)) * vai, Y(n.y) + (cy - Y(n.y)) * vai); ctx.stroke();
        }
        for (let o = 0; o < 3; o++) {
          ctx.save(); ctx.translate(cx, cy); ctx.rotate((o * Math.PI) / 3 + t * 0.12);
          ctx.globalAlpha = aAtomo * (0.45 + 0.4 * pisca); ctx.strokeStyle = o === 1 ? ROXO : AZUL; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(0, 0, tam, tam * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
          const e = t * (2.6 + o * 0.7) + o * 2;
          ctx.globalAlpha = aAtomo; ctx.fillStyle = CLARO;
          ctx.beginPath(); ctx.arc(Math.cos(e) * tam, Math.sin(e) * tam * 0.36, 4, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2 + t * 0.8, d = k === 0 ? 0 : tam * 0.075;
          ctx.globalAlpha = aAtomo; ctx.fillStyle = k % 2 ? ROXO : VERDE;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, tam * 0.05, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const terminar = () => { t = -1; fundo.removeAttribute("data-interludio"); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); };

    const laco = (agora: number) => {
      if (!vivo) return;
      quadro = requestAnimationFrame(laco);
      const dt = ultimo ? Math.min(0.1, (agora - ultimo) / 1000) : 0;
      ultimo = agora;
      if (document.hidden || fundo.hasAttribute("data-fundo-pausado")) return;
      if (t < 0) {
        const c = relogio();
        if (c === null) return;
        if (c < GATILHO) jaRodou = false;                       // o ciclo deu a volta: pode rodar de novo
        // janela larga: se os quadros travarem em cima do gatilho, o mergulho ainda roda neste ciclo
        else if (!jaRodou && c < JANELA_FIM) { jaRodou = true; t = 0; medir(); fundo.setAttribute("data-interludio", ""); }
        return;
      }
      t += dt;
      if (t >= DURACAO_S) { terminar(); return; }
      pintar();
    };

    quadro = requestAnimationFrame(laco);
    const obs = "ResizeObserver" in window ? new ResizeObserver(() => { if (t >= 0) medir(); }) : null;
    obs?.observe(canvas);
    return () => {
      vivo = false; cancelAnimationFrame(quadro); obs?.disconnect(); fundo.removeAttribute("data-interludio");
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [reduz]);

  return <canvas ref={tela} data-interludio-neural="" className="absolute inset-0 z-[1] h-full w-full" aria-hidden="true" />;
}
