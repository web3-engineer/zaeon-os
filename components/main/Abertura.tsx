"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import i18n from "@/src/i18n";
import { SAIDA_MS, TETO_MS, faltaParaSair } from "@/lib/ui/abertura";
import { modoLeveAtivo } from "@/lib/ui/modoLeve";
import { segurarPrecarga } from "@/lib/cyber/precarga";
import LogoZaeonVetor from "./LogoZaeonVetor";
import styles from "./abertura.module.css";

/** os textos do idioma chegaram? */
function textosProntos(): Promise<void> {
  if (i18n.isInitialized) return Promise.resolve();
  return new Promise((ok) => { i18n.on("initialized", () => ok()); });
}

/** depois que a cortina sai, o cyberespaço ainda espera isto pra começar a baixar (a entrada do hero roda lisa) */
const FOLGA_CYBER_MS = 1500;

const semAssinatura = () => () => {};

/**
 * A primeira coisa que aparece na landing: a logo do menu, grande, se desenhando. Vem PRONTA no HTML do servidor (não
 * espera o JavaScript) e sai quando o site embaixo pode ser visto inteiro.
 *
 * Só na carga da página: chegando em "/" por um link de dentro do site nada está carregando, e a cortina não monta
 * (na hidratação o React usa o valor do servidor, `true`; numa navegação interna, o do navegador, `false`).
 */
export default function Abertura() {
  const cargaDaPagina = useSyncExternalStore(semAssinatura, () => false, () => true);
  const [fase, setFase] = useState<"cobrindo" | "saindo" | "fora">(cargaDaPagina ? "cobrindo" : "fora");
  const cortina = useRef<HTMLDivElement>(null);

  // o motor do cyberespaço (MBs) não disputa a banda nem o processador com a primeira tela
  const naTela = fase !== "fora";
  useEffect(() => {
    if (!naTela) return;
    const soltar = segurarPrecarga({ maxMs: TETO_MS * 2 });
    return () => { setTimeout(soltar, FOLGA_CYBER_MS); };
  }, [naTela]);

  useEffect(() => {
    if (fase === "fora") return;
    if (fase === "saindo") {
      const fim = setTimeout(() => setFase("fora"), SAIDA_MS);
      return () => clearTimeout(fim);
    }
    // conta desde que a logo começou a se desenhar (o HTML chega bem antes deste código)
    const desenho = cortina.current?.getAnimations?.()[0]?.currentTime;
    const apareceu = performance.now() - (typeof desenho === "number" ? desenho : 0);
    const menosMovimento = modoLeveAtivo() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let vivo = true;
    let saida: ReturnType<typeof setTimeout> | undefined;
    const avaliar = (pronto: boolean) => {
      if (!vivo) return;
      const falta = faltaParaSair({ decorrido: performance.now() - apareceu, pronto, menosMovimento });
      if (falta === null) return;
      clearTimeout(saida);
      saida = setTimeout(() => setFase("saindo"), falta);
    };
    const teto = setTimeout(() => avaliar(false), Math.max(0, TETO_MS - (performance.now() - apareceu)) + 20);
    void textosProntos()
      .then(() => document.fonts?.ready)
      .then(() => avaliar(true), () => avaliar(true));
    return () => { vivo = false; clearTimeout(teto); clearTimeout(saida); };
  }, [fase]);

  if (fase === "fora") return null;
  return (
    <div ref={cortina} className={styles.cortina} data-abertura={fase} data-saindo={fase === "saindo" ? "" : undefined} aria-hidden="true">
      <LogoZaeonVetor recorte="abertura" className={styles.logo} />
    </div>
  );
}
