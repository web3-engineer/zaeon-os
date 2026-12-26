"use client";
/**
 * VerAnexo — #998 PR 2 (itens 9 e 14): o PDF ou a foto da conversa em tela cheia, DENTRO da Zaeon.
 * Antes o cartão abria o arquivo numa aba nova: no aplicativo instalado, fechar o PDF (ou o ◀ do Android) saía da Zaeon.
 * Agora abre por cima da conversa: o ✕, o Esc e o ◀ fecham só ele (o ◀ é de quem chama: useFecharNoVoltar) e a conversa
 * está no mesmo lugar. No PDF as páginas são desenhadas só perto da tela (um de 64 páginas não pesa).
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Download, Loader2, X, ZoomIn, ZoomOut } from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { urlDoAnexo, type AnexoWire } from "@/lib/canal/wire";
import { carregarPdfjs } from "@/lib/mensagens/pdfjs";
import { useJanela } from "./useJanela";

const BOTAO = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-40";
const BOTAO_CHEIO = "flex min-h-[44px] items-center rounded-full bg-cyan-600 px-5 text-[14px] font-semibold text-white transition-colors hover:bg-cyan-500";
const ZOOMS = [1, 1.5, 2, 3];
/** no computador a página não passa desta largura (sem zoom) */
const PAGINA_MAX_PX = 900;
/** o navegador recusa telas de desenho enormes */
const PIXELS_MAX = 12_000_000;

function Pagina({ doc, n, largura, razaoInicial, raiz }: { doc: PDFDocumentProxy; n: number; largura: number; razaoInicial: number; raiz: RefObject<HTMLElement> }) {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [razao, setRazao] = useState(razaoInicial);
  const [perto, setPerto] = useState(false);
  useEffect(() => {
    if (!caixa.current) return;
    const obs = new IntersectionObserver(([e]) => setPerto(!!e?.isIntersecting), { root: raiz.current, rootMargin: "100% 0px" });
    obs.observe(caixa.current);
    return () => obs.disconnect();
  }, [raiz]);
  useEffect(() => {
    const c = tela.current;
    if (!c || !perto || !largura) return;
    let parou = false;
    let tarefa: RenderTask | undefined;
    void (async () => {
      try {
        const pag = await doc.getPage(n);
        if (parou) return;
        const base = pag.getViewport({ scale: 1 });
        setRazao(base.height / base.width);
        const nitidez = Math.min(2, window.devicePixelRatio || 1);
        const escala = Math.min((largura * nitidez) / base.width, Math.sqrt(PIXELS_MAX / (base.width * base.height)));
        const vp = pag.getViewport({ scale: escala });
        c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        const ctx = c.getContext("2d");
        if (!ctx) return;
        tarefa = pag.render({ canvasContext: ctx, viewport: vp });
        await tarefa.promise;
      } catch { /* saiu da tela no meio do desenho */ }
    })();
    // longe da tela: solta a memória do desenho
    return () => { parou = true; tarefa?.cancel(); c.width = 0; c.height = 0; };
  }, [doc, n, largura, perto]);
  return (
    <div ref={caixa} data-pagina={n} role="img" aria-label={`Página ${n}`} className="mx-auto bg-white shadow-[0_6px_24px_-8px_rgba(0,0,0,0.7)]" style={{ width: largura, height: Math.round(largura * razao) }}>
      <canvas ref={tela} aria-hidden className="block h-full w-full" />
    </div>
  );
}

function PaginasPdf({ url, zoom, onPagina }: { url: string; zoom: number; onPagina: (n: number, total: number) => void }) {
  const raiz = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [razao, setRazao] = useState(1.414);
  const [baixado, setBaixado] = useState(0);
  const [erro, setErro] = useState(false);
  const [vez, setVez] = useState(0);
  const [espaco, setEspaco] = useState(0);
  const avisar = useRef(onPagina);
  avisar.current = onPagina;
  useEffect(() => {
    let parou = false;
    let tarefa: PDFDocumentLoadingTask | undefined;
    setErro(false); setDoc(null); setBaixado(0);
    void (async () => {
      try {
        const pdfjs = await carregarPdfjs();
        if (parou) return;
        tarefa = pdfjs.getDocument({ url, withCredentials: true });
        tarefa.onProgress = (p: { loaded: number; total: number }) => { if (!parou && p.total) setBaixado(Math.min(100, Math.round((p.loaded / p.total) * 100))); };
        const d = await tarefa.promise;
        const p1 = (await d.getPage(1)).getViewport({ scale: 1 });
        if (parou) return;
        setRazao(p1.height / p1.width); setDoc(d); avisar.current(1, d.numPages);
      } catch { if (!parou) setErro(true); }
    })();
    return () => { parou = true; void tarefa?.destroy(); };
  }, [url, vez]);
  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    const medir = () => setEspaco(el.clientWidth);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // mudou o zoom (ou girou o celular): continua na mesma altura do documento
  const largura = Math.round(Math.min(PAGINA_MAX_PX, Math.max(0, espaco - 16)) * zoom);
  const antes = useRef(0);
  useEffect(() => {
    const el = raiz.current;
    if (el && antes.current && largura && antes.current !== largura) {
      el.scrollTop *= largura / antes.current;
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    }
    if (largura) antes.current = largura;
  }, [largura]);
  const aoRolar = () => {
    const el = raiz.current;
    if (!el || !doc) return;
    const meio = el.getBoundingClientRect().top + el.clientHeight / 2;
    const pags = el.querySelectorAll<HTMLElement>("[data-pagina]");
    for (const p of pags) if (p.getBoundingClientRect().bottom >= meio) { avisar.current(Number(p.dataset.pagina), doc.numPages); return; }
  };
  return (
    <div ref={raiz} data-paginas="" onScroll={aoRolar} className="min-h-0 flex-1 overflow-auto overscroll-contain p-2">
      {erro ? (
        <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-[15px] font-semibold text-white">Não deu para abrir o PDF.</p>
          <button type="button" onClick={() => setVez((v) => v + 1)} className={BOTAO_CHEIO}>Tentar de novo</button>
        </div>
      ) : !doc ? (
        <div role="status" className="flex h-full flex-col items-center justify-center gap-3 text-[14px] text-white/80">
          <Loader2 className="h-7 w-7 animate-spin text-cyan-300" aria-hidden />{baixado && baixado < 100 ? `Abrindo o PDF… ${baixado}%` : "Abrindo o PDF…"}
        </div>
      ) : (
        <div className="flex w-max min-w-full flex-col gap-2 pb-[env(safe-area-inset-bottom)]">
          {Array.from({ length: doc.numPages }, (_, i) => <Pagina key={i + 1} doc={doc} n={i + 1} largura={largura} razaoInicial={razao} raiz={raiz} />)}
        </div>
      )}
    </div>
  );
}

