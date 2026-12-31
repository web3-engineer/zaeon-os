"use client";
/**
 * Cena3D — o modelo 3D sob medida no palco da lição (ref.kind "cena3d"). O gerador escreveu a DESCRIÇÃO da cena
 * (lib/visual3d/cena: formas simples agrupadas em partes com nome e explicação); aqui ela é conferida de novo pelo mesmo
 * parser fechado e entregue ao visor único (public/visual3d/cenas/visor), que só desenha. Nada do modelo roda como código.
 *
 * A conversa com o visor é a mesma da página viva (public/visual3d/palco.js): vai a cena, a vista, a parte e o zoom; volta
 * "pronto" e a parte que a pessoa tocou. Acompanha o card que a pessoa lê: a parte de que o card fala acende; na
 * pergunta os nomes somem (é a pessoa quem tem de reconhecer). Enquanto o 3D monta, a fita de DNA; se o aparelho não
 * abre o 3D, ficam as partes escritas.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { GLASS_ACTIVE_PILL, GlassPanel } from "@/components/ui/GlassPanel";
import { liso } from "@/lib/estudo/passos";
import { SLUG_DO_VISOR } from "@/lib/visual3d/acervo";
import { validarCena3D, type Cena3D as Cena, type ParteDaCena } from "@/lib/visual3d/cena";
import { C } from "./estilo";
import { CardDoPalcoCtx, Espera } from "./Ilustracao";

type Estado = "chegando" | "vivo" | "parado";
/** quanto esperar o 3D antes de ficar só com as partes escritas */
export const ESPERA_DA_CENA = 60_000;
const PALCO = `/visual3d/cenas/${SLUG_DO_VISOR}/index.html`;

const PILULA = "rounded-full border border-transparent px-3 py-1.5 text-left text-[13px] font-medium leading-tight text-[#d6d6ea] transition-colors hover:bg-white/[0.08] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70";
const REDONDO = "grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.05] text-white transition-colors hover:bg-white/[0.12] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 disabled:opacity-40";

/** PURO: a parte de que o texto fala (o nome inteiro, por palavra); entre duas, a de nome mais comprido */
export function parteDoTexto(cena: Cena, texto: string): ParteDaCena | null {
  const t = ` ${liso(texto)} `;
  return [...cena.partes].sort((a, b) => b.nome.length - a.nome.length).find((p) => { const n = liso(p.nome); return n.length > 2 && t.includes(` ${n} `); }) ?? null;
}

export default function Cena3D({ dados, palco }: { dados: unknown; palco?: boolean }) {
  // a descrição guardada passa de novo pelo parser: o visor só recebe o que ele aceita
  const lida = useMemo(() => validarCena3D(dados), [dados]);
  if (!lida.ok) return <p className="p-4 text-[14px]" style={{ color: C.suave }}>Não consegui abrir este modelo 3D.</p>;
  return <Palco cena={lida.cena} palco={palco} />;
}

