"use client";
/**
 * ExtrasDaBolha — #991 PR 2: o que vai dentro da bolha além do texto.
 *   CartaoAnexo     (item 13) o PDF como cartão: prévia da 1ª página, nome, "12 páginas · 2,3 MB"; tocar abre, ⤓ baixa
 *   CartaoEnquete   (item 9)  pergunta, opções com barra e porcentagem; tocar vota, tocar de novo tira, outra troca
 *   TextoComMencoes (item 8)  os @Nomes marcados em destaque
 * Desenho aprovado no rascunho do achado F (WhatsApp, Slack, Google Classroom, Stream Chat).
 */
import { useEffect, useRef, useState } from "react";
import { Check, Download } from "lucide-react";
import { urlDoAnexo, type AnexoWire, type EnqueteWire } from "@/lib/canal/wire";
import { detalheDoAnexo, meuVoto, partesComMencao, porcento, totalDeVotos } from "@/lib/mensagens/extras";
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

/** desenha a 1ª página do PDF num canvas pequeno — só quando o cartão aparece na tela (e só uma vez) */
function PreviaPdf({ url, onFalhou }: { url: string; onFalhou: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const [pronta, setPronta] = useState(false);
  useEffect(() => {
    const c = tela.current;
    if (!c || typeof IntersectionObserver === "undefined") { onFalhou(); return; }
    let parou = false;
    const obs = new IntersectionObserver(async ([e]) => {
      if (!e?.isIntersecting) return;
      obs.disconnect();
      try {
        const pdfjs = await import("pdfjs-dist");
        if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = "https://unpkg.com/pdfjs-dist@3.4.120/build/pdf.worker.min.js";
        const doc = await pdfjs.getDocument({ url, withCredentials: true }).promise;
        const pag = await doc.getPage(1);
        const base = pag.getViewport({ scale: 1 });
        const vp = pag.getViewport({ scale: (290 * Math.min(2, window.devicePixelRatio || 1)) / base.width });
        if (parou) return;
        c.width = vp.width; c.height = Math.min(vp.height, vp.width * 0.42);
        const ctx = c.getContext("2d");
        if (!ctx) throw new Error("sem canvas");
        await pag.render({ canvasContext: ctx, viewport: vp }).promise;
        if (!parou) setPronta(true);
        void doc.destroy();
      } catch { if (!parou) onFalhou(); }
    }, { rootMargin: "200px" });
    obs.observe(c);
    return () => { parou = true; obs.disconnect(); };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={tela} data-previa-pdf={pronta ? "pronta" : "carregando"} aria-hidden className={`block h-[120px] w-full bg-slate-50 object-cover object-top ${pronta ? "" : "animate-pulse"}`} />;
}

export function CartaoAnexo({ canalId, a, minha }: { canalId: string; a: AnexoWire; minha: boolean }) {
  const [semPrevia, setSemPrevia] = useState(false);
  const detalhe = detalheDoAnexo(a);
  const enviando = a.id.startsWith("tmp");
  const abrir = urlDoAnexo(canalId, a.id);
  return (
    <div data-anexo={a.id} className={`mb-1 w-[min(290px,100%)] overflow-hidden rounded-[14px] ${minha ? "bg-white/[0.14]" : "border border-cyan-500/25 bg-cyan-500/[0.08] dark:border-cyan-300/25"}`}>
      {!semPrevia && !enviando && (
        <a href={abrir} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden className="block">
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
          <a href={abrir} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${a.nome}, ${detalhe}`} className="min-w-0 flex-1 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400">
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
    <div data-enquete="" role="group" aria-label={`Enquete: ${e.pergunta}`} className="min-w-[min(260px,70vw)]">
      <div className="mb-0.5 text-[15px] font-semibold leading-snug">{e.pergunta}</div>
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
