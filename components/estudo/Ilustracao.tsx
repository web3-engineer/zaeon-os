"use client";
/**
 * Ilustracao — o desenho vivo no palco da lição. Mostra uma camada do acervo num iframe isolado e comanda o desenho pela
 * ponte (lib/ilustracao/ponte): fechado ou em corte, o passo da peça de que o card fala, nomes à vista ou não.
 * A camada seguinte carrega ESCONDIDA, dentro do palco (fora da tela o navegador não desenha), e só troca quando avisa que
 * desenhou, na mesma vista e no mesmo estado: a pessoa vê o desenho ficar mais rico, não vê carregar. A camada nunca desce.
 * Fora do palco (o arquivo aberto sozinho): a página inteira da camada mais rica, com os controles dela.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { estadoDoCard, type CardDoPalco } from "@/lib/ilustracao/estado";
import { lerAviso, type Comando } from "@/lib/ilustracao/ponte";
import type { DadosDaIlustracao } from "@/lib/ilustracao/tipos";
import { C } from "./estilo";

/** o card que a pessoa está lendo (o feed da lição preenche; sem ele, o desenho abre inteiro) */
export const CardDoPalcoCtx = createContext<{ card?: CardDoPalco; indice: number; total: number } | null>(null);

type Situacao = "carregando" | "pronta" | "erro";

/**
 * A espera: enquanto a primeira camada não desenhou, o palco não fica branco. Uma fita de DNA gira no meio, na cor da
 * sala; quando o desenho avisa que está pronto, as duas fitas se abrem para os lados e o desenho aparece por trás, como
 * se elas o formassem (pedido do dono, 30/12). O giro é a hélice (um período mais alta que a janela) descendo um período.
 */
const PASSO = 96, RAIO = 26, MEIO = 60, ALTO = 384, DEGRAUS = 8;
const fita = (lado: 1 | -1) => {
  let d = "";
  for (let y = -PASSO; y <= ALTO; y += 4) d += `${d ? "L" : "M"}${(MEIO + lado * RAIO * Math.sin((2 * Math.PI * y) / PASSO)).toFixed(1)} ${y}`;
  return d;
};
const FITAS = [fita(1), fita(-1)];
/** os degraus (os pares de bases): mais apagados quando as fitas se cruzam, que é quando estão "de lado" */
const DEGRAUS_DA_FITA = Array.from({ length: Math.ceil((ALTO + PASSO) / (PASSO / DEGRAUS)) }, (_, k) => {
  const y = -PASSO + (k + 0.5) * (PASSO / DEGRAUS), s = Math.sin((2 * Math.PI * y) / PASSO);
  return { y, x1: MEIO + RAIO * s, x2: MEIO - RAIO * s, forca: Math.abs(s) };
});
const CSS_ESPERA = `
.z-ilu-espera { transition: opacity .7s ease; }
.z-ilu-espera svg { transition: transform .7s cubic-bezier(.3,0,.2,1), opacity .7s ease; }
.z-ilu-espera[data-fim="1"] { opacity: 0; visibility: hidden; transition: opacity .7s ease, visibility 0s linear .7s; }
.z-ilu-espera[data-fim="1"] svg { opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .z-ilu-espera:not([data-fim="1"]) .z-ilu-helice { animation: z-ilu-giro 2.6s linear infinite; }
  /* pronto: as fitas se abrem até as bordas do palco */
  .z-ilu-espera[data-fim="1"] svg { transform: scaleX(9); }
}
@keyframes z-ilu-giro { to { transform: translateY(${PASSO}px); } }
`;
export function Espera({ fim, falhou, recado = "Desenhando…", falha = "Não consegui abrir este desenho." }: { fim: boolean; falhou: boolean; recado?: string; falha?: string }) {
  return (
    <div className="z-ilu-espera absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 overflow-hidden" data-fim={fim ? "1" : undefined} aria-hidden={fim || undefined} style={{ background: C.folha, color: C.suave }}>
      <style>{CSS_ESPERA}</style>
      {!falhou && <svg viewBox={`0 0 ${MEIO * 2} ${ALTO - PASSO}`} className="h-[62%] max-h-[420px] w-auto" fill="none" strokeLinecap="round" aria-hidden>
        <g className="z-ilu-helice">
          {DEGRAUS_DA_FITA.map((r) => <line key={r.y} x1={r.x1} y1={r.y} x2={r.x2} y2={r.y} stroke={C.traco} strokeWidth="1.4" opacity={0.12 + 0.4 * r.forca} />)}
          <path d={FITAS[0]} stroke={C.traco} strokeWidth="2.6" />
          <path d={FITAS[1]} stroke={C.ambar} strokeWidth="2.6" opacity=".85" />
          {DEGRAUS_DA_FITA.map((r) => <g key={r.y} opacity={0.35 + 0.65 * r.forca}><circle cx={r.x1} cy={r.y} r="2.4" fill={C.traco} /><circle cx={r.x2} cy={r.y} r="2.4" fill={C.ambar} /></g>)}
        </g>
      </svg>}
      <p role="status" className="m-0 text-[13px]">{falhou ? falha : fim ? "" : recado}</p>
    </div>
  );
}

