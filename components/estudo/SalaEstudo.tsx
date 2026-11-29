"use client";
/**
 * SalaEstudo — o ESTUDO como artefato (rascunho do visual, /zz-estudo). Três colunas:
 *   a ÁRVORE do estudo (módulos → lições → pastas, com os arquivos presos a cada nó, desenhada como um esquema de fios) ·
 *   o ARQUIVO aberto (texto, diagrama, aula, código, imagem) em abas · a CONVERSA da lição, que salva sozinha na lição
 *   escolhida tudo o que gera. Arrastar um arquivo pra outra lição/pasta muda o lugar dele.
 * Linguagem visual = a do blueprint da Sala de Estudos (papel azul técnico, traço ciano).
 */
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown, ChevronRight, FileText, Workflow, Presentation, Code2, Image as ImageIcon, Folder, FolderOpen,
  MessageSquare, X, Send, PanelLeft, BadgeCheck, Bot, CircleDashed, ChevronLeft,
} from "lucide-react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import { caminhoDo, progressoRevisao, type Arquivo, type Estudo, type NoEstudo, type Revisao, type TipoArquivo } from "@/lib/estudo/tipos";
import { respostaDeMentira } from "@/lib/estudo/exemplo";

const C = {
  fundo: "#0a2540", folha: "#0d3156", fio: "rgba(127,224,255,.32)", traco: "#7fe0ff", tinta: "#e8f6ff", suave: "rgba(232,246,255,.62)",
  apagado: "rgba(232,246,255,.38)", ambar: "#ffd36b", verde: "#7dffb0", coral: "#ff6b7a", linha: "rgba(127,224,255,.14)",
} as const;
const LETRA = "var(--font-space), 'Space Grotesk', system-ui, sans-serif";
const MONO = "var(--font-code), 'JetBrains Mono', ui-monospace, monospace";

const ICONE: Record<TipoArquivo, typeof FileText> = { texto: FileText, diagrama: Workflow, aula: Presentation, codigo: Code2, imagem: ImageIcon, documento: FileText };
const hora = (t: number) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

function MarcaRevisao({ r }: { r?: Revisao }) {
  if (r === "professor") return <span title="Revisada por um professor da área"><BadgeCheck className="h-3.5 w-3.5" style={{ color: C.verde }} /></span>;
  if (r === "agentes") return <span title="Revisada pelos agentes"><Bot className="h-3.5 w-3.5" style={{ color: C.verde }} /></span>;
  return <span title="Ainda sem revisão"><CircleDashed className="h-3.5 w-3.5" style={{ color: C.coral }} /></span>;
}

export type OutroEstudo = { id: string; titulo: string; quando: string };
type Props = {
  estudo: Estudo;
  /** os outros estudos da pessoa (a lista na sidebar principal) */
  outros?: OutroEstudo[];
  /** o lugar embaixo de "Sala de Estudos" na sidebar principal (portal, como o BlueprintsSlot) */
  slotSidebar?: HTMLElement | null;
  /** a árvore do estudo aberto mora NA sidebar principal (em vez da coluna da sala) */
  arvoreNaSidebar?: boolean;
};

