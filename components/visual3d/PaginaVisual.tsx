"use client";
/**
 * A página viva de um visual 3D (/visual/<slug>): o palco (só o 3D, numa moldura) e, por cima, o que é da Zaeon:
 * o título, a lista das partes, o cartão da parte escolhida, as vistas, o zoom e o Compartilhar, em vidro líquido.
 *
 * A conversa com a cena é por mensagens (public/visual3d/palco.js): a página manda a vista, a parte e o zoom; a cena
 * avisa quando está pronta e quando alguém toca numa parte. Enquanto o 3D não chega (ou se o aparelho não abre),
 * fica a imagem parada da cena, e as partes continuam podendo ser lidas.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import LiquidGlassButton from "@/components/ui/LiquidGlassButton";
import { GLASS_ACTIVE_PILL, GlassPanel } from "@/components/ui/GlassPanel";
import { capaDoVisual, enderecoDoVisual, palcoDoVisual, parteDoVisual, type Visual3D } from "@/lib/visual3d/acervo";

type Estado = "chegando" | "vivo" | "parado";
/** quanto esperar o 3D antes de ficar só com a imagem */
export const ESPERA_DO_3D = 60_000;

const PILULA = "rounded-full border border-transparent px-3.5 py-1.5 text-left text-[13.5px] font-medium leading-tight text-[#d6d6ea] transition-colors hover:bg-white/[0.08] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70";
/** no celular em pé o palco fica na parte de cima: embaixo ficam o cartão, a fita de partes e os controles */
const PALCO = "absolute inset-x-0 top-0 h-[64dvh] w-full md:h-full";
const REDONDO = "grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/[0.05] text-white transition-colors hover:bg-white/[0.12] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70";

