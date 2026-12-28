"use client";
/**
 * ExtrasDaBolha — #991 PR 2: o que vai dentro da bolha além do texto.
 *   CartaoAnexo     (item 13) o PDF como cartão: prévia da 1ª página, nome, "12 páginas · 2,3 MB"; tocar abre, ⤓ baixa
 *   CartaoEnquete   (item 9)  pergunta, opções com barra e porcentagem; tocar vota, tocar de novo tira, outra troca
 *   TextoComMencoes (item 8)  os @Nomes marcados em destaque
 *   FotosDaBolha    (#998 PR 2, item 9) as fotos, com o lugar delas já guardado; tocar abre grande
 * Desenho aprovado no rascunho do achado F (WhatsApp, Slack, Google Classroom, Stream Chat).
 */
import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { PDFDocumentLoadingTask } from "pdfjs-dist";
import { Check, Download, Loader2 } from "lucide-react";
import { urlDoAnexo, type AnexoWire, type EnqueteWire } from "@/lib/canal/wire";
import { carregarPdfjs } from "@/lib/mensagens/pdfjs";
import { enderecoDaFoto } from "@/lib/mensagens/fotosDaTela";
import { detalheDoAnexo, meuVoto, partesComMencao, porcento, PREVIA_MAX_BYTES, totalDeVotos } from "@/lib/mensagens/extras";
import { TextoComFigurinhas } from "./Figurinha";

/** o ícone de papel com a ponta dobrada e "PDF" */
export function IconePdf({ pequeno = false }: { pequeno?: boolean }) {
  return (
    <span aria-hidden className={`relative grid shrink-0 place-items-end justify-center rounded-[7px] bg-rose-600 font-extrabold text-white ${pequeno ? "h-9 w-[30px] pb-1 text-[8.5px]" : "h-[46px] w-[38px] pb-1.5 text-[10px]"}`}>
      <span className={`absolute right-0 top-0 rounded-tr-[7px] border-b-transparent border-l-rose-300 ${pequeno ? "border-b-[8px] border-l-[8px]" : "border-b-[11px] border-l-[11px]"}`} />
      PDF
    </span>
  );
}

/** a prévia não veio até aqui: fica só o cartão (o quadro não fica em branco para sempre) */
const ESPERA_PREVIA_MS = 20_000;
/** a altura do quadro da prévia, em relação à largura */
const PREVIA_ALTURA = 0.42;

