"use client";
/**
 * Visor — o arquivo aberto na sala do estudo.
 *   texto/diagrama/código → ChatMarkdown (o código guardado sem cerca ganha a cerca com a linguagem) · aula → slides ·
 *   imagem → SVG guardado ou o arquivo do artefato do Studio (/api/studio/<id>/file) ·
 *   outro artefato do Studio → "Abrir" (abrirDocumento) · documento da pesquisa → "Abrir" (o editor do trabalho).
 */
import { useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import { abrirDocumento } from "@/lib/chat/documentos";
import { caminhoDo, type NoEstudo, type TipoArquivo } from "@/lib/estudo/tipos";
import type { ArquivoSala } from "./useEstudo";
import { C, MONO, hora } from "./estilo";

/** linhas antigas sem ref.kind: o tipo do arquivo → o kind do Studio que abre ele (o inverso de tipoDoKind do salvar automático) */
const KIND: Partial<Record<TipoArquivo, string>> = { diagrama: "diagram", aula: "aula", imagem: "image", documento: "guide" };

function autoria(a: ArquivoSala, eu?: string | null): string {
  const outro = !!(a.autorId && eu && a.autorId !== eu && a.autorNome);
  if (a.origem === "chat") return `Salvo pela conversa${outro ? ` de ${a.autorNome}` : ""} às ${hora(a.criadoEm)}`;
  return `Escrito por ${outro ? a.autorNome : "você"} às ${hora(a.criadoEm)}`;
}

function comCerca(a: ArquivoSala): string {
  if (a.tipo !== "codigo" || a.conteudo.trimStart().startsWith("```")) return a.conteudo;
  return `\`\`\`${a.lang ?? ""}\n${a.conteudo}\n\`\`\``;
}

export default function Visor({ a, arvore, eu, onAbrirTcc }: { a: ArquivoSala; arvore: NoEstudo[]; eu?: string | null; onAbrirTcc?: (workId: string) => void }) {
  const caminho = caminhoDo(arvore, a.noId);
  return (
    <article className="mx-auto max-w-[760px] px-5 py-6 md:px-10 md:py-9">
      <p className="text-[12.5px]" style={{ color: C.suave }}>{caminho.length ? caminho.map((n) => n.titulo).join(" › ") : "Sem lugar"}</p>
      <h2 className="mt-1 text-[24px] font-semibold tracking-[-0.01em]" style={{ fontFamily: MONO, fontWeight: 500 }}>{a.nome}</h2>
      <p className="mt-1 text-[12px]" style={{ color: C.apagado }}>{autoria(a, eu)}</p>
      <div className="mt-6 text-[15px] leading-[1.65]">
        <Corpo a={a} onAbrirTcc={onAbrirTcc} />
      </div>
    </article>
  );
}

function Corpo({ a, onAbrirTcc }: { a: ArquivoSala; onAbrirTcc?: (workId: string) => void }) {
  const research = a.ref?.research, studio = a.ref?.studio;
  if (research) {
    return <Abrir texto="Este arquivo é um trabalho da pesquisa. Ele abre no editor do trabalho." onClick={() => onAbrirTcc?.(research)} />;
  }
  if (studio && a.tipo === "imagem") {
    // a imagem do Studio mora no servidor: o arquivo vem pelo número do artefato
    return <img alt={a.nome} src={`/api/studio/${encodeURIComponent(studio)}/file`} className="w-full max-w-[560px] rounded-[3px]" />;
  }
  if (studio) {
    return (
      <Abrir
        texto="Este arquivo foi feito pelo Studio. Ele abre na aba de documentos."
        onClick={() => abrirDocumento({ sala: "estudos", studioKind: a.ref?.kind || (KIND[a.tipo] ?? "guide"), artifactId: studio, titulo: a.nome, focar: true })}
      />
    );
  }
  if (a.tipo === "aula") return <Aula texto={a.conteudo} />;
  if (a.tipo === "imagem") return <img alt={a.nome} src={`data:image/svg+xml;utf8,${encodeURIComponent(a.conteudo)}`} className="w-full max-w-[560px]" />;
  return <ChatMarkdown text={comCerca(a)} />;
}

function Abrir({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <div className="rounded-[4px] border p-5" style={{ borderColor: C.fio, background: "rgba(10,37,64,.55)" }}>
      <p className="text-[14px]" style={{ color: C.suave }}>{texto}</p>
      <button type="button" onClick={onClick} className="z-foco mt-3 inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 text-[13px] font-semibold" style={{ background: C.ambar, color: C.fundo }}>
        <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Abrir
      </button>
    </div>
  );
}

export function Aula({ texto }: { texto: string }) {
  const slides = texto.split(/\n---\n/);
  const [i, setI] = useState(0);
  return (
    <div>
      <div className="min-h-[220px] rounded-[4px] border p-6 md:p-8" style={{ borderColor: C.fio, background: "rgba(10,37,64,.55)" }}>
        <ChatMarkdown text={slides[i]} />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0} aria-label="Slide anterior" className="z-foco rounded-[3px] border p-1.5 disabled:opacity-30" style={{ borderColor: C.fio }}><ChevronLeft className="h-4 w-4" /></button>
        <span className="tabular-nums text-[12.5px]" style={{ color: C.suave }}>{i + 1} de {slides.length}</span>
        <button type="button" onClick={() => setI((x) => Math.min(slides.length - 1, x + 1))} disabled={i === slides.length - 1} aria-label="Próximo slide" className="z-foco rounded-[3px] border p-1.5 disabled:opacity-30" style={{ borderColor: C.fio }}><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