export default function Ilustracao({ dados, palco }: { dados: DadosDaIlustracao; palco?: boolean }) {
  const ctx = useContext(CardDoPalcoCtx), comLicao = !!(palco && ctx);
  const alvo = useMemo(() => estadoDoCard(dados, comLicao ? ctx!.card : undefined, ctx?.indice ?? 0, ctx?.total ?? 1), [dados, comLicao, ctx]);
  const [topo, setTopo] = useState(alvo.camada);
  useEffect(() => { setTopo((t) => Math.max(t, alvo.camada)); }, [alvo.camada]);
  const quer = Math.max(topo, alvo.camada);
  const [mostrada, setMostrada] = useState(quer);
  const [situacao, setSituacao] = useState<Record<number, Situacao>>({});
  const chegando = quer !== mostrada && situacao[quer] !== "erro" ? quer : null;
  const quadros = useRef(new Map<number, HTMLIFrameElement>());
  const dizer = (camada: number, m: Comando) => quadros.current.get(camada)?.contentWindow?.postMessage(m, "*");
  const estado = alvo.estado, vivo = useRef({ mostrada, chegando, estado });
  vivo.current = { mostrada, chegando, estado };

  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      const de = [...quadros.current].find(([, el]) => el.contentWindow === e.source)?.[0], aviso = lerAviso(e.data);
      if (de === undefined || !aviso) return;
      const v = vivo.current;
      if (aviso.zaeon === "pronta") {
        setSituacao((s) => ({ ...s, [de]: "pronta" }));
        if (de === v.mostrada) dizer(de, { zaeon: "estado", estado: v.estado });
        // a que chega pede a vista da que está na tela, para entrar igual
        else if (de === v.chegando) { dizer(de, { zaeon: "estado", estado: v.estado }); dizer(v.mostrada, { zaeon: "vista" }); }
      } else if (aviso.zaeon === "vista" && de === v.mostrada && v.chegando !== null) {
        dizer(v.chegando, { zaeon: "definirVista", a: aviso.vista[0], e: aviso.vista[1] });
        setMostrada(v.chegando);
      } else if (aviso.zaeon === "erro") setSituacao((s) => (s[de] === "pronta" ? s : { ...s, [de]: "erro" }));
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, []);
  // a camada da tela nunca respondeu (falhou): a que chegou pronta entra assim mesmo
  useEffect(() => { if (chegando !== null && situacao[chegando] === "pronta" && situacao[mostrada] !== "pronta") setMostrada(chegando); }, [chegando, mostrada, situacao]);
  const chave = JSON.stringify(estado);
  useEffect(() => { if (situacao[mostrada] === "pronta") dizer(mostrada, { zaeon: "estado", estado }); /* o estado vai inteiro na chave */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, mostrada, situacao[mostrada]]);

  const src = (c: number) => `/api/ilustracao/${encodeURIComponent(dados.chave)}/${c}${comLicao ? "?palco=1" : ""}`;
  const falhou = situacao[mostrada] === "erro" && chegando === null;
  // a espera só cobre a PRIMEIRA camada: as seguintes chegam escondidas, com o desenho anterior na tela
  const [jaDesenhou, setJaDesenhou] = useState(false);
  useEffect(() => { if (situacao[mostrada] === "pronta") setJaDesenhou(true); }, [mostrada, situacao]);
  // só a primeira aparição tem passagem (as fitas se abrem e o desenho surge); a troca de camada é seca, para não se ver
  const [surgiu, setSurgiu] = useState(false);
  useEffect(() => { if (!jaDesenhou) return; const t = setTimeout(() => setSurgiu(true), 900); return () => clearTimeout(t); }, [jaDesenhou]);
  return (
    <figure className={`relative m-0 overflow-hidden ${palco ? "h-full w-full" : "aspect-[16/10] w-full max-w-[920px] rounded-[6px] border"}`} style={{ borderColor: C.linha, background: jaDesenhou ? "#fff" : C.folha, transition: surgiu ? undefined : "background-color .7s ease" }} data-ilustracao={dados.chave} data-camada={mostrada}>
      {[mostrada, ...(chegando !== null ? [chegando] : [])].map((c) => (
        <iframe key={c} ref={(el) => { if (el) quadros.current.set(c, el); else quadros.current.delete(c); }} src={src(c)} title={c === mostrada ? `Desenho: ${dados.nome}` : ""} aria-hidden={c !== mostrada || undefined} tabIndex={c === mostrada ? 0 : -1}
          sandbox="allow-scripts" loading="eager" referrerPolicy="no-referrer"
          // no palco a folha (1280 × 800) entra ampliada e centrada no desenho (que fica acima do meio da folha, com os nomes
          // em volta): o título e o texto dela já estão nos cards ao lado
          className={comLicao ? "absolute left-1/2 top-1/2 aspect-[16/10] w-[min(165cqw,205cqh)] max-w-none -translate-x-[52%] -translate-y-[39%] border-0" : "absolute inset-0 h-full w-full border-0"}
          style={{ opacity: c === mostrada && jaDesenhou ? 1 : 0, pointerEvents: c === mostrada ? undefined : "none", transition: surgiu ? undefined : "opacity .7s ease" }} />
      ))}
      <Espera fim={jaDesenhou && !falhou} falhou={falhou} />
      {dados.explica && jaDesenhou && <figcaption className="pointer-events-none absolute bottom-2 left-3 right-3 text-[12.5px]" style={{ color: "#5b5648" }}>{dados.explica}</figcaption>}
    </figure>
  );
}
