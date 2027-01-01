"use client";
/** Marcar uma imagem (lib/imagem/marcarImagem): pontos, setas e caixas numerados, com rótulo e legenda. Tudo no navegador. Fechado por padrão. */
import { useState } from "react";
import { MAX_IMAGEM, NOME_DO_TIPO, figuraMarcada, imagemAceita, legenda, marcasEmSvg, porMarca, resumoDasMarcas, rotular, tirarMarca, type Marca, type Tipo } from "@/lib/imagem/marcarImagem";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
type Img = { url: string; l: number; a: number };
export default function MarcarImagem() {
  const [img, setImg] = useState<Img | null>(null), [ms, setMs] = useState<Marca[]>([]), [tipo, setTipo] = useState<Tipo>("ponto"), [inicio, setInicio] = useState<{ x: number; y: number } | null>(null), [titulo, setTitulo] = useState(""), [recado, setRecado] = useState("");
  const abrir = (arq: File | undefined) => {
    if (!arq) return; setRecado("");
    if (arq.size > MAX_IMAGEM) { setRecado("A imagem passa de 8 MB. Use uma menor."); return; }
    const leitor = new FileReader();
    leitor.onload = () => {
      const url = String(leitor.result ?? "");
      if (!imagemAceita(url)) { setRecado("Só abro PNG, JPEG, WebP ou GIF."); return; }
      const el = new Image(); el.onload = () => { setImg({ url, l: el.naturalWidth, a: el.naturalHeight }); setMs([]); setInicio(null); }; el.onerror = () => setRecado("Não consegui abrir esta imagem."); el.src = url;
    };
    leitor.onerror = () => setRecado("Não consegui ler o arquivo."); leitor.readAsDataURL(arq);
  };
  const tocar = (x: number, y: number) => {
    if (tipo === "ponto") { setMs((v) => porMarca(v, { tipo, x, y })); return; }
    if (!inicio) { setInicio({ x, y }); return; }
    setMs((v) => porMarca(v, { tipo, x: inicio.x, y: inicio.y, x2: x, y2: y })); setInicio(null);
  };
  const baixar = () => { if (!img) return; const u = URL.createObjectURL(new Blob([figuraMarcada(img.url, img.l, img.a, ms, titulo)], { type: "image/svg+xml" })); const a = document.createElement("a"); a.href = u; a.download = "figura-marcada.svg"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  const copiar = async () => { try { await navigator.clipboard.writeText(legenda(ms)); setRecado("Legenda copiada."); } catch { setRecado("Não consegui copiar; selecione a legenda e copie à mão."); } };
  return (
    <details data-marcar-imagem>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Marcar uma imagem</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Abra uma figura e ponha pontos, setas e caixas numerados, cada um com o seu rótulo. Sai a figura com a legenda, pronta para um estudo ou um relatório.</p>
      <div className="mt-3 flex max-w-4xl flex-wrap items-end gap-3">
        <label className={rot}>Imagem<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => abrir(e.target.files?.[0])} className="text-[13px]" /></label>
        <label className={rot}>Tipo de marca<select value={tipo} onChange={(e) => { setTipo(e.target.value as Tipo); setInicio(null); }} className={campo}>{(Object.keys(NOME_DO_TIPO) as Tipo[]).map((t) => <option key={t} value={t}>{NOME_DO_TIPO[t]}</option>)}</select></label>
        <label className={rot}>Título da figura<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} className={campo} /></label>
      </div>
      {img ? (
        <div className="mt-3 max-w-4xl">
          <p role="status" className="text-sm font-semibold text-slate-900 dark:text-white">{inicio ? `Agora toque onde a ${tipo === "seta" ? "seta termina" : "caixa fecha"}.` : resumoDasMarcas(ms)}</p>
          <button type="button" data-quadro aria-label="Imagem: toque para pôr uma marca" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (r.width > 0 && r.height > 0) tocar((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }} className="relative mt-2 block w-full cursor-crosshair overflow-hidden rounded border border-slate-300 dark:border-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={titulo || "Figura aberta"} className="block w-full" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-marcas alt="" aria-hidden src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${img.l} ${img.a}">${marcasEmSvg(ms, img.l, img.a)}</svg>`)}`} className="pointer-events-none absolute inset-0 h-full w-full" />
          </button>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={bt} onClick={() => tocar(0.5, 0.5)}>{inicio ? "Terminar no centro" : tipo === "ponto" ? "Pôr um ponto no centro" : "Começar no centro"}</button>
            {inicio ? <button type="button" className={bt} onClick={() => setInicio(null)}>Desistir desta marca</button> : null}
            <button type="button" className={bt} disabled={!ms.length} onClick={baixar}>Baixar a figura</button>
            <button type="button" className={bt} disabled={!ms.length} onClick={() => void copiar()}>Copiar a legenda</button>
          </div>
          {ms.length ? (
            <ol data-legenda className="mt-3 space-y-1.5">
              {ms.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-white/75"><span className="w-6 tabular-nums">{m.id}.</span><input aria-label={`Rótulo da marca ${m.id}`} value={m.rotulo} maxLength={120} onChange={(e) => setMs((v) => rotular(v, m.id, e.target.value))} className={`${campo} min-w-0 flex-1`} /><span className="text-[12px] text-slate-600 dark:text-white/60">{NOME_DO_TIPO[m.tipo].toLowerCase()}</span><button type="button" aria-label={`Tirar a marca ${m.id}`} onClick={() => setMs((v) => tirarMarca(v, m.id))} className="rounded px-2 text-[13px] underline focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Tirar</button></li>)}
            </ol>
          ) : null}
          <p className="mt-3 text-[13px] text-slate-600 dark:text-white/60">Nada é reconhecido na imagem: a marca e o rótulo são seus. A imagem não sai do seu navegador, e a figura baixada leva a imagem inteira dentro dela, então confira se você pode usá-la onde vai publicar.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