/** desenha a 1ª página do PDF num canvas pequeno — só quando o cartão aparece na tela (e só uma vez) */
function PreviaPdf({ url, onFalhou }: { url: string; onFalhou: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const [pronta, setPronta] = useState(false);
  useEffect(() => {
    const c = tela.current;
    if (!c || typeof IntersectionObserver === "undefined") { onFalhou(); return; }
    let parou = false;
    let prazo: ReturnType<typeof setTimeout> | undefined;
    let tarefa: PDFDocumentLoadingTask | undefined;
    const obs = new IntersectionObserver(async ([e]) => {
      if (!e?.isIntersecting) return;
      obs.disconnect();
      prazo = setTimeout(() => { parou = true; void tarefa?.destroy(); onFalhou(); }, ESPERA_PREVIA_MS);
      try {
        const pdfjs = await carregarPdfjs();
        if (parou) return;
        tarefa = pdfjs.getDocument({ url, withCredentials: true });
        const doc = await tarefa.promise;
        const pag = await doc.getPage(1);
        const base = pag.getViewport({ scale: 1 });
        const vp = pag.getViewport({ scale: (290 * Math.min(2, window.devicePixelRatio || 1)) / base.width });
        if (parou) return;
        c.width = vp.width; c.height = Math.min(vp.height, vp.width * PREVIA_ALTURA);
        const ctx = c.getContext("2d");
        if (!ctx) throw new Error("sem canvas");
        await pag.render({ canvasContext: ctx, viewport: vp }).promise;
        clearTimeout(prazo);
        if (!parou) setPronta(true);
        void doc.destroy();
      } catch { clearTimeout(prazo); if (!parou) onFalhou(); }
    }, { rootMargin: "200px" });
    obs.observe(c);
    return () => { parou = true; clearTimeout(prazo); obs.disconnect(); void tarefa?.destroy(); };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  // #998 PR 2 (item 17): o quadro tem a MESMA proporção do desenho — antes a altura era fixa (120px) e, no celular, onde o
  // cartão é mais estreito, os lados da página eram cortados
  return (
    <span className="relative block w-full overflow-hidden bg-slate-50" style={{ aspectRatio: `1 / ${PREVIA_ALTURA}` }}>
      <canvas ref={tela} data-previa-pdf={pronta ? "pronta" : "carregando"} aria-hidden className="absolute inset-0 h-full w-full object-cover object-top" />
      {!pronta && <Loader2 data-previa-girando="" className="absolute left-1/2 top-1/2 -ml-3 -mt-3 h-6 w-6 animate-spin text-cyan-600" aria-hidden />}
    </span>
  );
}

/** #998 PR 2 (item 14): o toque abre dentro da Zaeon; Ctrl+clique e o botão do meio continuam abrindo noutra aba */
const aoTocar = (a: AnexoWire, onAbrir?: (a: AnexoWire) => void) => (e: MouseEvent) => {
  if (!onAbrir || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  onAbrir(a);
};

/** #1026 (item 2): a altura máxima da foto na conversa, e a proporção (largura ÷ altura) a partir da qual ela é cortada */
const FOTO_ALTURA_MAX_PX = 390;
const FOTO_RAZAO_MIN = 0.45;

/** uma foto: a cópia do aparelho aparece na hora; a do servidor, desfocada até completar (#1026, item 8) */
function FotoNaBolha({ canalId, a }: { canalId: string; a: AnexoWire }) {
  const doServidor = urlDoAnexo(canalId, a.id);
  const [src, setSrc] = useState(() => enderecoDaFoto(canalId, a.id));
  const [pronta, setPronta] = useState(false);
  const local = src !== doServidor;
  const img = useRef<HTMLImageElement>(null);
  // já estava guardada pelo navegador: o aviso de "carregou" pode ter vindo antes de a tela ouvir
  useEffect(() => { if (img.current?.complete && img.current.naturalWidth) setPronta(true); }, [src]);
  const visivel = pronta || local;
  return (
    <>
      {!visivel && (a.mini
        // eslint-disable-next-line @next/next/no-img-element
        ? <img data-foto-mini="" src={a.mini} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover object-top blur-md" />
        : <Loader2 data-foto-girando="" className="absolute left-1/2 top-1/2 -ml-3 -mt-3 h-6 w-6 animate-spin opacity-60" aria-hidden />)}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src={src} alt="" loading={local ? "eager" : "lazy"} decoding={local ? "sync" : "async"} draggable={false}
        onLoad={() => setPronta(true)} onError={() => { if (local) setSrc(doServidor); else setPronta(true); }}
        className={`relative h-full w-full object-cover object-top transition-opacity duration-200 motion-reduce:transition-none ${visivel ? "opacity-100" : "opacity-0"}`} />
    </>
  );
}

export function FotosDaBolha({ canalId, fotos, onAbrir }: { canalId: string; fotos: readonly AnexoWire[]; onAbrir?: (a: AnexoWire) => void }) {
  const varias = fotos.length > 1;
  // #1026 (item 2): a foto em pé aparece INTEIRA (fica mais estreita, como no WhatsApp); só a muito comprida é cortada, e
  // mostra o começo — antes sumiam o alto e o pé, e com eles o título da página. O lugar dela já fica guardado.
  const u = fotos[0];
  const razao = varias || !u ? 1 : Math.min(2.2, Math.max(FOTO_RAZAO_MIN, u.largura && u.altura ? u.largura / u.altura : 4 / 3));
  return (
    <div data-fotos={fotos.length} className={`mb-1 max-w-full ${varias ? "grid grid-cols-2 gap-1" : ""}`} style={{ width: varias ? 290 : Math.min(290, Math.round(FOTO_ALTURA_MAX_PX * razao)) }}>
      {fotos.map((a) => (
        <a key={a.id} data-foto={a.id} href={urlDoAnexo(canalId, a.id)} onClick={aoTocar(a, onAbrir)} draggable={false} aria-label="Abrir a foto"
          className="relative block overflow-hidden rounded-[14px] bg-slate-900/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 dark:bg-white/10" style={{ aspectRatio: String(razao) }}>
          <FotoNaBolha canalId={canalId} a={a} />
        </a>
      ))}
    </div>
  );
}

export function CartaoAnexo({ canalId, a, minha, onAbrir }: { canalId: string; a: AnexoWire; minha: boolean; onAbrir?: (a: AnexoWire) => void }) {
  const [falhou, setSemPrevia] = useState(false);
  // #998 PR 2 (item 16): num PDF grande, só o cartão
  const semPrevia = falhou || a.bytes > PREVIA_MAX_BYTES;
  const detalhe = detalheDoAnexo(a);
  const enviando = a.id.startsWith("tmp");
  const abrir = urlDoAnexo(canalId, a.id);
  return (
    <div data-anexo={a.id} className={`mb-1 w-[290px] max-w-full overflow-hidden rounded-[14px] ${minha ? "bg-white/[0.14]" : "border border-cyan-500/25 bg-cyan-500/[0.08] dark:border-cyan-300/25"}`}>
      {!semPrevia && !enviando && (
        <a href={abrir} onClick={aoTocar(a, onAbrir)} tabIndex={-1} aria-hidden className="block">
          <PreviaPdf url={abrir} onFalhou={() => setSemPrevia(true)} />
        </a>
      )}
      <div className="flex items-center gap-2.5 px-2.5 py-2">
        <IconePdf />
        {enviando ? (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold">{a.nome}</span>
            <span className="block text-[11.5px] opacity-80">{detalhe}</span>
          </span>
        ) : (
          <a href={abrir} onClick={aoTocar(a, onAbrir)} aria-label={`Abrir ${a.nome}, ${detalhe}`} className="min-w-0 flex-1 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400">
            <span className="block truncate text-[13.5px] font-semibold">{a.nome}</span>
            <span className="block text-[11.5px] opacity-80">{detalhe}</span>
          </a>
        )}
        {!enviando && (
          <a href={urlDoAnexo(canalId, a.id, true)} download={a.nome} aria-label={`Baixar ${a.nome}`} title="Baixar"
            className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full ${minha ? "bg-white/[0.18] hover:bg-white/25" : "bg-cyan-500/15 text-cyan-800 hover:bg-cyan-500/25 dark:text-cyan-200"}`}>
            <Download className="h-4 w-4" aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}

export function CartaoEnquete({ e, eu, minha, onVotar }: { e: EnqueteWire; eu: string | null; minha: boolean; onVotar?: (opcao: number | null) => void }) {
  const total = totalDeVotos(e);
  const meu = eu ? meuVoto(e, eu) : null;
  return (
    // #998 PR 2 (item 18): largura certa, mas nunca maior que o balão (o mínimo de antes, 70% da TELA, passava da borda)
    <div data-enquete="" role="group" aria-label={`Enquete: ${e.pergunta}`} className="w-[290px] max-w-full">
      <div className="mb-0.5 break-words text-[15px] font-semibold leading-snug">{e.pergunta}</div>
      <div className={`mb-2 text-[11.5px] ${minha ? "text-cyan-50/80" : "opacity-70"}`}>{meu === null ? "Toque numa opção para votar" : "Toque de novo para tirar o voto"}</div>
      <div className="flex flex-col gap-1.5">
        {e.opcoes.map((o, i) => {
          const p = porcento(o.quem.length, total);
          const escolhida = meu === i;
          return (
            <button key={i} type="button" disabled={!onVotar} onClick={() => onVotar?.(escolhida ? null : i)} aria-pressed={escolhida}
              aria-label={`${o.texto}: ${o.quem.length} ${o.quem.length === 1 ? "voto" : "votos"}, ${p}%${escolhida ? ", seu voto" : ""}`}
              className={`relative flex min-h-[40px] w-full items-center gap-2 overflow-hidden rounded-xl px-3 text-left text-[14px] ring-1 transition-colors disabled:cursor-default ${minha ? "ring-white/30 hover:bg-white/10" : "ring-slate-900/10 hover:bg-cyan-500/5 dark:ring-white/15"}`}>
              <span aria-hidden data-barra-enquete="" className={`absolute inset-y-0 left-0 transition-[width] duration-300 ${minha ? "bg-white/20" : "bg-cyan-500/15 dark:bg-cyan-300/15"}`} style={{ width: `${p}%` }} />
              <span aria-hidden className={`relative grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-2 ${escolhida ? (minha ? "border-white bg-white text-cyan-700" : "border-cyan-600 bg-cyan-600 text-white dark:border-cyan-300 dark:bg-cyan-300 dark:text-slate-900") : minha ? "border-white/70" : "border-slate-400 dark:border-slate-500"}`}>
                {escolhida && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
              <span className="relative min-w-0 flex-1 break-words py-2">{o.texto}</span>
              <span aria-hidden className="relative shrink-0 text-[12px] font-semibold tabular-nums">{p}%</span>
            </button>
          );
        })}
      </div>
      <div className={`mt-1.5 text-[11.5px] ${minha ? "text-cyan-50/80" : "opacity-70"}`}>{total === 1 ? "1 voto" : `${total} votos`}</div>
    </div>
  );
}

/** o texto com os @Nomes em destaque (o resto como sempre, com as figurinhas) */
export function TextoComMencoes({ texto, nomes, minha }: { texto: string; nomes: readonly string[]; minha: boolean }) {
  const partes = partesComMencao(texto, nomes);
  if (!partes.some((p) => p.mencao)) return <TextoComFigurinhas texto={texto} />;
  return (
    <span className="whitespace-pre-wrap">
      {partes.map((p, i) => (p.mencao
        ? <span key={i} data-mencao="" className={`rounded px-0.5 font-semibold ${minha ? "bg-white/20 text-white" : "bg-cyan-500/15 text-cyan-800 dark:bg-cyan-300/15 dark:text-cyan-200"}`}>{p.texto}</span>
        : <TextoComFigurinhas key={i} texto={p.texto} />))}
    </span>
  );
}
