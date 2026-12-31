"use client";
/**
 * SalaEstudos — a "Sala de Estudos" do laboratório com o ESTUDO como artefato (flag ESTUDO_ARTEFATO; quem decide é
 * app/workstation/student/StudyRoomContent pela useEstudoFlag). Sem estudo aberto: a LISTA (os convites pendentes no
 * topo, "Novo estudo", os estudos e "Em grupo"). Com um estudo: a SalaEstudo dele; em cima, as vistas "Arquivos" |
 * "Blueprint" (a prancha do blueprint da conversa aberta na sala) e o documento que o "Abrir" da sala pediu (diagrama,
 * aula…), no centro da sala.
 * #934: a lista da SIDEBAR principal é a `EstudosNaSidebar` (abaixo), que carrega sozinha — aparece de qualquer tela,
 * como as conversas. "Estudos antigos" saiu (pedido do Martinez): o board e o fórum abrem por "Em grupo" (EmGrupo).
 *
 * O cartão "Abrir o estudo" do chat chega por EVT_ABRIR_ESTUDO_ARTEFATO, ou pelo pedido guardado em
 * lib/chat/conversasNav (a sala só monta quando a aba abre — o evento sai antes).
 * O "Abrir" de documento (EVT_ABRIR_DOC) só é atendido quando vem DESTA sala (origem "sala-estudo": o Visor marca, e
 * o clique dentro da sala marca o resto, como os cartões da conversa da lição). O chat de sempre fica montado escondido
 * e ignora essa origem (lib/chat/documentos).
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowLeft, ClipboardList, GraduationCap, Map as IconeMapa, Network, Plus, Users, X, LibraryBig } from "lucide-react";
import DocumentoArtefato from "@/components/studio/DocumentoArtefato";
import PranchaBlueprint from "@/components/blueprint/PranchaBlueprint";
import type { BlueprintCliente } from "@/components/blueprint/useBlueprint";
import { abrirEstudo, consumirEstudoPedido, EVT_ABRIR_ESTUDO_ARTEFATO } from "@/lib/chat/conversasNav";
import { daSalaDoEstudo, EVT_ABRIR_DOC, marcarCliqueNaSalaEstudo, ROTULO_DOC, type DocArtefato } from "@/lib/chat/documentos";
import { agruparPorDia } from "@/lib/chat/threads";
import { tempoRelativo } from "@/lib/canal/sino";
import { pedirTexto } from "@/lib/ui/avisos";
import SalaEstudo, { type VistaLado } from "./SalaEstudo";
import { MapaDoEstudoAberto } from "./mapa/MapaDoEstudo";
import { PainelGrupoAberto } from "./grupo/PainelGrupo";
import { GalhoConselhoAberto, PainelConselhoAberto } from "./conselho/PainelConselho";
import AvisoDeGeracao from "./AvisoDeGeracao";
import CartaoMissao from "./CartaoMissao";
import { useEstudoGeradorFlag } from "./useEstudoFlag";
import { ListaEmGrupo, useLinhasEmGrupo } from "./EmGrupo";
import { C, CSS, LETRA, MONO, tom } from "./estilo";
import BotaoNovoEstudo from "./BotaoNovoEstudo";
import DiarioGeral from "./DiarioGeral";
import { escolherComecar, escolherContinuar, linhaDoPasso, rotuloProgresso, type ResumoProgresso } from "@/lib/estudo/progressoAluno";

type ResumoCliente = { id: string; titulo: string; ownerId: string; donoNome?: string; papel: string; updatedAt: string;
  /** a pasta do estudo: quem estuda junto (sem contar você), quantos são ao todo e os módulos */
  autores?: string[]; pessoas?: number; modulos?: string[];
  /** #926: o MEU progresso neste estudo (lições feitas de quantas) */
  progresso?: ResumoProgresso };
/** `em`: quando chegou (a hora do reenvio, se houve) — #917 */
type Convite = { id: string; estudoId: string; papel: string; titulo: string; deNome: string; em?: string | null };

/** #917: os mesmos nomes do Perfil e do pop-up ("como leitor / como editor"), não "(só leitura)" */
export const papelDoConvite = (papel: string): string => (papel === "editor" ? "como editor" : "como leitor");
type Aberto = { tipo: "estudo"; id: string } | null;
type Vista = "estudar" | "arquivos" | "blueprint" | "doc" | "mapa-vivo" | "grupo" | "conselho";

const JSON_H = { "Content-Type": "application/json" };
export const VAZIO = 'Nenhum estudo ainda. Peça no chat: "cria um estudo de …"';
// #936: em português, como o botão ("Ver mapa")
const SEM_BLUEPRINT = "Nada desenhado ainda. Peça um mapa à Aura e ele aparece aqui.";

async function lerJson<T>(url: string): Promise<T | null> {
  const r = await fetch(url, { cache: "no-store" }).catch(() => null);
  return r?.ok ? ((await r.json().catch(() => null)) as T | null) : null;
}

/** a lista e os convites (a Sala e a sidebar leem igual). `estudos: null` = não veio */
async function lerLista(): Promise<{ estudos: ResumoCliente[] | null; convites: Convite[] }> {
  const [l, c] = await Promise.all([
    lerJson<{ estudos?: ResumoCliente[] }>("/api/estudo"),
    lerJson<{ convites?: Convite[] }>("/api/estudo/convites"),
  ]);
  return { estudos: Array.isArray(l?.estudos) ? l!.estudos : null, convites: Array.isArray(c?.convites) ? c!.convites : [] };
}

