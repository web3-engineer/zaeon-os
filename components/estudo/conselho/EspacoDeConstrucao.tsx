"use client";
/**
 * EspacoDeConstrucao — "Seu espaço": onde a PESSOA monta o estudo com as próprias mãos. Dois gestos grandes, com ícone:
 * anexar um arquivo (clicar ou soltar em cima) e anexar um link. O que entra vira um cartão na parede e um arquivo da
 * Sala. Fica SEPARADO dos cartões dos agentes: aqui só a pessoa cria (lei L1: nenhum agente faz a tarefa por ela).
 */
import { useRef, useState } from "react";
import { Check, ExternalLink, FileText, FileUp, Image as IconeImagem, Link2, Loader2, Trash2, X } from "lucide-react";
import type { TipoArquivo } from "@/lib/estudo/tipos";
import { C, ICONE, LETRA } from "../estilo";
import { ACEITA, type ItemMaterial, type Material } from "./useMaterial";

const quando = (t: number) => (t ? new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "");
const ROTULO_TIPO: Record<string, string> = { texto: "Texto", diagrama: "Diagrama", codigo: "Código", aula: "Aula", imagem: "Imagem", documento: "Documento" };

function Cartao({ item, lugar, podeApagar, onAbrir, onApagar }: { item: ItemMaterial; lugar?: string; podeApagar: boolean; onAbrir?: () => void; onApagar: () => Promise<void> }) {
  const [confirma, setConfirma] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const anexo = item.anexo ?? null;
  const Icone = anexo ? (anexo.imagem ? IconeImagem : FileText) : item.link ? Link2 : ICONE[item.tipo as TipoArquivo] ?? ICONE.texto;
  const cor = anexo ? C.ambar : item.link ? C.verde : C.traco;
  const fora = item.link?.url ?? anexo?.url;
  const corpo = (
    <>
      {anexo?.imagem
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={anexo.url} alt="" loading="lazy" className="h-9 w-9 flex-none rounded-[6px] object-cover" style={{ background: "rgba(127,224,255,.08)" }} />
        : <span className="grid h-9 w-9 flex-none place-items-center rounded-[6px]" style={{ background: "rgba(127,224,255,.08)", color: cor }}><Icone className="h-[18px] w-[18px]" aria-hidden /></span>}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[13.5px] font-semibold" style={{ color: C.tinta }}>{item.link ? item.link.titulo : item.nome}</span>
        <span className="block truncate text-[11.5px]" style={{ color: C.apagado }}>
          {anexo ? (anexo.imagem ? "Imagem" : "PDF") : item.link ? item.link.host : ROTULO_TIPO[item.tipo] ?? "Arquivo"}{lugar ? ` · ${lugar}` : ""}{item.criadoEm ? ` · ${quando(item.criadoEm)}` : ""}
        </span>
      </span>
      {fora && <ExternalLink className="h-3.5 w-3.5 flex-none" style={{ color: C.apagado }} aria-hidden />}
    </>
  );
  return (
    <li data-material={anexo ? "anexo" : item.link ? "link" : "arquivo"} className="flex items-stretch rounded-[8px] border" style={{ borderColor: C.linha, background: C.folha, opacity: saindo ? 0.5 : 1 }}>
      {fora
        ? <a href={fora} target="_blank" rel="noopener noreferrer nofollow" className="z-foco flex min-w-0 flex-1 items-center gap-2.5 rounded-l-[8px] p-2.5 no-underline" title={item.link ? fora : "Abrir em outra aba"}>{corpo}</a>
        : <button type="button" onClick={onAbrir} disabled={!onAbrir} className="z-foco flex min-w-0 flex-1 items-center gap-2.5 rounded-l-[8px] p-2.5" title="Abrir nos arquivos do estudo">{corpo}</button>}
      {podeApagar && (confirma
        ? (
          <span className="flex flex-none items-center gap-1 pr-1.5">
            <button type="button" aria-label={`Apagar ${item.nome} de vez`} disabled={saindo} onClick={async () => { setSaindo(true); await onApagar(); setSaindo(false); setConfirma(false); }} className="z-foco rounded-[4px] px-2 py-1 text-[12px] font-semibold" style={{ background: C.coral, color: C.fundo }}>Apagar</button>
            <button type="button" aria-label="Não apagar" onClick={() => setConfirma(false)} className="z-foco grid h-7 w-7 place-items-center rounded-[4px]" style={{ color: C.suave }}><X className="h-4 w-4" aria-hidden /></button>
          </span>
        )
        : <button type="button" aria-label={`Apagar ${item.nome}`} title="Apagar" onClick={() => setConfirma(true)} className="z-foco grid w-9 flex-none place-items-center rounded-r-[8px]" style={{ color: C.apagado }}><Trash2 className="h-4 w-4" aria-hidden /></button>)}
    </li>
  );
}

