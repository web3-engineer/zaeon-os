"use client";
/**
 * VitrineEstudos — a VITRINE de blueprints em "Estudos" (lib/estudos/vitrine): todo conhecimento pode ser vendido, em
 * frações, em SOL (Solana) — e no cyberespaço os estudos são itens de COLECIONADOR. Cada card é uma CARTA CYBERDECK
 * (components/estudos/CartaVitrine). No hover a carta "liga".
 *
 * Dois caminhos a partir do card:
 *  - DETALHES (clicar na carta ou no botão): a vitrine desfoca, a carta sobe e fica atrás, e a tela de sumário sobe com
 *    a borda em circuito — quem publicou, nicho, validadores e a descrição completa (components/estudos/DetalhesBuild).
 *    Não é compra.
 *  - ⌁ PLUG: o RITUAL DE CONEXÃO. A carta gira devagar em 3D com os dados numa barra discreta e só o CONECTAR em
 *    evidência; ao conectar, ela para RETA, as prensas finas entram, a energia flui estilo TRON, o plug acontece, a carta
 *    DESINTEGRA e vem a escolha: voltar à vitrine ou abrir a build onde ela ficou (chat / Sala de Estudos / Escritório).
 * Em "Já conectados", a ação do card vira DESCONECTAR.
 *
 * PESQUISAS (lib/estudos/pesquisas) reagem diferente: a carta é uma PASTA. Não tem plug nem compra — clicar abre a
 * pasta e os papéis (as partes da pesquisa) saem em leque pra ler ou baixar (components/estudos/PastaPesquisa).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { NOME_TIPO, filtrarVitrine, filtrosVisiveis, mesclarCatalogo, precoTexto, type FiltroVitrine, type ItemVitrine } from "@/lib/estudos/vitrine";
import { COR_RARIDADE, NOME_RARIDADE } from "@/lib/estudos/blueprint";
import { plugar, desplugar, usePluginsChat } from "@/lib/plugins/chatPlugins";
import { ehAgenteOrquestra } from "@/lib/orquestra/catalogo";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import SolanaMark from "@/components/solana/SolanaMark";
import CartaVitrine, { GLYPH, ImagemCarta, segmentos } from "./CartaVitrine";
import DetalhesBuild from "./DetalhesBuild";
import { aplicarAjustes, type Ajuste } from "@/lib/estudos/curadoria";
import PastaPesquisa from "./PastaPesquisa";
import PesquisaAberta from "./PesquisaAberta";
import { pctApoio, solFmt } from "@/lib/estudos/pesquisas";
import { destinoDe, type Destino } from "@/lib/estudos/detalhes";
import { cadernoDoItem, marcarCadernoPendente } from "@/lib/jornadas/desbloqueio";
import { forjaDoItem, marcarForjaPendente } from "@/lib/forja/desbloqueioForja";
import { estudoDoItem, marcarEstudoPendente } from "@/lib/estudos/desbloqueioEstudo";
import { abrirCurso, cursoIdDoItem } from "@/lib/forja/abrirCurso";
import { EVT_ESTUDOS_CHAT } from "@/lib/chat/conversasNav";
import PedidosVitrine, { usePedidosVitrine } from "@/components/pedidos/PedidosVitrine";
import Checkout from "@/components/mercado/Checkout";
import CursoComprado from "@/components/mercado/CursoComprado";
import CursoDoEstudo from "@/components/mercado/CursoDoEstudo";
import { compraDoItem } from "@/lib/mercado/vitrinePaga";
import "./vitrine-card.css";
import "./vitrine-claim.css";
import "./vitrine-detalhes.css";

/** "abrir": leva pra aba onde a build ficou depois de conectar */
function abrirDestino(d: Destino) {
    try {
        if (d.aba === "chat") window.dispatchEvent(new CustomEvent(EVT_ESTUDOS_CHAT));
        else window.dispatchEvent(new CustomEvent("zaeon:set-tab", { detail: d.aba === "escritorio" ? "escritorio" : "meus-estudos" }));
    } catch { /* evento é atalho; a vitrine segue */ }
}

