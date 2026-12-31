"use client";
/**
 * Peca3D — a estrutura do corpo em 3D, em destaque na lição (dez/2026). Dá para mexer ali mesmo, pequena: arrastar gira,
 * tocar numa parte diz o que ela é, e o controle de baixo separa. "Abrir" leva para a tela cheia, com a lista das partes.
 * No `palco` (ao lado dos cards) ela enche a altura e a roda do mouse aproxima; fora dele a roda segue rolando a página.
 * Nasce com as partes separadas e se monta, como o anel. Baixa só os pedaços da estrutura (o crânio, ~9 MB de 33), e só
 * quando o card chega perto da tela. Sem WebGL ou sem rede, diz isso e a lição segue.
 * A regra do dono vale aqui: só a estrutura pedida, isolada (verificarIsolamento); o corpo inteiro nunca entra no lugar.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { HelpCircle, Maximize2, RotateCw, X } from "lucide-react";
import type { AnatomiaData } from "@/components/studio/AnatomiaView";
import type { Atlas, EstadoCena, Parte, Vista } from "@/lib/anatomia/atlas";
import { SISTEMAS } from "@/lib/anatomia/atlas";
import { ESTADO_INICIAL } from "@/lib/anatomia/estado";
import { AVISO_EDUCACIONAL, FONTE_ATLAS } from "@/lib/anatomia/cena-do-conceito";
import { verificarIsolamento } from "@/lib/anatomia/isolamento";
import { pegarAtlas } from "@/lib/anatomia/pedacos";
import { pecasDaLicao, sistemaNaLicao } from "@/lib/anatomia/recorte";
import { grupoDaPeca, nomeDaPeca, sobreAPeca } from "@/lib/anatomia/nomesDasPecas";
import { temWebGL } from "@/lib/ui/globo";
import { menosMovimento } from "./modo/estilo";
import { C, LETRA, tom } from "./estilo";

const CenaDoCorpo = dynamic(() => import("@/components/anatomia/CenaDoCorpo"), { ssr: false });

const VISTAS: { id: Vista; nome: string }[] = [{ id: "three-quarter", nome: "De lado e frente" }, { id: "front", nome: "Frente" }, { id: "side", nome: "Lado" }, { id: "back", nome: "Costas" }];
const maiuscula = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const FUNDO = `radial-gradient(ellipse at 50% 42%, ${tom(C.traco, 20)}, transparent 68%), ${C.fundo}`;

/** PURO: as peças que a lição mostra, ou por que não dá para mostrar */
export function pecasParaMostrar(atlas: Pick<Atlas, "parts" | "concepts">, d: AnatomiaData): { ok: true; ids: string[] } | { ok: false; motivo: string } {
  const doEstado = d.estado?.isolate === true ? d.estado.selected : undefined;
  const base = doEstado?.length ? doEstado : atlas.concepts.find((c) => c.id === d.conceito?.id)?.elements ?? [];
  const ids = pecasDaLicao(atlas, d.conceito?.id, base);
  const v = verificarIsolamento(atlas, { ...ESTADO_INICIAL, isolate: true, selected: ids });
  return v.ok ? { ok: true, ids } : { ok: false, motivo: v.motivo };
}

