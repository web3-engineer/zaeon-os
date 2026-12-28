"use client";
/**
 * FotoGrande — #1026 (itens 1, 10 e 11): a foto aberta. O zoom segura o ponto tocado e nunca empurra a foto para fora;
 * dois dedos, dois toques, Ctrl + roda do mouse; sem zoom, arrastar para o lado passa para a próxima.
 * As contas moram em lib/mensagens/zoomFoto.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as Toque } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { enderecoDaFoto, type FotoAberta } from "@/lib/mensagens/fotosDaTela";
import { urlDoAnexo } from "@/lib/canal/wire";
import { degrau, PARADA, passou, segurar, ZOOM_TOQUE_DUPLO, zoomEm, type Ponto, type Tamanho, type Vista } from "@/lib/mensagens/zoomFoto";

const TOQUE_DUPLO_MS = 300;
const TOQUE_MAX_PX = 10;
/** a distância entre uma foto e a próxima */
const VAO_PX = 16;
const SETA = "absolute top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white transition-colors hover:bg-black/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 [@media(hover:none)]:sr-only";

/** o que os botões + e − (na barra de cima) chamam */
export type Comandos = { degrau: (para: 1 | -1) => void };

function Quadro({ canalId, f, atual, vista, solto, onTamanho }: { canalId: string; f: FotoAberta; atual: boolean; vista: Vista; solto: boolean; onTamanho: (t: Tamanho) => void }) {
  const [src, setSrc] = useState(() => enderecoDaFoto(canalId, f.anexo.id));
  const [estado, setEstado] = useState<"carregando" | "pronta" | "erro">("carregando");
  const [vez, setVez] = useState(0);
  const doServidor = urlDoAnexo(canalId, f.anexo.id);
  // a vizinha já pode ter carregado antes de virar a da vez: o tamanho dela é avisado quando as duas coisas valem
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => { if (atual && estado === "pronta" && img.current) onTamanho({ l: img.current.naturalWidth, a: img.current.naturalHeight }); }, [atual, estado, onTamanho]);
  if (estado === "erro") {
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-[15px] font-semibold text-white">Não deu para abrir a foto.</p>
        <button type="button" onClick={() => { setEstado("carregando"); setVez((v) => v + 1); }}
          className="flex min-h-[44px] items-center rounded-full bg-cyan-600 px-5 text-[14px] font-semibold text-white transition-colors hover:bg-cyan-500">Tentar de novo</button>
      </div>
    );
  }
  return (
    <>
      <div data-foto-vista="" className={`h-full w-full ${solto ? "transition-transform duration-200 motion-reduce:transition-none" : ""}`} style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {estado === "carregando" && f.anexo.mini && <img src={f.anexo.mini} alt="" aria-hidden className="absolute inset-0 h-full w-full object-contain blur-md" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={vez} ref={img} src={src} alt={f.anexo.nome} draggable={false} className="relative block h-full w-full select-none object-contain"
          onLoad={() => setEstado("pronta")}
          // a cópia do aparelho já foi solta: pega a do servidor
          onError={() => { if (src !== doServidor) setSrc(doServidor); else setEstado("erro"); }} />
      </div>
      {estado === "carregando" && <Loader2 role="status" aria-label="Carregando a foto" className="absolute left-1/2 top-1/2 -ml-3.5 -mt-3.5 h-7 w-7 animate-spin text-cyan-300" />}
    </>
  );
}

