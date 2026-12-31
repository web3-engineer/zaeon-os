"use client";
/**
 * Visor — o arquivo aberto na sala do estudo.
 *   texto/diagrama/código → ChatMarkdown (o código guardado sem cerca ganha a cerca com a linguagem) · aula → slides ·
 *   imagem → SVG guardado.
 * Arquivo que aponta pro Studio ou pra Pesquisa, na sala ligada a um estudo (estudoId): abre PELO ESTUDO
 * (/api/estudo/[id]/arquivos/[arquivoId]/conteudo), então todo membro abre o que outra pessoa gerou (as rotas do Studio e
 * do TCC seguem só do dono). Imagem e diagrama pelo arquivo; aula no player (o áudio de cada beat também pelo estudo);
 * guia/FAQ/cartões em texto; caderno/forja/app → "Abrir" no centro da sala; trabalho da pesquisa → as seções, só para
 * ler (o autor, se edita, ainda abre o editor do trabalho). Sem estudoId (a prévia): o "Abrir" de antes.
 * Com `fonte` (o curso comprado na vitrine): a base da URL do conteúdo é ela (`${fonte}/${arquivoId}`), no lugar da rota do
 * estudo; o leitor do curso não é a sala, então o que só abre no centro da sala mostra a prévia em texto (ou o aviso).
 * Todo "Abrir" daqui sai com a origem "sala-estudo" (só a sala atende; o chat escondido ignora).
 */
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, HelpCircle, Pencil } from "lucide-react";
import { secoesDoMarkdown } from "@/lib/estudo/secoes";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import { videoDoConteudo } from "@/lib/estudo/gerador/video";
import DiagramView from "@/components/studio/DiagramView";
import CadView from "@/components/studio/CadView";
import MoleculeView from "@/components/studio/MoleculeView";
import AulaView from "@/components/aula-interativa/AulaView";
import { abrirDocumento, KINDS_EM_ABA, ORIGEM_SALA_ESTUDO } from "@/lib/chat/documentos";
import { blocoEmMarkdown } from "./blocoLegivel";
import Peca3D from "./Peca3D";
import Ilustracao from "./Ilustracao";
import Montagem from "./Montagem";
import Cena3D from "./Cena3D";
import { ehDadosDaIlustracao } from "@/lib/ilustracao/tipos";
import { ehDadosDaMontagem } from "@/lib/montagem/tipos";
import { MenuArquivo, type Destino } from "./MenuNo";
import { caminhoDo, eh3D, type NoEstudo, type TipoArquivo } from "@/lib/estudo/tipos";
import type { ArquivoSala } from "./useEstudo";
import { C, MONO, hora } from "./estilo";
import { nomeDeExibicao } from "@/lib/estudo/progressoAluno";

/** linhas antigas sem ref.kind: o tipo do arquivo → o kind do Studio que abre ele (o inverso de tipoDoKind do salvar automático) */
const KIND: Partial<Record<TipoArquivo, string>> = { diagrama: "diagram", aula: "aula", imagem: "image", documento: "guide" };

function autoria(a: ArquivoSala, eu?: string | null): string {
  const outro = !!(a.autorId && eu && a.autorId !== eu && a.autorNome);
  if (a.origem === "conselho") return `Ata do conselho, às ${hora(a.criadoEm)}`;
  if (a.origem === "ia") return `Escrito pela Aura às ${hora(a.criadoEm)}`;
  if (a.origem === "chat") return `Salvo pela conversa${outro ? ` de ${a.autorNome}` : ""} às ${hora(a.criadoEm)}`;
  return `Escrito por ${outro ? a.autorNome : "você"} às ${hora(a.criadoEm)}`;
}

function comCerca(a: ArquivoSala): string {
  if (a.tipo !== "codigo" || a.conteudo.trimStart().startsWith("```")) return a.conteudo;
  return `\`\`\`${a.lang ?? ""}\n${a.conteudo}\n\`\`\``;
}

type Comum = {
  /** o estudo da sala ligada aos dados; sem ele (a prévia) o Studio/Pesquisa abrem pelo "Abrir" de antes */
  estudoId?: string;
  /** a base da URL do conteúdo (o curso comprado: /api/mercado/estudos/<slug>/arquivos) — com ela, não usa o estudoId */
  fonte?: string;
  /** quem olha pode editar o estudo (leitor nunca vê controle de edição) */
  edita?: boolean;
  eu?: string | null;
  onAbrirTcc?: (workId: string) => void;
  /** dez/2026: a dúvida sai de dentro do texto — o botãozinho depois de cada parte chama isto com o assunto dela */
  onDuvida?: (assunto: string) => void;
  /** no palco da lição (ao lado dos cards): o 3D ocupa a altura toda */
  palco?: boolean;
};

