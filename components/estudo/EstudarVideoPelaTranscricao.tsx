"use client";
/** Estudar um vídeo pela transcrição colada (lib/estudo/transcricaoDeVideo). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { buscar, idDoYoutube, lerTranscricao, linkNoTempo, notasEmMarkdown, perguntaNoTempo, relogio, trechos, type Nota } from "@/lib/estudo/transcricaoDeVideo";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-3 py-1 text-[13px] font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const MOSTRA = 80;
export default function EstudarVideoPelaTranscricao() {
  const [texto, setTexto] = useState(""), [titulo, setTitulo] = useState(""), [url, setUrl] = useState(""), [termo, setTermo] = useState(""), [notas, setNotas] = useState<Nota[]>([]), [em, setEm] = useState<number | null>(null), [rascunho, setRascunho] = useState(""), [recado, setRecado] = useState("");
  const falas = useMemo(() => lerTranscricao(texto), [texto]), blocos = useMemo(() => trechos(falas), [falas]), achados = useMemo(() => buscar(blocos, termo), [blocos, termo]);
  const id = idDoYoutube(url);
  const copiar = async (t: string, ok: string) => { try { await navigator.clipboard.writeText(t); setRecado(ok); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  const guardar = () => { if (em === null || !rascunho.trim()) return; setNotas((n) => [...n, { t: em, texto: rascunho.trim() }].sort((a, b) => a.t - b.t)); setRascunho(""); setRecado(`Nota guardada em ${relogio(em)}.`); };
  return (
    <details data-estudar-video>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Estudar um vídeo pela transcrição</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole a transcrição com os tempos (legenda SRT ou VTT, ou a transcrição copiada do YouTube). Ela vira trechos de um minuto: busque, prenda notas ao minuto e monte a pergunta já com o que foi dito ali.</p>
      <div className="mt-3 grid max-w-4xl gap-3 sm:grid-cols-2">
        <label className={rot}>Título do vídeo (opcional)<input value={titulo} onChange={(e) => setTitulo(e.target.value)} className={campo} /></label>
        <label className={rot}>Endereço no YouTube (opcional)<input value={url} onChange={(e) => setUrl(e.target.value)} className={campo} inputMode="url" /></label>
      </div>
      <label className={`${rot} mt-3 max-w-4xl`}>Transcrição com os tempos<textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} className={campo} /></label>
      {texto.trim() && !falas.length ? <p role="alert" className="mt-2 text-sm text-amber-700 dark:text-amber-300">Não achei nenhum tempo no texto. Cada fala precisa vir com o seu, como 1:23 ou 00:01:23,000.</p> : null}
      {url.trim() && !id ? <p className="mt-2 text-[13px] text-amber-700 dark:text-amber-300">Não reconheci o endereço como um vídeo do YouTube; as notas saem sem link.</p> : null}
      {falas.length ? (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{falas.length} {falas.length === 1 ? "fala" : "falas"} em {blocos.length} {blocos.length === 1 ? "trecho" : "trechos"}, até {relogio(falas[falas.length - 1].t)}.</p>
          <label className={`${rot} mt-2 max-w-sm`}>Buscar na transcrição<input value={termo} onChange={(e) => setTermo(e.target.value)} className={campo} /></label>
          {termo.trim().length >= 2 ? <p data-achados className="mt-1 text-[13px]">{achados.length} {achados.length === 1 ? "trecho com o termo" : "trechos com o termo"}.</p> : null}
          <ol data-trechos className="mt-2 max-h-80 space-y-2 overflow-y-auto pr-2">
            {achados.slice(0, MOSTRA).map((b) => (
              <li key={b.de} className="flex gap-3">
                <button type="button" className={`${bt} h-fit flex-none tabular-nums`} aria-pressed={em === b.de} aria-label={`Escolher o minuto ${relogio(b.de)}`} onClick={() => { setEm(b.de); setRecado(""); }}>{relogio(b.de)}</button>
                <span>{b.texto}{id ? <> <a className="underline" href={linkNoTempo(id, b.de)} target="_blank" rel="noreferrer">abrir neste ponto</a></> : null}</span>
              </li>
            ))}
          </ol>
          {achados.length > MOSTRA ? <p className="mt-1 text-[13px]">Mostrando os {MOSTRA} primeiros; use a busca para chegar aos demais.</p> : null}
          {em !== null ? (
            <div data-no-minuto className="mt-3 border-t border-slate-200 pt-3 dark:border-white/10">
              <label className={rot}>Nota ou dúvida em {relogio(em)}<textarea value={rascunho} onChange={(e) => setRascunho(e.target.value)} rows={2} className={campo} /></label>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={bt} disabled={!rascunho.trim()} onClick={guardar}>Guardar como nota</button>
                <button type="button" className={bt} onClick={() => void copiar(perguntaNoTempo(falas, em, rascunho, titulo), "Pergunta copiada, com o trecho do vídeo. Cole no chat.")}>Copiar como pergunta para o chat</button>
              </div>
            </div>
          ) : <p className="mt-3 text-[13px]">Toque num tempo para anotar ou perguntar sobre aquele ponto.</p>}
          {notas.length ? (
            <div data-notas className="mt-3 border-t border-slate-200 pt-3 dark:border-white/10">
              <p className="text-[13px] font-semibold text-slate-900 dark:text-white">Notas ({notas.length})</p>
              <ul className="mt-1 space-y-1">{notas.map((n, i) => <li key={`${n.t}-${i}`} className="flex gap-2"><span className="flex-none tabular-nums">{relogio(n.t)}</span><span className="flex-1">{n.texto}</span><button type="button" className="flex-none underline" aria-label={`Apagar a nota de ${relogio(n.t)}`} onClick={() => setNotas((v) => v.filter((_, j) => j !== i))}>apagar</button></li>)}</ul>
              <button type="button" className={`${bt} mt-2`} onClick={() => void copiar(notasEmMarkdown(titulo, notas, falas, id), "Notas copiadas em Markdown.")}>Copiar as notas</button>
            </div>
          ) : null}
          <p className="mt-3 text-[13px] text-slate-600 dark:text-white/60">Nada é baixado nem enviado: a transcrição fica nesta página, e as notas se perdem ao fechar se você não copiar. O vídeo não toca aqui; o link abre o YouTube no ponto escolhido.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