export default function FotoGrande({ canalId, fotos, i, onTrocar, onZoom, comandos }: {
  canalId: string; fotos: readonly FotoAberta[]; i: number;
  onTrocar: (i: number) => void;
  /** o zoom de agora (a barra de cima desliga o + e o − nas pontas) */
  onZoom: (z: number) => void;
  comandos: { current: Comandos | null };
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const f = fotos[i]!;
  // os gestos leem daqui (o estado do React só muda no próximo desenho)
  const agora = useRef<Vista>(PARADA);
  const [vista, setVista] = useState<Vista>(PARADA);
  const [tamanho, setTamanho] = useState<Tamanho>({ l: 0, a: 0 });
  const [lado, setLado] = useState(0);
  /** com o dedo na tela a foto anda junto dele, sem animação */
  const [solto, setSolto] = useState(true);
  const medidas = useRef<Tamanho>({ l: 0, a: 0 });
  medidas.current = f.anexo.largura && f.anexo.altura ? { l: f.anexo.largura, a: f.anexo.altura } : tamanho;

  const caixaAgora = (): Tamanho => ({ l: caixa.current?.clientWidth ?? 0, a: caixa.current?.clientHeight ?? 0 });
  const por = useCallback((v: Vista) => { agora.current = v; setVista(v); onZoom(v.z); }, [onZoom]);
  const doCentro = (x: number, y: number): Ponto => {
    const r = caixa.current!.getBoundingClientRect();
    return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 };
  };
  const mudarZoom = useCallback((z: number, p: Ponto = { x: 0, y: 0 }) => por(zoomEm(agora.current, z, p, medidas.current, caixaAgora())), [por]);

  // trocou de foto: começa sem zoom. A que estava ao lado entra de onde o dedo a deixou, e desliza até o meio
  const anterior = useRef(i);
  useLayoutEffect(() => {
    if (anterior.current === i) return;
    const de = i - anterior.current;
    anterior.current = i;
    por(PARADA); setTamanho({ l: 0, a: 0 });
    if (Math.abs(de) !== 1) { setLado(0); return; }
    setSolto(false);
    setLado((l) => l + de * (caixaAgora().l + VAO_PX));
    // dois quadros: o primeiro desenha no lugar de partida, o segundo anima
    let b = 0;
    const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => { setSolto(true); setLado(0); }); });
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
  }, [i, por]);

  const ir = useCallback((d: 1 | -1) => { if (fotos[i + d]) { onTrocar(i + d); return true; } return false; }, [fotos, i, onTrocar]);

  useEffect(() => {
    comandos.current = { degrau: (para) => { setSolto(true); mudarZoom(degrau(agora.current.z, para)); } };
    return () => { comandos.current = null; };
  }, [comandos, mudarZoom]);

  // girou o celular ou mudou o tamanho da janela: a foto continua dentro da tela
  useEffect(() => {
    if (!caixa.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => por(segurar(agora.current, medidas.current, caixaAgora())));
    ro.observe(caixa.current);
    return () => ro.disconnect();
  }, [por]);

  // a roda: com Ctrl (e a pinça do touchpad, que chega igual) dá zoom; sem Ctrl, com zoom, move a foto
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      setSolto(false);
      const px = e.deltaMode === 1 ? 16 : 1;
      if (e.ctrlKey || e.metaKey) mudarZoom(agora.current.z * Math.exp(-Math.max(-60, Math.min(60, e.deltaY * px)) * 0.005), doCentro(e.clientX, e.clientY));
      else if (agora.current.z > 1) por(segurar({ ...agora.current, x: agora.current.x - e.deltaX * px, y: agora.current.y - e.deltaY * px }, medidas.current, caixaAgora()));
    };
    el.addEventListener("wheel", roda, { passive: false });
    return () => el.removeEventListener("wheel", roda);
  }, [mudarZoom, por]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ([...document.querySelectorAll('[aria-modal="true"]')].at(-1) !== caixa.current?.closest('[aria-modal="true"]')) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); ir(e.key === "ArrowRight" ? 1 : -1); }
      else if (e.key === "+" || e.key === "=") comandos.current?.degrau(1);
      else if (e.key === "-") comandos.current?.degrau(-1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [ir, comandos]);

  // ── os dedos (e o mouse)
  const dedos = useRef(new Map<number, Ponto>());
  /** de onde o gesto partiu; `outro` = já teve dois dedos (não vira troca de foto nem toque) */
  const gesto = useRef<{ em: number; ini: Ponto; vista: Vista; pinca: { dist: number; meio: Ponto } | null; andou: boolean; outro: boolean } | null>(null);
  const ultimoToque = useRef<{ em: number; p: Ponto } | null>(null);
  const comecar = (outro: boolean) => {
    const ps = [...dedos.current.values()];
    if (!ps.length) { gesto.current = null; return; }
    const pinca = ps.length > 1 ? { dist: Math.max(1, Math.hypot(ps[0]!.x - ps[1]!.x, ps[0]!.y - ps[1]!.y)), meio: { x: (ps[0]!.x + ps[1]!.x) / 2, y: (ps[0]!.y + ps[1]!.y) / 2 } } : null;
    gesto.current = { em: Date.now(), ini: ps[0]!, vista: agora.current, pinca, andou: false, outro: outro || !!pinca };
  };
  const aoTocar = (e: Toque) => {
    if ((e.target as Element).closest("button") || (e.pointerType === "mouse" && e.button !== 0)) return;
    try { caixa.current?.setPointerCapture(e.pointerId); } catch { /* o dedo já saiu */ }
    if (dedos.current.size >= 2) return;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setSolto(false);
    if (dedos.current.size > 1) setLado(0);
    comecar(dedos.current.size > 1);
  };
  const aoMover = (e: Toque) => {
    const g = gesto.current;
    if (!g || !dedos.current.has(e.pointerId)) return;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ps = [...dedos.current.values()];
    if (g.pinca && ps.length > 1) {
      const dist = Math.hypot(ps[0]!.x - ps[1]!.x, ps[0]!.y - ps[1]!.y), meio = { x: (ps[0]!.x + ps[1]!.x) / 2, y: (ps[0]!.y + ps[1]!.y) / 2 };
      const v = zoomEm(g.vista, g.vista.z * (dist / g.pinca.dist), doCentro(g.pinca.meio.x, g.pinca.meio.y), medidas.current, caixaAgora());
      por(segurar({ ...v, x: v.x + meio.x - g.pinca.meio.x, y: v.y + meio.y - g.pinca.meio.y }, medidas.current, caixaAgora()));
      return;
    }
    const dx = e.clientX - g.ini.x, dy = e.clientY - g.ini.y;
    if (Math.hypot(dx, dy) > TOQUE_MAX_PX) g.andou = true;
    if (g.vista.z > 1) por(segurar({ ...g.vista, x: g.vista.x + dx, y: g.vista.y + dy }, medidas.current, caixaAgora()));
    // nas pontas ela resiste: mostra que acabou
    else if (g.andou && !g.outro && fotos.length > 1) setLado(fotos[i + (dx < 0 ? 1 : -1)] ? dx : dx / 4);
  };
  const aoSoltar = (e: Toque) => {
    const g = gesto.current;
    if (!dedos.current.delete(e.pointerId) || !g) return;
    if (dedos.current.size) { comecar(true); return; } // saiu um dos dois dedos: o que ficou continua movendo a foto
    gesto.current = null;
    setSolto(true);
    if (e.type === "pointercancel" || g.outro) { setLado(0); return; }
    const dx = e.clientX - g.ini.x, ms = Date.now() - g.em;
    if (g.andou) {
      const d = g.vista.z > 1 ? 0 : passou(dx, ms, caixaAgora().l);
      if (!d || !ir(d)) setLado(0);
      return;
    }
    const p = { x: e.clientX, y: e.clientY }, u = ultimoToque.current;
    if (u && Date.now() - u.em < TOQUE_DUPLO_MS && Math.hypot(p.x - u.p.x, p.y - u.p.y) < 40) {
      ultimoToque.current = null;
      mudarZoom(agora.current.z > 1 ? 1 : ZOOM_TOQUE_DUPLO, doCentro(p.x, p.y));
    } else ultimoToque.current = { em: Date.now(), p };
  };

  return (
    <div ref={caixa} data-foto-grande="" data-zoom={vista.z} onPointerDown={aoTocar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar}
      className={`relative min-h-0 flex-1 touch-none select-none overflow-hidden ${vista.z > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}>
      {/* a foto de agora e as vizinhas (que já vão carregando) */}
      {[i - 1, i, i + 1].map((k) => fotos[k] && (
        <div key={fotos[k]!.chave} data-quadro={k === i ? "atual" : "ao-lado"} aria-hidden={k !== i} {...(k === i ? {} : { inert: "" as never })}
          className={`absolute inset-0 overflow-hidden ${solto ? "transition-transform duration-200 ease-out motion-reduce:transition-none" : ""}`}
          style={{ transform: `translateX(calc(${(k - i) * 100}% + ${(k - i) * VAO_PX + lado}px))` }}>
          <Quadro canalId={canalId} f={fotos[k]!} atual={k === i} vista={k === i ? vista : PARADA} solto={solto} onTamanho={setTamanho} />
        </div>
      ))}
      {fotos[i - 1] && <button type="button" onClick={() => ir(-1)} aria-label="Foto anterior" title="Foto anterior (←)" className={`${SETA} left-3`}><ChevronLeft className="h-6 w-6" aria-hidden /></button>}
      {fotos[i + 1] && <button type="button" onClick={() => ir(1)} aria-label="Próxima foto" title="Próxima foto (→)" className={`${SETA} right-3`}><ChevronRight className="h-6 w-6" aria-hidden /></button>}
    </div>
  );
}