/** PURO: a lista de partes: os dois lados do mesmo osso numa linha só */
export function gruposDePecas(partes: readonly Pick<Parte, "id" | "name">[]): { nome: string; ids: string[] }[] {
  const g = new Map<string, string[]>();
  for (const p of partes) { const n = grupoDaPeca(p.name); g.set(n, [...(g.get(n) ?? []), p.id]); }
  return [...g].map(([nome, ids]) => ({ nome, ids })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
}

export default function Peca3D({ dados, onDuvida, palco }: { dados: AnatomiaData; palco?: boolean; onDuvida?: (assunto: string) => void }) {
  const nome = maiuscula(dados.nomeNaTela || dados.conceito?.nome || dados.termoBuscado || "Estrutura");
  const caixa = useRef<HTMLDivElement>(null);
  const [perto, setPerto] = useState(false), [naTela, setNaTela] = useState(false);
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [cheia, setCheia] = useState(false);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setPerto(true); setNaTela(true); return; }
    const longe = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setPerto(true); }, { rootMargin: "600px" });
    const aqui = new IntersectionObserver(([e]) => setNaTela(!!e?.isIntersecting), { threshold: 0.15 });
    longe.observe(el); aqui.observe(el);
    return () => { longe.disconnect(); aqui.disconnect(); };
  }, []);
  useEffect(() => {
    if (!perto || atlas) return;
    if (!temWebGL()) { setErro("Este aparelho não abre 3D. A lição continua logo abaixo."); return; }
    let vivo = true;
    pegarAtlas().then((a) => { if (vivo) setAtlas(a); }).catch(() => { if (vivo) setErro("Não consegui carregar o 3D agora."); });
    return () => { vivo = false; };
  }, [perto, atlas]);

  const mostrar = useMemo(() => (atlas ? pecasParaMostrar(atlas, dados) : null), [atlas, dados]);
  const partes = useMemo(() => { const q = new Set(mostrar?.ok ? mostrar.ids : []); return atlas?.parts.filter((p) => q.has(p.id)) ?? []; }, [atlas, mostrar]);
  const falha = erro ?? (mostrar && !mostrar.ok ? `Não dá para mostrar ${nome} em 3D.` : null);

  // o que já se montou uma vez não se desmonta ao voltar a rolar
  const [pct, setPct] = useState(0);
  const montada = pct >= 100;
  // gira sozinha até a pessoa pôr a mão
  const [mexeu, setMexeu] = useState(false), [separa, setSepara] = useState(0), [tocada, setTocada] = useState<string | null>(null);
  const estado = useMemo<EstadoCena>(() => ({ ...ESTADO_INICIAL, isolate: true, selected: mostrar?.ok ? mostrar.ids : [], explode: montada || menosMovimento() ? separa : 0.8, rotate: naTela && !cheia && !mexeu && !menosMovimento() }), [mostrar, montada, naTela, cheia, mexeu, separa]);
  const tocar = useCallback((id: string) => setTocada(id || null), []);
  const peca = tocada ? partes.find((x) => x.id === tocada) : undefined, fato = peca && sobreAPeca(peca.name);
  // o estado com a mesma lista de peças (a cena compara por referência)
  return (
    <figure data-peca3d="" className={`m-0 ${palco ? "h-full" : ""}`} style={{ fontFamily: LETRA }}>
      <div ref={caixa} className={`relative w-full overflow-hidden ${palco ? "h-full" : "h-[clamp(250px,calc(40*var(--z-vh,1vh)),340px)] md:h-[clamp(280px,calc(54*var(--z-vh,1vh)),460px)]"}`} style={{ background: FUNDO }}
        onPointerDown={() => setMexeu(true)} onWheelCapture={palco ? () => setMexeu(true) : (e) => e.stopPropagation()}>
        {atlas && mostrar?.ok && !erro && (
          // só aparece inteira: os pedaços chegam fora de ordem (os dentes antes do crânio)
          <div className={`absolute inset-0 ${montada ? "cursor-grab active:cursor-grabbing" : "pointer-events-none"}`} style={{ opacity: montada ? 1 : 0, transition: "opacity .4s" }}>
            <CenaDoCorpo atlas={atlas} estado={estado} tocada={tocada} aoSelecionar={tocar} aoProgredir={setPct} aoErrar={() => setErro("Não consegui carregar o 3D agora.")} />
          </div>
        )}
        {falha ? <p role="status" className="absolute inset-0 grid place-items-center px-6 text-center text-[14px]" style={{ color: C.suave }}>{falha}</p>
          : !montada && <Carregando pct={pct} nome={nome} />}
        {!falha && (
          <>
            <div aria-live="polite" className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-76px)] md:left-4 md:top-4">
              <p className="text-[17px] font-bold leading-tight md:text-[20px]" style={{ color: C.tinta }}>{peca ? nomeDaPeca(peca.name) : nome}</p>
              {fato && <p className="mt-1 hidden max-w-[38ch] rounded-[8px] px-2.5 py-1.5 text-[13px] leading-snug md:block" style={{ background: `color-mix(in srgb, ${C.folha} 88%, transparent)`, color: C.suave }}>{fato}</p>}
            </div>
            {montada && (
              <>
                <button type="button" onClick={() => setCheia(true)} aria-label={`Abrir ${nome} em tela cheia`} title="Abrir em tela cheia"
                  className="z-foco absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full border" style={{ borderColor: C.fio, background: C.folha, color: C.tinta }}><Maximize2 className="h-4 w-4" aria-hidden /></button>
                {partes.length > 1 && (
                  // no palco baixinho (celular) ele taparia a peça: ali, separar é na tela cheia
                  <label className="absolute inset-x-3 bottom-3 mx-auto flex [@container_(max-height:259px)]:hidden max-w-[300px] items-center gap-2.5 rounded-full border px-4 py-1.5 text-[12.5px] font-semibold" style={{ borderColor: C.fio, background: C.folha, color: C.tinta }}>
                    Separar
                    <input type="range" min={0} max={100} value={Math.round(separa * 100)} onChange={(e) => setSepara(Number(e.target.value) / 100)} aria-label={`Separar as partes de ${nome}`} className="min-w-0 flex-1" style={{ accentColor: C.traco }} />
                  </label>
                )}
              </>
            )}
          </>
        )}
      </div>
      {cheia && atlas && mostrar?.ok && <TelaCheia nome={nome} dados={dados} atlas={atlas} ids={mostrar.ids} partes={partes} onFechar={() => setCheia(false)} onDuvida={onDuvida} />}
    </figure>
  );
}