/** "Novo estudo": pede o nome e cria. O id, `null` se a pessoa desistiu, ou `false` se não deu */
async function criarEstudo(): Promise<string | null | false> {
  const titulo = await pedirTexto({ titulo: "Nome do estudo", dica: "Ex.: Anatomia do crânio", botao: "Criar" });
  if (!titulo) return null;
  const r = await fetch("/api/estudo", { method: "POST", headers: JSON_H, body: JSON.stringify({ titulo }) }).catch(() => null);
  const d = r?.ok ? await r.json().catch(() => null) : null;
  return typeof d?.id === "string" ? d.id : false;
}

/**
 * `?estudo=<id>` no endereço (quem entrou por um link de convite, /chamada): abre esse estudo e tira o parâmetro, para um
 * F5 ou um "voltar" não reabrir sozinho. Quem não é do estudo vê o aviso de sempre da sala.
 */
function estudoDoEndereco(): string | null {
  try {
    const u = new URL(window.location.href), id = u.searchParams.get("estudo");
    if (!id) return null;
    u.searchParams.delete("estudo");
    window.history.replaceState(window.history.state, "", `${u.pathname}${u.search}${u.hash}`);
    return /^[a-f0-9]{24}$/i.test(id) ? id : null;
  } catch { return null; }
}

/** aceitar ou recusar um convite; true = deu certo */
async function responderConvite(c: Convite, aceitar: boolean): Promise<boolean> {
  const r = await fetch(`/api/estudo/convites/${encodeURIComponent(c.id)}`, { method: "POST", headers: JSON_H, body: JSON.stringify({ aceitar }) }).catch(() => null);
  return !!r?.ok;
}

/** #934: a Sala avisa qual estudo está aberto (a sidebar marca ele em âmbar) */
export const EVT_ESTUDO_ABERTO = "zaeon:estudo-artefato:aberto";
let estudoAbertoAgora: string | null = null;
function anunciarEstudoAberto(id: string | null): void {
  estudoAbertoAgora = id;
  window.dispatchEvent(new CustomEvent(EVT_ESTUDO_ABERTO, { detail: { id } }));
}