function Foto({ url, nome, zoom }: { url: string; nome: string; zoom: number }) {
  const [estado, setEstado] = useState<"carregando" | "pronta" | "erro">("carregando");
  const [vez, setVez] = useState(0);
  return (
    <div data-foto-grande="" className="relative min-h-0 flex-1 overflow-auto overscroll-contain">
      {estado === "erro" ? (
        <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-[15px] font-semibold text-white">Não deu para abrir a foto.</p>
          <button type="button" onClick={() => { setEstado("carregando"); setVez((v) => v + 1); }} className={BOTAO_CHEIO}>Tentar de novo</button>
        </div>
      ) : (
        <div style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={vez} src={url} alt={nome} onLoad={() => setEstado("pronta")} onError={() => setEstado("erro")} className="block h-full w-full object-contain" />
        </div>
      )}
      {estado === "carregando" && <Loader2 role="status" aria-label="Carregando a foto" className="absolute left-1/2 top-1/2 -ml-3.5 -mt-3.5 h-7 w-7 animate-spin text-cyan-300" />}
    </div>
  );
}

export default function VerAnexo({ canalId, a, onFechar }: { canalId: string; a: AnexoWire; onFechar: () => void }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, onFechar);
  const foto = a.tipo === "foto";
  const [zoom, setZoom] = useState(0);
  const [pagina, setPagina] = useState<{ n: number; total: number } | null>(null);
  const aoMudarPagina = useCallback((n: number, total: number) => setPagina((p) => (p?.n === n && p.total === total ? p : { n, total })), []);
  return createPortal(
    <div ref={janela} role="dialog" aria-modal="true" aria-label={foto ? `Foto: ${a.nome}` : `PDF: ${a.nome}`} tabIndex={-1} data-ver-anexo={foto ? "foto" : "pdf"}
      className="fixed inset-0 z-[700] flex flex-col bg-[#0b1020] text-white outline-none">
      <div className="flex shrink-0 items-center gap-1 border-b border-white/10 px-2 py-1.5"
        style={{ paddingTop: "max(0.375rem, env(safe-area-inset-top))", paddingLeft: "max(0.5rem, env(safe-area-inset-left))", paddingRight: "max(0.5rem, env(safe-area-inset-right))" }}>
        <button type="button" onClick={onFechar} aria-label="Fechar" title="Fechar (Esc)" className={BOTAO}><X className="h-5 w-5" aria-hidden /></button>
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate text-[14px] font-semibold" title={a.nome}>{foto ? "Foto" : a.nome}</p>
          {pagina && <p data-pagina-atual="" className="text-[12px] tabular-nums text-white/70">Página {pagina.n} de {pagina.total}</p>}
        </div>
        <button type="button" onClick={() => setZoom((z) => z - 1)} disabled={zoom === 0} aria-label="Diminuir" title="Diminuir" className={BOTAO}><ZoomOut className="h-5 w-5" aria-hidden /></button>
        <button type="button" onClick={() => setZoom((z) => z + 1)} disabled={zoom === ZOOMS.length - 1} aria-label="Aumentar" title="Aumentar" className={BOTAO}><ZoomIn className="h-5 w-5" aria-hidden /></button>
        <a href={urlDoAnexo(canalId, a.id, true)} download={a.nome} aria-label={`Baixar ${a.nome}`} title="Baixar" className={BOTAO}><Download className="h-5 w-5" aria-hidden /></a>
      </div>
      {foto ? <Foto url={urlDoAnexo(canalId, a.id)} nome={a.nome} zoom={ZOOMS[zoom]!} /> : <PaginasPdf url={urlDoAnexo(canalId, a.id)} zoom={ZOOMS[zoom]!} onPagina={aoMudarPagina} />}
    </div>,
    document.body,
  );
}
