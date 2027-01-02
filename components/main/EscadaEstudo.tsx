"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { TituloSecao } from "@/components/layout/secao";
import { DEGRAUS, PILARES_DA_ESCADA, proximoDegrau } from "@/lib/ui/escadaEstudo";
import { useReduzMovimento } from "@/lib/ui/useReduzMovimento";
import styles from "./escada-estudo.module.css";

/**
 * A escada que um estudo sobe, do tema ao estudo pronto. O anel sobe sozinho, sempre, enquanto a seção está na tela.
 * A pessoa também mexe nele: passar o mouse, tocar ou arrastar o dedo pela escada leva o anel ao degrau; enquanto
 * ela mexe (e por alguns segundos depois) a subida espera, e depois continua de onde ficou. Com "Aprofundar" aberto
 * a subida também espera, para dar tempo de ler.
 */
const PASSO_MS = 3200;
const ESPERA_DEPOIS_DO_TOQUE_MS = 6500;

export default function EscadaEstudo() {
  const { t } = useTranslation();
  const [ativo, setAtivo] = useState(0);
  const mexeuEm = useRef(0);
  const fundoAberto = useRef(false);
  const [fundo, setFundo] = useState(false);
  const reduz = useReduzMovimento();
  const secao = useRef<HTMLElement>(null);
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const el = secao.current;
    if (reduz || !el || !("IntersectionObserver" in window)) return;
    let naTela = false;
    const obs = new IntersectionObserver(([e]) => { naTela = e.isIntersecting; }, { threshold: 0.35 });
    obs.observe(el);
    const relogio = window.setInterval(() => {
      if (!naTela || document.hidden || fundoAberto.current || Date.now() - mexeuEm.current < ESPERA_DEPOIS_DO_TOQUE_MS) return;
      setAtivo((a) => proximoDegrau(a));
    }, PASSO_MS);
    return () => { obs.disconnect(); window.clearInterval(relogio); };
  }, [reduz]);

  const escolher = (i: number, focar = false) => {
    mexeuEm.current = Date.now(); setAtivo(i);
    if (focar) botoes.current[i]?.focus();
  };
  const naTecla = (e: KeyboardEvent<HTMLDivElement>) => {
    const passo = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    escolher(Math.min(DEGRAUS.length - 1, Math.max(0, ativo + passo)), true);
  };

  /** mouse por cima, toque ou dedo arrastando: o anel vai para o degrau que está debaixo do ponteiro */
  const noPonteiro = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" ? false : e.type === "pointermove" && e.pressure === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width) return;
    const i = Math.min(DEGRAUS.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * DEGRAUS.length)));
    mexeuEm.current = Date.now();
    setAtivo((a) => (a === i ? a : i));
  };

  const d = DEGRAUS[ativo];
  const texto = (chave: string) => t(`landing.escada.${chave}`, { defaultValue: "" });

  return (
    <section ref={secao} id="escada-do-estudo" className={`zaeon-borda scroll-mt-28 ${styles.secao}`}>
      <TituloSecao className="mx-auto !mt-0 text-balance text-center font-display" forte={texto("titulo")} />
      <p className={styles.sub}>{texto("sub")}</p>

      <div className={styles.palco}>
      <div className={styles.escada} role="group" aria-label={texto("titulo")} onKeyDown={naTecla} onPointerDown={noPonteiro} onPointerMove={noPonteiro} style={{ "--n": DEGRAUS.length, "--ativo": ativo } as CSSProperties}>
        {DEGRAUS.map((degrau, i) => (
          <button
            key={degrau.chave}
            ref={(el) => { botoes.current[i] = el; }}
            type="button"
            className={styles.degrau}
            style={{ "--i": i } as CSSProperties}
            data-ativo={i === ativo ? "" : undefined}
            data-subido={i < ativo ? "" : undefined}
            aria-pressed={i === ativo}
            onClick={() => escolher(i)}
          >
            <span className={styles.numero}>{i + 1}</span>
            <span className={styles.nome}>{texto(`${degrau.chave}.t`)}</span>
          </button>
        ))}
        <span className={styles.anel} aria-hidden="true" />
      </div>

      <div className={styles.painel}>
        <h3 className={styles.painelTitulo}><span aria-hidden="true">{ativo + 1}</span>{texto(`${d.chave}.t`)}</h3>
        <p className={styles.resumo}>{texto(`${d.chave}.r`)}</p>
        <details className={styles.fundo} open={fundo} onToggle={(e) => { const aberto = e.currentTarget.open; setFundo(aberto); fundoAberto.current = aberto; mexeuEm.current = Date.now(); }}>
          <summary>{texto("aprofundar")}</summary>
          <p>{texto(`${d.chave}.d`)}</p>
          <p className={styles.pecasRotulo}>{texto("pecas")}</p>
          <ul className={styles.pecas}>{d.pecas.map((p) => <li key={p}>{p}</li>)}</ul>
        </details>
      </div>
      </div>

      <ul className={styles.pilares}>
        {PILARES_DA_ESCADA.map((p) => (
          <li key={p}>
            <strong>{texto(`pilares.${p}.t`)}</strong>
            <span>{texto(`pilares.${p}.d`)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