/** o que a sala escreve à mão: texto (notas, lista, tabela), diagrama e código — sem ref pro Studio/Pesquisa */
export const editavelNaSala = (a: Pick<ArquivoSala, "tipo" | "ref">) => (a.tipo === "texto" || a.tipo === "diagrama" || a.tipo === "codigo") && !a.ref?.studio && !a.ref?.research;

export default function Visor({ a, arvore, eu, onAbrirTcc, onDuvida, estudoId, fonte, edita, onRenomear, onApagar, destinos, onMover, onSalvar, editarJa }: Comum & {
  a: ArquivoSala; arvore: NoEstudo[];
  /** o menu do arquivo (renomear, mover, apagar) — a sala só passa para quem edita */
  onRenomear?: (nome: string) => void; onApagar?: () => void;
  destinos?: Destino[]; onMover?: (noId: string) => void;
  /** grava o conteúdo editado (a sala só passa para quem edita) */
  onSalvar?: (conteudo: string) => Promise<boolean>;
  /** o arquivo acabou de nascer pelo "+": abre já no editor */
  editarJa?: boolean;
}) {
  const caminho = caminhoDo(arvore, a.noId);
  const podeEditar = !!(edita && onSalvar && !fonte && editavelNaSala(a));
  const [editando, setEditando] = useState(!!editarJa && podeEditar);
  return (
    <article className="mx-auto max-w-[760px] px-5 py-6 md:px-10 md:py-9">
      <p className="text-[12.5px]" style={{ color: C.suave }}>{caminho.length ? caminho.map((n) => n.titulo).join(" › ") : "Sem lugar"}</p>
      <div className="mt-1 flex items-start gap-2">
        <h2 className="min-w-0 flex-1 break-words text-[24px] font-semibold tracking-[-0.01em]" title={a.nome} style={{ fontWeight: 500 }}>{nomeDeExibicao(a.nome)}</h2>
        {podeEditar && !editando && (
          <button type="button" onClick={() => setEditando(true)} className="z-foco mt-1.5 flex items-center gap-1.5 rounded-[3px] border px-2 py-1 text-[12.5px]" style={{ borderColor: C.fio, color: C.tinta }}>
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Editar
          </button>
        )}
        {edita && onRenomear && onApagar && (
          <div className="pt-1.5"><MenuArquivo nome={a.nome} onRenomear={onRenomear} onApagar={onApagar} destinos={destinos} atual={a.noId} onMover={onMover} /></div>
        )}
      </div>
      {/* no curso comprado o arquivo é a cópia congelada: quem salvou e quando não dizem nada */}
      {!fonte && <p className="mt-1 text-[12px]" style={{ color: C.apagado }}>{autoria(a, eu)}</p>}
      <div className="mt-6 text-[15px] leading-[1.65]">
        {editando && onSalvar ? <Editor key={a.id} a={a} onSalvar={onSalvar} onFechar={() => setEditando(false)} />
          : <ConteudoDoArquivo a={a} estudoId={estudoId} fonte={fonte} eu={eu} edita={edita} onAbrirTcc={onAbrirTcc} onDuvida={onDuvida} />}
      </div>
    </article>
  );
}

/** só o conteúdo do arquivo, sem cabeçalho nem menu (o Visor e os cards da vista "Estudar") */
export function ConteudoDoArquivo({ a, estudoId, fonte, eu, edita, onAbrirTcc, onDuvida, palco }: Comum & { a: ArquivoSala }) {
  return (fonte || estudoId) && (a.ref?.studio || a.ref?.research)
    ? <PeloEstudo key={a.id} a={a} estudoId={estudoId} fonte={fonte} eu={eu} edita={edita} onAbrirTcc={onAbrirTcc} onDuvida={onDuvida} palco={palco} />
    : <Corpo a={a} onAbrirTcc={onAbrirTcc} onDuvida={onDuvida} palco={palco} />;
}