export default function PaginaVisual({ visual, parteInicial, cena }: { visual: Visual3D; parteInicial?: string | null; /** visual gerado: a descrição que o visor desenha (lib/visual3d/cena) */ cena?: unknown }) {
  const comeco = parteDoVisual(visual, parteInicial);
  const [vista, setVista] = useState(comeco?.vista ?? visual.vistas[0]!.id);
  const [sel, setSel] = useState<string | null>(comeco?.id ?? null);
  const [estado, setEstado] = useState<Estado>("chegando");
  const [aviso, setAviso] = useState("");
  const moldura = useRef<HTMLIFrameElement>(null);
  const agora = useRef({ vista, sel });
  agora.current = { vista, sel };

  const mandar = useCallback((m: Record<string, unknown>) => {
    moldura.current?.contentWindow?.postMessage({ zaeon: "visual", ...m }, window.location.origin);
  }, []);

  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      const m = e.data as { zaeon?: unknown; palco?: unknown; pronto?: unknown; sel?: unknown } | null;
      if (!m || typeof m !== "object" || m.zaeon !== "visual") return;
      if (e.origin !== window.location.origin || e.source !== moldura.current?.contentWindow) return;
      if (m.palco === "tocando") mandar({ oi: true, ...(cena ? { cena } : {}), ...agora.current });
      else if (m.palco === "falhou") setEstado("parado");
      if (m.pronto) setEstado("vivo");
      // alguém tocou numa parte dentro do 3D (ou tocou de novo para soltar)
      if (!m.pronto && "sel" in m) setSel(parteDoVisual(visual, typeof m.sel === "string" ? m.sel : null)?.id ?? null);
    };
    window.addEventListener("message", ouvir);
    const cansou = window.setTimeout(() => setEstado((e) => (e === "chegando" ? "parado" : e)), ESPERA_DO_3D);
    return () => { window.removeEventListener("message", ouvir); window.clearTimeout(cansou); };
  }, [mandar, visual, cena]);

  // quem chegou por um link com ?parte=… já abre nela (lido aqui, e não no servidor, para a página continuar estática)
  useEffect(() => {
    const p = parteDoVisual(visual, new URLSearchParams(window.location.search).get("parte"));
    if (p) { setSel(p.id); setVista(p.vista); }
  }, [visual]);
  // o endereço acompanha a parte escolhida: é ele que o Compartilhar leva
  useEffect(() => { window.history.replaceState(window.history.state, "", enderecoDoVisual(visual, sel)); }, [visual, sel]);

  const escolher = (id: string) => {
    const p = parteDoVisual(visual, id);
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
  const compartilhar = async () => {
    const url = `${window.location.origin}${enderecoDoVisual(visual, sel)}`;
    try {
      if (typeof navigator.share === "function") { await navigator.share({ title: `${visual.titulo} em 3D · Zaeon`, text: visual.resumo, url }); return; }
      await navigator.clipboard.writeText(url);
      setAviso("Link copiado");
    } catch (erro) {
      if ((erro as { name?: string } | null)?.name !== "AbortError") setAviso("Não deu para copiar o link");
    }
    window.setTimeout(() => setAviso(""), 2600);
  };

  const parte = parteDoVisual(visual, sel);
  const capa = capaDoVisual(visual);
  const daVista = visual.partes.filter((p) => p.vista === vista);
  const cartao = parte && (
    <>
      <h2 className="font-[family-name:var(--font-display)] text-[17px] font-semibold leading-snug md:text-[19px]">{parte.nome}</h2>
      <p className="mt-1.5 text-[14px] leading-relaxed text-[#d6d6ea] md:text-[15px]">{parte.texto}</p>
    </>
  );
  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      <iframe ref={moldura} src={palcoDoVisual(visual)} title={`${visual.titulo} em 3D`} allow="autoplay" className={`${PALCO} border-0`} />
      {/* a imagem parada segura a tela até o 3D chegar; se ele não vier, ela fica. Visual gerado não tem imagem: fica o fundo */}
      {capa && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={capa} alt={estado === "parado" ? `${visual.titulo}: imagem da cena` : ""} aria-hidden={estado !== "parado"}
          className={`${PALCO} pointer-events-none object-contain transition-opacity duration-700 motion-reduce:transition-none`} style={{ opacity: estado === "vivo" ? 0 : 1 }} />
      )}

      {/* por cima do 3D: só os controles recebem o toque; o resto passa para a cena (arrastar gira) */}
      <div className="pointer-events-none absolute inset-0 flex flex-col px-3 pb-[max(14px,env(safe-area-inset-bottom))] pt-[88px] md:px-6 md:pb-6">
        {/* o cartão da parte fica solto no canto: abrir ou fechar não empurra a lista */}
        <div className="relative">
          <header className={parte ? "md:pr-[372px]" : ""}>
            <h1 className="font-[family-name:var(--font-display)] text-[26px] font-semibold leading-tight md:text-[34px]">{visual.titulo}</h1>
            <p role="status" className="mt-1 text-[13.5px] text-[#9a9ab6] md:text-[15px]">
              {estado === "vivo" ? "Arraste para girar. Toque numa parte." : estado === "chegando" ? "Montando o 3D…" : capa ? "Seu aparelho não abriu o 3D ao vivo. Esta é a imagem da cena, e as partes continuam aqui." : "Seu aparelho não abriu o 3D ao vivo. As partes e as explicações continuam aqui."}
            </p>
          </header>
          {parte && <GlassPanel variant="shell" aria-live="polite" className="pointer-events-auto absolute right-0 top-0 hidden w-[340px] p-5 md:block">{cartao}</GlassPanel>}
        </div>

        <nav aria-label="Partes" className="pointer-events-auto mt-4 hidden w-fit md:block">
          <GlassPanel variant="dock" className="flex max-h-[52dvh] flex-col gap-0.5 overflow-y-auto p-1.5">
            {daVista.map((p) => (
              <button key={p.id} type="button" aria-pressed={sel === p.id} onClick={() => escolher(p.id)} className={PILULA} style={sel === p.id ? GLASS_ACTIVE_PILL : undefined}>{p.nome}</button>
            ))}
          </GlassPanel>
        </nav>

        <div className="mt-auto flex flex-col items-center gap-2.5">
          {/* no celular o cartão desce para cá (em cima ele espremia o título) e as partes viram uma fita que corre de lado */}
          {parte && <GlassPanel variant="shell" aria-live="polite" className="pointer-events-auto w-full p-4 md:hidden">{cartao}</GlassPanel>}
          <nav aria-label="Partes" className="pointer-events-auto w-full md:hidden">
            <GlassPanel variant="dock" className="flex gap-1 overflow-x-auto p-1.5">
              {daVista.map((p) => (
                <button key={p.id} type="button" aria-pressed={sel === p.id} onClick={() => escolher(p.id)} className={`${PILULA} shrink-0 whitespace-nowrap`} style={sel === p.id ? GLASS_ACTIVE_PILL : undefined}>{p.nome}</button>
              ))}
            </GlassPanel>
          </nav>
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2.5">
            <GlassPanel variant="shell" className="flex items-center gap-1 p-1.5" style={{ borderRadius: 999 }}>
              <div role="group" aria-label="Vista" className="flex gap-1">
                {visual.vistas.map((x) => (
                  <button key={x.id} type="button" aria-pressed={vista === x.id} onClick={() => trocarVista(x.id)} className={`${PILULA} px-4 py-2 text-[14px]`} style={vista === x.id ? GLASS_ACTIVE_PILL : undefined}>{x.nome}</button>
                ))}
              </div>
              <span aria-hidden className="mx-1 h-5 w-px bg-white/15" />
              <button type="button" aria-label="Afastar" title="Afastar" disabled={estado !== "vivo"} onClick={() => mandar({ zoom: -1 })} className={`${REDONDO} disabled:opacity-40`}><Minus className="h-4 w-4" aria-hidden /></button>
              <button type="button" aria-label="Aproximar" title="Aproximar" disabled={estado !== "vivo"} onClick={() => mandar({ zoom: 1 })} className={`${REDONDO} disabled:opacity-40`}><Plus className="h-4 w-4" aria-hidden /></button>
            </GlassPanel>
            <LiquidGlassButton tom="destaque" tamanho="md" seta={false} superficie="escura" onClick={() => void compartilhar()}>Compartilhar</LiquidGlassButton>
          </div>
          <p role="status" className="h-4 text-[13px] text-[#9a9ab6]">{aviso}</p>
        </div>
      </div>
    </main>
  );
}
