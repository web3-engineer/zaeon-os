"use client";
/**
 * ModoEstudo — a vista "Estudar" da sala (dez/2026), a 1ª que abre: o anel se monta com o Play no centro → Play: o anel se
 * desfaz e o pedaço da lição vira o card do título → o feed avança card a card → no fim, o card volta a ser pedaço, a lição
 * fica feita, o anel se remonta mostrando quanto falta e segue para a próxima. Usa o que a sala já tem: a árvore, os
 * arquivos, o progresso (marcarLicao) e a dúvida.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { licoesEmOrdem } from "@/lib/estudo/progressoAluno";
import { escalaDe, naSala } from "@/lib/estudo/telaGrande";
import type { NoEstudo } from "@/lib/estudo/tipos";
import type { EventoLicao, ResultadoLicao } from "@/lib/estudo/resultado";
import { SLUG_DO_VISOR, visualDoModulo, type Visual3D } from "@/lib/visual3d/acervo";
import type { ArquivoSala } from "../useEstudo";
import EscolhaDeSkin from "@/components/skins/EscolhaDeSkin";
import { C, LETRA } from "../estilo";
import AnelEstudo from "./AnelEstudo";
import EscolhaDeMusica from "./EscolhaDeMusica";
import AnelMapa from "./AnelMapa";
import ConviteVisual3D from "./ConviteVisual3D";
import FeedDaLicao from "./FeedDaLicao";
import { corDaFase, CSS_MODO, menosMovimento, TEMPO } from "./estilo";
import { useSomDeEstudo } from "./useSomDeEstudo";
import { QUERY_CELULAR, useIsMobile } from "@/lib/ui/useIsMobile";
import { useFecharNoVoltar } from "@/lib/ui/useFecharNoVoltar";

/** os cards com o palco ao lado pedem isto; e abaixo de LUGAR_MIN não adianta chegar para o lado */
const LADO_MIN = 720, LUGAR_MIN = 520;

type Ret = { left: number; top: number; width: number; height: number };