function Palco({ cena, palco }: { cena: Cena; palco?: boolean }) {
  const ctx = useContext(CardDoPalcoCtx), card = palco ? ctx?.card : undefined;
  const naPergunta = card?.tipo === "pergunta";
  const [vista, setVista] = useState(cena.vistas[0]!.id);
  const [sel, setSel] = useState<string | null>(null);
  const [estado, setEstado] = useState<Estado>("chegando");
  const moldura = useRef<HTMLIFrameElement>(null);
  const agora = useRef({ vista, sel });
  agora.current = { vista, sel };
  const parteDe = useCallback((id: string | null | undefined) => (id ? cena.partes.find((p) => p.id === id) ?? null : null), [cena]);

  const mandar = useCallback((m: Record<string, unknown>) => {
    moldura.current?.contentWindow?.postMessage({ zaeon: "visual", ...m }, window.location.origin);
  }, []);

  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      const m = e.data as { zaeon?: unknown; palco?: unknown; pronto?: unknown; sel?: unknown } | null;
      if (!m || typeof m !== "object" || m.zaeon !== "visual") return;
      if (e.origin !== window.location.origin || e.source !== moldura.current?.contentWindow) return;
      if (m.palco === "tocando") mandar({ oi: true, cena, ...agora.current });
      else if (m.palco === "falhou") setEstado("parado");
      if (m.pronto) setEstado("vivo");
      // alguém tocou numa parte dentro do 3D (ou tocou de novo para soltar)
      if (!m.pronto && "sel" in m) setSel(parteDe(typeof m.sel === "string" ? m.sel : null)?.id ?? null);
    };
    window.addEventListener("message", ouvir);
    const cansou = window.setTimeout(() => setEstado((e) => (e === "chegando" ? "parado" : e)), ESPERA_DA_CENA);
    return () => { window.removeEventListener("message", ouvir); window.clearTimeout(cansou); };
  }, [mandar, cena, parteDe]);

  // o card que a pessoa lê manda: a parte de que ele fala acende (e a vista dela abre); na pergunta, nada fica escolhido
  const doCard = useMemo(() => (card?.tipo === "texto" ? parteDoTexto(cena, card.texto) : null), [card, cena]);
  useEffect(() => {
    if (naPergunta) { setSel(null); mandar({ sel: null }); return; }
    if (!doCard) return;
    setSel(doCard.id); setVista(doCard.vista);
    mandar({ vista: doCard.vista, sel: doCard.id });
  }, [doCard, naPergunta, mandar]);

  const escolher = (id: string) => {
    const p = parteDe(id);
    if (!p) return;
    const novo = sel === p.id ? null : p.id;
    setSel(novo); setVista(p.vista);
    mandar({ vista: p.vista, sel: novo });
  };
  const trocarVista = (id: string) => {
    if (id === vista) return;
    setVista(id); setSel(null);
    mandar({ vista: id, sel: null });
  };

  const parte = naPergunta ? null : parteDe(sel);
  const daVista = cena.partes.filter((p) => p.vista === vista);
  return (
    <figure aria-label={naPergunta ? "Modelo 3D" : `Modelo 3D: ${cena.titulo}`} data-cena3d={estado}
      className={`relative m-0 overflow-hidden bg-black text-white ${palco ? "h-full w-full" : "aspect-[16/10] w-full max-w-[920px] rounded-[6px]"}`}>
      {/* o filme do visor é deitado (16:9) e o objeto fica no meio dele: num palco em pé a moldura entra mais larga que o
          palco e as laterais vazias ficam de fora, para o objeto não ficar pequeno; em cima e embaixo o filme some aos
          poucos no fundo preto, sem risca */}
      <iframe ref={moldura} src={PALCO} title={naPergunta ? "Modelo 3D" : `${cena.titulo} em 3D`}
        className={palco ? "absolute left-1/2 top-1/2 aspect-video w-[min(177.8cqh,190cqw)] max-w-none -translate-x-1/2 -translate-y-1/2 border-0 [mask-image:linear-gradient(to_bottom,transparent,black_8%,black_92%,transparent)]" : "absolute inset-0 h-full w-full border-0"} />
      {estado !== "parado" && <Espera fim={estado === "vivo"} falhou={false} recado="Montando o 3D…" />}

      {estado === "parado" ? (
        // o aparelho não abriu o 3D: as partes continuam podendo ser lidas (menos na pergunta, que não pode trazer os nomes)
        <div className="absolute inset-0 overflow-y-auto p-4" style={{ background: C.folha, color: C.tinta }}>
          <p role="status" className="text-[14px]" style={{ color: C.suave }}>Seu aparelho não abriu o 3D ao vivo.{naPergunta ? "" : " As partes continuam aqui."}</p>
          {!naPergunta && (
            <dl className="mt-3 space-y-2.5">
              {cena.partes.map((p) => (
                <div key={p.id}>
                  <dt className="text-[14.5px] font-semibold">{p.nome}</dt>
                  <dd className="m-0 text-[14px] leading-relaxed" style={{ color: C.suave }}>{p.texto}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ) : (
        // por cima do 3D: só os controles recebem o toque; o resto passa para a cena (arrastar gira)
        <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-2.5">
          {parte && (
            <GlassPanel variant="shell" aria-live="polite" className="pointer-events-auto ml-auto max-h-[46%] w-[min(300px,78%)] overflow-y-auto p-3.5">
              <h3 className="m-0 text-[15.5px] font-semibold leading-snug">{parte.nome}</h3>
              <p className="m-0 mt-1 text-[13.5px] leading-relaxed text-[#d6d6ea]">{parte.texto}</p>
            </GlassPanel>
          )}
          <div className="mt-auto flex flex-col items-start gap-2">
            {!naPergunta && (
              <nav aria-label="Partes" className="pointer-events-auto max-w-full">
                <GlassPanel variant="dock" className="flex gap-1 overflow-x-auto p-1">
                  {daVista.map((p) => (
                    <button key={p.id} type="button" aria-pressed={sel === p.id} onClick={() => escolher(p.id)} className={`${PILULA} shrink-0 whitespace-nowrap`} style={sel === p.id ? GLASS_ACTIVE_PILL : undefined}>{p.nome}</button>
                  ))}
                </GlassPanel>
              </nav>
            )}
            <GlassPanel variant="shell" className="pointer-events-auto flex max-w-full items-center gap-1 p-1" style={{ borderRadius: 999 }}>
              {cena.vistas.length > 1 && (
                <>
                  <div role="group" aria-label="Vista" className="flex gap-1 overflow-x-auto">
                    {cena.vistas.map((x) => (
                      <button key={x.id} type="button" aria-pressed={vista === x.id} onClick={() => trocarVista(x.id)} className={`${PILULA} shrink-0 whitespace-nowrap`} style={vista === x.id ? GLASS_ACTIVE_PILL : undefined}>{x.nome}</button>
                    ))}
                  </div>
                  <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-white/15" />
                </>
              )}
              <button type="button" aria-label="Afastar" title="Afastar" disabled={estado !== "vivo"} onClick={() => mandar({ zoom: -1 })} className={REDONDO}><Minus className="h-4 w-4" aria-hidden /></button>
              <button type="button" aria-label="Aproximar" title="Aproximar" disabled={estado !== "vivo"} onClick={() => mandar({ zoom: 1 })} className={REDONDO}><Plus className="h-4 w-4" aria-hidden /></button>
            </GlassPanel>
          </div>
        </div>
      )}
    </figure>
  );
}
