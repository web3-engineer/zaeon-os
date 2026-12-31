"use client";
/**
 * ArquivosDaConversa — #998 PR 2 (item 10): os PDFs, as fotos e os links já mandados nesta conversa, por mês, com quem
 * mandou. Tocar abre (o PDF e a foto, dentro da Zaeon; o link, no navegador).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Link2 } from "lucide-react";
import { urlDoAnexo, type AnexoWire } from "@/lib/canal/wire";
import { agruparPorMes, type ArquivosDaConversa as Arquivos } from "@/lib/mensagens/arquivos";
import { tamanhoLegivel } from "@/lib/mensagens/extras";
import { fotosDosArquivos, type FotoAberta } from "@/lib/mensagens/fotosDaTela";
import { TXT, TXT_2, TXT_MUDO } from "@/lib/canal/vidro";
import { IconePdf } from "./ExtrasDaBolha";
import TelaPorCima from "./TelaPorCima";

const ABAS = [["pdfs", "PDFs"], ["fotos", "Fotos"], ["links", "Links"]] as const;
type Aba = (typeof ABAS)[number][0];
const VAZIO: Record<Aba, string> = { pdfs: "Nenhum PDF nesta conversa ainda.", fotos: "Nenhuma foto nesta conversa ainda.", links: "Nenhum link nesta conversa ainda." };
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const siteDe = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const LINHA = "flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors hover:bg-cyan-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60";

export default function ArquivosDaConversa({ canalId, onAbrir, onFechar }: { canalId: string; onAbrir: (a: AnexoWire, fotos?: FotoAberta[]) => void; onFechar: () => void }) {
  const [aba, setAba] = useState<Aba>("pdfs");
  const [tudo, setTudo] = useState<Arquivos | null>(null);
  const [erro, setErro] = useState(false);
  const carregar = useCallback(async () => {
    setErro(false);
    const r = await fetch(`/api/canal/${canalId}/arquivos`).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (j?.pdfs) setTudo(j as Arquivos); else setErro(true);
  }, [canalId]);
  useEffect(() => { void carregar(); }, [carregar]);
  const pdfs = useMemo(() => agruparPorMes(tudo?.pdfs ?? []), [tudo]);
  const fotos = useMemo(() => agruparPorMes(tudo?.fotos ?? []), [tudo]);
  const links = useMemo(() => agruparPorMes(tudo?.links ?? []), [tudo]);
  const mes = (t: string) => <h3 className={`px-2.5 pb-1 pt-3 text-[12px] font-bold ${TXT_2}`}>{t}</h3>;
  const quem = (i: { autorNome: string; em: string }) => `${i.autorNome} · ${dia(i.em)}`;
  return (
    <TelaPorCima titulo="Arquivos da conversa" onFechar={onFechar}>
      <div role="tablist" aria-label="Tipo de arquivo" className="flex shrink-0 gap-2 px-4 py-3">
        {ABAS.map(([k, nome]) => (
          <button key={k} type="button" role="tab" aria-selected={aba === k} onClick={() => setAba(k)}
            className={`min-h-[38px] rounded-full px-4 text-[13px] font-semibold transition-colors ${aba === k ? "bg-cyan-700 text-white dark:bg-cyan-400 dark:text-slate-900" : `border border-slate-300 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10 ${TXT_2}`}`}>{nome}</button>
        ))}
      </div>
      <div role="tabpanel" aria-label={ABAS.find(([k]) => k === aba)![1]} data-arquivos={aba} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {erro ? (
          <div role="alert" className="px-4 py-8 text-center">
            <p className={`text-[14px] font-semibold ${TXT}`}>Não deu para carregar os arquivos.</p>
            <button type="button" onClick={() => void carregar()} className="mt-2 min-h-[40px] rounded-full px-4 text-[13px] font-semibold text-cyan-800 hover:bg-cyan-500/10 dark:text-cyan-200">Tentar de novo</button>
          </div>
        ) : !tudo ? <p role="status" className={`px-3 py-6 text-center text-[13px] ${TXT_MUDO}`}>Carregando os arquivos…</p>
          : !tudo[aba].length ? <p role="status" className={`px-3 py-8 text-center text-[14px] ${TXT_2}`}>{VAZIO[aba]}</p>
          : aba === "pdfs" ? pdfs.map((g) => (
            <section key={g.mes} aria-label={g.mes}>{mes(g.mes)}
              <ul>{g.itens.map((i) => (
                <li key={`${i.mensagemId}:${i.anexo.id}`} className="flex items-center">
                  <button type="button" onClick={() => onAbrir(i.anexo)} aria-label={`Abrir ${i.anexo.nome}, ${quem(i)}`} className={LINHA}>
                    <IconePdf pequeno />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[14px] font-semibold ${TXT}`}>{i.anexo.nome}</span>
                      <span className={`block truncate text-[12px] ${TXT_2}`}>{quem(i)} · {tamanhoLegivel(i.anexo.bytes)}</span>
                    </span>
                  </button>
                  <a href={urlDoAnexo(canalId, i.anexo.id, true)} download={i.anexo.nome} aria-label={`Baixar ${i.anexo.nome}`} title="Baixar"
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}><Download className="h-[18px] w-[18px]" aria-hidden /></a>
                </li>
              ))}</ul>
            </section>
          )) : aba === "fotos" ? fotos.map((g) => (
            <section key={g.mes} aria-label={g.mes}>{mes(g.mes)}
              <ul className="grid grid-cols-3 gap-1.5 px-2 sm:grid-cols-4">{g.itens.map((i) => (
                <li key={`${i.mensagemId}:${i.anexo.id}`}>
                  <button type="button" onClick={() => onAbrir(i.anexo, fotosDosArquivos(tudo.fotos))} aria-label={`Abrir a foto, ${quem(i)}`} title={quem(i)}
                    className="block aspect-square w-full overflow-hidden rounded-xl bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500 dark:bg-white/10">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={urlDoAnexo(canalId, i.anexo.id)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  </button>
                </li>
              ))}</ul>
            </section>
          )) : links.map((g) => (
            <section key={g.mes} aria-label={g.mes}>{mes(g.mes)}
              <ul>{g.itens.map((i, k) => (
                <li key={`${i.mensagemId}:${k}`} className="flex">
                  <a href={i.url} target="_blank" rel="noopener noreferrer nofollow" className={LINHA}>
                    <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cyan-500/15 text-cyan-800 dark:text-cyan-200"><Link2 className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[14px] font-semibold ${TXT}`}>{siteDe(i.url)}</span>
                      <span className={`block truncate text-[12px] ${TXT_2}`}>{i.url}</span>
                      <span className={`block truncate text-[12px] ${TXT_MUDO}`}>{quem(i)}</span>
                    </span>
                  </a>
                </li>
              ))}</ul>
            </section>
          ))}
      </div>
    </TelaPorCima>
  );
}
