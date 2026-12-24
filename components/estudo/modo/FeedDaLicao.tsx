"use client";
/**
 * FeedDaLicao — a lição como um feed que AVANÇA: um card por vez (texto curto, pergunta, desenho, vídeo…); "Continuar" abre
 * o próximo embaixo e os anteriores ficam acima, para rolar e rever. Pergunta errada segura no card até acertar. O card do título fica preso no topo (clicar volta ao
 * anel) e, atrás, um anel com uma fatia por card vai acendendo. Lição já feita abre inteira.
 */
import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, HelpCircle, RotateCcw, X } from "lucide-react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import { passosDaLicao, type Passo, type Pergunta } from "@/lib/estudo/passos";
import type { ArquivoSala } from "../useEstudo";
import { C, tom } from "../estilo";
import { arco } from "../mapa/estilos/Aneis";
import { menosMovimento } from "./estilo";

const LETRAS = "ABCDEFGH";

type Props = {
  titulo: string; cor: string; arquivos: readonly ArquivoSala[]; feita: boolean;
  /** quantos cards já tinham sido abertos nesta lição (e guardar quando abrir mais) */
  inicio: number; onAbertos: (n: number) => void;
  /** o que dizer enquanto a lição não tem nada */
  vazio: string;
  conteudoDoArquivo: (a: ArquivoSala) => ReactNode;
  onVoltar: () => void; onFim: () => void; onVideo?: () => void;
  onDuvida?: (assunto: string) => void;
  /** respondeu uma pergunta; `seguidos` = acertos de primeira em sequência nesta lição (o som sobe junto) */
  onResposta?: (acertou: boolean, seguidos: number) => void;
  /** o anel do estudo inteiro (onde a pessoa está); recebe quanto da lição já abriu */
  mapa?: (quanto: number, grande: boolean) => ReactNode;
  /** tela larga: o anel fica ao lado do feed, com o lugar por extenso; senão, pequeno dentro do card do título */
  largo?: boolean; lugar?: { fase: string; passo: string };
};

