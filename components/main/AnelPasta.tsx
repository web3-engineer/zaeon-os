"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { useModoLeve } from "@/lib/ui/useModoLeve";
import { FASES, RAIOS as R, arco, giroDoNome, linhaDoNome, ponto } from "./anelGeometria";
import styles from "./anel-pasta.module.css";

const ETAPAS = ["anel", "licoes", "produto", "pasta"] as const;
/** a pose do desenho de cada etapa: a 3 (só o link) deixou de ser uma chamada — o link já chega dentro da pasta selada */
const POSE = [0, 1, 2, 4] as const;
/** quanto cada etapa fica em cena (ms); a −1 é o respiro entre uma volta e outra, com as peças ainda espalhadas */
const TEMPO = [2100, 3500, 2400, 5200] as const;   // a 2ª inclui a onda de quando o anel fecha
/** quando a última lição acende (ms dentro da etapa 1): é aí que o anel "fecha" */
const FECHA_MS = 120 + 11 * 165 + 260;
const RESPIRO = 450;

/** a frase da pasta não cabe numa linha só: quebra no espaço mais perto do meio (sem espaço, fica inteira) */
export function emDuasLinhas(frase: string): string[] {
  if (frase.length <= 30) return [frase];
  const meio = frase.length / 2;
  let corte = -1;
  for (let i = 0; i < frase.length; i++) if (frase[i] === " " && (corte < 0 || Math.abs(i - meio) < Math.abs(corte - meio))) corte = i;
  return corte < 0 ? [frase] : [frase.slice(0, corte), frase.slice(corte + 1)];
}

type Var = CSSProperties & Record<`--${string}`, string | number>;