/** onde a pessoa parou em cada lição (só neste aparelho; o que vale na conta é a lição feita) */
const chave = (estudoId: string) => `zaeon:estudo:cards:${estudoId}`;
function lerAbertos(estudoId: string): Record<string, number> {
  try { const v = JSON.parse(localStorage.getItem(chave(estudoId)) ?? "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; }
}
function guardarAbertos(estudoId: string, licao: string, n: number | null): void {
  try {
    const v = lerAbertos(estudoId);
    if (n === null) delete v[licao]; else v[licao] = n;
    localStorage.setItem(chave(estudoId), JSON.stringify(v));
  } catch { /* sem armazenamento */ }
}

export default function ModoEstudo({ estudoId, titulo, arvore, feitas, licao, onLicao, arquivosDa, conteudoDoArquivo, vazioDa, onConcluir, onDuvida, resultados, onAnotar, comecar, aura }: {
  /** o canto de baixo, à ESQUERDA, que a janela da Aura cobre (px): o anel chega para a direita, se couber, e os cards
   *  da lição param antes dela. O visualizador da direita fica sempre livre. */
  aura?: { largura: number; altura: number };
  estudoId: string; titulo: string; arvore: NoEstudo[]; feitas: ReadonlySet<string>;
  /** a lição escolhida na sala (a árvore também muda) */
  licao: string | null; onLicao: (id: string) => void;
  arquivosDa: (licaoId: string) => readonly ArquivoSala[];
  conteudoDoArquivo: (a: ArquivoSala, palco?: boolean) => ReactNode;
  vazioDa: (licaoId: string) => string;
  /** marca como feita; false = não deu (o aviso é da sala) */
  onConcluir: (licaoId: string) => Promise<boolean>;
  onDuvida?: (assunto: string) => void;
  /** o resultado da pessoa em cada lição, e o que acontece nela (lib/estudo/resultado) */
  resultados?: Readonly<Record<string, ResultadoLicao>>; onAnotar?: (licaoId: string, e: EventoLicao) => void;
  /** veio do Resumo ("Continuar"/"Rever"): abre esta lição direto */
  comecar?: string | null;
}) {
  const ordem = licoesEmOrdem(arvore);
  const existe = (id: string | null) => !!id && ordem.some((l) => l.no.id === id);
  const atual = existe(licao) ? licao : ordem.find((l) => !feitas.has(l.no.id))?.no.id ?? ordem[0]?.no.id ?? null;
  const [cena, setCena] = useState<"fora" | "dentro">("fora");
  // veio do Resumo: a lição já abre, sem passar pelo anel
  const [aberta, setAberta] = useState<string | null>(() => (existe(comecar ?? null) ? comecar! : null));
  const [fica, setFica] = useState<string | null>(aberta);
  const [recado, setRecado] = useState<string | null>(null);
  /** a lição que acabou de ser concluída (o anel comemora até a próxima abrir) */
  const [acabou, setAcabou] = useState<string | null>(null);
  /** fim de módulo com visual 3D: o convite fica na tela até a pessoa seguir (ou abrir outra lição) */
  const [visual3d, setVisual3d] = useState<{ visual: Visual3D; fase: string; proxima: string | null } | null>(null);
  /**
   * o 3D que o gerador escreveu para cada módulo DESTE estudo (/api/estudo/<id>/visual3d). Módulo que ainda não tem
   * (estudo antigo) é pedido em segundo plano quando a pessoa abre uma lição dele: até o fim do módulo, costuma estar pronto.
   */
  const gerados = useRef<{ ligado: boolean; do: Record<string, Visual3D>; pedidos: Set<string> }>({ ligado: false, do: {}, pedidos: new Set() });
  const guardarGerado = (v: unknown) => {
    const x = v as { noId?: unknown; titulo?: unknown; resumo?: unknown; endereco?: unknown } | null;
    if (!x || typeof x.noId !== "string" || typeof x.titulo !== "string" || typeof x.resumo !== "string" || typeof x.endereco !== "string" || !x.endereco.startsWith("/visual/e/")) return;
    gerados.current.do[x.noId] = { slug: SLUG_DO_VISOR, titulo: x.titulo, resumo: x.resumo, assuntos: [], vistas: [], partes: [], endereco: x.endereco };
  };
  useEffect(() => {
    let vivo = true;
    gerados.current = { ligado: false, do: {}, pedidos: new Set() };
    if (typeof fetch !== "function") return;
    fetch(`/api/estudo/${encodeURIComponent(estudoId)}/visual3d`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { ligado?: unknown; visuais?: unknown } | null) => { if (!vivo || !j) return; gerados.current.ligado = j.ligado === true; if (Array.isArray(j.visuais)) j.visuais.forEach(guardarGerado); })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, [estudoId]);
  const pedir3D = (moduloId: string | undefined) => {
    const g = gerados.current;
    if (!moduloId || !g.ligado || g.do[moduloId] || typeof fetch !== "function") return;
    const url = `/api/estudo/${encodeURIComponent(estudoId)}/visual3d`;
    // a primeira lição aberta no módulo pede a geração; as seguintes só releem a lista (o gerador, ou o pedido de antes, pode ter terminado)
    const primeira = !g.pedidos.has(moduloId);
    g.pedidos.add(moduloId);
    (primeira
      ? fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ noId: moduloId }) })
        .then((r) => (r.ok ? r.json() : null)).then((j: { visual?: unknown } | null) => (j?.visual ? [j.visual] : []))
      : fetch(url, { credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : null)).then((j: { visuais?: unknown } | null) => (Array.isArray(j?.visuais) ? (j.visuais as unknown[]) : [])))
      .then((vs) => { if (gerados.current === g) vs.forEach(guardarGerado); }).catch(() => undefined);
  };
  const som = useSomDeEstudo();
  // já tinha começado antes de abrir a sala? (lido uma vez, depois de montar)
  const [parouNoMeio, setParouNoMeio] = useState(false);
  useEffect(() => { setParouNoMeio(Object.keys(lerAbertos(estudoId)).length > 0); }, [estudoId, aberta]);
  const raiz = useRef<HTMLDivElement | null>(null), card = useRef<HTMLDivElement | null>(null), origem = useRef<Ret | null>(null);
  // cada gesto ganha um número: o que ficou esperando de um gesto anterior (ou de uma tela que fechou) não acontece mais
  const vez = useRef(0), ocupado = useRef(false), timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const espera = useCallback((ms: number) => new Promise<void>((ok) => {
    const t = setTimeout(() => { timers.current.delete(t); ok(); }, menosMovimento() ? Math.min(ms, 20) : ms);
    timers.current.add(t);
  }), []);
  useEffect(() => { const ts = timers.current, v = vez; return () => { v.current++; ts.forEach(clearTimeout); }; }, []);
  const naLicao = useRef(false); naLicao.current = aberta !== null;
  // a entrada: as peças começam fora e chegam (dois quadros, para o navegador desenhar o começo)
  useEffect(() => { const t = setTimeout(() => { if (!ocupado.current && !naLicao.current) setCena("dentro"); }, 60); return () => clearTimeout(t); }, []);

  // voltou do feed: o teclado cai no Play (só depois de o anel aparecer; escondido ele não recebe foco)
  const voltou = useRef(false);
  useEffect(() => { if (cena === "dentro" && voltou.current) { voltou.current = false; raiz.current?.querySelector<SVGGElement>("[data-play]")?.focus?.({ preventScroll: true }); } }, [cena]);

  const pedaco = (id: string): Ret | null => {
    const el = [...(raiz.current?.querySelectorAll<SVGGElement>("[data-peca]") ?? [])].find((x) => x.dataset.peca === id)?.querySelector("path");
    const r = el?.getBoundingClientRect();
    return r && r.width ? r : null;
  };
  /** o card a partir do (ou até o) lugar e tamanho do pedaço */
  const animar = (el: HTMLElement | null, r: Ret | null, volta = false) => {
    if (!el || !r || menosMovimento() || typeof el.animate !== "function") return;
    const c = el.getBoundingClientRect();
    if (!c.width || !c.height) return;
    const k = escalaDe(el);   // tela enorme: a sala está ampliada e a distância medida vem em px da tela
    const longe = { transform: `translate(${naSala(r.left + r.width / 2 - c.left - c.width / 2, k)}px, ${naSala(r.top + r.height / 2 - c.top - c.height / 2, k)}px) scale(${r.width / c.width}, ${r.height / c.height})`, opacity: 0.85 };
    const perto = { transform: "none", opacity: 1 };
    el.animate(volta ? [perto, longe] : [longe, perto], { duration: volta ? TEMPO.volta : TEMPO.card, easing: volta ? "cubic-bezier(.6,0,.4,1)" : "cubic-bezier(.25,.9,.3,1)", fill: volta ? "forwards" : "none" });
  };
  // o card nasce no lugar do pedaço
  const aoNascer = useCallback((el: HTMLDivElement | null) => { card.current = el; if (el && origem.current) { animar(el, origem.current); origem.current = null; } }, []);

  const estudar = async (id: string | null) => {
    if (!id || ocupado.current) return;
    ocupado.current = true;
    const eu = ++vez.current;
    som.comecar();
    pedir3D(arvore.find((m) => m.filhos.some((l) => l.id === id))?.id);
    onLicao(id); setRecado(null); setAcabou(null); setVisual3d(null); setFica(id); setCena("fora");
    await espera(TEMPO.sai);
    if (eu !== vez.current) return;
    origem.current = pedaco(id);
    setAberta(id);
    ocupado.current = false;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (aberta) som.comecar(); }, []);
  const recolher = async (id: string): Promise<boolean> => {
    ocupado.current = true;
    const eu = ++vez.current;
    raiz.current?.querySelector<HTMLElement>("[data-feed]")?.setAttribute("data-saindo", "");
    animar(card.current, pedaco(id), true);
    await espera(TEMPO.volta);
    if (eu !== vez.current) return false;
    setAberta(null); setCena("dentro");
    voltou.current = true;
    ocupado.current = false;
    return true;
  };
  const terminar = async (id: string) => {
    if (ocupado.current) return;
    const faltavam = ordem.filter((l) => !feitas.has(l.no.id) && l.no.id !== id);
    const i = ordem.findIndex((l) => l.no.id === id);
    const proxima = [...ordem.slice(i + 1), ...ordem.slice(0, Math.max(0, i))].find((l) => faltavam.includes(l)) ?? null;
    const gravou = feitas.has(id) ? Promise.resolve(true) : onConcluir(id);
    if (!(await recolher(id))) return;
    const eu = vez.current;
    if (!(await gravou) || eu !== vez.current) return;
    guardarAbertos(estudoId, id, null);
    setAcabou(id);
    const fase = arvore.find((m) => m.filhos.some((l) => l.id === id));
    const fechouFase = !!fase && !faltavam.some((l) => fase.filhos.some((x) => x.id === l.no.id));
    som.efeito(!proxima ? "estudo" : fechouFase ? "fase" : "licao");
    // fim de módulo com visual 3D (o que o gerador escreveu para este módulo; senão, um do acervo): o estudo para e
    // convida a ver tudo junto (a pessoa é quem segue)
    const visual = fechouFase && fase ? gerados.current.do[fase.id] ?? visualDoModulo(titulo, fase) : null;
    if (visual && fase) setVisual3d({ visual, fase: fase.titulo, proxima: proxima?.no.id ?? null });
    if (!proxima) { setRecado("Você terminou todas as lições deste estudo."); return; }
    onLicao(proxima.no.id);
    setRecado(`${fechouFase ? `Fase “${fase.titulo}” completa! ` : "Lição concluída! "}${ordem.length - faltavam.length} de ${ordem.length} feitas · ${faltavam.length === 1 ? "falta" : "faltam"} ${faltavam.length}`);
    if (visual) return;
    await espera(TEMPO.respira);
    if (eu === vez.current) void estudar(proxima.no.id);
  };
  // celular: o ◀ do aparelho (e o gesto de voltar) com a lição aberta volta para o anel, em vez de sair da sala
  const celular = useIsMobile(QUERY_CELULAR);
  useFecharNoVoltar(celular && aberta !== null, () => { if (aberta && !ocupado.current) void recolher(aberta); });
  // com o feed aberto, escolher outra lição na árvore troca o feed
  useEffect(() => { if (aberta && atual && atual !== aberta && !ocupado.current) { setFica(atual); setAberta(atual); } }, [aberta, atual]);

  // a largura de verdade desta vista (a árvore e a Aura mudam ela)
  const [larg, setLarg] = useState(0);
  useEffect(() => {
    const el = raiz.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(() => setLarg(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  // a janela da Aura fica embaixo, à esquerda (pedido do dono, 30/12: à direita ela tampava o visualizador e, com
  // coluna própria, poluía o estudo). O anel chega para a direita; na lição, os cards param antes dela
  const naTela = aura && larg >= LADO_MIN ? aura : undefined;
  const recuo = naTela && larg - naTela.largura >= LUGAR_MIN ? naTela.largura : 0;
  const lado = larg >= LADO_MIN;

  const daLicao = aberta ? ordem.find((l) => l.no.id === aberta) : undefined;
  const modulosDoAnel = arvore.filter((m) => m.tipo === "modulo" && m.filhos.some((l) => l.tipo === "licao"));
  const iFase = modulosDoAnel.findIndex((m) => m.filhos.some((l) => l.id === aberta));
  const cor = corDaFase(Math.max(0, iFase));
  const convite = feitas.size > 0 || parouNoMeio ? "Continuar de onde parou" : "Tudo pronto? Vamos estudar.";
  return (
    <div ref={raiz} className="z-papel relative h-full min-h-0 overflow-hidden" style={{ fontFamily: LETRA, color: C.tinta }} onPointerDown={() => { if (!aberta && !ocupado.current) vez.current++; }}>
      <style dangerouslySetInnerHTML={{ __html: `${CSS_MODO}\n[data-feed][data-saindo] { pointer-events: none; } [data-feed][data-saindo] ol { opacity: 0; transition: opacity .25s; }` }} />
      <div className="z-lugar absolute inset-y-0 right-0 px-1 pb-[104px] pt-10 md:px-6 md:pb-6" style={{ left: recuo }}>
        <AnelEstudo titulo={titulo} arvore={arvore} feitas={feitas} atual={atual} fica={fica} cena={cena} convite={convite} acabou={acabou}
          onPlay={() => void estudar(atual)} onLicao={(id) => void estudar(id)} />
      </div>
      <p role="status" className="pointer-events-none absolute inset-x-4 top-2.5 text-center text-[14px] font-semibold md:inset-x-14 md:text-[15px]" style={{ color: C.tinta }}>{!aberta && recado ? <span className="z-recado inline-block">{recado}</span> : null}</p>
      {!aberta && visual3d && (
        <div className="absolute inset-x-3 bottom-[112px] z-30 flex justify-center md:bottom-6" style={{ left: recuo ? recuo + 12 : undefined }}>
          <ConviteVisual3D visual={visual3d.visual} fase={visual3d.fase} onSeguir={visual3d.proxima ? () => void estudar(visual3d.proxima) : undefined} />
        </div>
      )}
      {/* no celular o anel é pequeno: a frase do Play sai de dentro dele */}
      {!aberta && cena === "dentro" && <p aria-hidden className="pointer-events-none absolute bottom-[62px] left-[164px] right-3 text-[13px] leading-tight md:hidden" style={{ color: C.suave }}>{convite}</p>}
      {daLicao && (
        <div data-feed="" key={daLicao.no.id} className="z-lugar absolute inset-0">
          <FeedDaLicao ref={aoNascer} rodape={naTela?.altura} titulo={daLicao.no.titulo} cor={cor} arquivos={arquivosDa(daLicao.no.id)} feita={feitas.has(daLicao.no.id)}
            inicio={Number(lerAbertos(estudoId)[daLicao.no.id]) || resultados?.[daLicao.no.id]?.vistos || 1}
            onAbertos={(n, total) => { if (!feitas.has(daLicao.no.id)) guardarAbertos(estudoId, daLicao.no.id, n); onAnotar?.(daLicao.no.id, { vistos: n, total }); }}
            segundos={resultados?.[daLicao.no.id]?.seg} onTempo={(seg) => onAnotar?.(daLicao.no.id, { seg })}
            vazio={vazioDa(daLicao.no.id)} conteudoDoArquivo={conteudoDoArquivo} onVideo={som.calar} onResposta={(acertou, seguidos, pergunta) => { som.efeito(acertou ? "acerto" : "erro", seguidos); if (pergunta) onAnotar?.(daLicao.no.id, { resposta: { pergunta, acertou } }); }} onDuvida={onDuvida}
            lado={lado} mapa={(quanto) => <AnelMapa arvore={arvore} feitas={feitas} atual={daLicao.no.id} quanto={quanto} />}
            onVoltar={() => { if (!ocupado.current) void recolher(daLicao.no.id); }} onFim={() => void terminar(daLicao.no.id)} />
        </div>
      )}
      {/* celular, lição aberta: cores e música somem (cobriam o texto) e voltam no anel; o som fica à mão */}
      {!aberta && <div className="absolute bottom-14 left-[60px] z-20 md:hidden"><EscolhaDeSkin className="z-foco grid h-11 w-11 place-items-center rounded-full border" abre="bottom-full left-0 mb-2" /></div>}
      <button type="button" onClick={som.alternar} aria-pressed={som.tocando} aria-label={som.tocando ? "Desligar o som" : "Ligar o som"} title={som.tocando ? "Desligar o som" : "Ligar o som"}
        className="z-foco absolute bottom-14 left-3 z-20 md:bottom-3 grid h-11 w-11 place-items-center rounded-full border md:h-10 md:w-10" style={{ borderColor: C.fio, background: C.folha, color: som.tocando ? C.ambarTexto : C.suave }}>
        {som.tocando ? <Volume2 className="h-4 w-4" aria-hidden /> : <VolumeX className="h-4 w-4" aria-hidden />}
      </button>
      <div className={`absolute bottom-14 left-[108px] z-20 md:bottom-3 md:left-[60px] ${aberta ? "max-md:hidden" : ""}`}>
        <EscolhaDeMusica faixa={som.faixa} tocando={som.comMusica} onEscolher={som.escolher} onSemMusica={som.semMusica} className="z-foco grid h-11 w-11 place-items-center rounded-full border md:h-10 md:w-10" />
      </div>
    </div>
  );
}