/** o editor da sala: markdown/mermaid/código cru num textarea; Ctrl/⌘+S salva, Esc cancela */
function Editor({ a, onSalvar, onFechar }: { a: ArquivoSala; onSalvar: (conteudo: string) => Promise<boolean>; onFechar: () => void }) {
  const [texto, setTexto] = useState(a.conteudo);
  const [estado, setEstado] = useState<"" | "salvando" | "erro">("");
  const mudou = texto !== a.conteudo;
  const salvar = async () => {
    if (estado === "salvando") return;
    if (!mudou) { onFechar(); return; }
    setEstado("salvando");
    const ok = await onSalvar(texto);
    if (ok) onFechar(); else setEstado("erro");
  };
  const dica = a.tipo === "diagrama" ? "Diagrama em mermaid (dentro do bloco ```mermaid)." : a.tipo === "codigo" ? `Código${a.lang ? ` ${a.lang}` : ""}.` : "Markdown: # título, - lista, - [ ] tarefa, **negrito**, | tabela |.";
  return (
    <div>
      <label htmlFor={`editor-${a.id}`} className="text-[12.5px]" style={{ color: C.suave }}>{dica}</label>
      <textarea
        id={`editor-${a.id}`} autoFocus value={texto} spellCheck={a.tipo === "texto"}
        onChange={(e) => { setTexto(e.target.value); if (estado === "erro") setEstado(""); }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void salvar(); }
          else if (e.key === "Escape" && !mudou) { e.preventDefault(); onFechar(); }
        }}
        className="mt-2 block min-h-[calc(50*var(--z-vh,1vh))] w-full resize-y rounded-[3px] border bg-transparent p-3 text-[14px] leading-relaxed outline-none"
        style={{ borderColor: C.fio, color: C.tinta, fontFamily: a.tipo === "texto" ? undefined : MONO }}
      />
      <div className="mt-3 flex items-center gap-2">
        <button type="button" onClick={() => void salvar()} disabled={estado === "salvando"} className="z-foco z-alvo rounded-[3px] px-3 py-1.5 text-[13px] font-semibold disabled:opacity-60" style={{ background: C.ambar, color: C.sobre }}>
          {estado === "salvando" ? "Salvando…" : "Salvar"}
        </button>
        <button type="button" onClick={onFechar} className="z-foco z-alvo rounded-[3px] px-3 py-1.5 text-[13px]" style={{ color: C.suave }}>{mudou ? "Descartar" : "Fechar"}</button>
        <span role="status" className="text-[12.5px]" style={{ color: C.coral }}>{estado === "erro" ? "Não consegui salvar. Tente de novo." : ""}</span>
      </div>
    </div>
  );
}

const abrirNaSala = (d: Omit<Parameters<typeof abrirDocumento>[0], "sala" | "origem">) => abrirDocumento({ sala: "estudos", ...d, origem: ORIGEM_SALA_ESTUDO });

function Corpo({ a, onAbrirTcc, onDuvida, palco }: Pick<Comum, "onAbrirTcc" | "onDuvida" | "palco"> & { a: ArquivoSala }) {
  const research = a.ref?.research, studio = a.ref?.studio;
  if (research) {
    return <Abrir texto="Este arquivo é um trabalho da pesquisa. Ele abre no editor do trabalho." onClick={() => onAbrirTcc?.(research)} />;
  }
  if (eh3D(a) && a.conteudo.trimStart().startsWith("{")) return <Guardado3D a={a} onDuvida={onDuvida} palco={palco} />;
  if (studio && a.tipo === "imagem" && !eh3D(a)) {
    // a imagem do Studio mora no servidor: o arquivo vem pelo número do artefato
    return <img alt={a.nome} src={`/api/studio/${encodeURIComponent(studio)}/file`} className="w-full max-w-[560px] rounded-[3px]" />;
  }
  if (studio) {
    return (
      <Abrir
        texto="Este arquivo foi feito pelo Studio. Ele abre na aba de documentos."
        onClick={() => abrirNaSala({ studioKind: a.ref?.kind || (KIND[a.tipo] ?? "guide"), artifactId: studio, titulo: a.nome, focar: true })}
      />
    );
  }
  if (a.tipo === "aula") return <Aula texto={a.conteudo} />;
  const video = a.tipo === "texto" ? videoDoConteudo(a.conteudo) : null;
  if (video) return <Video id={video.id} rotulo={video.rotulo} />;
  if (a.tipo === "imagem") return <img alt={a.nome} src={`data:image/svg+xml;utf8,${encodeURIComponent(a.conteudo)}`} className="w-full max-w-[560px]" />;
  if (onDuvida && a.tipo === "texto") return <TextoComDuvidas texto={a.conteudo} nome={nomeDeExibicao(a.nome)} onDuvida={onDuvida} />;
  return <ChatMarkdown text={comCerca(a)} />;
}

