"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { useModoLeve } from "@/lib/ui/useModoLeve";
import { FASES, RAIOS as R, arco, giroDoNome, linhaDoNome, ponto } from "./anelGeometria";
import styles from "./anel-pasta.module.css";

const ETAPAS = ["anel", "licoes", "produto", "link", "pasta"] as const;
/** quanto cada etapa fica em cena (ms); a −1 é o respiro entre uma volta e outra, com as peças ainda espalhadas */
const TEMPO = [3600, 4600, 3600, 3800, 5600] as const;
const RESPIRO = 900;

type Var = CSSProperties & Record<`--${string}`, string | number>;

/**
 * "Transforme sua ideia em realidade": o caminho de um projeto na Sala de Estudos. O anel se monta, as lições se
 * completam, ele vira o produto (com foto), ganha o link que qualquer pessoa confere, e tudo entra em UMA pasta — o
 * anel do começo é o selo dela. A cena inteira é uma etapa (`data-etapa`) e o CSS faz o movimento entre elas.
 */
export default function AnelPasta() {
  const { t } = useTranslation();
  const parado = useModoLeve();
  const raiz = useRef<HTMLDivElement>(null);
  const [etapa, setEtapa] = useState(-1);
  const [naTela, setNaTela] = useState(false);
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setNaTela(true); return; }
    const io = new IntersectionObserver(([e]) => setNaTela(!!e?.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (parado || pausado || !naTela) return;
    const id = setTimeout(() => setEtapa((e) => (e >= ETAPAS.length - 1 ? -1 : e + 1)), etapa < 0 ? RESPIRO : TEMPO[etapa]);
    return () => clearTimeout(id);
  }, [etapa, naTela, parado, pausado]);

  // sem animação: a cena já abre no resultado, e as etapas continuam clicáveis
  const atual = parado && etapa < 0 ? ETAPAS.length - 1 : etapa;
  const k = (c: string) => t(`landing.anel_pasta.${c}`);
  let ordem = 0;

  return (
    <div ref={raiz} className={`zaeon-borda ${styles.cena}`}>
      <ol className={styles.etapas} aria-label={k("rotulo")}>
        {ETAPAS.map((id, i) => (
          <li key={id} data-ativa={i === Math.max(atual, 0) ? "" : undefined} style={{ "--tempo": `${TEMPO[i]}ms` } as Var}>
            <button type="button" onClick={() => setEtapa(i)} aria-current={i === atual ? "step" : undefined}>
              <strong>{k(`etapas.${id}.titulo`)}</strong>
              <span>{k(`etapas.${id}.texto`)}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className={styles.palco}>
        <svg viewBox="-290 -290 580 580" data-etapa={atual} data-parado={parado ? "" : undefined} className={styles.svg} aria-hidden="true">
          <defs>
            {FASES.map((f) => <path key={f.id} id={`anel-nome-${f.id}`} d={linhaDoNome(f.id === "fundamento" ? 107 : 98, f.ini, f.ini + f.span)} />)}
            <clipPath id="anel-foto"><rect x={-128} y={-104} width={256} height={176} rx={4} /></clipPath>
            <linearGradient id="anel-pasta-frente" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#2f6fb5" /><stop offset="1" stopColor="#1b4684" /></linearGradient>
          </defs>

          {/* a pasta, por trás do que entra nela */}
          <path className={styles.pastaFundo} d="M-200 -72a16 16 0 0 1 16-16h112a16 16 0 0 1 12 5l22 25h222a16 16 0 0 1 16 16v232h-400z" fill="#173a6e" />

          <g className={styles.documento}>
            <rect x={-82} y={-108} width={164} height={216} rx={6} fill="#f7fafc" />
            <text x={-62} y={-74} className={styles.docTitulo}>{k("documento")}</text>
            <path d="M-62 -54H62M-62 -38H62M-62 -22H30" stroke="#94a9bd" strokeWidth={5} strokeLinecap="round" />
            <path d="M-62 60V4M-62 60H62" stroke="#94a9bd" strokeWidth={2} />
            <path className={styles.docCurva} pathLength={1} d="M-56 50C-30 46-26 20-4 22S26-2 58-6" fill="none" stroke="#0891b2" strokeWidth={5} strokeLinecap="round" />
            <path d="M-62 82H40" stroke="#94a9bd" strokeWidth={5} strokeLinecap="round" />
          </g>

          <g className={styles.foto}>
            <rect x={-140} y={-116} width={280} height={232} rx={8} fill="#fdfefe" />
            <image href="/assets/landing/estudos/hortas.webp" x={-128} y={-104} width={256} height={176} preserveAspectRatio="xMidYMid slice" clipPath="url(#anel-foto)" />
            <text x={0} y={100} textAnchor="middle" className={styles.fotoNome}>{k("projeto")}</text>
          </g>

          <g className={styles.pastaFrente}>
            <path d="M-212 -18a14 14 0 0 1 14-16h396a14 14 0 0 1 14 16l-12 192a18 18 0 0 1-18 16h-364a18 18 0 0 1-18-16z" fill="url(#anel-pasta-frente)" />
            <path d="M-198 -33h396" stroke="#8fc6f5" strokeWidth={1.5} opacity={0.7} />
            <text x={-84} y={42} className={styles.pastaNome}>{k("projeto")}</text>
            <text x={-84} y={68} className={styles.pastaSub}>{k("pasta_conteudo")}</text>
          </g>

          <g className={styles.link}>
            <rect x={-172} y={-27} width={344} height={54} rx={27} className={styles.linkFundo} />
            <path d="M-140 6l12-12m-17 5l-5 5a8.5 8.5 0 0 0 12 12l5-5m2-14l5-5a8.5 8.5 0 0 1 12 12l-5 5" transform="translate(-6 -4)" fill="none" stroke="#67d8f2" strokeWidth={3} strokeLinecap="round" />
            <text x={-104} y={6} className={styles.linkTexto}>zaeon.com.br/estudo/horta</text>
            <circle cx={145} cy={0} r={15} fill="#10b981" />
            <path className={styles.linkCerto} pathLength={1} d="M138 0l5 5 9-10" fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
          </g>

          {/* o anel — por cima de tudo, porque no fim ele é o selo */}
          <g className={styles.anel}>
            <circle className={styles.selo} r={272} />
            {FASES.map((f, fi) => {
              const [fx, fy] = ponto(150, f.ini + f.span / 2);
              return (
                <g key={f.id} style={{ "--cor": f.cor } as Var}>
                  <g className={styles.fase} style={{ "--dx": `${fx}px`, "--dy": `${fy}px`, "--entra": `${fi * 260}ms` } as Var}>
                    <path d={arco(R.fase0, R.fase1, f.ini + 0.6, f.ini + f.span - 0.6)} />
                    <text className={styles.faseNome}><textPath href={`#anel-nome-${f.id}`} startOffset="50%" textAnchor="middle">{k(`fases.${f.id}`)}</textPath></text>
                  </g>
                  {f.licoes.map((lic, i) => {
                    const a = f.ini + i * 30, m = a + 15, [dx, dy] = ponto(170, m), [tx, ty] = ponto((R.licao0 + R.licao1) / 2, m);
                    return (
                      <g key={lic} className={styles.licao} style={{ "--dx": `${dx}px`, "--dy": `${dy}px`, "--entra": `${fi * 260 + 140 + i * 80}ms`, "--feita": `${250 + ordem++ * 300}ms` } as Var}>
                        <path d={arco(R.licao0, R.licao1, a + 0.5, a + 29.5)} />
                        {f.partes.includes(i) && <path className={styles.parte} d={arco(R.parte0, R.parte1, a + 0.5, a + 29.5)} />}
                        <text x={tx} y={ty} transform={`rotate(${giroDoNome(m)} ${tx} ${ty})`} dominantBaseline="central" textAnchor="middle">{k(`licoes.${lic}`)}</text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
            <g className={styles.centro}>
              <circle r={R.centro} />
              <path d="M-9 -38L15 -23L-9 -8Z" />
              <text y={22} textAnchor="middle">{k("projeto_curto")}</text>
            </g>
          </g>
        </svg>

        {!parado && (
          <button type="button" className={styles.pausa} onClick={() => setPausado((p) => !p)} aria-label={k(pausado ? "continuar" : "pausar")}>
            <svg viewBox="0 0 20 20" width={16} height={16} aria-hidden="true" fill="currentColor">
              {pausado ? <path d="M6 4l10 6-10 6z" /> : <path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z" />}
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
