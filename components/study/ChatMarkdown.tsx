"use client";

import React from "react";
import Formula from "@/components/chat/Formula";
import GraficoFuncao from "@/components/chat/GraficoFuncao";
import GraficoDados from "@/components/chat/GraficoDados";
import { ehGraficoDeDados } from "@/lib/chat/graficoDados";
import BlocoCodigo from "@/components/chat/BlocoCodigo";
import BlocoComVisao, { visaoDoBloco } from "@/components/chat/BlocoComVisao";
import CartaoPedido from "@/components/pedidos/CartaoPedido";
import { cartaoDoBloco } from "@/lib/pedidos/bloco";
import { enderecoDaFigura, figuraDoBlocoDeCodigo } from "@/lib/chat/figuraDoCodigo";
import { arquivoDoBlocoDeCodigo, enderecoDoArquivo } from "@/lib/chat/arquivoDoCodigo";
import GeometriaDinamica from "@/components/chat/GeometriaDinamica";
import PassosMatematica from "@/components/chat/PassosMatematica";
import DiagramaMermaid from "@/components/chat/DiagramaMermaid";
import Partitura from "@/components/chat/Partitura";
import Simulacao from "@/components/chat/Simulacao";
import CodigoEmPassos from "@/components/chat/CodigoEmPassos";
import { figuraDoBloco, figuraDoJson, type Figura } from "@/lib/chat/figuras";
import { segmentarBlocos, segmentarInline } from "@/lib/chat/matematica";

/**
 * Formatador leve de markdown pro chat da Aura — sem lib, seguro em streaming.
 *
 * O bug que resolve: o texto vinha sendo renderizado CRU (`whitespace-pre-wrap`),
 * então `**negrito**`, `***x***` e `### título` apareciam com os asteriscos/hashes
 * literais na tela. Aqui a gente formata inline (negrito/itálico/código) e por
 * linha (títulos e bullets), e — importante pra streaming — pares não fechados
 * (`**` ainda sem o fecho) são deixados como texto até fecharem, sem "piscar".
 *
 * Matemática (lib/chat/matematica): $…$ / \(…\) inline e $…$ / \[…\] em destaque viram KaTeX;
 * um bloco ```grafico {json} vira gráfico de função (SVG). Links [rótulo](https://…) viram link
 * (só http/https, nova aba). A matemática é separada ANTES do markdown: o `*` de "a*b" não vira itálico.
 * Bloco de código (```lang … ```, #634) também sai antes: vira a caixa do BlocoCodigo, com o de dentro cru.
 *
 * FIGURAS das skills agentic (lib/chat/figuras): a construção de geometria, a resolução passo a
 * passo e o diagrama chegam como JSON — num bloco com a linguagem da figura, num bloco ```json, ou
 * como a resposta INTEIRA (as skills mandam "apenas o JSON"). Nos dois últimos casos só vira figura
 * o que valida de ponta a ponta; JSON de outra coisa segue como código.
 */

/** A figura já decidida → o componente que a desenha. */
function desenhar(figura: Figura, conteudo: string, key?: number): React.ReactNode {
  if (figura === "geometria") return <GeometriaDinamica key={key} json={conteudo} />;
  if (figura === "passos") return <PassosMatematica key={key} json={conteudo} />;
  if (figura === "mermaid") return <DiagramaMermaid key={key} codigo={conteudo} />;
  if (figura === "partitura") return <Partitura key={key} json={conteudo} />;
  if (figura === "simulacao") return <Simulacao key={key} json={conteudo} />;
  if (figura === "codigo-passos") return <CodigoEmPassos key={key} json={conteudo} />;
  return <DiagramaMermaid key={key} json={conteudo} />;
}

// ── inline: fórmula ($…$) primeiro; no resto, ***x*** / **x** / *x* / `code` / [link](https://…) ──
function inline(s: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  segmentarInline(s).forEach((p, i) => {
    if (p.tipo === "formula") out.push(<Formula key={`f${i}`} latex={p.conteudo} />);
    else out.push(<React.Fragment key={`t${i}`}>{inlineMarkdown(p.conteudo)}</React.Fragment>);
  });
  return out;
}