/** o 3D: anatomia do atlas, molécula ou peça construída (os dados são o `meta` do artefato do Studio) */
function Ver3D({ kind, dados, onDuvida, palco }: Pick<Comum, "onDuvida" | "palco"> & { kind: string; dados: any }) {
  if (kind === "anatomia") return <Peca3D dados={dados} onDuvida={onDuvida} palco={palco} />;
  if (kind === "cena3d") return <Cena3D dados={dados} palco={palco} />;
  if (kind === "montagem") return ehDadosDaMontagem(dados) ? <Montagem dados={dados} palco={palco} /> : <Aviso texto="Não consegui abrir esta montagem." />;
  if (kind === "ilustracao") return ehDadosDaIlustracao(dados) ? <Ilustracao dados={dados} palco={palco} /> : <Aviso texto="Não consegui abrir este desenho." />;
  const altura = palco ? "h-[max(150px,calc(100cqh-120px))]" : undefined;
  return kind === "molecule" ? <MoleculeView data={dados} altura={altura} /> : <CadView data={dados} altura={altura} />;
}
/** o 3D com os dados no próprio arquivo (a prévia) */
function Guardado3D({ a, onDuvida, palco }: Pick<Comum, "onDuvida" | "palco"> & { a: ArquivoSala }) {
  const dados = useMemo(() => { try { return JSON.parse(a.conteudo) as unknown; } catch { return null; } }, [a.conteudo]);
  return dados ? <Ver3D kind={a.ref!.kind!} dados={dados} onDuvida={onDuvida} palco={palco} /> : <Aviso texto="Não consegui abrir este 3D." />;
}

