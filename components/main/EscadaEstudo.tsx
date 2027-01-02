"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { DEGRAUS, proximoDegrau } from "@/lib/ui/escadaEstudo";
import { useReduzMovimento } from "@/lib/ui/useReduzMovimento";
import styles from "./escada-estudo.module.css";

/**
 * A escada que um estudo sobe, do tema ao estudo pronto. O anel sobe sozinho, sempre, enquanto a seção está na tela.
 * A pessoa também mexe nele: passar o mouse, tocar ou arrastar o dedo pela escada leva o anel ao degrau; enquanto
 * ela mexe (e por alguns segundos depois) a subida espera, e depois continua de onde ficou. Com "Aprofundar" aberto
 * a subida também espera, para dar tempo de ler.
 */
const PASSO_MS = 1700;   // o anel leva 0,8 s para subir e descansa o resto
const ESPERA_DEPOIS_DO_TOQUE_MS = 5000;

export default function EscadaEstudo() {
  const { t } = useTranslation();
  const [ativo, setAtivo] = useState(0);
  const mexeuEm = useRef(0);
  const fundoAberto = useRef(false);
  const [fundo, setFundo] = useState(false);
  const reduz = useReduzMovimento();
  const [naTela, setNaTela] = useState(false);
  const secao = useRef<HTMLElement>(null);
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const el = secao.current;
    if (reduz || !el || !("IntersectionObserver" in window)) return;
    let visivel = false;
    const obs = new IntersectionObserver(([e]) => { visivel = e.isIntersecting; if (visivel) setNaTela(true); }, { threshold: 0.3 });
    obs.observe(el);
    const relogio = window.setInterval(() => {
      if (!visivel || document.hidden || fundoAberto.current || Date.now() - mexeuEm.current < ESPERA_DEPOIS_DO_TOQUE_MS) return;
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
    <section ref={secao} id="escada-do-estudo" data-na-tela={naTela ? "" : undefined} className={`zaeon-borda scroll-mt-28 ${styles.secao}`}>
      <h2 className={styles.privado}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7.500a5 5 0 0 1 10 0V10" /><rect x="4.500" y="10" width="15" height="10.500" rx="2.500" /><path d="M12 14v2.500" /></svg>
        {texto("privado")}
      </h2>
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
        <span className={styles.rastro} aria-hidden="true" />
        <span className={styles.anel} aria-hidden="true"><i key={ativo} /></span>
      </div>

      <div className={styles.painel}>
        <div key={d.chave} className={styles.troca}>
        <h3 className={styles.painelTitulo}><span aria-hidden="true">{ativo + 1}</span>{texto(`${d.chave}.t`)}</h3>
        <p className={styles.resumo}>{texto(`${d.chave}.r`)}</p>
        </div>
        <details className={styles.fundo} open={fundo} onToggle={(e) => { const aberto = e.currentTarget.open; setFundo(aberto); fundoAberto.current = aberto; mexeuEm.current = Date.now(); }}>
          <summary>{texto("aprofundar")}</summary>
          <p>{texto(`${d.chave}.d`)}</p>
          <p className={styles.pecasRotulo}>{texto("pecas")}</p>
          <ul className={styles.pecas}>{d.pecas.map((p) => <li key={p}>{p}</li>)}</ul>
        </details>
      </div>
      </div>
    </section>
  );
}