function Carregando({ pct, nome }: { pct: number; nome: string }) {
  return (
    <div role="status" className="absolute inset-x-0 top-1/2 mx-auto w-[180px] text-center text-[13px]" style={{ color: C.suave }}>
      <span className="sr-only">Montando {nome} em 3D</span>
      <span aria-hidden className="block h-[3px] overflow-hidden rounded-full" style={{ background: C.linha }}><span className="block h-full" style={{ width: `${Math.max(6, pct)}%`, background: C.traco, transition: "width .3s" }} /></span>
    </div>
  );
}

function TelaCheia({ nome, dados, atlas, ids, partes, onFechar, onDuvida }: {
  nome: string; dados: AnatomiaData; atlas: Atlas; ids: string[]; partes: Parte[]; onFechar: () => void; onDuvida?: (assunto: string) => void;
}) {
  const janela = useRef<HTMLDialogElement>(null);
  const [estado, setEstado] = useState<EstadoCena>(() => ({ ...ESTADO_INICIAL, isolate: true, selected: ids, rotate: !menosMovimento() }));
  const [tocada, setTocada] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  const [erro, setErro] = useState(false);
  const fecharRef = useRef(onFechar); fecharRef.current = onFechar;
  // <dialog> modal: fica por cima de tudo, prende o teclado e fecha no Esc. A cena só monta com ela aberta (fechada, mede zero)
  const [aberta, setAberta] = useState(false);
  useEffect(() => { const d = janela.current; if (d && !d.open) d.showModal?.(); setAberta(true); return () => { if (d?.open) d.close?.(); }; }, []);
  // a página de trás não rola (nem mostra a barra dela) enquanto a peça está aberta
  useEffect(() => { const raiz = document.documentElement, antes = raiz.style.overflow; raiz.style.overflow = "hidden"; return () => { raiz.style.overflow = antes; }; }, []);

  const peca = tocada ? partes.find((p) => p.id === tocada) : undefined;
  const grupos = useMemo(() => gruposDePecas(partes), [partes]);
  const tocar = useCallback((id: string) => { setTocada(id || null); if (id) setEstado((e) => ({ ...e, rotate: false })); }, []);
  /** a lista: tocar de novo no mesmo grupo passa para o outro lado (parietal esquerdo → direito) */
  const doGrupo = (g: { ids: string[] }) => {
    tocar(g.ids[(tocada ? g.ids.indexOf(tocada) + 1 : 0) % g.ids.length]!);
    setEstado((e) => (e.explode < 0.3 ? { ...e, explode: 0.45 } : e)); // a parte pode estar por dentro (o hipocampo): abre para ela aparecer
  };
  const sistema = peca && SISTEMAS.find((s) => s.id === sistemaNaLicao(peca))?.nome;
  const assunto = peca ? nomeDaPeca(peca.name) : nome;
  const botao = "z-foco z-alvo rounded-full border px-3.5 py-1.5 text-[13px]";
  return (
    <dialog ref={janela} aria-label={`${nome} em 3D`} onCancel={(e) => { e.preventDefault(); fecharRef.current(); }}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden p-0" style={{ background: C.folha, color: C.tinta, fontFamily: LETRA }}>
      <div className="flex h-full flex-col md:flex-row">
        <div className="relative min-h-0 flex-1" style={{ background: FUNDO }} onPointerDown={() => setEstado((e) => (e.rotate ? { ...e, rotate: false } : e))}>
          {erro ? <p role="alert" className="absolute inset-0 grid place-items-center text-[14px]" style={{ color: C.suave }}>Não consegui carregar o 3D agora.</p>
            : aberta && <CenaDoCorpo atlas={atlas} estado={estado} tocada={tocada} aoSelecionar={tocar} aoProgredir={setPct} aoErrar={() => setErro(true)} />}
          {!erro && pct < 100 && <Carregando pct={pct} nome={nome} />}
          <div role="group" aria-label="De onde olhar" className="absolute left-3 top-3 flex flex-wrap gap-1.5 md:left-5 md:top-5">
            {VISTAS.map((v) => <button key={v.id} type="button" aria-pressed={estado.view === v.id} onClick={() => setEstado((e) => ({ ...e, view: v.id, reset: e.reset + 1, rotate: false }))} className={botao}
              style={{ borderColor: estado.view === v.id ? C.ambar : C.fio, background: C.folha, color: estado.view === v.id ? C.ambarTexto : C.tinta }}>{v.nome}</button>)}
            <button type="button" aria-pressed={estado.rotate} aria-label="Girar sozinho" title="Girar sozinho" onPointerDown={(e) => e.stopPropagation()} onClick={() => setEstado((e) => ({ ...e, rotate: !e.rotate }))}
              className={`${botao} px-2.5`} style={{ borderColor: estado.rotate ? C.ambar : C.fio, background: C.folha, color: estado.rotate ? C.ambarTexto : C.tinta }}><RotateCw className="h-4 w-4" aria-hidden /></button>
          </div>
          <label className="absolute inset-x-4 bottom-4 mx-auto flex max-w-[440px] items-center gap-3 rounded-full border px-5 py-2.5 text-[13.5px] font-semibold" style={{ borderColor: C.fio, background: C.folha }}>
            Separar as partes
            <input type="range" min={0} max={100} value={Math.round(estado.explode * 100)} onChange={(e) => { const v = Number(e.target.value) / 100; setEstado((s) => ({ ...s, explode: v })); }} className="min-w-0 flex-1" style={{ accentColor: "var(--z-ambar, #ffd36b)" }} />
          </label>
        </div>
        <aside className="z-rolagem flex max-h-[42%] shrink-0 flex-col overflow-y-auto border-t px-5 py-4 md:max-h-none md:w-[330px] md:border-l md:border-t-0 md:px-6 md:py-6" style={{ borderColor: C.linha }}>
          <div className="flex items-start gap-3">
            <h2 className="min-w-0 flex-1 text-[22px] font-bold leading-tight">{assunto}</h2>
            <button type="button" onClick={onFechar} aria-label="Fechar" className="z-foco -mr-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ color: C.suave }}><X className="h-5 w-5" aria-hidden /></button>
          </div>
          <div aria-live="polite" className="mt-2 text-[14.5px] leading-relaxed" style={{ color: C.suave }}>
            {peca ? (sobreAPeca(peca.name) ?? `Faz parte de: ${nome}${sistema ? ` (${sistema.toLowerCase()})` : ""}.`) : (dados.explicacao || "Toque numa parte para saber o que ela é.")}
          </div>
          {onDuvida && (
            <button type="button" onClick={() => { onFechar(); onDuvida(assunto); }} className="z-foco z-alvo mt-3 inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1.5 text-[13.5px]" style={{ borderColor: C.fio, color: C.traco }}>
              <HelpCircle className="h-4 w-4" aria-hidden /> Perguntar sobre isto
            </button>
          )}
          {grupos.length > 1 && (
            <ul aria-label="Partes" className="mt-5 grid gap-0.5">
              {grupos.map((g) => {
                const on = !!tocada && g.ids.includes(tocada);
                return <li key={g.nome}><button type="button" aria-pressed={on} onClick={() => doGrupo(g)} className="z-foco z-alvo flex w-full items-center justify-between gap-3 rounded-[8px] px-2.5 py-1.5 text-left text-[14px]"
                  style={{ background: on ? tom(C.ambar, 16) : undefined, color: on ? C.ambarTexto : C.tinta }}>{g.nome}{g.ids.length > 1 && <span className="text-[12.5px] tabular-nums" style={{ color: C.apagado }}>{g.ids.length}</span>}</button></li>;
              })}
            </ul>
          )}
          <p className="mt-auto pt-6 text-[11.5px] leading-snug" style={{ color: C.apagado }}>{dados.aviso || AVISO_EDUCACIONAL} <a href={FONTE_ATLAS.url} target="_blank" rel="noopener noreferrer" className="underline">{FONTE_ATLAS.title}</a></p>
        </aside>
      </div>
    </dialog>
  );
}