export default function SalaEstudos() {
  const [estudos, setEstudos] = useState<ResumoCliente[] | null>(null);
  const [erroLista, setErroLista] = useState(false);
  const [convites, setConvites] = useState<Convite[]>([]);
  const [aberto, setAberto] = useState<Aberto>(null);
  const [vista, setVista] = useState<Vista>("estudar");
  const [doc, setDoc] = useState<DocArtefato | null>(null);
  const [conversa, setConversa] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // #930: voltando de um estudo, a lista espera os números novos antes de mostrar o progresso (sem piscar o velho)
  const [atualizando, setAtualizando] = useState(false);

  const carregar = useCallback(async () => {
    setErroLista(false);
    const l = await lerLista();
    if (l.estudos) setEstudos(l.estudos); else setErroLista(true);
    setConvites(l.convites);
    setAtualizando(false);
  }, []);

  // dez/2026: todo estudo abre em "Estudar" (o anel com o Play); o do grupo abria no "Mapa vivo", que segue nos ícones
  // fatia 3: o estudo do grupo também tem a vista "Grupo" (o placar e as tarefas do projeto)
  // guardado pelo id: reabrir o MESMO estudo (o card "Abrir o estudo") não some com o botão Grupo — o SalaDados não
  // remonta e não avisa de novo que o estudo é do grupo
  const [grupoDe, setGrupoDe] = useState<string | null>(null);
  const [conselhoDe, setConselhoDe] = useState<string | null>(null);
  const marcarGrupo = useCallback((id: string) => setGrupoDe(id), []);

  const abrir = useCallback((id: string) => {
    setAberto({ tipo: "estudo", id });
    setVista("estudar"); setDoc(null); setConversa(null); setAviso(null);
  }, []);

  // #934: a sidebar marca o estudo aberto (e desmarca quando a Sala sai da tela)
  const abertoId = aberto?.id ?? null;
  useEffect(() => { anunciarEstudoAberto(abertoId); }, [abertoId]);
  useEffect(() => () => anunciarEstudoAberto(null), []);

  // ao montar: a lista e, se o cartão do chat pediu um estudo antes da aba abrir, ele
  useEffect(() => {
    void carregar();
    const pedido = consumirEstudoPedido() ?? estudoDoEndereco();
    if (pedido) abrir(pedido);
  }, [carregar, abrir]);

  // o cartão "Abrir o estudo" com a sala já na tela
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<{ estudoId?: string }>).detail?.estudoId;
      consumirEstudoPedido();
      if (typeof id !== "string" || !id) return;
      abrir(id);
      void carregar();   // um estudo recém-criado pelo chat ainda não está na lista
    };
    window.addEventListener(EVT_ABRIR_ESTUDO_ARTEFATO, on);
    return () => window.removeEventListener(EVT_ABRIR_ESTUDO_ARTEFATO, on);
  }, [abrir, carregar]);

  // o "Abrir" de um documento DENTRO da sala (Visor, cartões da conversa): o documento vai pro centro dela
  const abertoRef = useRef<Aberto>(null);
  abertoRef.current = aberto;
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<DocArtefato>).detail;
      if (!daSalaDoEstudo(d) || abertoRef.current?.tipo !== "estudo" || !d || d.sala !== "estudos" || !d.artifactId) return;
      setDoc(d);
      setVista("doc");
    };
    window.addEventListener(EVT_ABRIR_DOC, on);
    return () => window.removeEventListener(EVT_ABRIR_DOC, on);
  }, []);
  const marcarClique = () => marcarCliqueNaSalaEstudo();

  // fatia 2: com o gerador ligado, "Novo estudo" abre o Cartão de missão (o grupo digita o tema e a IA traça o estudo)
  const gerador = useEstudoGeradorFlag();
  const [cartao, setCartao] = useState(false);
  const novoEstudo = async () => {
    if (ocupado) return;
    if (gerador) { setAviso(null); setCartao(true); return; }
    setOcupado(true); setAviso(null);
    const id = await criarEstudo();
    setOcupado(false);
    if (id === null) return;
    if (id === false) { setAviso("Não consegui criar o estudo agora. Tente de novo."); return; }
    abrir(id);
    void carregar();
  };

  const responder = async (c: Convite, aceitar: boolean) => {
    setAviso(null);
    if (!(await responderConvite(c, aceitar))) { setAviso("Não consegui responder o convite agora. Tente de novo."); return; }
    setConvites((cs) => cs.filter((x) => x.id !== c.id));
    if (aceitar) { abrir(c.estudoId); void carregar(); }
  };

  const voltar = () => { setAtualizando(true); setAberto(null); setDoc(null); setVista("estudar"); void carregar(); };

  if (!aberto) {
    return (
      <div className="z-rolagem z-tema h-full overflow-y-auto" style={{ background: C.fundo, color: C.tinta, fontFamily: LETRA }}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        {/* #947 PR 2: no celular deitado (~390 px de altura) o título e as margens encolhem para as abas e um estudo caberem sem rolar */}
        <div className="mx-auto max-w-[680px] px-5 py-8 [@media(max-height:500px)_and_(pointer:coarse)]:py-3">
          <h1 className="mb-5 text-[22px] font-semibold tracking-[-0.01em] [@media(max-height:500px)_and_(pointer:coarse)]:mb-2 [@media(max-height:500px)_and_(pointer:coarse)]:text-[17px]">Estudos</h1>
          <ListaEstudos
            naSidebar={false} estudos={estudos} erro={erroLista} convites={convites} abertoId={null}
            ocupado={ocupado} aviso={aviso} atualizando={atualizando}
            onAbrir={abrir} onNovo={() => void novoEstudo()}
            onResponder={(c, a) => void responder(c, a)} onRecarregar={() => void carregar()}
          />
        </div>
        {cartao && <CartaoMissao onFechar={() => { setCartao(false); void carregar(); }} onCriado={(id) => { setCartao(false); abrir(id); void carregar(); }} />}
        {!cartao && <AvisoDeGeracao onVer={() => setCartao(true)} onAbrir={(id) => { abrir(id); void carregar(); }} aoCriar={() => void carregar()} />}
      </div>
    );
  }

  // #930: o "← Estudos", o "Ver mapa" e o documento aberto moram no cabeçalho da sala (um cabeçalho só, numa linha)
  // #936: no celular só a seta (como o "←" do board): assim "Lições", o menu e "Mapa" cabem na 1ª linha e o cabeçalho fica em 2
  const voltarBotao = (
    <button type="button" onClick={voltar} aria-label="Voltar aos estudos" className="z-foco z-alvo flex shrink-0 items-center gap-1 rounded-[3px] px-1.5 py-1 text-[13px]" style={{ color: C.suave, fontFamily: LETRA }}>
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> <span className="hidden sm:inline">Estudos</span>
    </button>
  );
  const mapa = vista === "blueprint";
  const vistas = (
    <span className="flex min-w-0 items-center gap-1" style={{ fontFamily: LETRA }}>
      {doc && (
        <span className="hidden min-w-0 items-center sm:flex">
          <button type="button" aria-pressed={vista === "doc"} onClick={() => setVista("doc")} className="z-foco max-w-[220px] truncate rounded-[3px] px-2 py-1 text-[13px]" style={{ color: vista === "doc" ? C.ambarTexto : C.suave }}>
            {`${ROTULO_DOC[doc.studioKind]?.nome ?? "Documento"}: ${doc.titulo}`}
          </button>
          <button type="button" aria-label="Fechar o documento" onClick={() => { setDoc(null); setVista("arquivos"); }} className="z-foco rounded-[3px] p-1" style={{ color: C.apagado }}>
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      )}
    </span>
  );
  // dez/2026 (pedido do Martinez): os jeitos de ver o estudo saíram do cabeçalho e moram no topo do lado esquerdo, só
  // o ícone (o nome vai na dica). Clicar na vista ativa volta aos arquivos. O Conselho fica no FIM da árvore.
  const trocar = (v: Vista) => setVista((atual) => (atual === v && v !== "arquivos" && v !== "estudar" ? "arquivos" : v));
  const vistasLado: VistaLado[] = [
    { id: "estudar", rotulo: "Estudar", Icone: GraduationCap, ativa: vista === "estudar", onClick: () => trocar("estudar") },
    { id: "arquivos", rotulo: "Resumo", Icone: ClipboardList, ativa: vista === "arquivos", onClick: () => trocar("arquivos") },
    // o MAPA VIVO do estudo (2026-12-09): o estudo inteiro desenhado no estilo que a pessoa escolhe
    { id: "mapa-vivo", rotulo: "Mapa vivo", Icone: Network, ativa: vista === "mapa-vivo", onClick: () => trocar("mapa-vivo") },
    // a prancha do blueprint da conversa aberta
    { id: "blueprint", rotulo: "Mapa da conversa", Icone: IconeMapa, ativa: mapa, onClick: () => trocar("blueprint") },
    // fatia 3: o placar e as tarefas do projeto do grupo (só no estudo do grupo, com o gerador ligado)
    ...(grupoDe !== null && grupoDe === aberto?.id && gerador
      ? [{ id: "grupo", rotulo: "Grupo", Icone: Users, ativa: vista === "grupo", onClick: () => trocar("grupo") }] : []),
  ];
  // C7: o Conselho de especialistas (só quando o servidor diz `recursos.conselho`; flag ESTUDO_CONSELHO)
  const conselhoLado = conselhoDe !== null && conselhoDe === aberto?.id
    ? { ativo: vista === "conselho", onClick: () => trocar("conselho") } : null;
  const centro = vista === "doc" && doc ? (
    <div className="h-full bg-white dark:bg-[#070b14]"><DocumentoArtefato key={doc.artifactId} doc={doc} /></div>
  ) : vista === "blueprint" ? <BlueprintDaConversa scopeId={conversa} onVoltar={() => setVista("arquivos")} />
    : vista === "mapa-vivo" && aberto ? (
      <div className="flex h-full flex-col" style={{ background: C.fundo }}>
        {conselhoDe === aberto.id && <GalhoConselhoAberto key={`g${aberto.id}`} estudoId={aberto.id} ligado />}
        <div className="min-h-0 flex-1"><MapaDoEstudoAberto key={aberto.id} estudoId={aberto.id} /></div>
      </div>
    )
    : vista === "conselho" && aberto ? <div className="h-full" style={{ background: C.fundo }}><PainelConselhoAberto key={aberto.id} estudoId={aberto.id} ligado={conselhoDe === aberto.id} onVerArquivos={() => setVista("arquivos")} /></div>
    : vista === "grupo" && aberto ? <div className="h-full" style={{ background: C.fundo }}><PainelGrupoAberto key={aberto.id} estudoId={aberto.id} /></div>
    : undefined;

  return (
    <div className="flex h-full flex-col" onClickCapture={marcarClique}>
      {aviso && (
        <div role="alert" className="flex flex-none items-center gap-3 border-b px-4 py-2 text-[13px]" style={{ borderColor: C.linha, background: "rgba(255,107,122,.1)", color: C.coral, fontFamily: LETRA }}>
          <span>{aviso}</span>
          <button type="button" onClick={() => setAviso(null)} aria-label="Fechar o aviso" className="z-foco ml-auto rounded-[3px] p-1"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <SalaEstudo
          estudoId={aberto.id} centro={centro} modoEstudo={vista === "estudar"} resumo={{ onEstudar: () => setVista("estudar") }} onSairDoCentro={() => setVista("arquivos")} onConversaAtiva={setConversa}
          onEstudoApagado={voltar} onEstudoMudou={() => void carregar()} voltar={voltarBotao} vistas={vistas} vistasLado={vistasLado} conselhoLado={conselhoLado}
          onColetivo={() => marcarGrupo(aberto.id)}
          onConselho={() => setConselhoDe(aberto.id)}
        />
      </div>
    </div>
  );
}

/** a prancha do blueprint da conversa aberta na sala (só ver) */
function BlueprintDaConversa({ scopeId, onVoltar }: { scopeId: string | null; onVoltar: () => void }) {
  const [lido, setLido] = useState<{ scopeId: string; bp: BlueprintCliente | null } | null>(null);
  useEffect(() => {
    if (!scopeId) return;
    let vivo = true;
    void lerJson<{ blueprint?: BlueprintCliente | null }>(`/api/blueprint?scopeId=${encodeURIComponent(scopeId)}`)
      .then((d) => { if (vivo) setLido({ scopeId, bp: d?.blueprint ?? null }); });
    return () => { vivo = false; };
  }, [scopeId]);
  const vazio = (texto: string, status = false) => (
    <div className="grid h-full place-items-center p-8 text-center">
      <div style={{ fontFamily: LETRA }}>
        <p role={status ? "status" : undefined} className="max-w-[34ch] text-[14px] leading-relaxed" style={{ color: C.suave }}>{texto}</p>
        {/* #926: um caminho de volta, em vez de deixar a pessoa presa numa tela vazia */}
        {!status && <button type="button" onClick={onVoltar} className="z-foco z-alvo mt-4 rounded-[3px] border px-3 py-1.5 text-[13px]" style={{ borderColor: C.fio, color: C.tinta }}>Voltar aos arquivos</button>}
      </div>
    </div>
  );
  if (!scopeId) return vazio(SEM_BLUEPRINT);
  if (!lido || lido.scopeId !== scopeId) return vazio("Abrindo o mapa…", true);
  if (!lido.bp) return vazio(SEM_BLUEPRINT);
  return (
    <div className="relative h-full" style={{ background: "#0b2c4d" }}>
      <PranchaBlueprint id={lido.bp.id} doc={lido.bp.doc} acoes={{ podeEditar: false }} onFixar={() => {}} />
    </div>
  );
}

/** #947: as abas da lista grande */
type AbaDaLista = "meus" | "grupo";

function ListaEstudos({ naSidebar, estudos, erro, convites, abertoId, ocupado, aviso, atualizando = false, chaveGrupo = 0, onEntrar, onAbrir, onNovo, onResponder, onRecarregar }: {
  naSidebar: boolean;
  estudos: ResumoCliente[] | null;
  erro: boolean;
  convites: Convite[];
  abertoId: string | null;
  ocupado: boolean;
  aviso: string | null;
  /** voltou de um estudo e a lista ainda não chegou de novo: o progresso espera */
  atualizando?: boolean;
  /** mudar = "Em grupo" lê de novo (a sidebar, quando abre) */
  chaveGrupo?: number;
  /** a sidebar fora da Sala: abrir um board também entra na Sala */
  onEntrar?: () => void;
  onAbrir: (id: string) => void;
  onNovo: () => void;
  onResponder: (c: Convite, aceitar: boolean) => void;
  onRecarregar: () => void;
}) {
  // na sidebar principal: as cores dela, que seguem o tema (#963 item 15: era branco fixo — no tema claro, branco
  // sobre o vidro claro, quase invisível). As variáveis estão em app/globals.css.
  const tinta = naSidebar ? "var(--lateral-tinta)" : C.tinta;
  const suave = naSidebar ? "var(--lateral-suave)" : C.suave;
  const grupos = estudos ? agruparPorDia(estudos, (e) => Date.parse(e.updatedAt)) : [];
  // #926: "Continuar de onde parou" — só na lista grande, e só com um estudo começado e não terminado.
  // #930: sem nenhum, "Pronto para começar" com o estudo mais recente que já tem lições
  const continuar = !naSidebar && estudos ? escolherContinuar(estudos) : null;
  const comecar = !naSidebar && estudos && !continuar ? escolherComecar(estudos) : null;
  const topo = continuar ? { tipo: "continuar" as const, e: continuar } : comecar ? { tipo: "comecar" as const, e: comecar } : null;
  // #947: "Em grupo" ficava no FIM da lista (com 10+ estudos, era preciso rolar tudo para achar o board). Na lista grande,
  // duas abas no topo: "Meus estudos | Em grupo (N)". A sidebar continua mostrando os dois, um embaixo do outro.
  const linhasGrupo = useLinhasEmGrupo(chaveGrupo, onEntrar);
  const [aba, setAba] = useState<AbaDaLista>("meus");
  const abas: { id: AbaDaLista; nome: string }[] = [
    { id: "meus", nome: "Meus estudos" },
    { id: "grupo", nome: linhasGrupo ? `Em grupo (${linhasGrupo.length})` : "Em grupo" },
  ];
  const teclaAba = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const nova: AbaDaLista = e.key === "Home" ? "meus" : e.key === "End" ? "grupo" : aba === "meus" ? "grupo" : "meus";
    setAba(nova);
    const alvo = e.currentTarget.closest('[role="tablist"]')?.querySelector<HTMLButtonElement>(`#aba-lista-${nova}`);
    setTimeout(() => alvo?.focus(), 0);
  };
  // #963 item 15: na sidebar, `z-tema` faz o âmbar do estudo aberto e dos convites seguir o tema (fora dela era o
  // âmbar claro do escuro, sumido no vidro claro)
  return (
    <div className={naSidebar ? "z-tema pb-1 pl-2 pr-1" : ""} style={{ fontFamily: LETRA, color: tinta }}>
      {convites.length > 0 && (
        <section role="region" aria-label="Convites" className="mb-3 rounded-[4px] border p-2" style={{ borderColor: "rgba(255,211,107,.35)", background: "rgba(255,211,107,.06)" }}>
          <h2 className="px-1 pb-1 text-[12px] font-semibold" style={{ color: C.ambarTexto }}>Convites</h2>
          {convites.map((c) => (
            <div key={c.id} className="px-1 py-1">
              <p className="text-[12.5px] leading-snug">
                {c.deNome || "Alguém"} convidou você para “{c.titulo || "um estudo"}”{" "}
                <span style={{ color: suave }}>· {papelDoConvite(c.papel)}</span>
              </p>
              {c.em && Number.isFinite(Date.parse(c.em)) && (
                <time dateTime={c.em} className="block text-[11px]" style={{ color: suave }}>{tempoRelativo(Date.parse(c.em), Date.now())}</time>
              )}
              <div className="mt-1 flex gap-1.5">
                <button type="button" onClick={() => onResponder(c, true)} aria-label={`Aceitar e abrir o convite para ${c.titulo}`} className="z-foco rounded-[3px] px-2 py-0.5 text-[12px] font-semibold" style={{ background: C.ambar, color: C.sobre }}>Aceitar e abrir</button>
                <button type="button" onClick={() => onResponder(c, false)} aria-label={`Recusar o convite para ${c.titulo}`} className="z-foco rounded-[3px] border px-2 py-0.5 text-[12px]" style={{ borderColor: C.fio, color: suave }}>Recusar</button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* #926/#930: o topo diz o que fazer agora — "Continuar de onde parou" ou, sem nada começado, "Pronto para começar".
          Voltando de um estudo, só aparece com os números novos (sem piscar o valor velho) */}
      {!atualizando && topo?.e.progresso && (
        <section
          role="region" aria-label={topo.tipo === "continuar" ? "Continuar de onde parou" : "Pronto para começar"}
          className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[6px] border px-4 py-3.5 [@media(max-height:500px)_and_(pointer:coarse)]:mb-3 [@media(max-height:500px)_and_(pointer:coarse)]:py-2" style={{ borderColor: C.traco, background: C.folha }}
        >
          {/* #947 PR 2: o texto pede ao menos 18rem; sem isso o botão ficava do lado e espremia o nome em 8 linhas no celular
              em pé. Sem espaço, o botão desce para baixo do texto (o flex-wrap). */}
          <div data-texto-topo="" className="min-w-0 flex-1 basis-[18rem]">
            <p className="text-[11px] tracking-[.06em]" style={{ color: C.traco, fontFamily: MONO }}>{topo.tipo === "continuar" ? "CONTINUAR DE ONDE PAROU" : "PRONTO PARA COMEÇAR"}</p>
            {/* #938: no computador, numa linha ("Anatomia · Passo 2 de 4"; se não couber, quebra — #936: nada cortado); no
                celular (até 767 px, o mesmo limite do useIsMobile → md:) o título vai com até 2 linhas e o
                PASSO numa linha própria — antes um título longo enchia as 3 linhas e o passo, que é o que importa, sumia.
                (#936: quebra a linha em vez de cortar; sem a dica do navegador) */}
            <p data-linha-continuar="" className="mt-1 break-words text-[15.5px] font-semibold">
              <span className="line-clamp-2 md:inline">{topo.e.titulo}</span>
              <span className="hidden md:inline"> · </span>
              <span className="block md:inline">{linhaDoPasso(topo.e.progresso)}</span>
            </p>
            {topo.tipo === "continuar" && <div className="mt-2"><Barra p={topo.e.progresso} largura={220} /></div>}
          </div>
          <button type="button" onClick={() => onAbrir(topo.e.id)} className="z-foco z-alvo shrink-0 rounded-[3px] px-4 py-2 text-[13.5px] font-semibold" style={{ background: C.ambar, color: C.sobre }}>
            {topo.tipo === "continuar" ? "Continuar →" : "Começar agora →"}
          </button>
        </section>
      )}

      {/* #926: na lista grande, "Novo estudo" é o botão principal (dez/2026: vidro com o traço da sala, não mais âmbar); na sidebar fica discreto.
          #934: "Estudos antigos" saiu (o board e o fórum: "Em grupo"). "Estudo em grupo" saiu (dez/2026): criar é sempre
          "Novo estudo" e as pessoas entram por dentro dele (Compartilhar) — duas portas de criar davam versões em conflito */}
      <div className={`flex flex-wrap items-center gap-x-5 gap-y-2 ${naSidebar ? "mb-2" : "mb-5 [@media(max-height:500px)_and_(pointer:coarse)]:mb-2"}`}>
        {naSidebar ? (
          <button type="button" onClick={onNovo} disabled={ocupado} className="z-foco flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[13px] font-semibold disabled:opacity-40" style={{ color: tinta }}>
            <span className="grid h-5 w-5 place-items-center rounded-[6px]" style={{ background: tom(C.traco, 20), color: C.traco }}><Plus className="h-3.5 w-3.5" aria-hidden /></span> Novo estudo
          </button>
        ) : (
          <>
            <BotaoNovoEstudo onClick={onNovo} disabled={ocupado} />
            {/* os livros (app/biblioteca) e, ao lado, o que os agentes guardaram da pessoa (app/memoria) */}
            <a href="/biblioteca" className="z-foco z-alvo flex items-center gap-2 rounded-[10px] border px-3.5 py-2 text-[13.5px] font-semibold" style={{ borderColor: C.fio, color: C.tinta }}>
              <LibraryBig className="h-4 w-4" aria-hidden style={{ color: C.traco }} /> Biblioteca
            </a>
            <a href="/memoria" className="z-foco z-alvo flex items-center gap-2 rounded-[10px] border px-3.5 py-2 text-[13.5px] font-semibold" style={{ borderColor: C.fio, color: C.tinta }}>
              <Network className="h-4 w-4" aria-hidden style={{ color: C.traco }} /> Memória
            </a>
          </>
        )}
      </div>
      {aviso && <p role="alert" className="mb-2 px-2 text-[12.5px]" style={{ color: C.coral }}>{aviso}</p>}

      {!naSidebar && (
        <div role="tablist" aria-label="Estudos" className="mb-3 flex gap-1 border-b" style={{ borderColor: C.linha }}>
          {abas.map((a) => {
            const sel = a.id === aba;
            return (
              <button
                key={a.id} id={`aba-lista-${a.id}`} role="tab" type="button" aria-selected={sel} aria-controls={`painel-lista-${a.id}`}
                tabIndex={sel ? 0 : -1} onClick={() => setAba(a.id)} onKeyDown={teclaAba}
                className="z-foco z-alvo px-3 py-2 text-[13px] font-semibold"
                style={{ color: sel ? C.tinta : C.suave, boxShadow: sel ? `inset 0 -2px 0 ${C.ambar}` : undefined }}
              >
                {a.nome}
              </button>
            );
          })}
        </div>
      )}

      {/* os dois painéis ficam na página (o aria-controls de cada aba aponta para um deles); o da outra aba, escondido */}
      {!naSidebar && (
        <div role="tabpanel" id="painel-lista-grupo" aria-labelledby="aba-lista-grupo" hidden={aba !== "grupo"}>
          {aba === "grupo" && (linhasGrupo
            ? <ListaEmGrupo linhas={linhasGrupo} naSidebar={false} cores={{ tinta, suave }} semTitulo />
            : <p role="status" className="px-2 py-2 text-[12.5px]" style={{ color: suave }}>Carregando…</p>)}
        </div>
      )}
      <div {...(naSidebar ? {} : { role: "tabpanel", id: "painel-lista-meus", "aria-labelledby": "aba-lista-meus", hidden: aba !== "meus" })}>
      {!naSidebar && aba !== "meus" ? null : estudos === null ? (
        erro ? (
          <p role="alert" className="px-2 py-2 text-[12.5px]" style={{ color: suave }}>
            Não consegui carregar os estudos.{" "}
            <button type="button" onClick={onRecarregar} className="font-semibold underline underline-offset-2">Tentar de novo</button>
          </p>
        ) : <p role="status" className="px-2 py-2 text-[12.5px]" style={{ color: suave }}>Carregando os estudos…</p>
      ) : estudos.length === 0 ? (
        <p className="px-2 py-2 text-[13px] leading-relaxed" style={{ color: suave }}>{VAZIO}</p>
      ) : !naSidebar ? (
        // dez/2026 (pedido do dono): cada estudo é uma PASTA, e as pastas são ligadas por um fio (a prateleira dos seus
        // estudos). A pasta diz o que se estuda ali (o título e os módulos) e quem estuda (os autores).
        <section role="region" aria-label="Seus estudos">
          <DiarioGeral estudos={estudos} onAbrir={onAbrir} />
          <ul className="relative ml-2 flex flex-col gap-6 border-l pb-1 pl-6 pt-3" style={{ borderColor: C.fio }}>
            {estudos.map((e) => <li key={e.id} className="relative"><PastaDoEstudo e={e} suave={suave} atualizando={atualizando} onAbrir={() => onAbrir(e.id)} /></li>)}
          </ul>
        </section>
      ) : grupos.map(({ grupo, nos }) => (
        <div key={grupo} className="mb-2">
          <p className="px-2 pb-1 pt-1 text-[12px]" style={{ color: suave }}>{grupo}</p>
          {nos.map((e) => {
            const sel = e.id === abertoId;
            return (
              <button
                // #934: o estudo aberto também clica — de outra tela (Aura, Escritório), ele leva de volta à Sala
                key={e.id} type="button" onClick={sel ? onEntrar : () => onAbrir(e.id)} aria-current={sel ? "true" : undefined}
                className="z-foco flex w-full flex-col gap-1 rounded-[10px] px-2 py-1.5 text-left text-[13px]"
                style={{ color: sel ? C.ambarTexto : tinta, background: sel ? "rgba(255,211,107,.08)" : undefined }}
              >
                <span className="w-full truncate">{e.titulo}</span>
                {e.donoNome && e.ownerId && e.papel !== "dono" && <span className="truncate text-[12px]" style={{ color: suave }}>de {e.donoNome}</span>}
              </button>
            );
          })}
        </div>
      ))}
      </div>

      {/* #934: "Em grupo" — as salas coletivas e os boards (o meu e os de convite); o board e o fórum abrem daqui.
          #947: na lista grande, ele mora na aba "Em grupo"; na sidebar, continua embaixo dos estudos */}
      {naSidebar && linhasGrupo && <ListaEmGrupo linhas={linhasGrupo} naSidebar cores={{ tinta, suave }} />}
    </div>
  );
}

/** a cor da aba da pasta: sai do id, então o mesmo estudo tem sempre a mesma cor */
const CORES_DE_PASTA = [C.traco, C.ambar, "#a78bfa", "#5eead4", "#f472b6", "#fb923c"];
const corDaPasta = (id: string): string => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return CORES_DE_PASTA[h % CORES_DE_PASTA.length]; };

/** A PASTA de um estudo: a aba em cima, o título, os módulos (o que se estuda ali), os autores e o progresso. */
function PastaDoEstudo({ e, suave, atualizando, onAbrir }: { e: ResumoCliente; suave: string; atualizando: boolean; onAbrir: () => void }) {
  const cor = corDaPasta(e.id);
  const meu = e.papel === "dono";
  const outros = (e.autores ?? []).filter((n) => !(e.donoNome && !meu && n === e.donoNome));
  const semNome = Math.max(0, (e.pessoas ?? 1) - 1 - outros.length - (!meu && e.donoNome ? 1 : 0));
  const gente = [...(!meu && e.donoNome ? [e.donoNome] : []), ...outros];
  const modulos = e.modulos ?? [];
  return (
    <>
      {/* o fio que liga a pasta à prateleira */}
      <span aria-hidden className="absolute -left-6 top-[30px] h-px w-6" style={{ background: C.fio }} />
      <span aria-hidden className="absolute -left-[27px] top-[27px] h-[7px] w-[7px] rounded-full" style={{ background: cor }} />
      <button type="button" onClick={onAbrir} className="z-foco z-alvo z-pasta group relative block w-full text-left">
        <span aria-hidden className="absolute -top-[11px] left-0 h-[12px] w-[112px] rounded-t-[9px] border border-b-0" style={{ borderColor: tom(cor, 55), background: `color-mix(in srgb, ${cor} 22%, ${C.folha})` }} />
        <span className="relative flex flex-col gap-3 rounded-[4px_14px_14px_14px] border px-5 py-4 transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0"
          style={{ borderColor: tom(cor, 55), background: `linear-gradient(180deg, color-mix(in srgb, ${cor} 9%, ${C.folha}), ${C.folha} 70%)`, boxShadow: "0 16px 30px -22px rgba(0,0,0,.7)" }}>
          {/* #936: título longo em até 2 linhas, sem a dica do navegador */}
          <span className="line-clamp-2 min-w-0 break-words text-[18px] font-semibold leading-snug tracking-[-0.01em]">{e.titulo}</span>
          {modulos.length > 0 && (
            <span className="flex flex-wrap gap-1.5">
              {modulos.slice(0, 4).map((m, i) => <span key={i} className="max-w-full truncate rounded-full border px-2.5 py-0.5 text-[12px]" style={{ borderColor: C.linha, color: suave }}>{m}</span>)}
              {modulos.length > 4 && <span className="px-1 py-0.5 text-[12px]" style={{ color: suave }}>mais {modulos.length - 4}</span>}
            </span>
          )}
          <span className="flex w-full min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px]" style={{ color: suave }}>
            <span className="flex min-w-0 items-center gap-2">
              <span aria-hidden className="flex -space-x-1.5">
                {[...(meu ? ["Você"] : []), ...gente].slice(0, 4).map((n, i) => (
                  <span key={i} className="grid h-[22px] w-[22px] place-items-center rounded-full border text-[10.5px] font-semibold" style={{ borderColor: C.folha, background: i === 0 ? cor : tom(cor, 35), color: i === 0 ? C.sobre : C.tinta }}>{n[0]?.toUpperCase()}</span>
                ))}
              </span>
              <span className="min-w-0 truncate">
                {meu ? (gente.length ? <>Você{gente.map((n) => `, ${n}`).join("")}</> : semNome ? "Você" : "Só você")
                  : e.donoNome ? <><span>com {e.donoNome}</span>{outros.map((n) => `, ${n}`).join("")}</> : "Em grupo"}
                {semNome > 0 ? ` e mais ${semNome}` : ""}
              </span>
            </span>
            <span className="ml-auto flex items-center gap-2.5">
              {atualizando ? <span aria-hidden className="inline-block h-[5px] w-[140px] rounded-[1px]" style={{ background: tom(C.traco, 10) }} />
                : <>
                  {e.progresso && e.progresso.licoes > 0 && <Barra p={e.progresso} largura={140} />}
                  <span className="shrink-0">{e.progresso ? rotuloProgresso(e.progresso) : ""}</span>
                </>}
            </span>
          </span>
        </span>
      </button>
    </>
  );
}

/**
 * #934: a lista dos estudos na SIDEBAR principal, de qualquer tela (como as ConversasDaSala das conversas): carrega
 * sozinha e relê toda vez que a seção abre. Clicar num estudo entra na Sala com ele (abrirEstudo); o estudo aberto na
 * Sala fica marcado em âmbar (EVT_ESTUDO_ABERTO). Embaixo, "Em grupo" (os coletivos e os boards).
 */
export function EstudosNaSidebar({ ativo, onEntrar }: { ativo: boolean; onEntrar: () => void }) {
  const [estudos, setEstudos] = useState<ResumoCliente[] | null>(null);
  const [erro, setErro] = useState(false);
  const [convites, setConvites] = useState<Convite[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [abertoId, setAbertoId] = useState<string | null>(estudoAbertoAgora);
  const [vez, setVez] = useState(0);
  /** a leitura mais nova: uma resposta velha que chega depois não pisa na nova */
  const pedidoAtual = useRef(0);

  const carregar = useCallback(async () => {
    const meu = ++pedidoAtual.current;
    setErro(false);
    const l = await lerLista();
    if (meu !== pedidoAtual.current) return;
    if (l.estudos) setEstudos(l.estudos); else setErro(true);
    setConvites(l.convites);
  }, []);
  // ao montar e a cada vez que a seção abre (um estudo criado pelo chat, renomeado ou apagado aparece certo)
  useEffect(() => { if (ativo) setVez((v) => v + 1); }, [ativo]);
  useEffect(() => { void carregar(); }, [vez, carregar]);
  useEffect(() => {
    const on = (e: Event) => setAbertoId((e as CustomEvent<{ id: string | null }>).detail?.id ?? null);
    window.addEventListener(EVT_ESTUDO_ABERTO, on);
    return () => window.removeEventListener(EVT_ESTUDO_ABERTO, on);
  }, []);

  const abrir = (id: string) => { abrirEstudo(id); onEntrar(); };
  const gerador = useEstudoGeradorFlag();
  const [cartao, setCartao] = useState(false);
  const novo = async () => {
    if (ocupado) return;
    if (gerador) { setAviso(null); setCartao(true); return; }
    setOcupado(true); setAviso(null);
    const id = await criarEstudo();
    setOcupado(false);
    if (id === null) return;
    if (id === false) { setAviso("Não consegui criar o estudo agora. Tente de novo."); return; }
    abrir(id);
    void carregar();
  };
  const responder = async (c: Convite, aceitar: boolean) => {
    setAviso(null);
    if (!(await responderConvite(c, aceitar))) { setAviso("Não consegui responder o convite agora. Tente de novo."); return; }
    setConvites((cs) => cs.filter((x) => x.id !== c.id));
    if (aceitar) { abrir(c.estudoId); void carregar(); }
  };

  return (
    <>
      <ListaEstudos
        naSidebar estudos={estudos} erro={erro} convites={convites} abertoId={abertoId} ocupado={ocupado} aviso={aviso}
        chaveGrupo={vez} onEntrar={onEntrar} onAbrir={abrir} onNovo={() => void novo()}
        onResponder={(c, a) => void responder(c, a)} onRecarregar={() => void carregar()}
      />
      {cartao && <CartaoMissao onFechar={() => { setCartao(false); void carregar(); }} onCriado={(id) => { setCartao(false); abrir(id); void carregar(); }} />}
      {!cartao && <AvisoDeGeracao onVer={() => setCartao(true)} onAbrir={(id) => { abrir(id); void carregar(); }} aoCriar={() => void carregar()} />}
    </>
  );
}

/** a barrinha do progresso (verde = lições feitas) */
function Barra({ p, largura }: { p: ResumoProgresso; largura: number }) {
  const pct = p.licoes ? Math.min(100, Math.round((p.feitas / p.licoes) * 100)) : 0;
  return (
    <span aria-hidden className="relative inline-block h-[5px] shrink-0 rounded-[1px]" style={{ width: largura, background: tom(C.traco, 16) }}>
      <span className="absolute inset-y-0 left-0 rounded-[1px]" style={{ width: `${pct}%`, background: C.verde }} />
    </span>
  );
}