const FeedDaLicao = forwardRef<HTMLDivElement, Props>(function FeedDaLicao(p, cardTitulo) {
  const passos = useMemo(() => passosDaLicao(p.arquivos), [p.arquivos]);
  const [abertos, setAbertos] = useState(() => (p.feita ? Infinity : Math.max(1, p.inicio)));
  const n = Math.min(abertos, passos.length);
  const rolo = useRef<HTMLDivElement | null>(null), lista = useRef<HTMLOListElement | null>(null);
  const porId = useMemo(() => new Map(p.arquivos.map((a) => [a.id, a])), [p.arquivos]);

  const focar = (i: number) => {
    const el = lista.current?.children[i] as HTMLElement | undefined, r = rolo.current;
    if (!el || !r) return;
    r.scrollTo?.({ top: Math.max(0, el.offsetTop - 104), behavior: menosMovimento() ? "auto" : "smooth" });
    el.querySelector<HTMLElement>("[data-card]")?.focus({ preventScroll: true });
  };
  // abriu: o teclado já está no card; retomou no meio: no card em que parou
  useEffect(() => { if (!p.feita && n > 1) focar(n - 1); else lista.current?.querySelector<HTMLElement>("[data-card]")?.focus({ preventScroll: true }); /* só ao abrir */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [recem, setRecem] = useState(0);
  useEffect(() => { if (recem) focar(recem - 1); }, [recem]);

  const continuar = () => {
    if (n >= passos.length) { p.onFim(); return; }
    setAbertos(n + 1); setRecem(n + 1); p.onAbertos(n + 1);
  };

  // responder: o sinal pulsa no anel e na barra; acertar já faz a lição andar, errar mantém tudo onde está
  const [certas, setCertas] = useState<ReadonlySet<string>>(new Set());
  const [sinal, setSinal] = useState<{ vez: number; acertou: boolean } | null>(null);
  const seguidos = useRef(0), errou = useRef(new Set<string>());
  const responder = (id: string, acertou: boolean) => {
    if (acertou) { seguidos.current = errou.current.has(id) ? 1 : seguidos.current + 1; setCertas((s) => new Set(s).add(id)); }
    else { seguidos.current = 0; errou.current.add(id); }
    setSinal((s) => ({ vez: (s?.vez ?? 0) + 1, acertou }));
    p.onResposta?.(acertou, seguidos.current);
  };
  const ultimo = passos[n - 1];
  const vencidos = p.feita ? passos.length : Math.max(0, n - 1) + (ultimo && certas.has(ultimo.id) ? 1 : 0);
  const quanto = passos.length ? vencidos / passos.length : 0;
  const mapa = (grande: boolean) => <div key={sinal?.vez ?? 0} data-sinal={sinal ? (sinal.acertou ? "acerto" : "erro") : undefined} className={`h-full ${sinal ? (sinal.acertou ? "z-sinal-acerto" : "z-sinal-erro") : ""}`}>{p.mapa!(quanto, grande)}</div>;
  return (
    <div className="absolute inset-0">
      <Fundo total={passos.length} acesas={vencidos} cor={p.cor} />
      {p.largo && p.mapa && (
        <aside aria-label="Onde você está" className="absolute left-5 top-5 z-10 w-[168px] text-center">
          <div className="h-[168px]">{mapa(true)}</div>
          {p.lugar && <p className="mt-2 text-[13px] font-semibold leading-snug">{p.lugar.fase}<span className="block text-[12px] font-normal" style={{ color: C.suave }}>{p.lugar.passo}</span></p>}
        </aside>
      )}
      <div ref={rolo} className={`absolute inset-0 overflow-y-auto ${p.largo ? "pl-[168px]" : ""}`} data-rolo="">
        <div className="relative mx-auto max-w-[680px] px-4 pb-[46vh] pt-4 md:px-6">
          <div ref={cardTitulo} className="sticky top-3 z-10 mb-5 overflow-hidden rounded-[14px] border shadow-[0_14px_34px_-20px_rgba(0,0,0,.65)]"
            style={{ borderColor: p.cor, background: `color-mix(in srgb, ${p.cor} 20%, ${C.folha})` }}>
            <button type="button" onClick={p.onVoltar} title="Voltar ao anel" className="flex w-full items-center gap-3 px-5 py-3 text-left">
              {!p.largo && p.mapa && <span className="-ml-1.5 block h-10 w-10 shrink-0">{mapa(false)}</span>}
              <h2 className="min-w-0 flex-1 text-[19px] font-bold leading-tight tracking-[-0.01em] md:text-[21px]">{p.titulo}</h2>
              <RotateCcw className="h-4 w-4 shrink-0" style={{ color: C.suave }} aria-hidden /><span className="sr-only">Voltar ao anel</span>
            </button>
            {passos.length > 0 && (
              <div role="progressbar" aria-label="Quanto da lição você já fez" aria-valuemin={0} aria-valuemax={passos.length} aria-valuenow={vencidos} className="h-[3px]" style={{ background: C.linha }}>
                <div className="h-full" style={{ width: `${quanto * 100}%`, background: p.cor, transition: "width .7s" }} />
              </div>
            )}
          </div>
          {!passos.length && <p role="status" className="py-16 text-center text-[14px]" style={{ color: C.suave }}>{p.vazio}</p>}
          <ol ref={lista} className="grid gap-4">
            {passos.slice(0, n).map((x, i) => (
              <li key={x.id} className="min-w-0">
                <Card passo={x} agora={i === n - 1} cor={p.cor} arquivo={x.tipo === "arquivo" ? porId.get(x.arquivoId) : undefined}
                  conteudoDoArquivo={p.conteudoDoArquivo} onVideo={p.onVideo} onDuvida={p.onDuvida} tituloDaLicao={p.titulo}
                  primeiroDaSecao={x.tipo === "texto" && (passos[i - 1]?.tipo !== "texto" || (passos[i - 1] as { titulo: string | null }).titulo !== x.titulo)}
                  onResposta={(ok) => responder(x.id, ok)} onRever={i > 0 ? () => focar(i - 1) : undefined}
                  onContinuar={i === n - 1 ? continuar : undefined} />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
});
export default FeedDaLicao;

function Card({ passo, agora, cor, arquivo, conteudoDoArquivo, onContinuar, onVideo, onDuvida, onResposta, onRever, tituloDaLicao, primeiroDaSecao }: {
  passo: Passo; agora: boolean; cor: string; arquivo?: ArquivoSala; conteudoDoArquivo: (a: ArquivoSala) => ReactNode;
  onContinuar?: () => void; onVideo?: () => void; onDuvida?: (assunto: string) => void; tituloDaLicao: string; primeiroDaSecao: boolean;
  onResposta: (acertou: boolean) => void; onRever?: () => void;
}) {
  const [tentativas, setTentativas] = useState<number[]>([]);
  const esperando = passo.tipo === "pergunta" && !tentativas.includes(passo.q.certa);
  const assunto = passo.tipo === "texto" ? passo.titulo ?? tituloDaLicao : null;
  return (
    <article data-card="" data-agora={agora ? "" : undefined} tabIndex={-1} className="z-passo relative rounded-[14px] border px-5 py-5 text-[15.5px] leading-[1.68] md:px-7 md:py-6"
      style={{ "--cor": cor, borderColor: C.linha, background: C.folha } as CSSProperties}
      onClickCapture={(e) => { if ((e.target as HTMLElement).closest?.('[aria-label^="Assistir:"]')) onVideo?.(); }}>
      {passo.tipo === "texto" && passo.titulo && !primeiroDaSecao && <p className="mb-2 text-[12.5px]" style={{ color: C.apagado }}>{passo.titulo}</p>}
      {passo.tipo === "texto" && <ChatMarkdown text={passo.md} />}
      {passo.tipo === "arquivo" && arquivo && conteudoDoArquivo(arquivo)}
      {passo.tipo === "pergunta" && <PerguntaRapida q={passo.q} tentativas={tentativas} onRever={onRever} onResponder={(i) => { setTentativas((t) => [...t, i]); onResposta(i === passo.q.certa); }} />}
      {((onContinuar && !esperando) || (assunto && onDuvida)) && (
        <div className="mt-5 flex items-center justify-between gap-3">
          {assunto && onDuvida ? (
            <button type="button" onClick={() => onDuvida(assunto)} aria-label={`Tirar dúvida sobre ${assunto}`} className="z-foco z-alvo inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[13px]" style={{ color: C.traco }}>
              <HelpCircle className="h-4 w-4" aria-hidden /> Dúvida
            </button>
          ) : <span />}
          {onContinuar && !esperando && (
            <button type="button" onClick={onContinuar} className="z-alvo inline-flex items-center gap-2 rounded-full px-5 py-2 text-[14px] font-bold outline-offset-2 transition-transform hover:scale-[1.04] focus-visible:outline focus-visible:outline-2" style={{ background: C.ambar, color: C.sobre, outlineColor: C.ambarTexto }}>
              Continuar <ArrowDown className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
      )}
    </article>
  );
}

/** errou: a opção fica marcada, a certa NÃO aparece e a pessoa tenta de novo; só o acerto libera o Continuar */
function PerguntaRapida({ q, tentativas, onResponder, onRever }: { q: Pergunta; tentativas: readonly number[]; onResponder: (i: number) => void; onRever?: () => void }) {
  const acertou = tentativas.includes(q.certa), errou = tentativas.length > 0 && !acertou;
  return (
    <div>
      <div className="text-[17px] font-semibold leading-snug"><ChatMarkdown text={q.pergunta} /></div>
      <div role="group" aria-label="Opções" className="mt-4 grid gap-2.5">
        {q.opcoes.map((o, i) => {
          const certa = acertou && i === q.certa, errada = i !== q.certa && tentativas.includes(i);
          return (
            <button key={i} type="button" aria-disabled={acertou || errada || undefined} onClick={() => { if (!acertou && !errada) onResponder(i); }}
              className={`z-opcao z-alvo flex w-full items-start gap-3 rounded-[10px] border px-4 py-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 ${certa ? "z-certo" : errada && i === tentativas.at(-1) ? "z-errou" : ""}`}
              style={{ borderColor: certa ? C.verde : errada ? C.coral : C.fio, background: certa ? tom(C.verde, 14) : errada ? tom(C.coral, 12) : undefined, color: C.tinta, opacity: (acertou && !certa) || (errada && i !== tentativas.at(-1)) ? 0.6 : 1, outlineColor: C.ambarTexto }}>
              <span className="mt-[1px] grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[12px] font-bold" style={{ borderColor: "currentColor" }} aria-hidden>
                {certa ? <Check className="h-3.5 w-3.5" /> : errada ? <X className="h-3.5 w-3.5" /> : LETRAS[i]}
              </span>
              <span className="min-w-0 flex-1 [&_p]:m-0"><ChatMarkdown text={o} /></span>
            </button>
          );
        })}
      </div>
      <div role="status">
        {acertou && (
          <div className="mt-4">
            <p className="font-bold" style={{ color: C.verde }}>{tentativas.length === 1 ? "Isso mesmo!" : "Agora sim!"}</p>
            {q.porque && <div className="mt-1" style={{ color: C.suave }}><ChatMarkdown text={q.porque} /></div>}
          </div>
        )}
        {errou && (
          <p key={tentativas.length} className="mt-4"><span className="font-bold" style={{ color: C.coral }}>Ainda não.</span> <span style={{ color: C.suave }}>Você continua neste ponto. Tente outra opção.</span></p>
        )}
      </div>
      {errou && onRever && (
        <button type="button" onClick={onRever} className="z-foco z-alvo mt-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[13px]" style={{ color: C.traco }}><ArrowUp className="h-4 w-4" aria-hidden /> Rever a explicação</button>
      )}
    </div>
  );
}

/** o anel de trás: uma fatia por card, acendendo conforme a lição avança */
function Fundo({ total, acesas, cor }: { total: number; acesas: number; cor: string }) {
  if (!total) return null;
  const v = (Math.PI * 2) / total, folga = Math.min(0.02, v * 0.1);
  return (
    <svg aria-hidden viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full opacity-70">
      <g className="z-fundo-gira">
        {Array.from({ length: total }, (_, i) => {
          const a = Math.PI / 2 + i * v, on = i < acesas;
          return (
            <g key={i}>
              <path d={arco(128, 190, a + folga, a + v - folga)} className="z-fatia" fill={cor} fillOpacity={on ? 0.22 : 0.02} stroke={cor} strokeOpacity={on ? 0.45 : 0.14} strokeWidth={0.8} />
              <path d={arco(98, 124, a + folga, a + v - folga)} className="z-fatia" fill={cor} fillOpacity={on ? 0.1 : 0} stroke={cor} strokeOpacity={0.12} strokeWidth={0.6} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}