// ── os itens JÁ CONECTADOS (plugáveis e comprados), por pessoa, no navegador ──
const CHAVE_CONECTADOS = "zaeon.vitrine.conectados";
const EVT_CONECTADOS = "zaeon:vitrine:conectados";
const conectadosLista = (): string[] => { try { const v = JSON.parse(localStorage.getItem(CHAVE_CONECTADOS) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const conectarItem = (id: string) => {
    const l = conectadosLista();
    if (!l.includes(id)) { const n = [...l, id]; try { localStorage.setItem(CHAVE_CONECTADOS, JSON.stringify(n)); } catch { /* storage bloqueado */ } window.dispatchEvent(new CustomEvent(EVT_CONECTADOS, { detail: n })); }
};
/** DESCONECTAR: tira da lista (e, se for plugin de chat, despluga) — a carta volta a aparecer normalmente na vitrine */
const desconectarItem = (id: string) => {
    const n = conectadosLista().filter((x) => x !== id);
    try { localStorage.setItem(CHAVE_CONECTADOS, JSON.stringify(n)); } catch { /* storage bloqueado */ }
    window.dispatchEvent(new CustomEvent(EVT_CONECTADOS, { detail: n }));
};
function useConectados(): string[] {
    const [lista, setLista] = useState<string[]>([]);
    useEffect(() => {
        setLista(conectadosLista());
        const f = (e: Event) => setLista(((e as CustomEvent).detail as string[]) ?? conectadosLista());
        const s = (e: StorageEvent) => { if (e.key === CHAVE_CONECTADOS) setLista(conectadosLista()); };
        window.addEventListener(EVT_CONECTADOS, f); window.addEventListener("storage", s);
        return () => { window.removeEventListener(EVT_CONECTADOS, f); window.removeEventListener("storage", s); };
    }, []);
    return lista;
}

// estilhaços determinísticos (sem random — evita pulo em re-render) pra desintegração
const SHARDS = Array.from({ length: 18 }, (_, i) => {
    const esq = i % 2 === 0;
    const dx = (esq ? -1 : 1) * (150 + ((i * 37) % 130));
    const dy = (((i * 53) % 200) - 100);
    const rot = (((i * 71) % 220) - 110);
    return { left: 8 + ((i * 29) % 80), top: 8 + ((i * 41) % 80), dx, dy, rot, d: (i % 5) * 40 };
});

export default function VitrineEstudos() {
    const { t } = useTranslation();
    const [filtro, setFiltro] = useState<FiltroVitrine>("todos");
    const [filtrosAbertos, setFiltrosAbertos] = useState(false);
    const [busca, setBusca] = useState("");
    const [verConectados, setVerConectados] = useState(false);
    // P2: a aba Pedidos (só aparece com PEDIDOS_ESTUDO ligada: o GET responde 200). ?pedido=<slug> abre nela.
    const [pedidoNoLink] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("pedido")));
    const pedidos = usePedidosVitrine(pedidoNoLink);
    const [verPedidos, setVerPedidos] = useState(false);
    useEffect(() => { if (pedidos.ligado && pedidoNoLink) setVerPedidos(true); }, [pedidos.ligado, pedidoNoLink]);
    const plugados = usePluginsChat();
    const conectados = useConectados();
    const desconectar = (it: ItemVitrine) => { desconectarItem(it.id); if (it.plugavel) desplugar(it.plugavel); };
    // o ESTADO dos agentes da orquestra pra este aluno (liberado / exige plano / em breve) — lib/orquestra/loja
    const [estadoOrq, setEstadoOrq] = useState<Record<string, { estado: string; aviso: string | null }>>({});
    useEffect(() => {
        let vivo = true;
        fetch("/api/orquestra/agentes", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
            if (!vivo || !Array.isArray(d?.agentes)) return;
            setEstadoOrq(Object.fromEntries(d.agentes.map((a: { id: string; estado: string; aviso: string | null }) => [a.id, { estado: a.estado, aviso: a.aviso }])));
        }).catch(() => undefined);
        return () => { vivo = false; };
    }, []);

    // os cards cadastrados no ADMIN (/api/estudos/vitrine, só ativos) — juntam-se ao catálogo embutido
    const [itensDb, setItensDb] = useState<ItemVitrine[]>([]);
    // a CURADORIA do dono (lib/estudos/curadoria): textos, tags, foto, raridade, ordem e cards escondidos
    const [ajustes, setAjustes] = useState<Ajuste[]>([]);
    // o marketplace na devnet está ligado? (a vitrine diz; desligado, o botão "transformar em curso" nem pergunta)
    const [mercado, setMercado] = useState(false);
    useEffect(() => {
        let vivo = true;
        fetch("/api/estudos/vitrine", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
            if (vivo && Array.isArray(d?.itens)) setItensDb(d.itens as ItemVitrine[]);
            if (vivo && Array.isArray(d?.ajustes)) setAjustes(d.ajustes as Ajuste[]);
            if (vivo) setMercado(d?.mercado === true);
        }).catch(() => undefined);
        return () => { vivo = false; };
    }, []);

    // marketplace na devnet: o que a pessoa COMPROU (confirmado na rede) — um item pago só conecta se for dela
    const [comprados, setComprados] = useState<{ itens: string[]; cursos: string[]; estudos: string[] }>({ itens: [], cursos: [], estudos: [] });
    // os cursos de estudo comprados que saíram da vitrine (retirados / estudo apagado): só quem comprou recebe o card
    const [estudosRetirados, setEstudosRetirados] = useState<ItemVitrine[]>([]);
    useEffect(() => {
        if (!mercado) return;
        let vivo = true;
        fetch("/api/mercado/compras", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
            // `estudos` = os cursos de estudo revisado comprados (só vem com ESTUDO_CURSO)
            if (vivo && d && Array.isArray(d.itens) && Array.isArray(d.cursos)) setComprados({ itens: d.itens, cursos: d.cursos, estudos: Array.isArray(d.estudos) ? d.estudos : [] });
            if (vivo && Array.isArray(d?.estudosRetirados)) setEstudosRetirados((d.estudosRetirados as ItemVitrine[]).filter((it) => it?.cursoEstudo?.retirado === true));
        }).catch(() => undefined);
        return () => { vivo = false; };
    }, [mercado]);
    const cobra = (it: ItemVitrine) => compraDoItem(it, { ligado: mercado, itens: comprados.itens });
    const estaConectado = (it: ItemVitrine) => {
        const c = cobra(it);
        if (c.pago && !c.meu) return false;
        return conectados.includes(it.id) || (!!it.plugavel && plugados.includes(it.plugavel));
    };

    // ── o RITUAL DE CONEXÃO (dois estágios + desintegração) ──
    const [inspecionando, setInspecionando] = useState<ItemVitrine | null>(null);
    const [fases, setFases] = useState<{ open?: boolean; forja?: boolean; clamp?: boolean; impact?: boolean; lit?: boolean; desintegra?: boolean }>({});
    const [depois, setDepois] = useState<ItemVitrine | null>(null);
    const [detalhe, setDetalhe] = useState<{ it: ItemVitrine; origem: DOMRect } | null>(null);
    const abrirDetalhes = (it: ItemVitrine, alvo: HTMLElement) => setDetalhe({ it, origem: alvo.getBoundingClientRect() });
    const [pastaAberta, setPastaAberta] = useState<ItemVitrine | null>(null);
    const [pesquisaAberta, setPesquisaAberta] = useState<ItemVitrine | null>(null);
    // marketplace na devnet: o checkout do curso de autor e o curso comprado
    const [checkout, setCheckout] = useState<ItemVitrine | null>(null);
    const [cursoAberto, setCursoAberto] = useState<string | null>(null);
    // o curso de um ESTUDO revisado (prévia pra quem não comprou, o leitor pra quem comprou) — o slug
    const [cursoEstudoAberto, setCursoEstudoAberto] = useState<string | null>(null);
    const spinRef = useRef<HTMLDivElement>(null);
    const forjandoRef = useRef(false);
    const timersRef = useRef<number[]>([]);
    // a forja DEPOIS DA COMPRA: o recibo (explorer) fica na doca e, no fim, o que abrir (o curso de autor) no lugar do "depois"
    const [recibo, setRecibo] = useState<string | null>(null);
    const posForjaRef = useRef<((it: ItemVitrine) => void) | null>(null);
    const inspecionar = (it: ItemVitrine) => { forjandoRef.current = false; posForjaRef.current = null; setRecibo(null); setFases({}); setInspecionando(it); };
    const fecharInspect = () => { forjandoRef.current = false; timersRef.current.forEach(clearTimeout); timersRef.current = []; setFases({}); setRecibo(null); setInspecionando(null); };
    /** a rede CONFIRMOU o pagamento: só agora a carta gira, é prensada e forjada (e conecta) */
    const forjarAposCompra = (it: ItemVitrine, explorer: string, pos?: (it: ItemVitrine) => void) => {
        timersRef.current.forEach(clearTimeout); timersRef.current = [];
        setCheckout(null);
        if (it.cursoAutor) setComprados((c) => ({ ...c, cursos: [...new Set([...c.cursos, it.cursoAutor!.slug])] }));
        else if (it.cursoEstudo) setComprados((c) => ({ ...c, estudos: [...new Set([...c.estudos, it.cursoEstudo!.slug])] }));
        else setComprados((c) => ({ ...c, itens: [...new Set([...c.itens, it.id])] }));
        posForjaRef.current = pos ?? null;
        forjandoRef.current = true;
        setRecibo(explorer);
        setFases({ forja: true });
        setInspecionando(it);
    };
    const confirmar = () => { forjandoRef.current = true; setFases((f) => ({ ...f, forja: true })); };

    useEffect(() => {
        if (!inspecionando) return;
        const it = inspecionando;
        const rafOpen = requestAnimationFrame(() => setFases((f) => ({ ...f, open: true })));
        let angle = 0, raf = 0, settled = false;
        const loop = () => {
            raf = requestAnimationFrame(loop);
            const card = spinRef.current; if (!card) return;
            if (!forjandoRef.current) {
                angle = (angle + 0.5) % 360;                         // giro de vitrine
                card.style.transform = `rotateY(${angle}deg)`;
            } else if (!settled) {
                const target = Math.ceil((angle + 0.001) / 360) * 360, d = target - angle;   // para na próxima FRENTE (reta)
                angle += Math.max(0.9, d * 0.14);
                if (d <= 1.2) {
                    settled = true; card.style.transform = "rotateY(0deg)";
                    timersRef.current.push(
                        window.setTimeout(() => setFases((f) => ({ ...f, clamp: true })), 70),             // prensas finas deslizam
                        window.setTimeout(() => setFases((f) => ({ ...f, impact: true, lit: true })), 700), // CONTATO: energia Tron + flash + carga
                        window.setTimeout(() => setFases((f) => ({ ...f, impact: false })), 1160),
                        window.setTimeout(() => { conectarItem(it.id); if (it.plugavel) plugar(it.plugavel); marcarCadernoPendente(cadernoDoItem(it)); marcarForjaPendente(forjaDoItem(it)); marcarEstudoPendente(estudoDoItem(it)); }, 1700), // COMPRA/PLUG acontece (+ caderno de jornada, curso de repo, ou o módulo da skill: board/device/agente)
                        window.setTimeout(() => setFases((f) => ({ ...f, desintegra: true })), 1860),        // a carta desintegra e sai de cena
                        window.setTimeout(() => { const pos = posForjaRef.current; posForjaRef.current = null; if (pos) pos(it); else setDepois(it); fecharInspect(); }, 2600),
                    );
                } else {
                    card.style.transform = `rotateY(${angle % 360}deg)`;
                }
            }
        };
        raf = requestAnimationFrame(loop);
        return () => { cancelAnimationFrame(rafOpen); cancelAnimationFrame(raf); timersRef.current.forEach(clearTimeout); timersRef.current = []; };
    }, [inspecionando]);

    // Esc fecha a escolha de depois do plug
    useEffect(() => {
        if (!depois) return;
        const t = (e: KeyboardEvent) => { if (e.key === "Escape") setDepois(null); };
        window.addEventListener("keydown", t);
        return () => window.removeEventListener("keydown", t);
    }, [depois]);

    /** o preço que a carta mostra (SOL, "Grátis" ou "no plano Pro") */
    const precoDe = (it: ItemVitrine) => {
        const orq = it.plugavel ? ehAgenteOrquestra(it.plugavel) : false;
        const planoPro = !!it.plugavel && orq;
        const graa = !planoPro && it.preco <= 0;
        return { orq, graa, node: planoPro ? "no plano Pro" : graa ? "Grátis" : <><SolanaMark size={13} title="SOL" />{it.preco.toLocaleString("pt-BR")}</> };
    };

    // junta os cards do admin (banco) com o catálogo embutido, sem repetir id
    const catalogo = useMemo(() => aplicarAjustes(mesclarCatalogo([...itensDb, ...estudosRetirados]), ajustes), [itensDb, estudosRetirados, ajustes]);
    const itens = useMemo(() => filtrarVitrine(catalogo, filtro, busca), [catalogo, filtro, busca]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const itensConectados = useMemo(() => catalogo.filter(estaConectado), [catalogo, conectados, plugados, comprados, mercado]);
    const mostra = verConectados ? filtrarVitrine(itensConectados, filtro, busca) : itens;
    // as abas que só existem quando o banco tem item (Pesquisas) ficam escondidas até a primeira chegar
    const abas = useMemo(() => filtrosVisiveis(catalogo), [catalogo]);

    return (
        <div className="vt-marketplace relative h-full w-full min-w-0 overflow-hidden" style={{ background: "radial-gradient(ellipse at 50% 0%, #0f3460 0%, #071a33 55%, #030c1a 100%)" }}>
            <div className="absolute inset-0 overflow-y-auto">
                <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-6 md:px-8">
                    <div className="mb-5 flex border-b border-sky-200/15" role="group" aria-label={t("marketplaceLayout.navigation")}>
                        {[false, true].map((conectados) => (
                            <button key={String(conectados)} type="button" aria-pressed={!verPedidos && verConectados === conectados}
                                onClick={() => { setVerPedidos(false); setVerConectados(conectados); }}
                                className={`min-h-11 border-b-2 px-4 py-2 text-sm font-medium ${!verPedidos && verConectados === conectados ? "border-cyan-300 text-white" : "border-transparent text-sky-200/65 hover:text-white"}`}>
                                {t(conectados ? "marketplaceLayout.connected" : "marketplaceLayout.explore")}
                                {conectados && itensConectados.length > 0 && <span className="ml-2 text-xs">{itensConectados.length}</span>}
                            </button>
                        ))}
                        {pedidos.ligado && (
                            <button type="button" aria-pressed={verPedidos} onClick={() => setVerPedidos(true)}
                                className={`min-h-11 border-b-2 px-4 py-2 text-sm font-medium ${verPedidos ? "border-cyan-300 text-white" : "border-transparent text-sky-200/65 hover:text-white"}`}>
                                {t("marketplaceLayout.requests")}
                                {pedidos.pedidos.length > 0 && <span className="ml-2 text-xs">{pedidos.pedidos.length}</span>}
                            </button>
                        )}
                    </div>
                    {verPedidos && <PedidosVitrine estado={pedidos} destaque={pedidoNoLink} />}
                    {!verPedidos && (<>
                    <div className="flex min-w-0 items-center gap-2">
                        <input value={busca} onChange={(e) => setBusca(e.target.value)}
                            aria-label={t("marketplaceLayout.search")} placeholder={t("marketplaceLayout.search")}
                            className="min-h-11 min-w-0 flex-1 rounded-xl border border-sky-300/25 bg-sky-950/40 px-3 py-2 text-base text-sky-50 outline-none focus:border-cyan-300 placeholder:text-sky-200/50" />
                        <button type="button" onClick={() => setFiltrosAbertos((v) => !v)} aria-expanded={filtrosAbertos} aria-controls="marketplace-categories"
                            className={`min-h-11 shrink-0 rounded-xl border px-3 py-2 text-sm ${filtro !== "todos" ? "border-cyan-300 text-white" : "border-sky-300/25 text-sky-100"}`}>
                            {t("marketplaceLayout.categories")} <span aria-hidden="true">{filtrosAbertos ? "▴" : "▾"}</span>
                        </button>
                    </div>
                    {filtrosAbertos && (
                        <div id="marketplace-categories" className="mt-3 flex flex-wrap gap-2 border-b border-sky-200/15 pb-4">
                            {abas.map((f) => (
                                <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => { setFiltro(f.id); }} className={`rounded-full border px-3 py-1.5 font-mono text-[11px] tracking-wide transition ${!verConectados && filtro === f.id ? "border-sky-300 bg-sky-300/15 text-white" : "border-sky-300/25 text-sky-100/70 hover:text-white"}`}>{f.nome}</button>
                            ))}
                        </div>
                    )}

                    <div className="vt-grid vt-market-grid">
                        {mostra.map((it) => {
                            if (it.exemploEstudo && cobra(it).pago && !cobra(it).meu) {
                                // catálogo pago (devnet): o estudo de exemplo também é comprado antes de abrir o caderno
                                return (
                                    <CartaVitrine
                                        key={it.id}
                                        it={it}
                                        className="[&_.vt-spine]:hidden [&_.vt-type]:hidden"
                                        onClick={() => setCheckout(it)}
                                        precoNode={<span><SolanaMark size={12} title="SOL" /> US$ {cobra(it).precoUsd} · devnet</span>}
                                        acaoNode={<button type="button" className="vt-plug" onClick={(e) => { e.stopPropagation(); setCheckout(it); }} aria-label={`comprar ${it.titulo}`}>comprar</button>}
                                    />
                                );
                            }
                            if (it.exemploEstudo) {
                                return (
                                    <CartaVitrine
                                        key={it.id}
                                        it={it}
                                        className="[&_.vt-spine]:hidden [&_.vt-type]:hidden"
                                        // sem rótulo no lugar do preço: o "Estudo de exemplo" saiu de TODOS os cards (pedido do dono, nov/2026)
                                        precoNode={null}
                                        acaoNode={it.cadernoEstudoId && (
                                            <Link className="vt-abrir-pasta" href={`/estudos/caderno/${encodeURIComponent(it.cadernoEstudoId)}`}>
                                                {t("landing.vitrine.abrir_caderno", { defaultValue: "Abrir caderno" })}
                                            </Link>
                                        )}
                                    />
                                );
                            }
                            if (it.cursoEstudo) {
                                // o curso de um estudo revisado pelos agentes: a carta abre a prévia; comprado, o leitor
                                const slugEstudo = it.cursoEstudo.slug;
                                const retirado = it.cursoEstudo.retirado === true; // só chega aqui pra quem comprou
                                return (
                                    <CartaVitrine
                                        key={it.id}
                                        it={it}
                                        onClick={() => setCursoEstudoAberto(slugEstudo)}
                                        precoNode={retirado ? <span>retirado da vitrine</span> : <span><SolanaMark size={12} title="SOL" /> US$ {it.precoUsd ?? "—"} · devnet</span>}
                                        acaoNode={retirado || comprados.estudos.includes(slugEstudo)
                                            ? <button type="button" className="vt-abrir-pasta" onClick={(e) => { e.stopPropagation(); setCursoEstudoAberto(slugEstudo); }}>▶ abrir curso</button>
                                            : <button type="button" className="vt-plug" onClick={(e) => { e.stopPropagation(); setCheckout(it); }} aria-label={`comprar ${it.titulo}`}>comprar</button>}
                                    />
                                );
                            }
                            if (it.cursoAutor) {
                                return (
                                    <CartaVitrine
                                        key={it.id}
                                        it={it}
                                        onClick={() => setCheckout(it)}
                                        precoNode={<span><SolanaMark size={12} title="SOL" /> US$ {it.precoUsd ?? "—"} · devnet</span>}
                                        acaoNode={comprados.cursos.includes(it.cursoAutor.slug)
                                            ? <button type="button" className="vt-abrir-pasta" onClick={(e) => { e.stopPropagation(); setCursoAberto(it.cursoAutor!.slug); }}>▶ abrir curso</button>
                                            : <button type="button" className="vt-plug" onClick={(e) => { e.stopPropagation(); setCheckout(it); }} aria-label={`comprar ${it.titulo}`}>comprar</button>}
                                    />
                                );
                            }
                            if (it.pasta) {
                                // PESQUISA aberta a APOIO: abre o painel formal (tela cheia) com o botão de apoiar.
                                if (it.apoio?.ativo) {
                                    const pct = Math.round(pctApoio(it.apoio) * 100);
                                    return (
                                        <CartaVitrine
                                            key={it.id}
                                            it={it}
                                            onClick={() => setPesquisaAberta(it)}
                                            precoFree
                                            precoNode={<span title={`${solFmt(it.apoio.arrecadadoSol)} de ${solFmt(it.apoio.metaSol)}`}><SolanaMark size={12} title="SOL" /> {pct}% · apoio</span>}
                                            acaoNode={<button type="button" className="vt-abrir-pasta" onClick={(e) => { e.stopPropagation(); setPesquisaAberta(it); }}>◎ apoiar</button>}
                                        />
                                    );
                                }
                                // a PASTA de pesquisa comum: sem plug nem compra — abrir mostra os papéis
                                return (
                                    <CartaVitrine
                                        key={it.id}
                                        it={it}
                                        onClick={() => setPastaAberta(it)}
                                        badgeGratis
                                        precoFree
                                        precoNode="Aberta"
                                        acaoNode={<button type="button" className="vt-abrir-pasta" onClick={(e) => { e.stopPropagation(); setPastaAberta(it); }}>▤ abrir pasta</button>}
                                    />
                                );
                            }
                            const p = precoDe(it);
                            const conectado = estaConectado(it);
                            const c = cobra(it);
                            const acao = verConectados
                                ? <button type="button" className="vt-desplug" onClick={(e) => { e.stopPropagation(); desconectar(it); }}>⊘ desconectar</button>
                                : conectado
                                    ? <span className="vt-conectado">✓ conectado</span>
                                    : c.pago && !c.meu
                                        // catálogo pago (devnet): primeiro o pagamento; a forja vem DEPOIS da confirmação na rede
                                        ? <button type="button" className="vt-plug" onClick={(e) => { e.stopPropagation(); setCheckout(it); }} aria-label={`comprar ${it.titulo}`}>comprar</button>
                                        : <button type="button" className="vt-plug" onClick={(e) => { e.stopPropagation(); inspecionar(it); }}>{c.meu ? "⌁ conectar" : it.plugavel ? "⌁ plug" : "comprar"}</button>;
                            return (
                                <CartaVitrine
                                    key={it.id}
                                    it={it}
                                    onClick={(alvo) => abrirDetalhes(it, alvo)}
                                    badgeGratis={it.preco === 0 && !p.orq && !c.pago}
                                    precoFree={p.graa && !c.pago}
                                    precoNode={c.pago ? (c.meu ? <span>✓ comprado · devnet</span> : <span><SolanaMark size={12} title="SOL" /> US$ {c.precoUsd} · devnet</span>) : p.node}
                                    acaoNode={
                                        <span className="vt-btns">
                                            <button type="button" className="vt-det" title="Ver detalhes" onClick={(e) => { e.stopPropagation(); abrirDetalhes(it, (e.currentTarget.closest(".vt-card") as HTMLElement) ?? e.currentTarget); }}>detalhes</button>
                                            {acao}
                                        </span>
                                    }
                                />
                            );
                        })}
                    </div>
                    {!mostra.length && <p className="mt-10 text-center font-mono text-[12px] text-sky-200/60">{verConectados ? t("marketplaceLayout.emptyConnected") : t("marketplaceLayout.empty")}</p>}
                    </>)}
                </div>
            </div>

            {/* ── O RITUAL DE CONEXÃO: inspecionar (carta girando + barra discreta) → conectar (prensas finas + Tron) → desintegra ── */}
            {inspecionando && (() => {
                const it = inspecionando;
                const cor = COR_RARIDADE[it.raridade];
                const orq = it.plugavel ? ehAgenteOrquestra(it.plugavel) : false;
                const conectado = estaConectado(it);
                const travado = !!it.plugavel && orq && estadoOrq[it.plugavel]?.estado !== "liberado" && !conectado;
                const planoPro = !!it.plugavel && orq;
                const cIt = cobra(it);
                const glow = it.raridade === "lendaria" ? 44 : it.raridade === "epica" ? 32 : it.raridade === "rara" ? 22 : 16;
                return (
                    <div className={`vt-claim${fases.open ? " open" : ""}${fases.forja ? " forja" : ""}${fases.clamp ? " clamp" : ""}${fases.impact ? " impact" : ""}${fases.lit ? " lit" : ""}${fases.desintegra ? " desintegra" : ""}`} style={{ "--cor": cor, "--glow": `${glow}px` } as CSSProperties} role="dialog" aria-modal="true" aria-label={it.titulo} onClick={recibo ? undefined : fecharInspect}>
                        <div className="vt-claim-bk" />
                        <div className="vt-stage">
                            <div className="vt-cradle" />
                            <div className="vt-press left"><div className="vt-piston p1" /><div className="vt-piston p2" /><div className="vt-piston p3" /><div className="vt-jaw" /><div className="vt-flow" /></div>
                            <div className="vt-press right"><div className="vt-piston p1" /><div className="vt-piston p2" /><div className="vt-piston p3" /><div className="vt-jaw" /><div className="vt-flow" /></div>
                            <div className="vt-spin-wrap" onClick={(e) => e.stopPropagation()}>
                                <div ref={spinRef} className="vt-spin-card">
                                    <div className="vt-face vt-face-front">
                                        <div className="vt-frame"><div className="vt-panel">
                                            <div className="vt-spine">{NOME_RARIDADE[it.raridade].toUpperCase()}</div>
                                            <div className="vt-art"><span className="vt-br tl" /><span className="vt-br tr" /><span className="vt-br bl" /><span className="vt-br brr" />{it.imagem ? <ImagemCarta src={it.imagem} /> : <div className="vt-glyph"><b>{GLYPH[it.modelo] ?? "✦"}</b></div>}<div className="vt-tron" /></div>
                                            <div className="vt-plate"><div className="vt-type">{NOME_TIPO[it.tipo].toUpperCase()}</div><h3 className="vt-title">{it.titulo}</h3><div className="vt-meter"><span className="vt-segs">{segmentos(it.profundidade).map((on, i) => <i key={i} className={on ? "on" : ""} />)}</span></div></div>
                                        </div></div>
                                    </div>
                                    <div className="vt-face vt-face-back"><div className="vt-back"><SolanaMark size={40} title="Solana" /><div className="vt-back-rar">{NOME_RARIDADE[it.raridade].toUpperCase()}</div></div></div>
                                    <div className="vt-shards">{SHARDS.map((s, i) => <span key={i} className="vt-shard" style={{ left: `${s.left}%`, top: `${s.top}%`, animationDelay: `${s.d}ms`, "--dx": `${s.dx}px`, "--dy": `${s.dy}px`, "--rot": `${s.rot}deg` } as CSSProperties} />)}</div>
                                </div>
                                <div className="vt-claim-charge"><i /></div>
                            </div>
                        </div>

                        {/* dados DISCRETOS embaixo; só CONECTAR em destaque */}
                        <div className="vt-dock" onClick={(e) => e.stopPropagation()}>
                            <div className="vt-dock-info">
                                <div className="vt-dock-title">{it.titulo}</div>
                                <div className="vt-dock-sub">{it.subtitulo}</div>
                            </div>
                            <div className="vt-dock-price">{it.cursoAutor || it.cursoEstudo ? <><SolanaMark size={15} title="SOL" />US$ {it.precoUsd} · devnet</> : cIt.pago ? <><SolanaMark size={15} title="SOL" />US$ {cIt.precoUsd} · devnet</> : planoPro ? "no plano Pro" : it.preco > 0 ? <><SolanaMark size={15} title="SOL" />{precoTexto(it.preco)}</> : "Grátis"}</div>
                            <div className="vt-dock-act">
                                {recibo ? (
                                    <div className="vt-dock-done">✓ pago na devnet · <a href={recibo} target="_blank" rel="noreferrer">ver no explorer</a> · forjando…</div>
                                ) : cIt.pago && !cIt.meu ? (
                                    <button type="button" className="vt-dock-btn" onClick={() => { fecharInspect(); setCheckout(it); }}>comprar · devnet</button>
                                ) : conectado ? (
                                    <div className="vt-dock-done">✓ conectado · disponível {destinoDe(it).texto}</div>
                                ) : travado ? (
                                    <div className="vt-dock-lock">{estadoOrq[it.plugavel!]?.estado === "exige_plano" ? "🔒 " : "⏳ "}{estadoOrq[it.plugavel!]?.aviso ?? "verificando…"}</div>
                                ) : (
                                    <button type="button" className="vt-dock-btn" onClick={confirmar}>⌁ conectar</button>
                                )}
                            </div>
                        </div>

                        <div className="vt-flash" />
                    </div>
                );
            })()}

            {/* ── DETALHES: a carta sobe e fica atrás; a tela de sumário sobe com a borda em circuito ── */}
            {detalhe && (() => {
                const p = precoDe(detalhe.it);
                return (
                    <DetalhesBuild
                        key={detalhe.it.id}
                        item={detalhe.it}
                        cor={COR_RARIDADE[detalhe.it.raridade]}
                        origem={detalhe.origem}
                        carta={(() => {
                            const c = cobra(detalhe.it);
                            return <CartaVitrine it={detalhe.it} badgeGratis={detalhe.it.preco === 0 && !p.orq && !c.pago} precoFree={p.graa && !c.pago} precoNode={c.pago ? <span><SolanaMark size={12} title="SOL" /> US$ {c.precoUsd} · devnet</span> : p.node} />;
                        })()}
                        onFechar={() => setDetalhe(null)}
                    />
                );
            })()}

            {/* ── PASTA DE PESQUISA: a capa tomba e os papéis saem em leque ── */}
            {pesquisaAberta && (
                <PesquisaAberta key={pesquisaAberta.id} item={pesquisaAberta} cor={COR_RARIDADE[pesquisaAberta.raridade]} onFechar={() => setPesquisaAberta(null)} />
            )}
            {checkout?.cursoAutor && (
                <Checkout
                    key={checkout.id}
                    slug={checkout.cursoAutor.slug}
                    titulo={checkout.titulo}
                    precoUsd={checkout.precoUsd ?? 0}
                    onComprado={() => { setCursoAberto(checkout.cursoAutor!.slug); setCheckout(null); }}
                    onPago={({ explorer }) => { const slug = checkout.cursoAutor!.slug; forjarAposCompra(checkout, explorer, () => setCursoAberto(slug)); }}
                    onFechar={() => setCheckout(null)}
                />
            )}
            {checkout?.cursoEstudo && (
                <Checkout
                    key={checkout.id}
                    estudo={checkout.cursoEstudo.slug}
                    titulo={checkout.titulo}
                    precoUsd={checkout.precoUsd ?? 0}
                    onComprado={() => { setCursoEstudoAberto(checkout.cursoEstudo!.slug); setCheckout(null); }}
                    onPago={({ explorer }) => { const slug = checkout.cursoEstudo!.slug; forjarAposCompra(checkout, explorer, () => setCursoEstudoAberto(slug)); }}
                    onFechar={() => setCheckout(null)}
                />
            )}
            {checkout && !checkout.cursoAutor && !checkout.cursoEstudo && (
                <Checkout
                    key={checkout.id}
                    item={checkout.id}
                    titulo={checkout.titulo}
                    precoUsd={cobra(checkout).precoUsd}
                    onComprado={() => { const it = checkout; setCheckout(null); setComprados((c) => ({ ...c, itens: [...new Set([...c.itens, it.id])] })); inspecionar(it); }}
                    onPago={({ explorer }) => forjarAposCompra(checkout, explorer)}
                    onFechar={() => setCheckout(null)}
                />
            )}
            {cursoAberto && <CursoComprado key={cursoAberto} slug={cursoAberto} onFechar={() => setCursoAberto(null)} />}
            {cursoEstudoAberto && (
                <CursoDoEstudo
                    key={cursoEstudoAberto}
                    slug={cursoEstudoAberto}
                    onFechar={() => setCursoEstudoAberto(null)}
                    onComprar={() => {
                        const it = catalogo.find((i) => i.cursoEstudo?.slug === cursoEstudoAberto);
                        setCursoEstudoAberto(null);
                        if (it) setCheckout(it);
                    }}
                />
            )}
            {pastaAberta && (
                <PastaPesquisa key={pastaAberta.id} item={pastaAberta} cor={COR_RARIDADE[pastaAberta.raridade]} mercado={mercado} onFechar={() => setPastaAberta(null)} />
            )}

            {/* ── DEPOIS DO PLUG: voltar à vitrine ou abrir onde a build ficou ── */}
            {depois && (
                <div className="vd-pos" role="dialog" aria-modal="true" aria-label={`${depois.titulo} conectado`} onClick={() => setDepois(null)}>
                    <div className="vd-pos-caixa" onClick={(e) => e.stopPropagation()}>
                        <div className="vd-ok">✓</div>
                        <h3>{depois.titulo} conectado</h3>
                        <p>Já está na sua conta, disponível {destinoDe(depois).texto}. Quer abrir agora ou continuar explorando?</p>
                        <div className="vd-dois">
                            <button type="button" className="vd-bt voltar" onClick={() => setDepois(null)}>← voltar à vitrine</button>
                            {depois.cadernoEstudoId
                                ? <Link className="vd-bt abrir" href={`/estudos/caderno/${encodeURIComponent(depois.cadernoEstudoId)}`} onClick={() => setDepois(null)}>abrir o caderno ↗</Link>
                                : <button type="button" className="vd-bt abrir" onClick={() => { const cid = cursoIdDoItem(depois); setDepois(null); if (cid) abrirCurso({ cursoId: cid, titulo: depois.titulo }); else abrirDestino(destinoDe(depois)); }}>abrir {destinoDe(depois).texto} ↗</button>}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