export default function SalaEstudo({ estudo, outros = [], slotSidebar, arvoreNaSidebar }: Props) {
  const [arvore] = useState<NoEstudo[]>(estudo.arvore);
  const [arquivos, setArquivos] = useState<Arquivo[]>(estudo.arquivos);
  const [abertos, setAbertos] = useState<string[]>(["a1"]);
  const [ativo, setAtivo] = useState<string | null>("a1");
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set(["m1", "l11", "p11", "m2"]));
  const [licao, setLicao] = useState("l11");
  const [recem, setRecem] = useState<string | null>(null);
  const [alvoDrop, setAlvoDrop] = useState<string | null>(null);
  const [chatAberto, setChatAberto] = useState(true);
  const [arvoreMovel, setArvoreMovel] = useState(false);
  const [msgs, setMsgs] = useState<{ de: "voce" | "aura"; texto: string; arquivo?: string }[]>([
    { de: "aura", texto: "Estamos na lição Crânio. O que eu gerar aqui fica guardado nela." },
  ]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const fimChat = useRef<HTMLDivElement>(null);

  const porNo = useMemo(() => {
    const m = new Map<string, Arquivo[]>();
    for (const a of arquivos) m.set(a.noId, [...(m.get(a.noId) ?? []), a]);
    for (const l of m.values()) l.sort((x, y) => x.criadoEm - y.criadoEm);
    return m;
  }, [arquivos]);
  const { licoes, revisadas } = progressoRevisao(arvore);
  const caminhoLicao = caminhoDo(arvore, licao);
  const arquivoAtivo = arquivos.find((a) => a.id === ativo) ?? null;

  useEffect(() => { fimChat.current?.scrollIntoView({ block: "end" }); }, [msgs, pensando]);
  // no celular a conversa cobre a tela: começa fechada
  useEffect(() => { if (window.matchMedia("(max-width: 767px)").matches) setChatAberto(false); }, []);
  useEffect(() => { if (!recem) return; const t = setTimeout(() => setRecem(null), 2600); return () => clearTimeout(t); }, [recem]);

  const alternar = (id: string) => setExpandidos((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const abrir = (id: string) => { setAbertos((a) => (a.includes(id) ? a : [...a, id])); setAtivo(id); setArvoreMovel(false); };
  const fechar = (id: string) => {
    setAbertos((a) => {
      const resto = a.filter((x) => x !== id);
      if (ativo === id) setAtivo(resto[resto.length - 1] ?? null);
      return resto;
    });
  };
  const escolherLicao = (n: NoEstudo) => {
    const lic = n.tipo === "licao" ? n : caminhoDo(arvore, n.id).find((x) => x.tipo === "licao");
    if (lic) setLicao(lic.id);
  };

  const soltar = (e: DragEvent, noId: string) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/zaeon-arquivo");
    setAlvoDrop(null);
    if (!id) return;
    setArquivos((as) => as.map((a) => (a.id === id ? { ...a, noId } : a)));
    setExpandidos((s) => new Set([...s, ...caminhoDo(arvore, noId).map((n) => n.id)]));
    setRecem(id);
  };

  const enviar = () => {
    const pedido = texto.trim();
    if (!pedido || pensando) return;
    setTexto("");
    setMsgs((m) => [...m, { de: "voce", texto: pedido }]);
    setPensando(true);
    setTimeout(() => {
      const r = respostaDeMentira(pedido, licao, Date.now());
      setArquivos((as) => [...as, r.arquivo]);
      setExpandidos((s) => new Set([...s, ...caminhoDo(arvore, licao).map((n) => n.id)]));
      setMsgs((m) => [...m, { de: "aura", texto: r.texto, arquivo: r.arquivo.id }]);
      setRecem(r.arquivo.id);
      abrir(r.arquivo.id);
      setPensando(false);
    }, 900);
  };

  // render functions (não componentes): o arrastar não pode remontar a árvore no meio
  function linhaArquivo(a: Arquivo) {
    const Ic = ICONE[a.tipo], sel = ativo === a.id;
    return (
      <div
        key={a.id}
        draggable
        onDragStart={(e) => { e.dataTransfer.setData("text/zaeon-arquivo", a.id); e.dataTransfer.effectAllowed = "move"; }}
        className="z-ramo relative flex items-center"
      >
        <button
          type="button" onClick={() => abrir(a.id)}
          className="z-foco flex min-w-0 flex-1 items-center gap-2 rounded-[3px] py-[5px] pl-2 pr-2 text-left"
          style={{ background: sel ? "rgba(255,211,107,.12)" : undefined, color: sel ? C.tinta : C.suave }}
        >
          <Ic className="h-3.5 w-3.5 shrink-0" style={{ color: sel ? C.ambar : C.traco }} />
          <span className="truncate text-[12.5px]" style={{ fontFamily: MONO }}>{a.nome}</span>
          {a.origem === "voce" && <span className="ml-auto shrink-0 text-[11px]" style={{ color: C.apagado }}>você</span>}
        </button>
        {recem === a.id && <span className="z-carimbo pointer-events-none absolute right-1 rounded-[2px] border px-1.5 text-[10.5px] font-semibold" style={{ borderColor: C.ambar, color: C.ambar }}>salvo</span>}
      </div>
    );
  }

  function ramo(nos: NoEstudo[], nivel: number) {
    return (
      <ul>
        {nos.map((n, i) => {
          const aberto = expandidos.has(n.id), arqs = porNo.get(n.id) ?? [];
          const ehLicaoAtual = n.id === licao, drop = alvoDrop === n.id;
          const numero = n.tipo === "modulo" ? `${i + 1}` : n.tipo === "licao" ? `${caminhoDo(arvore, n.id)[0] ? arvore.indexOf(caminhoDo(arvore, n.id)[0]) + 1 : ""}.${i + 1}` : "";
          const Pasta = aberto ? FolderOpen : Folder;
          return (
            <li key={n.id} className={nivel ? "z-ramo relative" : "mb-3"}>
              <div
                onDragOver={n.tipo === "modulo" ? undefined : (e) => { e.preventDefault(); setAlvoDrop(n.id); }}
                onDragLeave={() => setAlvoDrop((x) => (x === n.id ? null : x))}
                onDrop={n.tipo === "modulo" ? undefined : (e) => soltar(e, n.id)}
                className="flex items-center gap-1 rounded-[3px]"
                style={{ outline: drop ? `1px dashed ${C.ambar}` : undefined, background: drop ? "rgba(255,211,107,.08)" : undefined }}
              >
                <button type="button" aria-expanded={aberto} aria-label={aberto ? `Fechar ${n.titulo}` : `Abrir ${n.titulo}`} onClick={() => alternar(n.id)} className="z-foco grid h-6 w-5 shrink-0 place-items-center rounded-[3px]" style={{ color: C.apagado }}>
                  {aberto ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button" onClick={() => { escolherLicao(n); if (!aberto) alternar(n.id); }}
                  className="z-foco flex min-w-0 flex-1 items-center gap-2 rounded-[3px] py-1 pr-2 text-left"
                  style={{ color: n.tipo === "modulo" ? C.tinta : ehLicaoAtual ? C.ambar : C.suave }}
                >
                  {n.tipo === "pasta" ? <Pasta className="h-3.5 w-3.5 shrink-0" style={{ color: C.traco }} />
                    : <span className="w-7 shrink-0 tabular-nums text-[11.5px]" style={{ color: n.tipo === "modulo" ? C.traco : "inherit", opacity: n.tipo === "modulo" ? 1 : 0.75 }}>{numero}</span>}
                  <span className={`truncate ${n.tipo === "modulo" ? "text-[14px] font-semibold" : "text-[13px]"}`}>{n.titulo}</span>
                  {n.tipo === "licao" && <span className="ml-auto shrink-0"><MarcaRevisao r={n.revisao} /></span>}
                </button>
              </div>
              {aberto && (n.filhos.length > 0 || arqs.length > 0) && (
                <div className="z-fios ml-[11px] pl-[13px]">
                  {n.filhos.length > 0 && ramo(n.filhos, nivel + 1)}
                  {arqs.map((a) => linhaArquivo(a))}
                </div>
              )}
              {aberto && n.tipo === "licao" && !n.filhos.length && !arqs.length && (
                <p className="ml-[24px] py-1 text-[12px]" style={{ color: C.apagado }}>Vazia. Peça algo no chat com esta lição escolhida.</p>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  const painelArvore = (
    <nav aria-label="Árvore do estudo" className="h-full overflow-y-auto px-3 py-4">
      {ramo(arvore, 0)}
      <p className="mt-4 px-1 text-[11.5px] leading-relaxed" style={{ color: C.apagado }}>Arraste um arquivo para outra lição ou pasta para mudar o lugar dele.</p>
    </nav>
  );

  // a lista dos estudos na sidebar principal; com a árvore lá, o estudo aberto desdobra a árvore embaixo do nome
  const grupos = [...new Set([{ id: estudo.id, titulo: estudo.titulo, quando: "Hoje" }, ...outros].map((e) => e.quando))];
  const todos = [{ id: estudo.id, titulo: estudo.titulo, quando: "Hoje" }, ...outros];
  const listaNaSidebar = slotSidebar ? createPortal(
    <div className="pb-1 pl-2 pr-1" style={{ fontFamily: LETRA, color: C.tinta }}>
      {grupos.map((g) => (
        <div key={g} className="mb-2">
          <p className="px-2 pb-1 pt-1 text-[11.5px]" style={{ color: "rgba(255,255,255,.4)" }}>{g}</p>
          {todos.filter((e) => e.quando === g).map((e) => {
            const aberto = e.id === estudo.id;
            return (
              <div key={e.id}>
                <button type="button" className="z-foco w-full truncate rounded-[10px] px-2 py-1.5 text-left text-[13px]" style={{ color: aberto ? C.ambar : "rgba(255,255,255,.7)", background: aberto ? "rgba(255,211,107,.08)" : undefined }}>{e.titulo}</button>
                {aberto && arvoreNaSidebar && <div className="mt-1 pb-2 pr-1 text-[13px]">{ramo(arvore, 0)}</div>}
              </div>
            );
          })}
        </div>
      ))}
    </div>,
    slotSidebar,
  ) : null;
  const colunaArvore = !(slotSidebar && arvoreNaSidebar);

  return (
    <div className="flex h-full flex-col" style={{ background: C.fundo, color: C.tinta, fontFamily: LETRA }}>
      <style>{CSS}</style>
      {listaNaSidebar}

      {/* topo */}
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b px-4 py-3 md:px-6" style={{ borderColor: C.linha }}>
        <button type="button" onClick={() => setArvoreMovel(true)} className="z-foco rounded-[3px] p-1 md:hidden" aria-label="Mostrar a árvore"><PanelLeft className="h-5 w-5" /></button>
        <h1 className="text-[22px] font-semibold tracking-[-0.01em]">{estudo.titulo}</h1>
        <div className="flex items-center gap-2.5" title={`${revisadas} de ${licoes} lições revisadas`}>
          <div className="flex gap-[3px]" aria-hidden>
            {Array.from({ length: licoes }, (_, i) => <i key={i} className="h-[6px] w-4 rounded-[1px]" style={{ background: i < revisadas ? C.verde : "rgba(127,224,255,.16)" }} />)}
          </div>
          <span className="text-[12.5px]" style={{ color: C.suave }}>{revisadas} de {licoes} lições revisadas</span>
        </div>
        <button type="button" onClick={() => setChatAberto((v) => !v)} className="z-foco ml-auto flex items-center gap-1.5 rounded-[3px] border px-2.5 py-1 text-[13px]" style={{ borderColor: C.fio, color: chatAberto ? C.ambar : C.tinta }} aria-pressed={chatAberto}>
          <MessageSquare className="h-4 w-4" /> Conversa
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* árvore */}
        {colunaArvore && <aside className="hidden w-[300px] shrink-0 border-r md:block" style={{ borderColor: C.linha }}>{painelArvore}</aside>}
        {arvoreMovel && (
          <div className="fixed inset-0 z-40 md:hidden" style={{ background: "rgba(5,15,30,.6)" }} onClick={() => setArvoreMovel(false)}>
            <aside className="h-full w-[86%] max-w-[320px] border-r" style={{ background: C.fundo, borderColor: C.linha }} onClick={(e) => e.stopPropagation()}>{painelArvore}</aside>
          </div>
        )}

        {/* arquivo aberto */}
        <main className="flex min-w-0 flex-1 flex-col">
          {abertos.length > 0 && (
            <div role="tablist" className="flex overflow-x-auto border-b" style={{ borderColor: C.linha }}>
              {abertos.map((id) => {
                const a = arquivos.find((x) => x.id === id); if (!a) return null;
                const Ic = ICONE[a.tipo], sel = id === ativo;
                return (
                  <div key={id} className="flex shrink-0 items-center border-r" style={{ borderColor: C.linha, background: sel ? C.folha : undefined, boxShadow: sel ? `inset 0 -2px 0 ${C.ambar}` : undefined }}>
                    <button role="tab" aria-selected={sel} type="button" onClick={() => setAtivo(id)} className="z-foco flex items-center gap-1.5 py-2 pl-3 pr-1 text-[12.5px]" style={{ color: sel ? C.tinta : C.suave, fontFamily: MONO }}>
                      <Ic className="h-3.5 w-3.5" style={{ color: sel ? C.ambar : C.traco }} />{a.nome}
                    </button>
                    <button type="button" aria-label={`Fechar ${a.nome}`} onClick={() => fechar(id)} className="z-foco mr-1 rounded-[2px] p-1" style={{ color: C.apagado }}><X className="h-3 w-3" /></button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="z-papel min-h-0 flex-1 overflow-y-auto">
            {arquivoAtivo ? <Visor a={arquivoAtivo} arvore={arvore} /> : (
              <div className="grid h-full place-items-center p-8 text-center">
                <p className="max-w-[34ch] text-[14px] leading-relaxed" style={{ color: C.suave }}>Escolha um arquivo na árvore, ou peça algo na conversa: o que ela gerar abre aqui e fica guardado na lição.</p>
              </div>
            )}
          </div>
        </main>

        {/* conversa */}
        {chatAberto && (
          <section aria-label="Conversa da lição" className="fixed inset-0 z-30 flex flex-col md:static md:z-auto md:w-[360px] md:shrink-0 md:border-l" style={{ background: C.fundo, borderColor: C.linha }}>
            <div className="border-b px-4 py-3" style={{ borderColor: C.linha }}>
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold">Conversa</h2>
                <button type="button" onClick={() => setChatAberto(false)} className="z-foco rounded-[3px] p-1 md:hidden" aria-label="Fechar a conversa"><X className="h-4 w-4" /></button>
              </div>
              <p className="mt-1 text-[12px] leading-snug" style={{ color: C.suave }}>
                Salvando em <span style={{ color: C.ambar }}>{caminhoLicao.map((n) => n.titulo).join(" › ")}</span>
              </p>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
              {msgs.map((m, i) => (
                <div key={i} className={m.de === "voce" ? "ml-8" : "mr-4"}>
                  <div className="rounded-[4px] px-3 py-2 text-[13.5px] leading-relaxed" style={{ background: m.de === "voce" ? "rgba(127,224,255,.1)" : "transparent", border: m.de === "aura" ? `1px solid ${C.linha}` : undefined }}>
                    {m.texto}
                    {m.arquivo && (() => {
                      const a = arquivos.find((x) => x.id === m.arquivo); if (!a) return null; const Ic = ICONE[a.tipo];
                      return (
                        <button type="button" onClick={() => abrir(a.id)} className="z-foco mt-2 flex w-full items-center gap-2 rounded-[3px] border px-2 py-1.5 text-left text-[12.5px]" style={{ borderColor: C.fio }}>
                          <Ic className="h-3.5 w-3.5" style={{ color: C.ambar }} /><span style={{ fontFamily: MONO }}>{a.nome}</span>
                          <span className="ml-auto" style={{ color: C.apagado }}>{caminhoDo(arvore, a.noId).at(-1)?.titulo}</span>
                        </button>
                      );
                    })()}
                  </div>
                </div>
              ))}
              {pensando && <div className="mr-4 flex gap-1 px-3 py-2" aria-label="A Aura está escrevendo">{[0, 1, 2].map((i) => <i key={i} className="z-ponto h-1.5 w-1.5 rounded-full" style={{ background: C.traco, animationDelay: `${i * 0.15}s` }} />)}</div>}
              <div ref={fimChat} />
            </div>
            <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="border-t p-3" style={{ borderColor: C.linha }}>
              <div className="flex items-end gap-2 rounded-[4px] border px-2.5 py-2" style={{ borderColor: C.fio }}>
                <textarea
                  value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} aria-label="Mensagem"
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
                  placeholder="Ex.: faz um diagrama das suturas"
                  className="min-w-0 flex-1 resize-none bg-transparent text-[13.5px] outline-none placeholder:opacity-50"
                />
                <button type="submit" disabled={!texto.trim() || pensando} aria-label="Enviar" className="z-foco grid h-8 w-8 place-items-center rounded-[3px] disabled:opacity-40" style={{ background: C.ambar, color: C.fundo }}><Send className="h-4 w-4" /></button>
              </div>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}

function Visor({ a, arvore }: { a: Arquivo; arvore: NoEstudo[] }) {
  const caminho = caminhoDo(arvore, a.noId);
  return (
    <article className="mx-auto max-w-[760px] px-5 py-6 md:px-10 md:py-9">
      <p className="text-[12.5px]" style={{ color: C.suave }}>{caminho.map((n) => n.titulo).join(" › ")}</p>
      <h2 className="mt-1 text-[24px] font-semibold tracking-[-0.01em]" style={{ fontFamily: MONO, fontWeight: 500 }}>{a.nome}</h2>
      <p className="mt-1 text-[12px]" style={{ color: C.apagado }}>{a.origem === "chat" ? `Salvo pela conversa às ${hora(a.criadoEm)}` : `Escrito por você às ${hora(a.criadoEm)}`}</p>
      <div className="mt-6 text-[15px] leading-[1.65]">
        {a.tipo === "aula" ? <Aula texto={a.conteudo} />
          : a.tipo === "imagem" ? <img alt={a.nome} src={`data:image/svg+xml;utf8,${encodeURIComponent(a.conteudo)}`} className="w-full max-w-[560px]" />
          : <ChatMarkdown text={a.conteudo} />}
      </div>
    </article>
  );
}

function Aula({ texto }: { texto: string }) {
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

/** os fios da árvore (esquema técnico), o papel quadriculado, o carimbo de "salvo" e o foco visível */
const CSS = `
.z-fios { border-left: 1px solid ${C.fio}; }
.z-fios > .z-ramo::before, .z-fios > ul > .z-ramo::before { content: ""; position: absolute; left: -13px; top: 14px; width: 11px; border-top: 1px solid ${C.fio}; }
.z-papel {
  background-color: ${C.folha};
  background-image: linear-gradient(rgba(127,224,255,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(127,224,255,.045) 1px, transparent 1px);
  background-size: 24px 24px;
}
.z-foco:focus-visible { outline: 2px solid ${C.ambar}; outline-offset: 1px; }
.z-foco:hover { background-color: rgba(127,224,255,.06); }
@media (prefers-reduced-motion: no-preference) {
  .z-carimbo { animation: z-carimbo 2.6s ease-out forwards; }
  @keyframes z-carimbo {
    0% { opacity: 0; transform: scale(1.8) rotate(-14deg); }
    12% { opacity: 1; transform: scale(1) rotate(-6deg); }
    80% { opacity: 1; transform: scale(1) rotate(-6deg); }
    100% { opacity: 0; transform: scale(1) rotate(-6deg); }
  }
  .z-ponto { animation: z-ponto 1s ease-in-out infinite; }
  @keyframes z-ponto { 0%, 100% { opacity: .25 } 50% { opacity: 1 } }
}
`;