/** o texto da lição em partes (os "## "): cada parte termina com o botãozinho de dúvida sobre ela */
function TextoComDuvidas({ texto, nome, onDuvida }: { texto: string; nome: string; onDuvida: (assunto: string) => void }) {
  const secoes = secoesDoMarkdown(texto);
  if (!secoes.length) return <ChatMarkdown text={texto} />;
  return (
    <div>
      {secoes.map((s, i) => {
        const assunto = s.titulo ?? nome;
        return (
          <section key={i} className="mb-2">
            <ChatMarkdown text={s.texto} />
            <div className="mt-1 flex justify-end">
              <button type="button" onClick={() => onDuvida(assunto)} aria-label={`Tirar dúvida sobre ${assunto}`} title="Perguntar sobre esta parte"
                className="z-foco z-alvo inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100"
                style={{ borderColor: C.linha, color: C.traco }}>
                <HelpCircle className="h-3.5 w-3.5" aria-hidden /> Dúvida
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}

type Lido =
  | { tipo: "studio"; kind: string; titulo: string; meta: any }
  | { tipo: "research"; titulo: string; secoes: { id: string; titulo: string; corpo: string }[] }
  /** a rota de arquivos do curso com um arquivo de texto (o markdown copiado) */
  | { tipo: "texto"; conteudo: string };

const Aviso = ({ texto, status }: { texto: string; status?: boolean }) => (
  <p role={status ? "status" : undefined} className="text-[14px]" style={{ color: C.suave }}>{texto}</p>
);

/** o artefato do Studio / trabalho da pesquisa lido pela rota do estudo (vale pra qualquer membro) ou pela `fonte` */
function PeloEstudo({ a, estudoId, fonte, eu, edita, onAbrirTcc, onDuvida, palco }: Comum & { a: ArquivoSala }) {
  const base = fonte
    ? `${fonte}/${encodeURIComponent(a.id)}`
    : `/api/estudo/${encodeURIComponent(estudoId ?? "")}/arquivos/${encodeURIComponent(a.id)}/conteudo`;
  const studio = a.ref?.studio, kind = a.ref?.kind || (KIND[a.tipo] ?? "guide");
  // imagem e diagrama vêm direto do arquivo; o resto precisa do conteúdo (JSON)
  const peloArquivo = !!studio && ((a.tipo === "imagem" && !eh3D(a)) || kind === "diagram");
  const [lido, setLido] = useState<Lido | "erro" | null>(null);
  const [imagemFalhou, setImagemFalhou] = useState(false);
  useEffect(() => {
    if (peloArquivo) return;
    let vivo = true;
    fetch(base, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (vivo) setLido(d?.tipo === "studio" || d?.tipo === "research" || (d?.tipo === "texto" && typeof d.conteudo === "string") ? d : "erro"); })
      .catch(() => { if (vivo) setLido("erro"); });
    return () => { vivo = false; };
  }, [base, peloArquivo]);

  if (studio && a.tipo === "imagem" && !eh3D(a)) {
    return imagemFalhou ? <Aviso texto="Não consegui abrir a imagem." />
      : <img alt={a.nome} src={`${base}?arquivo=1`} onError={() => setImagemFalhou(true)} className="w-full max-w-[560px] rounded-[3px]" />;
  }
  if (studio && kind === "diagram") {
    return <div className={palco ? "h-[calc(100cqh-2rem)]" : "h-[calc(70*var(--z-vh,1vh))] min-h-[360px]"}><DiagramView artifactId={studio} titulo={a.nome} url={`${base}?arquivo=1`} cheio /></div>;
  }
  if (lido === null) return <Aviso texto="Abrindo o arquivo…" status />;
  if (lido === "erro") return <Aviso texto="Não consegui abrir este arquivo." />;
  if (lido.tipo === "texto") return <ChatMarkdown text={lido.conteudo} />;

  if (lido.tipo === "research") {
    const research = a.ref?.research;
    // o editor do trabalho é do autor (a rota do TCC é só do dono): só ele, e só se edita o estudo
    const doAutor = !!(edita && research && eu && a.autorId === eu && onAbrirTcc);
    return (
      <div>
        {lido.secoes.length
          ? <div className="space-y-6">{lido.secoes.map((s) => <ChatMarkdown key={s.id} text={`## ${s.titulo}\n\n${s.corpo}`} />)}</div>
          : <Aviso texto="Este trabalho ainda não tem seções." />}
        {doAutor && (
          <button type="button" onClick={() => onAbrirTcc!(research!)} className="z-foco mt-5 inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 text-[13px] font-semibold" style={{ background: C.ambar, color: C.sobre }}>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Abrir no editor do trabalho
          </button>
        )}
      </div>
    );
  }

  // o 3D não tem arquivo de imagem: o que ele mostra mora no `meta` (antes a sala pedia a imagem e dizia que não abriu)
  if (eh3D({ ref: { kind: lido.kind } })) return lido.meta ? <Ver3D kind={lido.kind} dados={lido.meta} onDuvida={onDuvida} palco={palco} /> : <Aviso texto="Não consegui abrir este 3D." />;

  if (lido.kind === "aula") {
    const aula = lido.meta?.aula;
    if (!aula) return <Aviso texto="Não consegui abrir esta aula." />;
    return <AulaView artifactId={studio!} dados={{ aula, tempos: lido.meta?.tempos ?? {} }} audioUrl={(b) => `${base}?beat=${encodeURIComponent(b)}`} />;
  }
  if (!fonte && KINDS_EM_ABA.has(lido.kind)) {
    return (
      <Abrir
        texto="Este arquivo foi feito pelo Studio. Ele abre no centro da sala."
        onClick={() => abrirNaSala({ studioKind: lido.kind, artifactId: studio!, titulo: a.nome, data: lido.meta, focar: true })}
      />
    );
  }
  const md = blocoEmMarkdown({ studioKind: lido.kind, title: lido.titulo || a.nome, data: lido.meta });
  return md && md !== `## ${lido.titulo || a.nome}` ? <ChatMarkdown text={md} /> : <Aviso texto="Este arquivo do Studio não tem prévia aqui." />;
}

function Abrir({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <div className="rounded-[4px] border p-5" style={{ borderColor: C.fio, background: C.fundo }}>
      <p className="text-[14px]" style={{ color: C.suave }}>{texto}</p>
      <button type="button" onClick={onClick} className="z-foco mt-3 inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 text-[13px] font-semibold" style={{ background: C.ambar, color: C.sobre }}>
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
      <div className="min-h-[220px] rounded-[4px] border p-6 md:p-8" style={{ borderColor: C.fio, background: C.fundo }}>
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

/** o vídeo da lição (arquivo de uma linha só, apontando para o YouTube): toca aqui, sem cookies de rastreio, só depois do clique */
function Video({ id, rotulo }: { id: string; rotulo: string }) {
  const [tocar, setTocar] = useState(false);
  return (
    <figure className="w-full max-w-[720px]">
      <div className="relative aspect-video w-full overflow-hidden rounded-[6px] bg-black">
        {tocar ? (
          <iframe title={rotulo} src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} className="absolute inset-0 h-full w-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" />
        ) : (
          <button type="button" onClick={() => setTocar(true)} aria-label={`Assistir: ${rotulo}`} className="absolute inset-0 grid h-full w-full place-items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} className="absolute inset-0 h-full w-full object-cover opacity-80" />
            <span aria-hidden className="relative grid h-14 w-14 place-items-center rounded-full bg-black/70 text-[22px] text-white">▶</span>
          </button>
        )}
      </div>
      <figcaption className="mt-2 text-[13px] opacity-80">
        {rotulo} · <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer" className="underline">abrir no YouTube</a>
      </figcaption>
    </figure>
  );
}
