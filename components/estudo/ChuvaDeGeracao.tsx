"use client";
/**
 * A CHUVA: colunas de letras caindo, no jeito do filme, enquanto o estudo é gerado. As letras não são ao acaso:
 * cada coluna vai soletrando o tema e os títulos das lições, com símbolos entre uma palavra e outra.
 * Um canvas só, ~20 quadros por segundo, parado com a aba escondida; com "menos movimento" desenha um quadro e fica.
 */
import { useEffect, useRef } from "react";

const SIMBOLOS = "01アイウエオカキクケコサシスセソタチツテトナニヌネノ∑∂√π≈≠ΔΩλμ{}[]<>/=+";
const PASSO = 18;
const VERDE = "94,255,190";

export default function ChuvaDeGeracao({ palavras }: { palavras: string[] }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const vocab = useRef<string[]>([]);
  vocab.current = palavras.map((p) => p.trim().toUpperCase()).filter(Boolean);

  useEffect(() => {
    const c = tela.current;
    // sem matchMedia (ambiente de teste) não há o que desenhar
    if (!c || typeof window.matchMedia !== "function") return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    type Coluna = { linha: number; passo: number; texto: string; i: number };
    let colunas: Coluna[] = [], largura = 0, altura = 0, quadro = 0, ultimo = 0;
    const sorteia = (n: number) => Math.floor(Math.random() * n);
    const palavra = () => {
      const v = vocab.current;
      const p = v.length && Math.random() < 0.6 ? v[sorteia(v.length)] : "";
      return p + Array.from({ length: 3 + sorteia(7) }, () => SIMBOLOS[sorteia(SIMBOLOS.length)]).join("");
    };
    const medir = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      largura = c.clientWidth; altura = c.clientHeight;
      c.width = Math.round(largura * dpr); c.height = Math.round(altura * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `${PASSO - 3}px ui-monospace, 'JetBrains Mono', Menlo, monospace`;
      ctx.textAlign = "center";
      const linhas = Math.ceil(altura / PASSO);
      colunas = Array.from({ length: Math.ceil(largura / PASSO) }, () => ({ linha: sorteia(linhas) - 6, passo: 0.4 + Math.random() * 0.8, texto: palavra(), i: sorteia(8) }));
      ctx.fillStyle = "#03070a"; ctx.fillRect(0, 0, largura, altura);
    };
    const pintar = () => {
      ctx.fillStyle = "rgba(3,7,10,0.065)"; ctx.fillRect(0, 0, largura, altura);
      const linhas = Math.ceil(altura / PASSO);
      colunas.forEach((col, x) => {
        const antes = Math.floor(col.linha);
        col.linha += col.passo;
        const agora = Math.floor(col.linha);
        if (agora === antes || agora < 0) return;
        const letra = col.texto[col.i % col.texto.length];
        col.i += 1;
        if (col.i >= col.texto.length) { col.texto = palavra(); col.i = 0; }
        const px = x * PASSO + PASSO / 2;
        // a letra de cima volta ao verde; a da ponta é quase branca
        ctx.fillStyle = `rgba(${VERDE},0.85)`; ctx.fillText(letra, px, agora * PASSO);
        ctx.fillStyle = "rgba(235,255,246,0.95)"; ctx.fillText(col.texto[col.i % col.texto.length], px, (agora + 1) * PASSO);
        if (agora > linhas + 4 && Math.random() < 0.4) { col.linha = -sorteia(12); col.passo = 0.35 + Math.random() * 0.75; }
      });
    };
    const laco = (t: number) => {
      quadro = requestAnimationFrame(laco);
      if (document.hidden || t - ultimo < 50) return;
      ultimo = t; pintar();
    };
    medir();
    if (parado) {
      // um quadro só: as colunas já escritas, sem cair
      const linhas = Math.ceil(altura / PASSO);
      colunas.forEach((col, x) => {
        const fim = sorteia(linhas);
        for (let y = Math.max(0, fim - 14); y <= fim; y++) { ctx.fillStyle = `rgba(${VERDE},${(0.12 + (0.6 * (y - (fim - 14))) / 14).toFixed(2)})`; ctx.fillText(col.texto[y % col.texto.length], x * PASSO + PASSO / 2, y * PASSO); }
      });
    } else quadro = requestAnimationFrame(laco);
    const ro = new ResizeObserver(() => { medir(); });
    ro.observe(c);
    return () => { cancelAnimationFrame(quadro); ro.disconnect(); };
  }, []);

  return <canvas ref={tela} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