/**
 * "Transforme sua ideia em realidade": o caminho de um projeto na Sala de Estudos. O anel se monta, as lições se
 * completam, ele abre uma lição por dentro (visual, pergunta, fonte e conferência), ganha o link que qualquer pessoa confere, e tudo entra em UMA pasta — o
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
        <svg viewBox="-290 -290 580 580" style={{ "--fecha": `${FECHA_MS}ms` } as Var} data-etapa={atual < 0 ? -1 : POSE[atual]} data-parado={parado ? "" : undefined} className={styles.svg} aria-hidden="true">
          <defs>
            {FASES.map((f) => <path key={f.id} id={`anel-nome-${f.id}`} d={linhaDoNome(f.id === "fundamento" ? 107 : 98, f.ini, f.ini + f.span)} />)}
            <radialGradient id="anel-nucleo"><stop stopColor="#e6fbff" stopOpacity={1} /><stop offset=".3" stopColor="#5fd4ff" stopOpacity={0.85} /><stop offset=".72" stopColor="#2b7fd6" stopOpacity={0.4} /><stop offset="1" stopColor="#0b2540" stopOpacity={0} /></radialGradient>
            <linearGradient id="anel-pasta-frente" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#2f6fb5" /><stop offset="1" stopColor="#1b4684" /></linearGradient>
          </defs>

          {/* a pasta, por trás do que entra nela */}
          <path className={styles.pastaFundo} d="M-200 -72a16 16 0 0 1 16-16h112a16 16 0 0 1 12 5l22 25h222a16 16 0 0 1 16 16v170h-400z" fill="#173a6e" />

          <g className={styles.documento}>
            <rect x={-82} y={-108} width={164} height={216} rx={6} fill="#f7fafc" />
            <text x={-62} y={-74} className={styles.docTitulo}>{k("documento")}</text>
            <path d="M-62 -54H62M-62 -38H62M-62 -22H30" stroke="#94a9bd" strokeWidth={5} strokeLinecap="round" />
            <path d="M-62 60V4M-62 60H62" stroke="#94a9bd" strokeWidth={2} />
            <path className={styles.docCurva} pathLength={1} d="M-56 50C-30 46-26 20-4 22S26-2 58-6" fill="none" stroke="#0891b2" strokeWidth={5} strokeLinecap="round" />
            <path d="M-62 82H40" stroke="#94a9bd" strokeWidth={5} strokeLinecap="round" />
          </g>

          {/* uma lição aberta: o que existe dentro de cada pedaço do anel */}
          <g className={styles.foto}>
            <rect x={-140} y={-116} width={280} height={232} rx={8} fill="#fdfefe" />
            <g>
              <rect x={-128} y={-104} width={120} height={134} rx={6} fill="#0b2540" />
              <text x={-118} y={-86} className={styles.cartaoRotuloClaro}>{k("cartao.visual")}</text>
              <g transform="translate(-68 -26)">
                <g className={styles.cartaoGira} fill="none" stroke="#7fe0ff" strokeWidth={2} strokeLinejoin="round">
                  <path d="M0 -36l34 18v38l-34 18l-34-18v-38z" />
                  <path d="M-34 -18l34 18l34-18M0 0v38" />
                  <circle r={4} fill="#7fe0ff" stroke="none" />
                </g>
              </g>
              <text x={4} y={-86} className={styles.cartaoRotulo}>{k("cartao.pergunta")}</text>
              <path d="M4 -70H124M4 -56H96" stroke="#94a9bd" strokeWidth={5} strokeLinecap="round" />
              <rect x={4} y={-40} width={120} height={20} rx={10} fill="none" stroke="#c9d8e6" strokeWidth={1.5} />
              <rect x={4} y={-14} width={120} height={20} rx={10} fill="#d1fae5" stroke="#10b981" strokeWidth={1.5} />
              <path d="M104 -4l4 4 7-8" fill="none" stroke="#059669" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
              <rect x={4} y={12} width={120} height={18} rx={9} fill="none" stroke="#c9d8e6" strokeWidth={1.5} />
              <path d="M-128 44H128" stroke="#e2eaf1" strokeWidth={1.5} />
              <path d="M-124 54h9a4 4 0 0 1 4 4v10a3 3 0 0 0-3-3h-10zM-102 54h-9a4 4 0 0 0-4 4" fill="none" stroke="#4b6178" strokeWidth={1.8} strokeLinejoin="round" />
              <text x={-100} y={66} className={styles.cartaoRotulo}>{k("cartao.fonte")}</text>
              <circle cx={118} cy={61} r={9} fill="#10b981" />
              <path d="M113.500 61l3.500 3.500 6-7" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
              <text x={103} y={66} textAnchor="end" className={styles.cartaoRotulo}>{k("cartao.conferido")}</text>
            </g>
            <text x={0} y={100} textAnchor="middle" className={styles.fotoNome}>{k("cartao.titulo")}</text>
          </g>

          <g className={styles.pastaFrente}>
            <path d="M-212 -18a14 14 0 0 1 14-16h396a14 14 0 0 1 14 16l-12 192a18 18 0 0 1-18 16h-364a18 18 0 0 1-18-16z" fill="url(#anel-pasta-frente)" />
            <path d="M-198 -33h396" stroke="#8fc6f5" strokeWidth={1.5} opacity={0.7} />
            <text x={-84} y={42} className={styles.pastaNome}>{k("projeto")}</text>
            <text x={-84} y={66} className={styles.pastaSub}>{emDuasLinhas(k("pasta_conteudo")).map((l, i) => <tspan key={i} x={-84} dy={i ? 19 : 0}>{l}</tspan>)}</text>
          </g>

          {/* o lacre: a faixa fecha a boca da pasta e o selo carimba em cima */}
          <g className={styles.lacre}>
            <path className={styles.lacreFaixa} pathLength={1} d="M-198 -33H198" />
            <g transform="translate(0 -33)">
              <g className={styles.lacreSelo}>
                <circle className={styles.lacreOnda} r={30} />
                <circle r={30} fill="#0b2540" stroke="#7fe0ff" strokeWidth={2.5} />
                <circle r={23} fill="none" stroke="#7fe0ff" strokeWidth={1} strokeDasharray="2 5" opacity={0.7} />
                <path d="M-7 -3v-4a7 7 0 0 1 14 0v4" fill="none" stroke="#e6fbff" strokeWidth={3} strokeLinecap="round" />
                <rect x={-11} y={-3} width={22} height={17} rx={4} fill="#e6fbff" />
              </g>
            </g>
          </g>

          <g className={styles.link}>
            <rect x={-172} y={-27} width={344} height={54} rx={27} className={styles.linkFundo} />
            <path d="M-140 6l12-12m-17 5l-5 5a8.5 8.5 0 0 0 12 12l5-5m2-14l5-5a8.5 8.5 0 0 1 12 12l-5 5" transform="translate(-6 -4)" fill="none" stroke="#67d8f2" strokeWidth={3} strokeLinecap="round" />
            <text x={-104} y={6} className={styles.linkTexto}>zaeon.com.br/estudo/a7k2</text>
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
                  <g className={styles.fase} style={{ "--dx": `${fx}px`, "--dy": `${fy}px`, "--entra": `${fi * 130}ms` } as Var}>
                    <path d={arco(R.fase0, R.fase1, f.ini + 0.6, f.ini + f.span - 0.6)} />
                    <text className={styles.faseNome}><textPath href={`#anel-nome-${f.id}`} startOffset="50%" textAnchor="middle">{k(`fases.${f.id}`)}</textPath></text>
                  </g>
                  {f.licoes.map((lic, i) => {
                    const a = f.ini + i * 30, m = a + 15, [dx, dy] = ponto(170, m), [tx, ty] = ponto((R.licao0 + R.licao1) / 2, m);
                    return (
                      <g key={lic} className={styles.licao} style={{ "--dx": `${dx}px`, "--dy": `${dy}px`, "--entra": `${fi * 130 + 70 + i * 45}ms`, "--feita": `${120 + ordem++ * 165}ms` } as Var}>
                        <path className={styles.peca} d={arco(R.licao0, R.licao1, a + 0.5, a + 29.5)} />
                        {/* a energia da lição feita corre até o centro */}
                        <path className={styles.raio} pathLength={1} d={`M${ponto(R.licao0 + 6, m).join(" ")}L${ponto(R.centro - 4, m).join(" ")}`} />
                        {f.partes.includes(i) && <path className={styles.parte} d={arco(R.parte0, R.parte1, a + 0.5, a + 29.5)} />}
                        <text x={tx} y={ty} transform={`rotate(${giroDoNome(m)} ${tx} ${ty})`} dominantBaseline="central" textAnchor="middle">{k(`licoes.${lic}`)}</text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
            {/* quando a última lição acende, duas ondas saem do centro e varrem o anel */}
            <circle className={styles.onda} r={R.parte1} style={{ "--fecha": `${FECHA_MS}ms` } as Var} />
            <circle className={styles.onda} r={R.parte1} style={{ "--fecha": `${FECHA_MS + 220}ms` } as Var} />
            <g className={styles.centro} style={{ "--fecha": `${FECHA_MS}ms` } as Var}>
              <circle r={R.centro} />
              {/* o núcleo: brilho que respira, duas órbitas girando e a carga que enche conforme as lições acendem */}
              <circle className={styles.nucleo} r={R.centro - 2} fill="url(#anel-nucleo)" />
              <g className={styles.orbita}><circle r={R.centro - 9} /></g>
              <g className={styles.orbitaB}><circle r={R.centro - 17} /></g>
              <circle className={styles.carga} r={R.centro - 3} pathLength={1} transform="rotate(30)" />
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