function inlineMarkdown(s: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[2] !== undefined) {
      out.push(<strong key={k++} className="font-semibold"><em>{m[2]}</em></strong>);
    } else if (m[3] !== undefined) {
      out.push(<strong key={k++} className="font-semibold text-slate-900 dark:text-white">{m[3]}</strong>);
    } else if (m[4] !== undefined) {
      out.push(<em key={k++}>{m[4]}</em>);
    } else if (m[5] !== undefined) {
      out.push(<code key={k++} className="rounded border border-black/10 dark:border-white/10 bg-black/[0.06] dark:bg-white/10 px-1.5 py-0.5 text-[0.9em] font-mono text-cyan-800 dark:text-cyan-200">{m[5]}</code>);
    } else if (m[6] !== undefined) {
      out.push(<a key={k++} href={m[7]} target="_blank" rel="noopener noreferrer" className="font-medium text-cyan-700 dark:text-cyan-300 underline underline-offset-2 hover:opacity-80">{m[6]}</a>);
    }
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export default function ChatMarkdown({ text }: { text: string }) {
  // blocos de display/gráfico primeiro (podem ocupar várias linhas); o resto é markdown de linha
  const inteira = figuraDoJson(text);
  if (inteira) return <>{desenhar(inteira, text.trim())}</>;
  // a resposta INTEIRA é um deck em JSON (a skill de slides responde só o array, sem bloco de código)
  const soJson = text.trim(), deckInteiro = soJson.startsWith("[") || soJson.startsWith("{") ? visaoDoBloco("slides", soJson) : null;
  if (deckInteiro) return <BlocoComVisao lang="json" codigo={soJson} visao={deckInteiro} />;
  const pedacos = segmentarBlocos(text);
  if (pedacos.length === 1 && pedacos[0].tipo === "texto") return <MarkdownDeLinhas text={text} />;
  return (
    <div className="[&_p]:leading-[1.65]">
      {pedacos.map((b, i) =>
        b.tipo === "formula" ? <Formula key={i} latex={b.conteudo} display />
        : b.tipo === "grafico" ? (ehGraficoDeDados(b.conteudo) ? <GraficoDados key={i} json={b.conteudo} /> : <GraficoFuncao key={i} json={b.conteudo} />)
        : b.tipo === "codigo" && cartaoDoBloco(b.lang ?? "", b.conteudo) ? <CartaoPedido key={i} c={cartaoDoBloco(b.lang ?? "", b.conteudo)!} />
        : b.tipo === "codigo" && figuraDoBlocoDeCodigo(b.lang, b.conteudo) ? <FiguraDoCodigo key={i} id={figuraDoBlocoDeCodigo(b.lang, b.conteudo)!.id} nome={figuraDoBlocoDeCodigo(b.lang, b.conteudo)!.nome} />
        : b.tipo === "codigo" && arquivoDoBlocoDeCodigo(b.lang, b.conteudo) ? <ArquivoDoCodigo key={i} id={arquivoDoBlocoDeCodigo(b.lang, b.conteudo)!.id} nome={arquivoDoBlocoDeCodigo(b.lang, b.conteudo)!.nome} />
        : b.tipo === "codigo" && figuraDoBloco(b.lang, b.conteudo) ? desenhar(figuraDoBloco(b.lang, b.conteudo)!, b.conteudo, i)
        : b.tipo === "codigo" && visaoDoBloco(b.lang, b.conteudo) ? <BlocoComVisao key={i} lang={b.lang} codigo={b.conteudo} visao={visaoDoBloco(b.lang, b.conteudo)!} />
        : b.tipo === "codigo" ? <BlocoCodigo key={i} codigo={b.conteudo} lang={b.lang} />
        : <MarkdownDeLinhas key={i} text={b.conteudo.replace(/^\n|\n$/g, "")} />,
      )}
    </div>
  );
}

/** o arquivo que o código da agente gravou (planilha, Word, CSV…): um botão de baixar, servido só ao dono (/api/ai/arquivo) */
function ArquivoDoCodigo({ id, nome }: { id: string; nome: string }) {
  return (
    <a data-arquivo-do-codigo href={enderecoDoArquivo(id)} download={nome}
      className="my-2 inline-flex max-w-full items-center gap-2 rounded-xl border border-slate-200 bg-white/70 px-3 py-2 text-[13px] font-medium text-slate-800 no-underline transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:border-white/10 dark:bg-white/5 dark:text-white/90 dark:hover:bg-white/10">
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3v10m0 0 4-4m-4 4-4-4M4 16h12" /></svg>
      <span className="truncate">Baixar {nome}</span>
    </a>
  );
}

/** a figura que o código da agente gravou: imagem servida só ao dono (/api/ai/figura), com o nome do arquivo embaixo */
function FiguraDoCodigo({ id, nome }: { id: string; nome: string }) {
  return (
    <figure data-figura-do-codigo className="my-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagem privada da pessoa, servida pela rota com sessão */}
      <img src={enderecoDaFigura(id)} alt={`Figura gerada pelo código: ${nome}`} loading="lazy" className="max-h-[480px] max-w-full rounded-xl border border-slate-200 bg-white dark:border-white/10" />
      <figcaption className="mt-1 text-[12px] text-slate-600 dark:text-white/60">{nome}</figcaption>
    </figure>
  );
}

function MarkdownDeLinhas({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = text.split("\n");
  let bullets: React.ReactNode[] | null = null;

  const flush = () => {
    if (bullets && bullets.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="my-1.5 ml-4 list-disc space-y-1">
          {bullets}
        </ul>,
      );
    }
    bullets = null;
  };

  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    const b = /^\s*[-•*]\s+(.*)$/.exec(line);

    if (h) {
      flush();
      const lvl = h[1].length;
      const cls = lvl === 1 ? "text-[1.15em] font-semibold mt-3 mb-1"
        : lvl === 2 ? "text-[1.08em] font-semibold mt-2.5 mb-1"
        : "text-[1em] font-semibold mt-2 mb-0.5";
      blocks.push(<div key={`h-${i}`} className={`${cls} text-slate-900 dark:text-white`}>{inline(h[2])}</div>);
    } else if (b) {
      if (!bullets) bullets = [];
      bullets.push(<li key={`li-${i}`}>{inline(b[1])}</li>);
    } else if (line.trim() === "") {
      flush();
      blocks.push(<div key={`sp-${i}`} className="h-2" />);
    } else {
      flush();
      blocks.push(<p key={`p-${i}`} className="my-0">{inline(line)}</p>);
    }
  });
  flush();

  return <div className="[&_p]:leading-[1.65]">{blocks}</div>;
}