export default function EspacoDeConstrucao({ material, onVerArquivos }: { material: Material; onVerArquivos?: () => void }) {
  const { itens, lugares, edita, carregado } = material;
  const [lugar, setLugar] = useState("");
  const [linkAberto, setLinkAberto] = useState(false);
  const [url, setUrl] = useState(""), [titulo, setTitulo] = useState("");
  const [ocupado, setOcupado] = useState<null | "arquivo" | "link">(null);
  const [aviso, setAviso] = useState<{ tom: "erro" | "ok"; texto: string } | null>(null);
  const [sobre, setSobre] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const noId = lugares.some((l) => l.id === lugar) ? lugar : lugares[0]?.id ?? "";
  const nomeDoLugar = (id: string) => lugares.find((l) => l.id === id)?.titulo.split(" › ").pop();

  const mandarArquivos = async (lista: File[]) => {
    if (!lista.length || ocupado) return;
    setOcupado("arquivo"); setAviso(null);
    let feitos = 0, erro: string | null = null;
    for (const f of lista.slice(0, 8)) { const e = await material.anexarArquivo(f, noId); if (e) erro = `${f.name}: ${e}`; else feitos++; }
    setOcupado(null);
    setAviso(erro ? { tom: "erro", texto: erro } : { tom: "ok", texto: feitos === 1 ? "Arquivo guardado." : `${feitos} arquivos guardados.` });
  };
  const mandarLink = async () => {
    if (ocupado) return;
    setOcupado("link"); setAviso(null);
    const e = await material.anexarLink(url, titulo, noId);
    setOcupado(null);
    if (e) { setAviso({ tom: "erro", texto: e }); return; }
    setUrl(""); setTitulo(""); setLinkAberto(false); setAviso({ tom: "ok", texto: "Link guardado." });
  };

  const botao = "z-foco flex min-h-[76px] flex-1 basis-[190px] items-center gap-3 rounded-[10px] border px-3.5 py-3 text-left disabled:opacity-50";
  return (
    <section aria-label="Seu espaço" data-espaco-construcao className="rounded-[10px] border p-3.5" style={{ borderColor: C.fio, background: "rgba(127,224,255,.03)", fontFamily: LETRA, color: C.tinta }}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div>
          <h3 className="m-0 text-[15px] font-semibold">Seu espaço</h3>
          <p className="m-0 mt-0.5 text-[12.5px]" style={{ color: C.suave }}>Aqui quem constrói é você: junte o que vai usar no estudo.</p>
        </div>
        {edita && lugares.length > 1 && (
          <label className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[12px]" style={{ color: C.apagado }}>
            Guardar em
            <select value={noId} onChange={(e) => setLugar(e.target.value)} className="z-foco min-w-0 max-w-[220px] rounded-[4px] border px-1.5 py-1 text-[12.5px]" style={{ borderColor: C.fio, background: C.folha, color: C.tinta }}>
              {lugares.map((l) => <option key={l.id} value={l.id}>{l.titulo}</option>)}
            </select>
          </label>
        )}
      </header>

      {edita && (
        <div
          data-soltar={sobre ? "sim" : "nao"}
          onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)}
          onDrop={(e) => { e.preventDefault(); setSobre(false); void mandarArquivos(Array.from(e.dataTransfer?.files ?? [])); }}
          className="mt-3 flex flex-wrap gap-2.5 rounded-[12px] p-1" style={{ outline: sobre ? `2px dashed ${C.traco}` : "2px dashed transparent", outlineOffset: 2 }}
        >
          <input ref={entrada} type="file" multiple accept={ACEITA} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ""; void mandarArquivos(l); }} />
          <button type="button" disabled={!noId || !!ocupado} onClick={() => entrada.current?.click()} className={botao} style={{ borderColor: C.fio, background: C.folha }}>
            <span className="grid h-11 w-11 flex-none place-items-center rounded-[10px]" style={{ background: "rgba(127,224,255,.12)", color: C.traco }}>{ocupado === "arquivo" ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <FileUp className="h-5 w-5" aria-hidden />}</span>
            <span><span className="block text-[14px] font-semibold">Anexar arquivo</span><span className="block text-[12px]" style={{ color: C.apagado }}>Clique ou solte aqui · PDF, imagem, texto, código</span></span>
          </button>
          <button type="button" aria-expanded={linkAberto} disabled={!noId || !!ocupado} onClick={() => { setLinkAberto((v) => !v); setAviso(null); }} className={botao} style={{ borderColor: linkAberto ? C.verde : C.fio, background: C.folha }}>
            <span className="grid h-11 w-11 flex-none place-items-center rounded-[10px]" style={{ background: "rgba(125,255,176,.12)", color: C.verde }}><Link2 className="h-5 w-5" aria-hidden /></span>
            <span><span className="block text-[14px] font-semibold">Anexar link</span><span className="block text-[12px]" style={{ color: C.apagado }}>Um site, vídeo, artigo ou PDF na internet</span></span>
          </button>
        </div>
      )}

      {edita && linkAberto && (
        <form aria-label="Anexar link" onSubmit={(e) => { e.preventDefault(); void mandarLink(); }} className="mt-2.5 grid gap-2 rounded-[10px] border p-3 sm:grid-cols-[1.4fr_1fr_auto]" style={{ borderColor: C.linha, background: C.folha }}>
          <input autoFocus required inputMode="url" aria-label="Endereço do link" placeholder="Cole o endereço: https://…" value={url} onChange={(e) => setUrl(e.target.value)} className="z-foco min-w-0 rounded-[6px] border px-2.5 py-2 text-[13.5px]" style={{ borderColor: C.fio, background: C.fundo, color: C.tinta }} />
          <input aria-label="Nome do link (opcional)" placeholder="Um nome para lembrar (opcional)" maxLength={100} value={titulo} onChange={(e) => setTitulo(e.target.value)} className="z-foco min-w-0 rounded-[6px] border px-2.5 py-2 text-[13.5px]" style={{ borderColor: C.fio, background: C.fundo, color: C.tinta }} />
          <button type="submit" disabled={!url.trim() || !!ocupado} className="z-foco flex items-center justify-center gap-1.5 rounded-[6px] px-3.5 py-2 text-[13.5px] font-semibold disabled:opacity-50" style={{ background: C.verde, color: C.fundo }}>
            {ocupado === "link" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />} Guardar
          </button>
        </form>
      )}

      {aviso && <p role={aviso.tom === "erro" ? "alert" : "status"} className="m-0 mt-2.5 text-[12.5px]" style={{ color: aviso.tom === "erro" ? C.coral : C.verde }}>{aviso.texto}</p>}
      {edita && carregado && !noId && <p className="m-0 mt-2.5 text-[12.5px]" style={{ color: C.apagado }}>Este estudo ainda não tem uma lição onde guardar. Crie uma nos arquivos do estudo.</p>}

      {itens.length > 0
        ? (
          <ul aria-label="O que você já juntou" className="m-0 mt-3 grid list-none gap-2 p-0 sm:grid-cols-2">
            {itens.map((i) => <Cartao key={i.id} item={i} lugar={lugares.length > 1 ? nomeDoLugar(i.noId) : undefined} podeApagar={edita} onAbrir={onVerArquivos} onApagar={async () => { const e = await material.apagar(i.id); if (e) setAviso({ tom: "erro", texto: e }); }} />)}
          </ul>
        )
        : carregado && <p data-vazio className="m-0 mt-3 rounded-[8px] border border-dashed p-4 text-center text-[13px]" style={{ borderColor: C.linha, color: C.apagado }}>{edita ? "Nada aqui ainda. Comece anexando um arquivo ou um link." : "Ninguém juntou material neste estudo ainda."}</p>}
    </section>
  );
}
