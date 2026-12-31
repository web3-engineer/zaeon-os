"use client";
/**
 * Conversa — a coluna da direita das Mensagens: cabeçalho (avatar, nome, "digitando…"), bolhas com separador de dia,
 * e o campo de mensagem (Enter envia, Shift+Enter quebra a linha, 📎 PDF). Usa as MESMAS rotas do Escritório
 * (/api/canal/[id], /mensagem, /digitando) e o mesmo canal ao vivo (Pusher `private-canal-<id>`); sem Pusher configurado
 * a conversa se atualiza a cada poucos segundos. Ao ler (aberta e no fim), grava o cursor (POST /lida).
 * #968 PR 2: conversa vazia que convida (sugestões do agente, "Dizer oi"), a linha "N mensagens novas" e o fixar no menu.
 * #978: não puxa para o fim quem está lendo lá em cima (botão "↓ N novas"), guarda o rascunho, avisa a sidebar ao ler,
 * avisos com fundo que somem sozinhos e o botão de emoji.
 * #988: uma conexão do Pusher para tudo (lib/mensagens/pusherCompartilhado) e o aviso "Sem conexão"; a busca não
 * esconde mais as outras mensagens — setas ↑/↓ pulam entre os achados, com a palavra marcada; a seta ↑ no campo vazio
 * edita a minha última; o campo cresce com o texto; encaminhar; o menu aberto apaga as outras mensagens.
 */
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Archive, ArchiveRestore, ArrowDown, BarChart3, Bell, BellOff, Bookmark, BookmarkMinus, Camera, Check, CheckCheck, ChevronDown, ChevronLeft, ChevronUp, Copy, ChevronRight, FileUp, FolderOpen, Forward, Image as ImageIcon, ListChecks, MoreVertical, Paperclip, Pencil, Pin, PinOff, Reply, Search, Smile, Trash2, UserRound, WifiOff, X } from "lucide-react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import { TresPontos } from "@/components/office/Presenca";
import Bolha from "./Bolha";
import Aviso from "./Aviso";
import AvisoCurto from "./AvisoCurto";
import Encaminhar, { textoFeito, type Destino } from "./Encaminhar";
import { avisarSalva, ouvirSalva } from "@/lib/mensagens/salvaMudou";
import { assinar, aoMudarConexao } from "@/lib/mensagens/pusherCompartilhado";
import { continuaBloco } from "@/lib/mensagens/sequencia";
import { guardarRascunho, lerRascunho } from "@/lib/mensagens/rascunho";
import { avisarQueLeu, registrarConversaNaTela } from "@/lib/mensagens/useMensagensResumo";
import AvatarPessoa, { AvatarGrupo } from "./AvatarPessoa";
import { BolinhaOnline, casaBusca, ESMAECER_BORDAS } from "./ListaConversas";
import { estaOnline, textoVisto } from "@/lib/mensagens/presenca";
import { abrirPerfil } from "@/lib/perfil/eventos";
import { lembrarConversaAberta } from "@/lib/mensagens/abrirConversa";
import { textoDoGrupo, type ItemLista } from "@/lib/mensagens/lista";
import { primeiraNova, textoNovas, tique } from "@/lib/mensagens/leitura";
import { apresentacaoDoAgente, sugestoesDoAgente, TEXTO_DIZER_OI, textoPessoaSemConversa } from "@/lib/mensagens/conversaVazia";
import { agruparPorDia } from "@/lib/mensagens/agrupar";
import { canalChannel, EV_DIGITANDO, EV_FIXADA, EV_HUMANO_DIGITANDO, EV_LIDA, EV_MENSAGEM, EV_MENSAGEM_MUDOU, EV_REMOVIDO, type FixadaWire, type MensagemWire } from "@/lib/canal/wire";
import { EMOJIS_AGENTES, AGENTES_EMOJI, codigoNoTexto, figurinhasSoltas, textoDaPrevia, textoLegivel, type EmojiAgente } from "@/lib/mensagens/emojisAgentes";
import { Figurinha } from "./Figurinha";
import { CONTADOR_A_PARTIR, MAX_TEXTO_MENSAGEM, REACOES, ehReacao, minhaReacao, podeApagarParaTodos, podeEditar, porMinhaReacao, previaDaResposta, textoLimite, trechoDaMensagem, trocarMensagem as trocarSemOlhar } from "@/lib/mensagens/acoes";
import type { AvisoMensagem } from "@/lib/canal/aviso";
import { chegouAoVivo, confirmarEnviada, mensagemDeErro, PREFIXO_ENVIANDO } from "@/lib/canal/conexao";
import { deveAvisarDigitando, TTL_DIGITANDO_MS } from "@/lib/canal/presenca";
import { estaAtivo, normalizarEstado } from "@/lib/canal/estadoAgente";
import { mensagemComAnexos, separarArquivos } from "@/lib/canal/anexos";
import type { AnexoWire } from "@/lib/canal/wire";
import { ANEXO_MAX_BYTES, ANEXOS_POR_MENSAGEM, inserirMencao, legendaDe, mencaoNoCursor, meuVoto, pareceFoto, primeiraFoto, textoComFoto, textoSemLegenda, votarNaTela } from "@/lib/mensagens/extras";
import { subirAnexo } from "@/lib/mensagens/subirAnexo";
import { fotoInteira, prepararFoto } from "@/lib/mensagens/prepararFoto";
import { edicaoUtil, girar, mudarOrdem, type Edicao } from "@/lib/mensagens/editarFoto";
import { telaDeToque } from "@/lib/ui/autofoco";
import { UltimoToque } from "@/lib/mensagens/ultimoToque";
import { useFecharNoVoltar } from "@/lib/ui/useFecharNoVoltar";
import VerAnexo from "./VerAnexo";
import MiniaturaFoto from "./MiniaturaFoto";
import { fotosDasMensagens, guardarCopia, type FotoAberta } from "@/lib/mensagens/fotosDaTela";
import ArquivosDaConversa from "./ArquivosDaConversa";
import InfoGrupo, { type DadosGrupo } from "./InfoGrupo";
import QuemLeu from "./QuemLeu";
import PrepararFotos from "./PrepararFotos";
import BandejaAnexos, { type AnexoNaBandeja } from "./BandejaAnexos";
import NovaEnquete from "./NovaEnquete";
import PopupMencao, { filtrarMencionaveis, idDaOpcaoMencao, type Mencionavel } from "./PopupMencao";
import { enviarLote, type EstadoEnvio } from "@/lib/chat/enviarBase";
import { TXT, TXT_2, TXT_MUDO, VIDRO_BOLHA, VIDRO_INPUT, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";

const H = { "Content-Type": "application/json" };
const POLL_SEM_PUSHER_MS = 5_000;

/**
 * #963: o que aparece embaixo do nome. Na conversa a dois, "digitando…" (o nome já está logo acima — antes saía
 * "Fulano está digitando…" embaixo de "Fulano"); no grupo, quem está digitando.
 */
export function textoDoStatus(tipo: ItemLista["tipo"], agenteDigitando: boolean, pessoaDigitando: string | null, vistoEm?: string | null, agora: Date = new Date(), saiuEm?: string | null): string {
  if (agenteDigitando) return "digitando…";
  if (pessoaDigitando) return tipo === "grupo" ? `${pessoaDigitando} está digitando…` : "digitando…";
  // #963 PR 2: a pessoa também tem "online" / "visto por último" (lib/mensagens/presenca)
  if (tipo === "pessoa") return estaOnline(vistoEm, agora.getTime(), saiuEm) ? "online" : textoVisto(vistoEm, agora) ?? "";
  return tipo === "agente" ? "online" : tipo === "grupo" ? "grupo" : "";
}

/** #963 PR 2: a busca dentro da conversa — as mensagens que têm o termo (sem acento, sem maiúscula); sem termo, todas */
export const filtrarMensagens = (msgs: readonly MensagemWire[], termo: string): MensagemWire[] =>
  termo.trim() ? msgs.filter((m) => m.autorTipo !== "sistema" && casaBusca(m.texto, termo)) : [...msgs];

/** #998 (item 3): dá para encaminhar o que tem texto ou PDF; a enquete não (chegaria só a pergunta) */
export const podeEncaminhar = (m: MensagemWire): boolean => !!m.texto && !m.enquete;

const BOTAO_TOPO = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10";
/** #988: o campo cresce com o texto até esta altura (~6 linhas) e depois rola */
export const CAMPO_MAX_PX = 160;
/** #988 PR 2 (item 13): com a tela baixa (celular deitado), o campo não passa desta fração da altura da janela */
export const CAMPO_FRACAO_TELA = 0.3;
const CAMPO_MIN_PX = 72;
/** a altura máxima do campo nesta janela: 160px, ou menos se a tela for baixa (nunca menos de ~2 linhas) */
export function alturaMaxCampo(alturaJanela: number): number {
  if (!alturaJanela) return CAMPO_MAX_PX;
  return Math.max(CAMPO_MIN_PX, Math.min(CAMPO_MAX_PX, Math.round(alturaJanela * CAMPO_FRACAO_TELA)));
}
/** #988: o nome da marca da busca (CSS Custom Highlight; o estilo mora em app/globals.css) */
export const MARCA_BUSCA = "zaeon-busca";
/** #988: o texto de "qual achado" da busca na conversa — "2 de 5" */
export const textoAchado = (i: number, total: number) => (total ? `${i + 1} de ${total}` : "Nada encontrado");

/** #988: a posição de cada letra do texto "sem acento e minúsculo" no texto original (para marcar o trecho certo) */
export function semAcentoComMapa(txt: string): { base: string; mapa: number[] } {
  let base = "";
  const mapa: number[] = [];
  for (let i = 0; i < txt.length; i++) {
    const n = txt[i]!.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    for (let k = 0; k < n.length; k++) { base += n[k]; mapa.push(i); }
  }
  return { base, mapa };
}

/** #988: marca a palavra buscada dentro das mensagens achadas (onde o navegador tem CSS.highlights; senão, só a borda) */
function marcarBusca(lista: HTMLElement | null, ids: readonly string[], termo: string): void {
  const css = (globalThis as { CSS?: { highlights?: Map<string, unknown> } }).CSS;
  const Highlight = (globalThis as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  if (!css?.highlights || !Highlight) return;
  css.highlights.delete(MARCA_BUSCA);
  const alvo = semAcentoComMapa(termo.trim()).base;
  if (!lista || !alvo || !ids.length) return;
  const faixas: Range[] = [];
  for (const id of ids) {
    const el = lista.querySelector(`[data-msg-id="${id}"] [data-balao]`);
    if (!el) continue;
    const andar = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = andar.nextNode(); n && faixas.length < 300; n = andar.nextNode()) {
      const { base, mapa } = semAcentoComMapa(n.textContent ?? "");
      for (let de = base.indexOf(alvo); de >= 0; de = base.indexOf(alvo, de + alvo.length)) {
        const r = document.createRange();
        try { r.setStart(n, mapa[de]!); r.setEnd(n, mapa[de + alvo.length - 1]! + 1); faixas.push(r); } catch { /* ignore */ }
      }
    }
  }
  if (faixas.length) css.highlights.set(MARCA_BUSCA, new Highlight(...faixas));
}
const ESPERA_LIDA_MS = 1_500;
/** #978: a quantos px do fim ainda conta como "no fim" (rola sozinho e marca como lida) */
export const PERTO_DO_FIM_PX = 80;
/** #998 (item 2): a quantos px do alto a conversa já vai buscar as mais antigas (chegam antes de a pessoa bater no topo) */
export const PERTO_DO_TOPO_PX = 300;
/** #998: quanto esperar, parada a digitação, para buscar na conversa toda */
export const ESPERA_BUSCA_MS = 300;
/** #978 (item 6): os emojis mais usados — sem biblioteca nova */
/** #981: a reação que já é minha (no menu) */
const MARCADA = "bg-cyan-700/10 ring-1 ring-cyan-600/40 dark:bg-cyan-300/15 dark:ring-cyan-300/40";
export const EMOJIS = ["😀", "😂", "😊", "😍", "🤔", "😅", "😢", "😮", "👍", "👎", "👏", "🙏", "💪", "🙌", "🔥", "✨", "❤️", "💡", "✅", "❌", "❓", "📚", "📝", "🎉"];
/** #978 (item 1): o texto do botão que leva ao fim — "1 nova", "3 novas" (sem novas, só a seta) */
export const textoNovasAbaixo = (n: number) => (n === 1 ? "1 nova" : `${n > 99 ? "99+" : n} novas`);

type Detalhe = {
  mensagens: MensagemWire[]; eu: { id: string; nome: string; avatar: string | null };
  // #991 PR 2 (item 8): quem dá para marcar com @ no grupo
  pessoas?: { id: string; nome: string; avatar: string | null }[];
  agentes?: { agentKey: string; nome: string; avatarUrl?: string | null; ativo?: boolean }[];
  /** #998 (item 2): há mais antigas — de onde continuar */
  antigas?: string | null;
  /** #998 PR 2 (item 11): a mensagem fixada no topo */
  fixada?: FixadaWire | null;
};
/** #991 PR 2 (item 13): o PDF na bandeja — o arquivo (para tentar de novo) e, depois de subir, o anexo guardado */
type AnexoTela = AnexoNaBandeja & { arquivo?: File; anexo?: AnexoWire; /** #1026 PR 2: girada ou cortada antes de enviar */ edicao?: Edicao };
/** #1026 PR 2: girou ou cortou → espera um pouco antes de subir (girar 3 vezes seguidas sobe uma foto só) */
const ESPERA_EDICAO_MS = 700;
const ehFotoDaBandeja = (a: AnexoTela) => a.previa !== undefined;
const ehPdf = (f: File) => separarArquivos([f]).pdfs.length > 0;
/** #998 PR 2 (item 9): a miniatura da bandeja não serve mais (saiu, ou a foto já foi) */
const soltarPrevia = (a: AnexoTela) => { if (a.previa) URL.revokeObjectURL(a.previa); };

/** #978 PR 2: o item do menu da mensagem e do menu do topo */
/** #983 PR 2: quanto tempo o "Copiado" fica na tela */
export const COPIADO_MS = 2_000;

/** #991 (item 10): o que está sendo arrastado traz arquivo (e não um texto ou um link da própria página)? */
export function temArquivos(tipos: readonly string[] | DOMStringList | undefined | null): boolean {
  return !!tipos && [...(tipos as Iterable<string>)].includes("Files");
}
/** #991 (item 6): o texto de "Copiar" com várias mensagens — com o nome de quem falou quando são duas pessoas ou mais */
export function textoDeVarias(ms: { autorId: string; autorNome?: string | null; texto: string }[], nomeDe: (m: { autorId: string; autorNome?: string | null }) => string): string {
  const variosAutores = new Set(ms.map((m) => m.autorId)).size > 1;
  return ms.map((m) => (variosAutores ? `${nomeDe(m)}: ${m.texto}` : m.texto)).join("\n");
}
/** #983 PR 2: quanto tempo depois de parar de rolar o selo do dia grudado no alto some */
export const DIA_SOME_MS = 1_500;
const ITEM_MENU = `flex min-h-[40px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[13px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 ${TXT}`;
/** #1026 PR 2: Câmera e Galeria em destaque no clipe */
const ITEM_MENU_FOTO = "flex min-h-[40px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[13px] font-semibold text-cyan-700 hover:bg-black/5 dark:text-cyan-300 dark:hover:bg-white/10";
const ITEM_MENU_PERIGO = "flex min-h-[40px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[13px] font-semibold text-rose-700 hover:bg-rose-600/10 dark:text-rose-300 dark:hover:bg-rose-400/10";
/** #991 (item 6): os botões da barra da seleção (só o ícone no celular; com o nome a partir de 640px) */
const BOTAO_SEL = "flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold transition-colors hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/10";
const BOTAO_SEL_PERIGO = `${BOTAO_SEL} text-rose-700 hover:bg-rose-600/10 dark:text-rose-300 dark:hover:bg-rose-400/10`;

export default function Conversa({ item, onVoltar, textoInicial, onLida, onMudou, onSilenciar, onFixar, onArquivar, onApagarConversa, onSaiuDoGrupo, semCabecalho = false, irParaMensagem = null, onIrParaFeito }: {
  item: ItemLista & { id: string };
  /** celular: volta pra lista */
  onVoltar?: () => void;
  textoInicial?: string;
  /** li até aqui → a lista zera o selo desta conversa */
  onLida: (canalId: string) => void;
  /** chegou/saiu mensagem → a lista recarrega a prévia */
  onMudou: () => void;
  /** #963 PR 2: o menu do topo silencia/reativa (true = deu certo) */
  onSilenciar?: (silenciada: boolean) => Promise<boolean>;
  /** #968 PR 2: o menu do topo fixa/desafixa no topo da lista (true = deu certo) */
  onFixar?: (fixada: boolean) => Promise<boolean>;
  /** #978 PR 2 (item 10): arquivar/desarquivar (true = deu certo) */
  onArquivar?: (arquivada: boolean) => Promise<boolean>;
  /** #978 PR 2 (item 10): apagar a conversa só para mim (true = deu certo) */
  onApagarConversa?: () => Promise<boolean>;
  /** #998 PR 2 (item 12): saí do grupo (ou me tiraram) → fecha a conversa e ela some da lista */
  /** `removido`: não saí, me tiraram (quem mostra o aviso é a tela de fora) */
  onSaiuDoGrupo?: (removido?: boolean) => void;
  /** dentro de uma janelinha que já tem a barra com o nome (a Sala de Estudo): sem o cabeçalho, só o "digitando…" */
  semCabecalho?: boolean;
  /** #991 PR 2 (item 7): abrir já indo até esta mensagem (o "Ir até ela" das Salvas) */
  irParaMensagem?: string | null;
  onIrParaFeito?: () => void;
}) {
  // #963 PR 2: buscar na conversa e o menu (silenciar)
  const [buscando, setBuscando] = useState(false);
  const [termo, setTermo] = useState("");
  const [menuAberto, setMenuAberto] = useState(false);
  // #978 PR 2 (item 10): o menu do topo pergunta antes de apagar a conversa
  const [confirmaConversa, setConfirmaConversa] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuAberto) { setConfirmaConversa(false); return; }
    const fora = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuAberto(false); };
    document.addEventListener("mousedown", fora); window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); window.removeEventListener("keydown", esc); };
  }, [menuAberto]);
  const fecharBusca = () => { setBuscando(false); setTermo(""); setFocoBusca(null); };
  // #988: qual achado da busca está em foco (null = o mais recente). #998: guarda QUAL mensagem, não a posição — os
  // achados mais antigos chegam depois, do servidor, e mudariam a conta
  const [focoBusca, setFocoBusca] = useState<string | null>(null);
  // #988 (ideia 5): a internet ou a conexão ao vivo caiu
  const [semConexao, setSemConexao] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  // #988 (ideia 9): a mensagem que vai ser encaminhada (abre a janelinha)
  // #991 (itens 4 e 6): uma ou várias mensagens indo para até 5 conversas
  const [encaminhando, setEncaminhando] = useState<MensagemWire[] | null>(null);
  // #991 (item 6): selecionar várias mensagens (null = fora da seleção)
  const [selecao, setSelecao] = useState<string[] | null>(null);
  const [confirmaApagarSel, setConfirmaApagarSel] = useState(false);
  // #991 (item 10): um arquivo está sendo arrastado por cima da conversa
  const [arrastando, setArrastando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const id = item.id;
  const [msgs, setMsgs] = useState<MensagemWire[]>([]);
  const [eu, setEu] = useState<Detalhe["eu"] | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  // #978 (item 5): o erro de abrir a conversa fica (sem ele, a tela vazia não explicaria nada); os outros somem sozinhos
  const [erroAoAbrir, setErroAoAbrir] = useState(false);
  const fecharErro = useCallback(() => setErro(null), []);
  const [falhou, setFalhou] = useState<Set<string>>(new Set());
  // #978 (item 2): o rascunho desta conversa volta (o texto pedido por outra tela — "Pedir um estudo" — vale mais)
  const [texto, setTexto] = useState(() => textoInicial ?? lerRascunho(item.id));
  // #968 PR 2 (item 11): as não lidas de quando a conversa abriu — a linha "N mensagens novas" fica parada ali (a lista
  // zera o número logo depois de ler); some quando eu respondo
  const [novasAoAbrir, setNovasAoAbrir] = useState(item.naoLidas);
  const [outroLidoAte, setOutroLidoAte] = useState<string | null>(null);
  const [agenteDigitando, setAgenteDigitando] = useState(false);
  const [pessoaDigitando, setPessoaDigitando] = useState<{ nome: string; ate: number } | null>(null);
  const [anexos, setAnexos] = useState<AnexoTela[]>([]);
  // #991 PR 2 (item 13): o ✕ cancela a subida que ainda está indo
  const subidas = useRef(new Map<string, () => void>());
  // #991 PR 2 (item 8): quem dá para marcar com @ (pessoas da conversa, fora eu, e os agentes), o @ sendo digitado
  // e quem já foi escolhido na lista (vai para o servidor se o @Nome continuar no texto)
  const [mencionaveis, setMencionaveis] = useState<Mencionavel[]>([]);
  const [mencao, setMencao] = useState<{ inicio: number; busca: string } | null>(null);
  const [mencaoAtiva, setMencaoAtiva] = useState(0);
  const escolhidos = useRef<Mencionavel[]>([]);
  // #991 PR 2 (item 9): o clipe do grupo abre "PDF" e "Enquete"
  const [menuClipe, setMenuClipe] = useState(false);
  // #1026 PR 2 (itens 14 a 17): as fotos grandes antes de enviar — aberta?, qual está na tela, e até que altura vai
  const [preparando, setPreparando] = useState(false);
  const [fotoGrande, setFotoGrande] = useState<string | null>(null);
  const [alturaPreparar, setAlturaPreparar] = useState(0);
  const pisoRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [criandoEnquete, setCriandoEnquete] = useState(false);
  // #998 PR 2: o que abre por cima da conversa — o PDF ou a foto (9 e 14), os arquivos (10), o grupo (12), quem leu (13).
  // O ◀ do Android fecha só o de cima.
  // #1026 (item 11): com a foto vão as outras da conversa, para passar de uma a outra
  const [vendo, setVendo] = useState<{ a: AnexoWire; fotos?: FotoAberta[] } | null>(null);
  const [vendoArquivos, setVendoArquivos] = useState(false);
  const [vendoGrupo, setVendoGrupo] = useState(false);
  const [quemLeu, setQuemLeu] = useState<string | null>(null);
  const fecharArquivos = useCallback(() => setVendoArquivos(false), []);
  const fecharGrupo = useCallback(() => setVendoGrupo(false), []);
  const fecharQuemLeu = useCallback(() => setQuemLeu(null), []);
  const fecharAnexo = useCallback(() => setVendo(null), []);
  useFecharNoVoltar(vendoArquivos, fecharArquivos);
  useFecharNoVoltar(vendoGrupo, fecharGrupo);
  useFecharNoVoltar(!!quemLeu, fecharQuemLeu);
  useFecharNoVoltar(!!vendo, fecharAnexo);
  // #998 PR 2 (item 11): a mensagem fixada no topo, para todos
  const [fixada, setFixada] = useState<FixadaWire | null>(null);
  const saiuRef = useRef(onSaiuDoGrupo);
  saiuRef.current = onSaiuDoGrupo;
  const fimRef = useRef<HTMLDivElement>(null);
  const campoRef = useRef<HTMLTextAreaElement>(null);
  // #978 (item 1): quem está lendo lá em cima não é puxado para o fim; as que chegam nesse meio-tempo viram "↓ N novas"
  const [noFim, setNoFim] = useState(true);
  const noFimRef = useRef(true);
  const [novasAbaixo, setNovasAbaixo] = useState(0);
  const qtdAntes = useRef(0);
  const primeiraAntes = useRef<string | null>(null);
  // #998 (item 2): as mensagens antigas — de onde continuar (null = já está no começo), se está buscando e se falhou
  const cursorAntigas = useRef<string | null>(null);
  const filaAntigas = useRef<Promise<unknown>>(Promise.resolve());
  const rolandoAntigas = useRef(false);
  const [carregandoAntigas, setCarregandoAntigas] = useState(false);
  const [erroAntigas, setErroAntigas] = useState(false);
  // a mensagem que estava no alto antes de as antigas entrarem: ela fica no mesmo lugar da tela
  const ancora = useRef<{ id: string; y: number } | null>(null);
  // a mensagem para onde ir assim que ela aparecer na tela
  const [alvo, setAlvo] = useState<{ id: string; destacar: boolean } | null>(null);
  const pedidoDeIr = useRef(0);
  // #978 (item 6): emojis
  const [emojisAbertos, setEmojisAbertos] = useState(false);
  const emojisRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const conteudoRef = useRef<HTMLDivElement>(null);
  // #978 PR 2 (itens 7–9): o menu de uma mensagem (id), a pergunta "apagar?", responder e editar
  const [menuMsg, setMenuMsg] = useState<string | null>(null);
  const [confirmaApagar, setConfirmaApagar] = useState(false);
  // #981/#983: a janelinha do 🙂 tem duas abas — os emojis de sempre e as figurinhas dos agentes (tocou, enviou)
  const [abaEmojis, setAbaEmojis] = useState<"emojis" | "figurinhas">("emojis");
  const menuMsgRef = useRef<HTMLDivElement>(null);
  // #983 PR 2 (achados D/G): o menu flutua por cima das mensagens — onde ele fica na tela (null = ainda medindo)
  const [posMenu, setPosMenu] = useState<{ top: number; left: number; maxH: number } | null>(null);
  const [respondendo, setRespondendo] = useState<MensagemWire | null>(null);
  const [editando, setEditando] = useState<{ m: MensagemWire; antes: string } | null>(null);
  const [destacada, setDestacada] = useState<string | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const fotoRef = useRef<HTMLInputElement>(null);
  const ultimoDigitando = useRef<number | null>(null);
  const msgsRef = useRef<MensagemWire[]>([]);
  msgsRef.current = msgs;
  const euId = eu?.id ?? null;
  // o Pusher lê "quem sou eu" por ref: se fosse dependência do efeito, a conexão cairia e voltaria quando o `eu`
  // chega (e o que chegasse nesse vão se perdia)
  const euIdRef = useRef<string | null>(null);
  euIdRef.current = euId;

  // #998 PR 2 (item 15): reagir e votar — vale o último toque (lib/mensagens/ultimoToque): um pedido por vez em cada
  // mensagem, e uma resposta atrasada não desfaz na tela o que a pessoa acabou de tocar
  const reacaoTirada = useRef(new Map<string, string>()); // ao tirar, o pedido diz qual era
  const toques = useRef<{ reacao: UltimoToque<string | null>; voto: UltimoToque<number | null> } | null>(null);
  if (!toques.current) {
    const mandar = async (mid: string, rota: "reacao" | "voto", corpo: unknown) => {
      const r = await fetch(`/api/canal/${id}/mensagem/${mid}/${rota}`, { method: "POST", headers: H, body: JSON.stringify(corpo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.mensagem) throw new Error(j?.error || `status ${r.status}`);
      setMsgs((xs) => trocarMensagem(xs, j.mensagem as MensagemWire));
    };
    toques.current = {
      reacao: new UltimoToque<string | null>((mid, emoji) => mandar(mid, "reacao", { emoji: emoji ?? reacaoTirada.current.get(mid) ?? REACOES[0], ligar: emoji !== null }), (mid, antes, e) => {
        setMsgs((xs) => xs.map((x) => (x.id === mid && euIdRef.current ? porMinhaReacao(x, antes, euIdRef.current) : x)));
        setErro(mensagemDeErro(e, "não deu pra reagir"));
      }),
      voto: new UltimoToque<number | null>((mid, opcao) => mandar(mid, "voto", { opcao }), (mid, antes, e) => {
        setMsgs((xs) => xs.map((x) => (x.id === mid && x.enquete && euIdRef.current ? { ...x, enquete: votarNaTela(x.enquete, euIdRef.current, antes) } : x)));
        setErro(mensagemDeErro(e, "não deu pra votar"));
      }),
    };
  }
  /** troca a mensagem pela que chegou do servidor, com o meu toque mais novo por cima (só lê refs: nunca muda) */
  const trocarMensagem = useCallback((xs: readonly MensagemWire[], m: MensagemWire) => {
    const eu = euIdRef.current;
    if (!eu || m.apagada) return trocarSemOlhar(xs, m);
    const r = toques.current!.reacao.querido(m.id), v = toques.current!.voto.querido(m.id);
    const x = r ? porMinhaReacao(m, r.v, eu) : m;
    return trocarSemOlhar(xs, v && x.enquete ? { ...x, enquete: votarNaTela(x.enquete, eu, v.v) } : x);
  }, []);

  // ── carregar (tudo) e atualizar (só o que veio depois da última)
  const atualizarDesde = useCallback(async () => {
    const ult = msgsRef.current.filter((m) => !m.id.startsWith(PREFIXO_ENVIANDO)).at(-1);
    const r = await fetch(`/api/canal/${id}${ult ? `?desde=${encodeURIComponent(ult.createdAt)}` : ""}`).catch(() => null);
    if (!r?.ok) return;
    const j = (await r.json()) as Detalhe;
    setMsgs((atual) => {
      let out = atual;
      for (const m of j.mensagens ?? []) out = chegouAoVivo(out, m, j.eu?.id ?? null);
      return out;
    });
  }, [id]);

  const buscarAntigas = useCallback((antes: string, ate?: string) =>
    fetch(`/api/canal/${id}/antigas?antes=${encodeURIComponent(antes)}${ate ? `&ate=${ate}` : ""}`).catch(() => null), [id]);

  // #978 PR 2: uma mensagem antiga mudou e o aviso veio sem ela (grande demais) → baixa essa mensagem de novo
  // #998: só ela (baixar a conversa de novo jogaria fora as antigas que já estão na tela)
  const recarregarUma = useCallback(async (m: { id: string; createdAt: string }) => {
    const r = await buscarAntigas(new Date(new Date(m.createdAt).getTime() + 1).toISOString());
    if (!r?.ok) return;
    const nova = ((await r.json()) as Detalhe).mensagens?.find((x) => x.id === m.id);
    if (nova) setMsgs((atual) => trocarMensagem(atual, nova));
  }, [buscarAntigas, trocarMensagem]);

  // #998 (item 2): traz mais uma página de antigas (com `ate`, até aquela mensagem). Um pedido por vez, na ordem: dois
  // juntos partiriam do mesmo cursor
  const trazerAntigas = useCallback((ate?: string): Promise<{ estado: "ok" | "fim" | "erro" | "sumiu"; novas: string[] }> => {
    const fazer = async () => {
      const cursor = cursorAntigas.current;
      if (!cursor) return { estado: "fim" as const, novas: [] };
      const r = await buscarAntigas(cursor, ate);
      if (ate && r?.status === 404) return { estado: "sumiu" as const, novas: [] };
      const j = r?.ok ? ((await r.json().catch(() => null)) as { mensagens?: MensagemWire[]; antigas?: string | null } | null) : null;
      if (!j?.mensagens) return { estado: "erro" as const, novas: [] };
      cursorAntigas.current = j.antigas ?? null;
      const ja = new Set(msgsRef.current.map((m) => m.id));
      const novas = j.mensagens.filter((m) => !ja.has(m.id));
      const lista = listaRef.current;
      if (novas.length && lista) {
        const topo = lista.getBoundingClientRect().top;
        const el = [...lista.querySelectorAll<HTMLElement>("[data-msg-id]")].find((e) => e.getBoundingClientRect().bottom > topo);
        ancora.current = el ? { id: el.dataset.msgId!, y: el.getBoundingClientRect().top } : null;
      }
      if (novas.length) setMsgs((atual) => { const tem = new Set(atual.map((m) => m.id)); return [...novas.filter((m) => !tem.has(m.id)), ...atual]; });
      return { estado: "ok" as const, novas: novas.map((m) => m.id) };
    };
    const p = filaAntigas.current.then(fazer);
    filaAntigas.current = p.catch(() => undefined);
    return p;
  }, [buscarAntigas]);

  // chegou perto do alto → busca as de antes (uma página só de mensagens que eu apaguei para mim vem vazia: segue)
  const carregarAntigas = useCallback(async () => {
    if (rolandoAntigas.current || !cursorAntigas.current) return;
    rolandoAntigas.current = true;
    setCarregandoAntigas(true); setErroAntigas(false);
    try {
      let r = await trazerAntigas();
      while (r.estado === "ok" && !r.novas.length && cursorAntigas.current) r = await trazerAntigas();
      if (r.estado === "erro") setErroAntigas(true);
    } finally {
      rolandoAntigas.current = false;
      setCarregandoAntigas(false);
    }
  }, [trazerAntigas]);

  // #998 (item 5): tirou dos salvos (ou a rede falhou e voltou) pela lista das Salvas → o 🔖 da bolha acompanha
  useEffect(() => ouvirSalva(({ id: mid, salva }) => {
    setMsgs((xs) => (xs.some((x) => x.id === mid && !!x.salva !== salva) ? xs.map((x) => (x.id === mid ? { ...x, salva } : x)) : xs));
  }), []);

  useEffect(() => {
    let vivo = true;
    setCarregando(true); setErro(null); setErroAoAbrir(false); setMsgs([]); setOutroLidoAte(null); setFixada(null);
    cursorAntigas.current = null; setErroAntigas(false);
    (async () => {
      try {
        const r = await fetch(`/api/canal/${id}`);
        if (!r.ok) throw new Error(`status ${r.status}`);
        const j = (await r.json()) as Detalhe;
        if (!vivo) return;
        cursorAntigas.current = j.antigas ?? null;
        setMsgs(j.mensagens ?? []); setEu(j.eu ?? null); setFixada(j.fixada ?? null);
        setMencionaveis([
          ...(j.pessoas ?? []).filter((p) => p.id !== j.eu?.id).map((p) => ({ tipo: "pessoa" as const, id: p.id, nome: p.nome, avatar: p.avatar })),
          ...(j.agentes ?? []).filter((a) => a.ativo !== false).map((a) => ({ tipo: "agente" as const, id: a.agentKey, nome: a.nome, avatar: a.avatarUrl ?? null })),
        ]);
        if (item.tipo === "pessoa") {
          const l = await fetch(`/api/canal/${id}/lida`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
          if (vivo && l?.leituras?.[0]) setOutroLidoAte(l.leituras[0].lidoAte);
        }
      } catch (e) {
        if (vivo) { setErro(mensagemDeErro(e, "não deu pra abrir a conversa")); setErroAoAbrir(true); }
      } finally {
        if (vivo) setCarregando(false);
      }
    })();
    return () => { vivo = false; };
  }, [id, item.tipo]);

  // ── ao vivo (Pusher) ou, sem ele, de tempos em tempos
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
    if (!key || !cluster) {
      const t = setInterval(() => { void atualizarDesde(); }, POLL_SEM_PUSHER_MS);
      return () => clearInterval(t);
    }
    // #988: a conexão é uma só para as Mensagens; trocar de conversa só troca o canal (antes desligava a conexão ainda
    // conectando e o console mostrava "WebSocket is already in CLOSING or CLOSED state")
    return assinar(canalChannel(id), [
      [EV_MENSAGEM, (m: AvisoMensagem) => {
        if (m.cortada) void atualizarDesde();
        else setMsgs((atual) => chegouAoVivo(atual, m, euIdRef.current));
        if (m.autorTipo === "agente") setAgenteDigitando(false);
        onMudou();
      }],
      // #978 PR 2: uma mensagem foi editada, apagada para todos ou ganhou reação → troca na hora
      [EV_MENSAGEM_MUDOU, (m: AvisoMensagem) => {
        if (m.cortada) { void recarregarUma(m); return; }
        setMsgs((atual) => trocarMensagem(atual, m));
        // #998 PR 2 (item 11): a fixada foi editada ou apagada → a faixa acompanha
        setFixada((f) => (f?.id !== m.id ? f : m.apagada ? null : { ...f, texto: previaDaResposta(m.texto) }));
        onMudou();
      }],
      [EV_FIXADA, (d: { fixada: FixadaWire | null }) => setFixada(d?.fixada ?? null)],
      [EV_REMOVIDO, (d: { userId: string; por?: string }) => { if (d?.userId && d.userId === euIdRef.current) saiuRef.current?.(!!d.por); }],
      [EV_DIGITANDO, (d: { estado: string }) => setAgenteDigitando(estaAtivo(normalizarEstado(d.estado)))],
      [EV_HUMANO_DIGITANDO, (d: { userId: string; nome: string }) => {
        if (d?.userId && d.userId !== euIdRef.current) setPessoaDigitando({ nome: d.nome || "Alguém", ate: Date.now() + TTL_DIGITANDO_MS });
      }],
      [EV_LIDA, (d: { userId: string; lidoAte: string }) => { if (d?.userId && d.userId !== euIdRef.current) setOutroLidoAte(d.lidoAte); }],
    ]);
  }, [id, atualizarDesde, recarregarUma, onMudou, trocarMensagem]);

  // #988 (ideia 5): sem internet (ou a conexão ao vivo caiu) → o aviso no alto; voltou → some e busca o que perdeu
  useEffect(() => {
    let caiu = typeof navigator !== "undefined" && navigator.onLine === false;
    const mudar = (v: boolean) => {
      if (v === caiu) return;
      caiu = v;
      setSemConexao(v);
      if (!v) void atualizarDesde();
    };
    const off = () => mudar(true), on = () => mudar(false);
    window.addEventListener("offline", off); window.addEventListener("online", on);
    const sair = aoMudarConexao(mudar);
    return () => { window.removeEventListener("offline", off); window.removeEventListener("online", on); sair(); };
  }, [atualizarDesde]);

  // "digitando…" de pessoa some sozinho
  useEffect(() => {
    if (!pessoaDigitando) return;
    const t = setTimeout(() => setPessoaDigitando(null), Math.max(0, pessoaDigitando.ate - Date.now()));
    return () => clearTimeout(t);
  }, [pessoaDigitando]);

  // ── rolar pro fim e marcar como lida (aberta, visível e no fim)
  const pessoaEstaDigitando = !!pessoaDigitando;
  const aoRolar = () => {
    const el = listaRef.current;
    if (!el) return;
    const fim = el.scrollHeight - el.scrollTop - el.clientHeight <= PERTO_DO_FIM_PX;
    if (fim !== noFimRef.current) { noFimRef.current = fim; setNoFim(fim); }
    if (fim) setNovasAbaixo(0);
    if (el.scrollTop < PERTO_DO_TOPO_PX && el.scrollHeight > el.clientHeight && !erroAntigas) void carregarAntigas();
  };
  // #998 (item 2): as antigas entraram em cima → a mensagem que a pessoa estava lendo não sai do lugar
  useLayoutEffect(() => {
    const a = ancora.current, lista = listaRef.current;
    if (!a || !lista) return;
    ancora.current = null;
    const el = lista.querySelector<HTMLElement>(`[data-msg-id="${a.id}"]`);
    if (el) lista.scrollTop += el.getBoundingClientRect().top - a.y;
  }, [msgs]);
  // a conversa não enche a tela (não dá para rolar) e há mais antigas → já traz
  useEffect(() => {
    const el = listaRef.current;
    if (!carregando && el && el.clientHeight > 0 && el.scrollHeight <= el.clientHeight && !erroAntigas) void carregarAntigas();
  }, [msgs.length, carregando, carregarAntigas, erroAntigas]);
  // #998 (item 7): quem está no fim continua no fim quando a área encolhe (a bandeja do PDF, a citação, o campo que
  // cresce, o teclado) ou o conteúdo cresce (a enquete com votos, uma prévia que chega). Lendo mais acima, nada se mexe.
  useEffect(() => {
    const lista = listaRef.current, conteudo = conteudoRef.current;
    if (!lista || !conteudo || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => { if (noFimRef.current) lista.scrollTop = lista.scrollHeight; });
    ro.observe(lista); ro.observe(conteudo);
    return () => ro.disconnect();
  }, []);
  const irParaOFim = () => {
    fimRef.current?.scrollIntoView?.({ block: "end", behavior: "smooth" });
    noFimRef.current = true; setNoFim(true); setNovasAbaixo(0);
  };
  useEffect(() => {
    // #998: as antigas entram por cima — não contam como "chegaram"
    const porCima = primeiraAntes.current ? Math.max(0, msgs.findIndex((m) => m.id === primeiraAntes.current)) : 0;
    const antes = qtdAntes.current ? qtdAntes.current + porCima : 0;
    qtdAntes.current = msgs.length;
    primeiraAntes.current = msgs[0]?.id ?? null;
    const chegaram = msgs.slice(antes);
    // no fim, abrindo a conversa, ou fui eu que mandei: vai para o fim (como antes)
    if (noFimRef.current || antes === 0 || chegaram.some((m) => m.autorId === euIdRef.current)) {
      fimRef.current?.scrollIntoView?.({ block: "end" });
      return;
    }
    const deOutros = chegaram.filter((m) => m.autorTipo !== "sistema" && m.autorId !== euIdRef.current).length;
    if (deOutros) setNovasAbaixo((n) => n + deOutros);
  }, [msgs, agenteDigitando, pessoaEstaDigitando]);
  // #986 (achado X): esta conversa está na tela — o que chega nela não acende o "1" do selo enquanto a pessoa lê
  useEffect(() => registrarConversaNaTela(id, () => {
    const el = listaRef.current;
    return document.visibilityState !== "hidden" && !!el && el.scrollHeight - el.scrollTop - el.clientHeight <= PERTO_DO_FIM_PX;
  }), [id]);
  useEffect(() => {
    if (carregando || !msgs.length) return;
    const escondida = () => typeof document !== "undefined" && document.visibilityState === "hidden";
    const lendoEmCima = () => { const el = listaRef.current; return !!el && el.scrollHeight - el.scrollTop - el.clientHeight > PERTO_DO_FIM_PX; };
    // #978 PR 2 (item 12): a TELA zera na hora (lista, selo da barra lateral e título da aba, como no WhatsApp); só o
    // aviso ao servidor espera ESPERA_LIDA_MS — quem só passou o olho não grava o cursor
    if (!escondida() && !lendoEmCima()) onLida(id);
    const t = setTimeout(() => {
      if (escondida() || lendoEmCima()) return;
      onLida(id);
      // #978 (item 3): gravou → o selo da sidebar pergunta de novo e fica o número do servidor
      void fetch(`/api/canal/${id}/lida`, { method: "POST" }).then((r) => { if (r.ok) avisarQueLeu(); }).catch(() => undefined);
    }, ESPERA_LIDA_MS);
    return () => clearTimeout(t);
    // noFim: voltou ao fim depois de ler lá em cima → marca como lida também
  }, [id, msgs.length, carregando, onLida, noFim]);

  // ── #978 PR 2 (itens 7–9): ações na mensagem
  const fecharMenuMsg = useCallback(() => { setMenuMsg(null); setConfirmaApagar(false); }, []);
  useEffect(() => {
    if (!menuMsg) return;
    const fora = (e: MouseEvent | TouchEvent) => { if (!menuMsgRef.current?.contains(e.target as Node)) fecharMenuMsg(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") fecharMenuMsg(); };
    // #983 PR 2: rolar a conversa fecha o menu (ele flutua e ficaria parado longe da mensagem)
    const lista = listaRef.current;
    document.addEventListener("mousedown", fora); document.addEventListener("touchstart", fora); window.addEventListener("keydown", esc);
    lista?.addEventListener("scroll", fecharMenuMsg, { passive: true });
    return () => {
      document.removeEventListener("mousedown", fora); document.removeEventListener("touchstart", fora); window.removeEventListener("keydown", esc);
      lista?.removeEventListener("scroll", fecharMenuMsg);
    };
  }, [menuMsg, fecharMenuMsg]);
  // #983 PR 2 (achados D/G): o menu abre embaixo da mensagem, ou EM CIMA se não couber (perto do fim da conversa); nunca
  // sai da área das mensagens — então nunca fica atrás do campo de texto nem para fora da tela. Se não couber nem assim
  // (celular deitado, teclado aberto), ele ganha rolagem.
  useLayoutEffect(() => {
    if (!menuMsg) { setPosMenu(null); return; }
    const posicionar = () => {
      const el = menuMsgRef.current, lista = listaRef.current;
      const alvo = lista?.querySelector<HTMLElement>(`[data-msg-id="${menuMsg}"] [data-balao]`);
      if (!el || !lista || !alvo) return;
      const M = 8, area = lista.getBoundingClientRect(), r = alvo.getBoundingClientRect();
      const maxH = Math.max(120, area.height - 2 * M);
      const alto = Math.min(el.scrollHeight, maxH), w = el.offsetWidth;
      let top = r.bottom + 4;
      if (top + alto > area.bottom - M) top = r.top - alto - 4;
      top = Math.max(area.top + M, Math.min(top, area.bottom - M - alto));
      const minha = alvo.classList.contains("items-end");
      const esq = Math.max(area.left, 0) + M, dir = Math.min(area.right, window.innerWidth) - M - w;
      const left = Math.max(esq, Math.min(minha ? r.right - w : r.left, dir));
      setPosMenu({ top, left, maxH });
    };
    posicionar();
    window.addEventListener("resize", posicionar);
    return () => window.removeEventListener("resize", posicionar);
  }, [menuMsg, confirmaApagar]);
  const focarCampo = () => requestAnimationFrame(() => campoRef.current?.focus());
  // #988: o campo cresce com o texto até ~6 linhas e depois rola (antes ficava com 44px mesmo com texto longo, e com o
  // celular deitado cortava a 2ª linha pela metade)
  // #988 PR 2 (item 13): deitado a tela é baixa — o máximo cai para ~30% da altura, e é refeito ao girar o celular
  // #991 (achado 3): vazio, o campo volta a 1 linha sem medir — medido no meio de uma troca de desenho (duas colunas →
  // uma), o "Mensagem" do placeholder quebrava letra por letra e a caixa vazia ficava com 160px
  const ajustarCampo = useCallback(() => {
    const el = campoRef.current;
    if (!el) return;
    if (!el.value) { el.style.height = ""; el.style.overflowY = "hidden"; return; }
    el.style.height = "auto";
    const alto = el.scrollHeight;
    if (!alto) { el.style.height = ""; return; }
    const max = alturaMaxCampo(window.innerHeight);
    el.style.height = `${Math.min(alto, max)}px`;
    el.style.overflowY = alto > max ? "auto" : "hidden";
  }, []);
  useLayoutEffect(() => { ajustarCampo(); }, [texto, ajustarCampo]);
  useEffect(() => {
    window.addEventListener("resize", ajustarCampo);
    // #991 (achado 3): mede de novo quando a LARGURA do campo muda (a tela trocou de desenho depois do "resize")
    const el = campoRef.current;
    let largura = el?.clientWidth ?? 0;
    const obs = typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(() => {
      const agora = el.clientWidth;
      if (agora !== largura) { largura = agora; ajustarCampo(); }
    }) : null;
    if (obs && el) obs.observe(el);
    return () => { window.removeEventListener("resize", ajustarCampo); obs?.disconnect(); };
  }, [ajustarCampo]);

  const responder = (m: MensagemWire) => { fecharMenuMsg(); setEditando(null); setRespondendo(m); focarCampo(); };
  const comecarEdicao = (m: MensagemWire) => {
    fecharMenuMsg(); setRespondendo(null);
    setEditando({ m, antes: editando ? editando.antes : texto });
    setTexto(m.texto);
    // #983 PR 2 (achado B): o cursor vai para o FIM do texto (antes o campo ganhava o foco com o cursor no início)
    requestAnimationFrame(() => { const el = campoRef.current; if (!el) return; el.focus(); const n = el.value.length; el.setSelectionRange?.(n, n); });
  };
  const cancelarEdicao = useCallback(() => { setEditando((ed) => { if (ed) setTexto(ed.antes); return null; }); }, []);
  const salvarEdicao = useCallback(async () => {
    if (!editando) return;
    const novo = texto.trim();
    if (!novo) return;
    const { m, antes } = editando;
    setEditando(null); setTexto(antes);
    if (novo === m.texto) return;
    setMsgs((xs) => trocarMensagem(xs, { ...m, texto: novo, editada: true }));
    try {
      const r = await fetch(`/api/canal/${id}/mensagem/${m.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ texto: novo }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.mensagem) throw new Error(j?.error || `status ${r.status}`);
      setMsgs((xs) => trocarMensagem(xs, j.mensagem as MensagemWire));
      onMudou();
    } catch (e) {
      setMsgs((xs) => trocarMensagem(xs, m));
      setErro(mensagemDeErro(e, "não deu pra editar a mensagem"));
    }
  }, [editando, texto, id, onMudou, trocarMensagem]);

  const reagir = (m: MensagemWire, emoji: string) => {
    fecharMenuMsg();
    if (!euId || !ehReacao(emoji)) return;
    // a mesma de novo tira; outra troca — sobre o que está na tela AGORA (com o toque anterior já aplicado)
    const atual = minhaReacao(msgsRef.current.find((x) => x.id === m.id) ?? m, euId);
    const querida = atual === emoji ? null : emoji;
    if (atual) reacaoTirada.current.set(m.id, atual);
    setMsgs((xs) => xs.map((x) => (x.id === m.id ? porMinhaReacao(x, querida, euId) : x)));
    toques.current!.reacao.pedir(m.id, querida, atual);
  };

  // #991 PR 2 (item 7): salvar para revisar (só eu vejo) — aparece em "Salvas", na lista
  const salvar = async (m: MensagemWire, salva: boolean) => {
    fecharMenuMsg();
    setMsgs((xs) => xs.map((x) => (x.id === m.id ? { ...x, salva } : x)));
    try {
      const r = await fetch(`/api/canal/${id}/mensagem/${m.id}/salvar`, { method: "POST", headers: H, body: JSON.stringify({ salva }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || `status ${r.status}`);
      setAviso(salva ? "Salva para revisar" : "Tirada dos salvos");
      avisarSalva({ id: m.id, salva }); // #998: a lista das Salvas, se estiver aberta, acompanha
    } catch (e) {
      setMsgs((xs) => xs.map((x) => (x.id === m.id ? { ...x, salva: m.salva } : x)));
      setErro(mensagemDeErro(e, salva ? "não deu pra salvar a mensagem" : "não deu pra tirar dos salvos"));
    }
  };

  // #991 PR 2 (item 9): votar, trocar o voto ou tirar (o resultado muda na hora; os outros veem ao vivo)
  const votar = (m: MensagemWire, opcao: number | null) => {
    if (!euId || !m.enquete) return;
    const atual = meuVoto((msgsRef.current.find((x) => x.id === m.id) ?? m).enquete ?? m.enquete, euId);
    setMsgs((xs) => xs.map((x) => (x.id === m.id && x.enquete ? { ...x, enquete: votarNaTela(x.enquete, euId, opcao) } : x)));
    toques.current!.voto.pedir(m.id, opcao, atual);
  };

  // #998 PR 2 (item 11): fixar no topo, para todos (fixar outra troca); a faixa muda na hora
  const fixarNoTopo = async (m: MensagemWire | null) => {
    fecharMenuMsg();
    const antes = fixada;
    setFixada(m ? { id: m.id, texto: previaDaResposta(m.texto), autorNome: m.autorNome ?? "Alguém", porId: euId, porNome: eu?.nome ?? "Você" } : null);
    try {
      const r = await fetch(`/api/canal/${id}/fixada`, { method: "POST", headers: H, body: JSON.stringify({ mensagemId: m?.id ?? null }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || `status ${r.status}`);
      setFixada((j?.fixada as FixadaWire | null) ?? null);
      setAviso(m ? "Fixada no topo para todos" : "Mensagem desafixada");
    } catch (e) {
      setFixada(antes);
      setErro(mensagemDeErro(e, m ? "não deu pra fixar a mensagem" : "não deu pra desafixar a mensagem"));
    }
  };

  const criarEnquete = async (pergunta: string, opcoes: string[]): Promise<string | null> => {
    try {
      const r = await fetch(`/api/canal/${id}/enquete`, { method: "POST", headers: H, body: JSON.stringify({ pergunta, opcoes }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.mensagem) return j?.error || "Não deu para criar a enquete. Tente de novo.";
      setMsgs((xs) => chegouAoVivo(xs, j.mensagem as MensagemWire, euId));
      setCriandoEnquete(false); setNovasAoAbrir(0);
      onMudou();
      return null;
    } catch {
      return "Sem conexão. Tente de novo.";
    }
  };

  const apagar = async (m: MensagemWire, para: "mim" | "todos") => {
    fecharMenuMsg();
    if (respondendo?.id === m.id) setRespondendo(null);
    if (editando?.m.id === m.id) cancelarEdicao();
    const antes = msgsRef.current;
    setMsgs((xs) => (para === "mim" ? xs.filter((x) => x.id !== m.id) : trocarMensagem(xs, { ...m, apagada: true, texto: "", reacoes: undefined })));
    try {
      const r = await fetch(`/api/canal/${id}/mensagem/${m.id}?para=${para}`, { method: "DELETE", headers: H });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || `status ${r.status}`);
      if (j?.mensagem) setMsgs((xs) => trocarMensagem(xs, j.mensagem as MensagemWire));
      setFixada((f) => (f?.id === m.id ? null : f));
      onMudou();
    } catch (e) {
      setMsgs(antes);
      setErro(mensagemDeErro(e, "não deu pra apagar a mensagem"));
    }
  };

  // #983 PR 2 (achado C): copiar avisa "Copiado"; se o navegador não deixar, explica em vez de não acontecer nada
  const [copiado, setCopiado] = useState(false);
  useEffect(() => { if (!copiado) return; const t = setTimeout(() => setCopiado(false), COPIADO_MS); return () => clearTimeout(t); }, [copiado]);
  const copiar = async (m: MensagemWire) => {
    fecharMenuMsg();
    try {
      if (!navigator.clipboard?.writeText) throw new Error("sem clipboard");
      await navigator.clipboard.writeText(textoLegivel(m.texto));
      setCopiado(true);
    } catch {
      setErro("Não deu para copiar. Selecione o texto e copie pelo teclado.");
    }
  };

  // tocar no trecho respondido: leva até a original e pisca a borda
  // #998 (item 2): se ela é mais antiga do que as que estão na tela, busca até ela e vai (antes só avisava)
  const destacar = useCallback((mid: string) => {
    setDestacada(mid);
    setTimeout(() => setDestacada((d) => (d === mid ? null : d)), 1600);
  }, []);
  const irAte = useCallback(async (mid: string, piscar = true): Promise<"ok" | "erro" | "sumiu" | "outra"> => {
    const meu = ++pedidoDeIr.current;
    setAlvo(null);
    const el = listaRef.current?.querySelector<HTMLElement>(`[data-msg-id="${mid}"]`);
    if (el) {
      el.scrollIntoView?.({ block: "center", behavior: "smooth" });
      if (piscar) destacar(mid);
      return "ok";
    }
    setCarregandoAntigas(true);
    try {
      let r = await trazerAntigas(mid);
      // uma conversa enorme vem em partes; e a página pedida antes desta pode já ter trazido a mensagem
      while (r.estado === "ok" && !r.novas.includes(mid) && cursorAntigas.current && meu === pedidoDeIr.current) r = await trazerAntigas(mid);
      if (meu !== pedidoDeIr.current) return "outra";
      if (r.novas.includes(mid) || msgsRef.current.some((m) => m.id === mid)) { setAlvo({ id: mid, destacar: piscar }); return "ok"; }
      return r.estado === "erro" ? "erro" : "sumiu";
    } finally {
      if (!rolandoAntigas.current && meu === pedidoDeIr.current) setCarregandoAntigas(false);
    }
  }, [trazerAntigas, destacar]);
  const aoIr = useCallback((r: "ok" | "erro" | "sumiu" | "outra") => {
    if (r === "erro") setErro("Não deu para carregar as mensagens antigas. Tente de novo.");
    else if (r === "sumiu") setAviso("Essa mensagem não está mais nesta conversa.");
  }, []);
  const irPara = (mid: string) => { void irAte(mid).then(aoIr); };
  // a mensagem buscada entrou na tela → vai direto (sem a rolagem animada, que passaria por centenas de mensagens)
  useEffect(() => {
    if (!alvo) return;
    const el = listaRef.current?.querySelector<HTMLElement>(`[data-msg-id="${alvo.id}"]`);
    if (!el) return;
    el.scrollIntoView?.({ block: "center" });
    if (alvo.destacar) destacar(alvo.id);
    setAlvo(null);
  }, [alvo, msgs, destacar]);

  const jaReagi = (m: MensagemWire, e: string) => !!euId && !!m.reacoes?.some((r) => r.emoji === e && r.quem.includes(euId));
  const menuDaMensagem = (m: MensagemWire, minha: boolean) => {
    const agora = Date.now();
    const meuWire = { autorTipo: m.autorTipo, autorId: m.autorId, createdAt: m.createdAt, apagadaEm: m.apagada ? m.createdAt : null, texto: m.texto, enquete: m.enquete, anexos: m.anexos };
    const todos = !!euId && podeApagarParaTodos(meuWire, euId, agora);
    return (
      <div ref={menuMsgRef} role="menu" aria-label="Ações da mensagem" data-menu-mensagem="" data-lado={minha ? "direita" : "esquerda"}
        style={{ top: posMenu?.top ?? 0, left: posMenu?.left ?? 0, maxHeight: posMenu?.maxH, visibility: posMenu ? "visible" : "hidden" }}
        className={`fixed z-[80] w-[248px] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-2xl p-1.5 ${VIDRO_POPOVER_SOLIDO}`}>
        {confirmaApagar ? (
          <div data-confirma-apagar="">
            <p className={`px-2.5 pb-1 pt-1.5 text-[13px] font-semibold ${TXT}`}>Apagar mensagem?</p>
            {todos && <button type="button" role="menuitem" autoFocus className={ITEM_MENU_PERIGO} onClick={() => void apagar(m, "todos")}><Trash2 className="h-4 w-4" aria-hidden /> Apagar para todos</button>}
            <button type="button" role="menuitem" autoFocus={!todos} className={ITEM_MENU_PERIGO} onClick={() => void apagar(m, "mim")}><Trash2 className="h-4 w-4" aria-hidden /> Apagar para mim</button>
            <button type="button" role="menuitem" className={ITEM_MENU} onClick={fecharMenuMsg}><X className="h-4 w-4" aria-hidden /> Cancelar</button>
          </div>
        ) : (
          <>
            {!m.apagada && (
              <div role="group" aria-label="Reagir" className="mb-1 flex justify-between border-b border-slate-900/[0.06] px-0.5 pb-1.5 dark:border-white/10">
                {REACOES.map((e) => {
                  const ja = jaReagi(m, e);
                  return (
                    <button key={e} type="button" onClick={() => void reagir(m, e)} aria-label={ja ? `Tirar a reação ${e}` : `Reagir com ${e}`} aria-pressed={ja}
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-[19px] transition-colors hover:bg-black/5 dark:hover:bg-white/10 ${ja ? MARCADA : ""}`}>{e}</button>
                  );
                })}
              </div>
            )}
            {!m.apagada && <button type="button" role="menuitem" autoFocus className={ITEM_MENU} onClick={() => responder(m)}><Reply className="h-4 w-4" aria-hidden /> Responder</button>}
            {/* #983 PR 2 (achado L): figurinha não tem texto para copiar */}
            {!m.apagada && m.texto && !figurinhasSoltas(m.texto).length && <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => void copiar(m)}><Copy className="h-4 w-4" aria-hidden /> Copiar texto</button>}
            {/* #988 (ideia 9): encaminhar para outra conversa. #998 (item 3): a enquete não — os votos são daquele grupo */}
            {!m.apagada && podeEncaminhar(m) && <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => { fecharMenuMsg(); setEncaminhando([m]); }}><Forward className="h-4 w-4" aria-hidden /> Encaminhar</button>}
            {/* #991 PR 2 (item 7): salvar para revisar depois (só eu vejo) */}
            {!m.apagada && m.autorTipo !== "sistema" && !m.id.startsWith(PREFIXO_ENVIANDO) && (m.salva
              ? <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => void salvar(m, false)}><BookmarkMinus className="h-4 w-4" aria-hidden /> Tirar dos salvos</button>
              : <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => void salvar(m, true)}><Bookmark className="h-4 w-4" aria-hidden /> Salvar</button>)}
            {/* #998 PR 2 (item 11): fixar no topo da conversa, para todos */}
            {!m.apagada && !m.id.startsWith(PREFIXO_ENVIANDO) && (fixada?.id === m.id
              ? <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => void fixarNoTopo(null)}><PinOff className="h-4 w-4" aria-hidden /> Desafixar do topo</button>
              : <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => void fixarNoTopo(m)}><Pin className="h-4 w-4" aria-hidden /> Fixar no topo</button>)}
            {/* #998 PR 2 (item 13): no grupo, quem já leu a minha mensagem */}
            {minha && !m.apagada && item.tipo === "grupo" && !m.id.startsWith(PREFIXO_ENVIANDO) && <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => { fecharMenuMsg(); setQuemLeu(m.id); }}><CheckCheck className="h-4 w-4" aria-hidden /> Quem leu</button>}
            {/* #991 (item 6): marcar esta e outras (encaminhar, copiar ou apagar de uma vez) */}
            {!m.apagada && <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => { fecharMenuMsg(); setConfirmaApagarSel(false); setSelecao([m.id]); }}><ListChecks className="h-4 w-4" aria-hidden /> Selecionar</button>}
            {/* #983: figurinha não se edita */}
            {minha && !!euId && podeEditar(meuWire, euId, agora) && !figurinhasSoltas(m.texto).length && <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => comecarEdicao(m)}><Pencil className="h-4 w-4" aria-hidden /> Editar</button>}
            <button type="button" role="menuitem" autoFocus={!!m.apagada} className={ITEM_MENU_PERIGO} onClick={() => setConfirmaApagar(true)}><Trash2 className="h-4 w-4" aria-hidden /> Apagar</button>
          </>
        )}
      </div>
    );
  };

  // ── enviar
  const subindo = anexos.some((a) => a.estado === "na_fila" || a.estado === "enviando");
  // `direto`: o texto de uma sugestão ou do "Dizer oi" (#968) — vai sem mexer no que está escrito no campo
  // `figurinha` (#983): o `direto` é uma figurinha — também não mexe no campo, mas pode ser a resposta a uma mensagem
  /** manda ao servidor a mensagem que já está na tela (tempId); deu errado → fica marcada "Não enviada" */
  // #991 PR 2: `extras` — os PDFs (item 13; sem legenda, o texto vai vazio e o servidor põe o "📎 nome") e as pessoas
  // marcadas com @ (item 8)
  const postar = useCallback(async (tempId: string, t: string, respondeAId?: string, extras?: { anexos?: AnexoWire[]; mencionados?: string[] }) => {
    try {
      const anx = extras?.anexos ?? [];
      const legenda = legendaDe({ texto: t, anexos: anx });
      const corpo = {
        texto: legenda, ...(respondeAId ? { respondeA: respondeAId } : {}),
        ...(anx.length ? { anexos: anx.map((a) => a.id) } : {}), ...(extras?.mencionados?.length ? { mencionados: extras.mencionados } : {}),
      };
      const r = await fetch(`/api/canal/${id}/mensagem`, { method: "POST", headers: H, body: JSON.stringify(corpo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.mensagem) throw new Error(j?.error || `status ${r.status}`);
      setMsgs((m) => confirmarEnviada(m, tempId, j.mensagem as MensagemWire));
      onMudou();
    } catch (e) {
      setFalhou((f) => new Set(f).add(tempId));
      setAgenteDigitando(false);
      setErro(mensagemDeErro(e, "a mensagem não foi enviada"));
    }
  }, [id, onMudou]);

  const enviar = useCallback(async (direto?: string, figurinha = false) => {
    if (!direto && editando) { void salvarEdicao(); return; }
    // conversa com agente: o PDF foi para a base dele (o pedido "Leia o que anexei…" continua). Com pessoa e no grupo
    // (#991 PR 2, item 13), o PDF vai junto da mensagem, como cartão que abre
    const comAgente = item.tipo === "agente";
    const prontos = direto || comAgente ? [] : anexos.flatMap((a) => (a.estado === "guardado" && a.anexo ? [a.anexo] : []));
    const guardados = direto || !comAgente ? [] : anexos.filter((a) => a.estado === "guardado").map((a) => a.nome);
    const t = (direto ?? (prontos.length && !texto.trim() ? textoSemLegenda(prontos) : mensagemComAnexos(texto.trim(), guardados))).trim();
    if (!t || (!direto && subindo) || !euId) return;
    // #991 PR 2 (item 8): só quem foi escolhido na lista do @ e continua com o @Nome no texto
    const mencionados = direto ? [] : [...new Set(escolhidos.current.filter((p) => p.tipo === "pessoa" && t.toLowerCase().includes(`@${p.nome.toLowerCase()}`)).map((p) => p.id))];
    // #986 (achado V): passou do limite → avisa e o texto FICA no campo (antes ia embora e a rota recusava)
    if (t.length > MAX_TEXTO_MENSAGEM) { setErro(textoLimite()); return; }
    const tempId = `${PREFIXO_ENVIANDO}${Date.now()}`;
    // #978 PR 2 (item 7): a resposta leva o trecho da mensagem respondida (o sugerido/"Dizer oi" nunca é resposta)
    const resp = direto && !figurinha ? null : respondendo;
    const respondeA = resp ? { id: resp.id, autorId: resp.autorId, autorNome: resp.autorId === euId ? "Você" : resp.autorNome ?? "Alguém", ...trechoDaMensagem(resp) } : null;
    const temp: MensagemWire = { id: tempId, canalId: id, autorTipo: "humano", autorId: euId, texto: t, mencoes: [], createdAt: new Date().toISOString(), autorNome: eu?.nome ?? "Você", autorAvatar: eu?.avatar ?? null, ...(respondeA ? { respondeA } : {}),
      ...(prontos.length ? { anexos: prontos } : {}), ...(mencionados.length ? { mencionados } : {}) };
    setMsgs((m) => [...m, temp]); setErro(null); setNovasAoAbrir(0);
    if (!direto) { setPreparando(false); setTexto(""); anexos.forEach(soltarPrevia); setAnexos([]); guardarRascunho(id, ""); setRespondendo(null); escolhidos.current = []; setMencao(null); }
    if (figurinha) setRespondendo(null);
    if (item.tipo === "agente") setAgenteDigitando(true);
    await postar(tempId, t, resp?.id, { anexos: prontos, mencionados });
  }, [anexos, texto, subindo, euId, eu, id, item.tipo, respondendo, editando, salvarEdicao, postar]);

  // #988 (ideia 9): encaminhar = mandar o mesmo texto para outra conversa (o mesmo POST de sempre)
  // #991 (item 4): para até 5 conversas de uma vez, cada uma com as mensagens na ordem e a nota no fim; devolve as que
  // falharam (a janela fica aberta só com elas, para tentar de novo)
  // #998 (item 3): a que tem PDF leva o arquivo — o servidor o libera na outra conversa (sem mandar o arquivo de novo)
  const encaminhar = async (destinos: Destino[], mensagens: MensagemWire[], nota: string): Promise<Destino[]> => {
    const corpos = mensagens.map((m) => (m.anexos?.length ? { texto: legendaDe(m), encaminhar: { canalId: id, mensagemId: m.id } } : { texto: m.texto }));
    const falharam: Destino[] = [];
    await Promise.all(destinos.map(async (d) => {
      try {
        for (const corpo of nota ? [...corpos, { texto: nota }] : corpos) {
          const r = await fetch(`/api/canal/${d.id}/mensagem`, { method: "POST", headers: H, body: JSON.stringify(corpo) });
          if (!r.ok) throw new Error(`status ${r.status}`);
        }
      } catch { falharam.push(d); }
    }));
    const foram = destinos.filter((d) => !falharam.includes(d));
    if (foram.length) { setAviso(textoFeito(mensagens.length > 1 ? "Encaminhadas" : "Encaminhada", foram)); onMudou(); }
    return falharam;
  };

  // #991 (item 6): a seleção — tocar marca/desmarca; sem nenhuma marcada, sai; Esc sai
  const podeSelecionar = (m: MensagemWire) => m.autorTipo !== "sistema" && !m.apagada && !m.id.startsWith(PREFIXO_ENVIANDO);
  const alternarSel = (mid: string) => {
    setConfirmaApagarSel(false);
    setSelecao((s) => { if (!s) return s; const n = s.includes(mid) ? s.filter((x) => x !== mid) : [...s, mid]; return n.length ? n : null; });
  };
  const sairDaSelecao = useCallback(() => { setSelecao(null); setConfirmaApagarSel(false); }, []);
  useEffect(() => {
    if (!selecao) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector('[aria-modal="true"]')) sairDaSelecao(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [selecao, sairDaSelecao]);
  const selecionadas = useMemo(() => (selecao ? msgs.filter((m) => selecao.includes(m.id) && !m.apagada) : []), [msgs, selecao]);
  const soMinhasSel = selecionadas.length > 0 && !!euId && selecionadas.every((m) => m.autorId === euId && m.autorTipo === "humano");
  const todosParaTodos = soMinhasSel && selecionadas.every((m) => podeApagarParaTodos({ autorTipo: m.autorTipo, autorId: m.autorId, createdAt: m.createdAt, apagadaEm: null }, euId!, Date.now()));
  const copiarSelecionadas = async () => {
    const textos = selecionadas.filter((m) => m.texto && !figurinhasSoltas(m.texto).length);
    if (!textos.length) { setErro("Figurinha não tem texto para copiar."); return; }
    try {
      if (!navigator.clipboard?.writeText) throw new Error("sem clipboard");
      await navigator.clipboard.writeText(textoDeVarias(textos.map((m) => ({ ...m, texto: textoLegivel(m.texto) })), (m) => (m.autorId === euId ? eu?.nome ?? "Você" : m.autorNome ?? "Alguém")));
      setCopiado(true); sairDaSelecao();
    } catch {
      setErro("Não deu para copiar. Selecione o texto e copie pelo teclado.");
    }
  };
  // #991 PR 2 (achado 16): todas de uma vez, num pedido só (antes ia uma por uma, esperando cada uma)
  const apagarSelecionadas = async (para: "mim" | "todos") => {
    const lista = selecionadas;
    sairDaSelecao();
    if (!lista.length) return;
    const ids = new Set(lista.map((m) => m.id));
    if (respondendo && ids.has(respondendo.id)) setRespondendo(null);
    if (editando && ids.has(editando.m.id)) cancelarEdicao();
    const antes = msgsRef.current;
    setMsgs((xs) => (para === "mim" ? xs.filter((x) => !ids.has(x.id)) : xs.map((x) => (ids.has(x.id) ? { ...x, apagada: true, texto: "", reacoes: undefined } : x))));
    try {
      const r = await fetch(`/api/canal/${id}/apagar-varias`, { method: "POST", headers: H, body: JSON.stringify({ ids: [...ids], para }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || `status ${r.status}`);
      for (const nova of (j?.mensagens ?? []) as MensagemWire[]) setMsgs((xs) => trocarMensagem(xs, nova));
      setFixada((f) => (f && ids.has(f.id) ? null : f));
      setAviso(lista.length === 1 ? "Mensagem apagada" : `${lista.length} mensagens apagadas`);
      onMudou();
    } catch (e) {
      setMsgs(antes);
      setErro(mensagemDeErro(e, lista.length === 1 ? "não deu pra apagar a mensagem" : "não deu pra apagar as mensagens"));
    }
  };
  const fecharAviso = useCallback(() => setAviso(null), []);

  // #988 (ideia 6): a seta ↑ no campo vazio edita a minha última mensagem (como no Slack e no Discord)
  const editarAUltima = (): boolean => {
    if (!euId) return false;
    const agora = Date.now();
    const ult = [...msgsRef.current].reverse().find((x) => x.autorId === euId && x.autorTipo === "humano" && !x.apagada && !x.id.startsWith(PREFIXO_ENVIANDO)
      && !figurinhasSoltas(x.texto).length && podeEditar({ autorTipo: x.autorTipo, autorId: x.autorId, createdAt: x.createdAt, apagadaEm: null, texto: x.texto, enquete: x.enquete, anexos: x.anexos }, euId, agora));
    if (!ult) return false;
    comecarEdicao(ult);
    return true;
  };

  // #986 (achado W): a que falhou → "Tentar de novo" manda o mesmo texto (com a mesma resposta) ou "Descartar"
  const tirarFalha = (tempId: string) => setFalhou((f) => { const n = new Set(f); n.delete(tempId); return n; });
  const tentarDeNovo = (m: MensagemWire) => {
    tirarFalha(m.id); setErro(null);
    if (item.tipo === "agente") setAgenteDigitando(true);
    void postar(m.id, m.texto, m.respondeA?.id, { anexos: m.anexos, mencionados: m.mencionados });
  };
  const descartar = (m: MensagemWire) => { tirarFalha(m.id); setMsgs((ms) => ms.filter((x) => x.id !== m.id)); };

  // #991 PR 2 (item 8): no grupo, "@" abre a lista de quem marcar
  const olharMencao = (v: string, cursor: number | null | undefined) => {
    if (item.tipo !== "grupo" || editando) { setMencao(null); return; }
    const m = mencaoNoCursor(v, cursor ?? v.length);
    setMencao(m); setMencaoAtiva(0);
  };
  const opcoesMencao = mencao ? filtrarMencionaveis(mencionaveis, mencao.busca) : [];
  const escolherMencao = (p: Mencionavel) => {
    const el = campoRef.current;
    const r = inserirMencao(texto, el?.selectionStart ?? texto.length, p.nome);
    escolhidos.current = [...escolhidos.current.filter((x) => x.id !== p.id), p];
    setMencao(null);
    aoDigitar(r.valor, false);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange?.(r.cursor, r.cursor); });
  };
  const aoDigitar = (v: string, olhar = true) => {
    setTexto(v);
    if (olhar) olharMencao(v, campoRef.current?.selectionStart);
    // #978 PR 2: o texto em edição não vira rascunho (o rascunho de antes volta ao terminar)
    if (!editando) guardarRascunho(id, v);
    const agora = Date.now();
    if (item.tipo !== "agente" && deveAvisarDigitando(ultimoDigitando.current, agora, v)) {
      ultimoDigitando.current = agora;
      void fetch(`/api/canal/${id}/digitando`, { method: "POST" }).catch(() => undefined);
    }
  };

  // #983: tocou na figurinha, enviou (a janelinha fecha; o que estava escrito no campo continua lá)
  const mandarFigurinha = (e: EmojiAgente) => { setEmojisAbertos(false); void enviar(codigoNoTexto(e), true); };
  // #978 (item 6): o emoji entra onde o cursor está; a janelinha fecha clicando fora ou com Esc
  const porEmoji = (e: string) => {
    const el = campoRef.current;
    const ini = el?.selectionStart ?? texto.length, fim = el?.selectionEnd ?? texto.length;
    aoDigitar(texto.slice(0, ini) + e + texto.slice(fim));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange?.(ini + e.length, ini + e.length); });
  };
  useEffect(() => {
    if (!emojisAbertos) return;
    const fora = (e: MouseEvent) => { if (!emojisRef.current?.contains(e.target as Node)) setEmojisAbertos(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setEmojisAbertos(false); };
    document.addEventListener("mousedown", fora); window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); window.removeEventListener("keydown", esc); };
  }, [emojisAbertos]);

  // #991 PR 2 (item 13): com pessoa e no grupo, cada PDF sobe para a conversa (com a barrinha); com agente, para a base dele
  const subir = (chave: string, arquivo: File, edicao?: Edicao) => {
    const mudar = (x: Partial<AnexoTela>) => setAnexos((xs) => xs.map((a) => (a.chave === chave ? { ...a, ...x } : a)));
    mudar(edicao ? { estado: "na_fila", porcento: 0, erro: undefined, anexo: undefined } : { estado: "enviando", porcento: 0, erro: undefined });
    // #998 PR 2 (item 9): a foto é reduzida antes de subir; o ✕ vale também nesse meio-tempo
    let cancelada = false;
    let cancelar = () => { cancelada = true; };
    const parar = () => cancelar();
    subidas.current.set(chave, parar);
    const mandar = (arq: File, medidas?: { largura: number; altura: number; mini?: string }) => {
      if (cancelada) throw new Error("cancelado");
      const s = subirAnexo(id, arq, (porcento) => mudar({ porcento }), medidas);
      cancelar = s.cancelar;
      return s.promessa;
    };
    const vai = ehPdf(arquivo) ? mandar(arquivo) : prepararFoto(arquivo, edicao && edicaoUtil(edicao)).then(async (f) => {
      if (edicao) {
        // a tela mostra a foto já girada ou cortada; só depois ela sobe
        if (cancelada || !anexosRef.current.some((a) => a.chave === chave)) throw new Error("cancelado");
        anexosRef.current.filter((a) => a.chave === chave).forEach(soltarPrevia);
        mudar({ previa: URL.createObjectURL(f.arquivo), bytes: f.arquivo.size });
        await new Promise((ok) => setTimeout(ok, ESPERA_EDICAO_MS));
        if (cancelada) throw new Error("cancelado");
        mudar({ estado: "enviando" });
      }
      const anexo = await mandar(f.arquivo, { largura: f.largura, altura: f.altura, mini: f.mini });
      // #1026 (item 8): quem envia vê esta cópia, em vez de baixar de volta a foto que acabou de subir
      guardarCopia(anexo.id, f.arquivo);
      return anexo;
    });
    vai.then((anexo) => mudar({ estado: "guardado", anexo, bytes: anexo.bytes }))
      .catch((e: Error) => { if (e.message !== "cancelado") mudar({ estado: "erro", erro: e.message === "Não subiu" ? "Não subiu" : e.message }); })
      // editou no meio da subida: quem está no mapa já é a subida nova
      .finally(() => { if (subidas.current.get(chave) === parar) subidas.current.delete(chave); });
  };
  const anexar = async (lista: File[]) => {
    const { pdfs, recusados } = separarArquivos(lista);
    const base = Date.now();
    if (item.tipo !== "agente") {
      // #998 PR 2 (item 9): com pessoas, PDF e foto (com agente, continua só o PDF: vai para a base dele)
      const vao = lista.filter((f) => ehPdf(f) || pareceFoto(f)), fora = lista.filter((f) => !vao.includes(f));
      if (fora.length) setErro(`Por aqui vão PDF e foto: ${fora.map((f) => f.name).join(", ")} ficou de fora.`);
      const cabem = Math.max(0, ANEXOS_POR_MENSAGEM - anexos.length);
      if (vao.length > cabem) setErro(`Até ${ANEXOS_POR_MENSAGEM} arquivos por mensagem.`);
      const novos: AnexoTela[] = vao.slice(0, cabem).map((f, i) => ({ chave: `${base}-${i}`, nome: f.name, bytes: f.size, arquivo: f,
        ...(ehPdf(f) ? {} : { previa: URL.createObjectURL(f) }),
        ...(ehPdf(f) && f.size > ANEXO_MAX_BYTES ? { estado: "erro" as const, erro: "Maior que 20 MB" } : { estado: "na_fila" as const }) }));
      setAnexos((xs) => [...xs, ...novos]);
      for (const n of novos) if (n.estado === "na_fila") subir(n.chave, n.arquivo!);
      const foto = novos.find(ehFotoDaBandeja);
      if (foto) { setFotoGrande(foto.chave); setPreparando(true); }
      return;
    }
    if (recusados.length) setErro(`Por aqui vai PDF: ${recusados.map((f) => f.name).join(", ")} ficou de fora.`);
    if (!pdfs.length) return;
    const novos = pdfs.map((f, i) => ({ chave: `${base}-${i}`, nome: f.name, bytes: f.size, estado: "na_fila" as EstadoEnvio }));
    setAnexos((xs) => [...xs, ...novos]);
    const r = await enviarLote(pdfs, { aoMudar: (i, estado) => setAnexos((xs) => xs.map((a) => (a.chave === novos[i].chave ? { ...a, estado } : a))) });
    if (r === "nao_logado") { setAnexos([]); setErro("Entre na sua conta para anexar arquivos."); }
  };
  const fotosParaEnviar = anexos.filter(ehFotoDaBandeja);
  const vendoFotos = preparando && fotosParaEnviar.length > 0 && !selecao;
  const fecharPreparar = useCallback(() => setPreparando(false), []);
  useFecharNoVoltar(vendoFotos, fecharPreparar);
  const editarFoto = (chave: string, e: Edicao) => {
    const a = anexos.find((x) => x.chave === chave);
    if (!a?.arquivo) return;
    subidas.current.get(chave)?.();
    setAnexos((xs) => xs.map((x) => (x.chave === chave ? { ...x, edicao: e } : x)));
    subir(chave, a.arquivo, e);
  };
  // a foto grande vai do alto da conversa até o topo do campo (que cresce com a legenda e com a resposta)
  useLayoutEffect(() => {
    const piso = pisoRef.current;
    if (!vendoFotos || !piso) return;
    const medir = () => setAlturaPreparar(piso.offsetTop);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir);
    if (piso.parentElement) ro.observe(piso.parentElement);
    if (listaRef.current) ro.observe(listaRef.current);
    return () => ro.disconnect();
  }, [vendoFotos]);
  // o que ficou atrás das fotos não recebe o foco do teclado
  useEffect(() => {
    if (!vendoFotos) return;
    const atras: Element[] = [];
    for (let el = pisoRef.current?.previousElementSibling; el; el = el.previousElementSibling) if (!el.hasAttribute("inert")) { el.setAttribute("inert", ""); atras.push(el); }
    return () => atras.forEach((el) => el.removeAttribute("inert"));
  }, [vendoFotos]);
  useEffect(() => {
    if (!vendoFotos) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && !emojisAbertos && !document.querySelector('[aria-modal="true"]')) setPreparando(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [vendoFotos, emojisAbertos]);
  const tirarAnexo = (chave: string) => {
    // tirou a que estava grande → fica a do lado
    if (chave === fotoGrande) { const i = fotosParaEnviar.findIndex((a) => a.chave === chave); setFotoGrande((fotosParaEnviar[i + 1] ?? fotosParaEnviar[i - 1])?.chave ?? null); }
    subidas.current.get(chave)?.(); anexos.filter((a) => a.chave === chave).forEach(soltarPrevia); setAnexos((xs) => xs.filter((a) => a.chave !== chave));
  };
  const tentarAnexoDeNovo = (chave: string) => { const a = anexos.find((x) => x.chave === chave); if (a?.arquivo && (a.previa !== undefined || a.arquivo.size <= ANEXO_MAX_BYTES)) subir(chave, a.arquivo, a.edicao); };
  // trocou de conversa ou fechou: as subidas que ainda iam são canceladas
  const anexosRef = useRef(anexos);
  anexosRef.current = anexos;
  useEffect(() => { const s = subidas.current; return () => { for (const c of s.values()) c(); s.clear(); anexosRef.current.forEach(soltarPrevia); }; }, [id]);

  // #991 PR 2 (item 7): veio das Salvas → assim que a mensagem estiver na tela, vai até ela
  useEffect(() => {
    if (!irParaMensagem || carregando) return;
    void irAte(irParaMensagem).then(aoIr); // #998: mais antiga do que as que estão na tela → busca até ela
    onIrParaFeito?.();
  }, [irParaMensagem, carregando, msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── derivados
  // #991 PR 2 (item 8): os nomes que ficam em destaque depois de um @ (só no grupo)
  const nomesMencao = useMemo(() => (item.tipo === "grupo" ? [...mencionaveis.map((p) => p.nome), ...(eu?.nome ? [eu.nome] : [])] : []), [item.tipo, mencionaveis, eu?.nome]);
  const agenteRespondeuEm = useMemo(() => msgs.filter((m) => m.autorTipo === "agente").at(-1)?.createdAt ?? null, [msgs]);
  // #972: o agente digitando já leu o que eu mandei — ✓✓ desde já (antes o ✓✓ só vinha com a resposta)
  const agenteLeuEm = agenteDigitando ? new Date().toISOString() : agenteRespondeuEm;
  // #972: quem está digitando aparece com a foto ao lado dos três pontinhos, como nas mensagens (antes ficava o vazio)
  const ultimoAgente = useMemo(() => msgs.filter((m) => m.autorTipo === "agente").at(-1) ?? null, [msgs]);
  // #983 PR 2: o selo do dia grudado no alto aparece enquanto rola e some ~1,5s depois de parar
  useEffect(() => {
    const lista = listaRef.current;
    if (!lista) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const marcar = (esconder: boolean) => {
      // #986 (achado P): o selo gruda a `top` dele MAIS o espaço interno da lista (16px em produção) — o limite de 9px
      // nunca batia e o selo não sumia. E se a linha "N mensagens novas" está logo embaixo, ele some na hora.
      const topo = lista.getBoundingClientRect().top + (parseFloat(getComputedStyle(lista).paddingTop) || 0);
      const novas = lista.querySelector<HTMLElement>("[data-novas]")?.getBoundingClientRect().top;
      lista.querySelectorAll<HTMLElement>("[data-dia]").forEach((d) => {
        const cima = d.getBoundingClientRect().top;
        const grudado = lista.scrollTop > 0 && cima <= topo + (parseFloat(getComputedStyle(d).top) || 0) + 10;
        const cobreNovas = novas !== undefined && Math.abs(novas - cima) < 36;
        d.dataset.escondido = grudado && (esconder || cobreNovas) ? "sim" : "";
      });
    };
    const aoRolarDia = () => { marcar(false); clearTimeout(t); t = setTimeout(() => marcar(true), DIA_SOME_MS); };
    lista.addEventListener("scroll", aoRolarDia, { passive: true });
    // #986 (achado P): ao abrir, a conversa já pode estar parada com o selo grudado (sem rolar depois)
    t = setTimeout(() => marcar(true), DIA_SOME_MS);
    return () => { lista.removeEventListener("scroll", aoRolarDia); clearTimeout(t); };
  }, [id, carregando]);
  const msgDoMenu = menuMsg ? msgs.find((x) => x.id === menuMsg) : undefined;
  // #988: a busca não esconde as outras mensagens (perdia-se o que estava em volta) — ela acha, e as setas pulam
  // #998 (item 2): e procura na conversa TODA — o servidor diz quais são os achados que ainda não estão na tela
  const [remotos, setRemotos] = useState<string[]>([]);
  const [procurando, setProcurando] = useState(false);
  useEffect(() => {
    const q = termo.trim();
    setRemotos([]);
    if (!buscando || !q || !cursorAntigas.current) { setProcurando(false); return; }
    let vivo = true;
    setProcurando(true);
    const t = setTimeout(async () => {
      const r = await fetch(`/api/canal/${id}/buscar?q=${encodeURIComponent(q)}`).catch(() => null);
      const j = r?.ok ? await r.json().catch(() => null) : null;
      if (!vivo) return;
      setProcurando(false);
      if (Array.isArray(j?.ids)) setRemotos(j.ids);
      else setErro("Não deu para buscar nas mensagens antigas. Tente de novo.");
    }, ESPERA_BUSCA_MS);
    return () => { vivo = false; clearTimeout(t); };
  }, [id, buscando, termo]);
  const achados = useMemo(() => {
    if (!buscando || !termo.trim()) return [];
    const naTela = new Set(msgs.map((m) => m.id));
    return [...remotos.filter((x) => !naTela.has(x)), ...filtrarMensagens(msgs, termo).map((m) => m.id)];
  }, [msgs, buscando, termo, remotos]);
  const posFoco = focoBusca ? achados.indexOf(focoBusca) : -1;
  const achado = posFoco >= 0 ? posFoco : achados.length - 1;
  const emFoco = achados[achado] ?? null;
  useEffect(() => {
    if (!emFoco) return;
    setFocoBusca(emFoco);
    void irAte(emFoco, false).then((r) => {
      if (r === "sumiu") setRemotos((xs) => xs.filter((x) => x !== emFoco));
      else aoIr(r);
    });
  }, [emFoco, irAte, aoIr]);
  useEffect(() => {
    marcarBusca(listaRef.current, achados, buscando ? termo : "");
    return () => marcarBusca(null, [], "");
  }, [achados, termo, buscando]);
  const pularAchado = (passo: number) => { if (achados.length) setFocoBusca(achados[(achado + passo + achados.length) % achados.length]!); };
  const grupos = useMemo(() => agruparPorDia(msgs, new Date()), [msgs]);
  const statusBase = textoDoStatus(item.tipo, agenteDigitando, pessoaDigitando?.nome ?? null, item.vistoEm, new Date(), item.saiuEm);
  // #968 PR 2: no topo, o agente diz o que faz (no lugar do "online" de sempre) e o grupo diz quem está nele; o
  // "digitando…" continua valendo mais. Na janelinha da Sala de Estudos (semCabecalho) fica como era.
  const status = semCabecalho || agenteDigitando || pessoaDigitando ? statusBase
    : item.tipo === "agente" ? item.papel ?? statusBase
    : item.tipo === "grupo" ? textoDoGrupo(item.membros, item.pessoasNoGrupo, item.agentesNoGrupo)
    : statusBase;
  const online = item.tipo === "pessoa" && estaOnline(item.vistoEm, Date.now(), item.saiuEm);
  const inicioNovas = useMemo(() => (buscando || !euId ? null : primeiraNova(msgs, euId, novasAoAbrir)), [msgs, euId, novasAoAbrir, buscando]);

  return (
    // #991 (item 10): arrastar um PDF para cima da conversa anexa (a faixa "Solte aqui para enviar" aparece)
    <div className="relative flex h-full min-h-0 flex-col"
      onDragEnter={(e) => { if (temArquivos(e.dataTransfer?.types)) { e.preventDefault(); setArrastando(true); } }}
      onDragOver={(e) => { if (temArquivos(e.dataTransfer?.types)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; if (!arrastando) setArrastando(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastando(false); }}
      onDrop={(e) => { if (!temArquivos(e.dataTransfer?.types)) return; e.preventDefault(); setArrastando(false); void anexar([...(e.dataTransfer.files ?? [])]); }}>
      {arrastando && (
        <div data-soltar-aqui="" aria-hidden className="pointer-events-none absolute inset-2 z-[70] flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-cyan-500 bg-white/90 text-cyan-800 backdrop-blur-sm dark:border-cyan-300 dark:bg-[#0b1220]/90 dark:text-cyan-100">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-cyan-500/15 dark:bg-cyan-300/15"><FileUp className="h-7 w-7" /></span>
          <p className="text-[16px] font-bold">Solte aqui para enviar</p>
          <p className={`text-[12px] ${TXT_2}`}>{item.tipo === "agente" ? "Por aqui vai PDF" : "PDF ou foto"}</p>
        </div>
      )}
      {semCabecalho ? (status && <div className={`shrink-0 px-3 pt-1.5 text-[12px] ${agenteDigitando || pessoaDigitando ? "text-blue-600 dark:text-cyan-300" : TXT_MUDO}`}>{status}</div>) : (
      <header className="flex min-h-[60px] items-center gap-3 border-b border-white/40 px-3 py-2 dark:border-white/10">
        {onVoltar && (
          <button type="button" onClick={onVoltar} aria-label="Voltar" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10 ${TXT}`}><ChevronLeft className="h-6 w-6" aria-hidden /></button>
        )}
        {item.tipo === "agente"
          ? <AgentAvatar src={item.avatar} nome={item.titulo} size={40} agentId={item.chave} decorativa />
          : <span className="relative shrink-0">{item.tipo === "grupo" ? <AvatarGrupo membros={item.membros} agentes={item.agentesNoGrupo} tam={40} /> : <AvatarPessoa src={item.avatar} nome={item.titulo} chave={item.chave} tam={40} />}{online && <BolinhaOnline tam={11} />}</span>}
        {/* #998 PR 2 (item 12): no grupo, tocar no nome mostra quem está nele */}
        <div className={`min-w-0 flex-1 ${item.tipo === "grupo" ? "relative rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/10" : ""}`}>
          {item.tipo === "grupo" && <button type="button" data-abrir-grupo="" onClick={() => setVendoGrupo(true)} aria-label={`Informações do grupo ${item.titulo}`} className="absolute inset-0 z-[1] rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500" />}
          <div className={`truncate font-semibold ${TXT}`}>{item.titulo}</div>
          {status && <div data-status="" className={`truncate text-[12px] ${agenteDigitando || pessoaDigitando ? "text-blue-600 dark:text-cyan-300" : online ? "text-emerald-700 dark:text-emerald-300" : TXT_MUDO}`}>{status}</div>}
        </div>
        {/* #963 PR 2 (item 11): buscar, ver perfil e o menu */}
        <div className={`flex shrink-0 items-center gap-0.5 ${TXT_2}`}>
          <button type="button" onClick={() => (buscando ? fecharBusca() : setBuscando(true))} aria-label="Buscar na conversa" title="Buscar na conversa" aria-pressed={buscando} className={BOTAO_TOPO}>
            <Search className="h-[18px] w-[18px]" />
          </button>
          {item.tipo === "pessoa" && (
            <button type="button" onClick={() => { lembrarConversaAberta(item.id); abrirPerfil(item.chave); }} aria-label={`Ver o perfil de ${item.titulo}`} title="Ver perfil" className={BOTAO_TOPO}>
              <UserRound className="h-[18px] w-[18px]" />
            </button>
          )}
          {onSilenciar && (
            <div ref={menuRef} className="relative">
              <button type="button" onClick={() => setMenuAberto((v) => !v)} aria-label="Mais opções" title="Mais opções" aria-haspopup="menu" aria-expanded={menuAberto} className={BOTAO_TOPO}>
                <MoreVertical className="h-[18px] w-[18px]" />
              </button>
              {menuAberto && (
                <div role="menu" className={`absolute right-0 top-full z-30 mt-1 w-[220px] rounded-2xl p-1.5 ${VIDRO_POPOVER_SOLIDO}`}>
                  <button type="button" role="menuitem" autoFocus className={`flex min-h-[40px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[13px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 ${TXT}`}
                    onClick={async () => { setMenuAberto(false); await onSilenciar(!item.silenciada); }}>
                    {item.silenciada ? <><Bell className="h-4 w-4" /> Reativar notificações</> : <><BellOff className="h-4 w-4" /> Silenciar conversa</>}
                  </button>
                  <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => { setMenuAberto(false); setVendoArquivos(true); }}><FolderOpen className="h-4 w-4" /> Arquivos da conversa</button>
                  {onFixar && (
                    <button type="button" role="menuitem" className={`flex min-h-[40px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[13px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 ${TXT}`}
                      onClick={async () => { setMenuAberto(false); await onFixar(!item.fixada); }}>
                      {item.fixada ? <><PinOff className="h-4 w-4" /> Desafixar</> : <><Pin className="h-4 w-4" /> Fixar conversa</>}
                    </button>
                  )}
                  {onArquivar && (
                    <button type="button" role="menuitem" className={ITEM_MENU}
                      onClick={async () => { setMenuAberto(false); await onArquivar(!item.arquivada); }}>
                      {item.arquivada ? <><ArchiveRestore className="h-4 w-4" /> Desarquivar</> : <><Archive className="h-4 w-4" /> Arquivar conversa</>}
                    </button>
                  )}
                  {onApagarConversa && (confirmaConversa ? (
                    <div data-confirma-conversa="" className="mt-1 border-t border-slate-900/[0.06] pt-1 dark:border-white/10">
                      <p className={`px-2.5 pb-1 pt-1 text-[12px] ${TXT_2}`}>Apagar a conversa{item.tipo === "grupo" ? "" : ` com ${item.titulo}`}? Some só para você.</p>
                      <button type="button" role="menuitem" autoFocus className={ITEM_MENU_PERIGO}
                        onClick={async () => { setMenuAberto(false); await onApagarConversa(); }}><Trash2 className="h-4 w-4" /> Apagar</button>
                      <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => setConfirmaConversa(false)}><X className="h-4 w-4" /> Cancelar</button>
                    </div>
                  ) : (
                    <button type="button" role="menuitem" className={ITEM_MENU_PERIGO} onClick={() => setConfirmaConversa(true)}><Trash2 className="h-4 w-4" /> Apagar conversa</button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </header>
      )}

      {buscando && !semCabecalho && (
        // #988 PR 2 (item 12): o Esc fecha a busca de qualquer lugar dela (o campo, as setas ou o X)
        <div data-busca-conversa="" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fecharBusca(); } }}
          className="flex shrink-0 items-center gap-2 border-b border-white/40 px-3 py-2 dark:border-white/10">
          <input autoFocus id="mensagens-buscar-na-conversa" name="buscar-na-conversa" autoComplete="off" value={termo} onChange={(e) => { setTermo(e.target.value); setFocoBusca(null); }}
            onKeyDown={(e) => {
              // #988: o Esc é da barra inteira (logo acima); Enter vai para o achado anterior (mais antigo); Shift+Enter, para o seguinte
              if (e.key === "Enter") { e.preventDefault(); pularAchado(e.shiftKey ? 1 : -1); }
            }}
            placeholder="Buscar nesta conversa" aria-label="Buscar nesta conversa" className={`h-9 min-w-0 flex-1 rounded-full px-3.5 text-[13px] outline-none ${VIDRO_INPUT}`} />
          {termo.trim() && <span role="status" className={`shrink-0 text-[12px] tabular-nums ${TXT_MUDO}`}>{procurando && !achados.length ? "Buscando…" : textoAchado(achado, achados.length)}</span>}
          {/* #988: as setas pulam entre os achados (↑ mais antigo, ↓ mais recente), sem esconder o resto da conversa */}
          {termo.trim() && achados.length > 0 && <>
            <button type="button" onClick={() => pularAchado(-1)} aria-label="Achado anterior" title="Anterior (Enter)" className={`${BOTAO_TOPO} h-9 w-9 ${TXT_2}`}><ChevronUp className="h-4 w-4" /></button>
            <button type="button" onClick={() => pularAchado(1)} aria-label="Próximo achado" title="Próximo (Shift+Enter)" className={`${BOTAO_TOPO} h-9 w-9 ${TXT_2}`}><ChevronDown className="h-4 w-4" /></button>
          </>}
          <button type="button" onClick={fecharBusca} aria-label="Fechar a busca" className={`${BOTAO_TOPO} h-9 w-9 ${TXT_2}`}><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* #998 PR 2 (item 11): a mensagem fixada, para todos — tocar vai até ela; desafixar é no menu da mensagem */}
      {fixada && (
        <button type="button" data-fixada="" onClick={() => irPara(fixada.id)} aria-label={`Ir para a mensagem fixada: ${textoDaPrevia(fixada.texto)}`}
          className="flex min-h-[44px] shrink-0 items-center gap-2.5 border-b border-white/40 bg-cyan-600/[0.09] px-3 py-1 text-left transition-colors hover:bg-cyan-600/[0.15] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan-500 dark:border-white/10 dark:bg-cyan-300/[0.09] dark:hover:bg-cyan-300/[0.15]">
          <span aria-hidden className="h-8 w-[3px] shrink-0 rounded-full bg-cyan-600 dark:bg-cyan-300" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] font-semibold leading-4 text-cyan-800 dark:text-cyan-200">Fixada por {fixada.porId && fixada.porId === euId ? "você" : fixada.porNome}</span>
            <span className={`block truncate text-[13px] leading-[18px] ${TXT}`}>{textoDaPrevia(fixada.texto)}</span>
          </span>
          <ChevronRight className={`h-4 w-4 shrink-0 ${TXT_2}`} aria-hidden />
        </button>
      )}

      {/* #988 PR 2 (item 14): nada desta área (o ↓, os avisos) sai por cima do topo quando ela fica baixa */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
      {/* #988 (ideia 5): a internet caiu — avisa no alto; some sozinho quando volta */}
      {semConexao && (
        <div data-sem-conexao="" role="status" className="absolute inset-x-3 top-2 z-30 flex items-center justify-center gap-2 rounded-full bg-amber-100 px-3 py-1.5 text-[12px] font-semibold text-amber-900 shadow-sm ring-1 ring-amber-300/70 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-400/40">
          <WifiOff className="h-3.5 w-3.5" aria-hidden /> Sem conexão. Tentando de novo…
        </div>
      )}
      <div ref={listaRef} data-conversa-rolagem="" onScroll={aoRolar} className="h-full overflow-y-auto px-3 py-2" style={ESMAECER_BORDAS}>
      <div ref={conteudoRef}>
        {carregando && <p className={`py-6 text-center text-sm ${TXT_MUDO}`}>Abrindo a conversa…</p>}
        {!carregando && !msgs.length && !erro && (
          item.tipo === "agente" ? (
            // #968 PR 2 (item 9): o agente se apresenta e sugere por onde começar — tocar numa sugestão envia
            <div data-vazia-agente="" className={`flex flex-col items-center gap-2 text-center ${semCabecalho ? "py-4" : "py-8"}`}>
              <AgentAvatar src={item.avatar} nome={item.titulo} size={semCabecalho ? 56 : 88} agentId={item.chave} decorativa />
              <h3 className={`mt-1 ${semCabecalho ? "text-base" : "text-lg"} font-bold ${TXT}`}>{apresentacaoDoAgente(item.titulo)}</h3>
              {item.papel && <p className={`max-w-[360px] text-sm ${TXT_2}`}>{item.papel}. Por onde começamos?</p>}
              <div className="mt-2 flex w-full max-w-[360px] flex-col gap-2">
                {sugestoesDoAgente(item.titulo).map((s) => (
                  <button key={s} type="button" data-sugestao="" disabled={!euId} onClick={() => { void enviar(s); }}
                    className={`min-h-[44px] rounded-2xl border border-cyan-700/30 px-4 py-2 text-left text-sm font-medium transition-colors hover:bg-cyan-700/10 disabled:opacity-50 dark:border-cyan-300/30 dark:hover:bg-cyan-300/10 ${TXT}`}>{s}</button>
                ))}
              </div>
            </div>
          ) : item.tipo === "pessoa" ? (
            // #968 PR 2 (item 10): a pessoa e um botão para quebrar o gelo
            <div data-vazia-pessoa="" className={`flex flex-col items-center gap-2 text-center ${semCabecalho ? "py-4" : "py-8"}`}>
              {/* na janelinha da Sala de Estudos (semCabecalho) tudo menor */}
              <AvatarPessoa src={item.avatar} nome={item.titulo} chave={item.chave} tam={semCabecalho ? 56 : 88} />
              <h3 className={`mt-1 ${semCabecalho ? "text-base" : "text-lg"} font-bold ${TXT}`}>{textoPessoaSemConversa(item.titulo)}</h3>
              <button type="button" disabled={!euId} onClick={() => { void enviar(TEXTO_DIZER_OI); }}
                className="mt-2 flex min-h-[44px] items-center rounded-full bg-cyan-700 px-6 text-sm font-semibold text-white transition-colors hover:bg-cyan-800 disabled:opacity-50 dark:hover:bg-cyan-600">Dizer oi</button>
            </div>
          ) : (
            <p className={`py-6 text-center text-sm ${TXT_2}`}>Nenhuma mensagem ainda.</p>
          )
        )}
        {grupos.map((g) => (
          <section key={g.dia}>
            {/* #963: o dia gruda no topo enquanto a conversa rola (como no WhatsApp), em vez de sair cortado por baixo do cabeçalho */}
            {/* #972: fundo sólido com sombra — parado no alto ao rolar, o vidro deixava a letra da mensagem aparecer por baixo */}
            {/* #983 PR 2: grudado no alto, o selo some quando a conversa para de rolar (como no WhatsApp) — antes ele ficava por
                cima do texto da primeira mensagem */}
            <div data-dia="" className="pointer-events-none sticky top-2 z-10 my-3 flex justify-center transition-opacity duration-300 data-[escondido=sim]:opacity-0"><span data-selo-dia="" className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-slate-600 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.25)] ring-1 ring-slate-900/[0.06] dark:bg-[#1a2540] dark:text-slate-300 dark:shadow-[0_2px_10px_-2px_rgba(0,0,0,0.7)] dark:ring-white/10">{g.dia}</span></div>
            {g.msgs.map((m, i) => {
              if (m.autorTipo === "sistema") return <p key={m.id} className={`my-2 text-center text-[12px] ${TXT_MUDO}`}>{m.texto}</p>;
              // #988 (ideia 7): o bloco da mesma pessoa (uma pausa de 5 min ou a linha "novas" começa outro)
              const anterior = g.msgs[i - 1], seguinte = g.msgs[i + 1];
              const primeira = !continuaBloco(anterior, m) || m.id === inicioNovas;
              const ultima = !continuaBloco(m, seguinte) || seguinte?.id === inicioNovas;
              const minha = m.autorId === euId;
              const enviandoEsta = m.id.startsWith(PREFIXO_ENVIANDO);
              return (
                <Fragment key={m.id}>
                  {m.id === inicioNovas && (
                    // #968 PR 2 (item 11): onde começam as que eu ainda não tinha lido
                    <div data-novas="" role="separator" aria-label={textoNovas(novasAoAbrir)} className="my-3 flex items-center gap-3">
                      <span className="h-px flex-1 bg-cyan-700/30 dark:bg-cyan-300/30" />
                      <span className="rounded-full bg-cyan-700/10 px-3 py-1 text-[11px] font-bold text-cyan-800 dark:bg-cyan-300/10 dark:text-cyan-200">{textoNovas(novasAoAbrir)}</span>
                      <span className="h-px flex-1 bg-cyan-700/30 dark:bg-cyan-300/30" />
                    </div>
                  )}
                  {(() => { const bolha = (
                  <Bolha m={m} minha={minha} primeiraDaSequencia={primeira} ultimaDaSequencia={ultima} mostrarNome={item.tipo === "grupo"} erro={falhou.has(m.id)}
                    tique={euId ? tique(m, euId, { tipo: item.tipo, lidoAte: outroLidoAte, agenteRespondeuEm: agenteLeuEm }) : null}
                    eu={euId} destacada={destacada === m.id || emFoco === m.id} onIrPara={irPara}
                    nomesMencao={nomesMencao} onAbrirAnexo={(a) => setVendo({ a, ...(a.tipo === "foto" ? { fotos: fotosDasMensagens(msgs, euId) } : {}) })} onVotar={m.enquete ? (op) => void votar(m, op) : undefined}
                    onResponder={enviandoEsta || m.apagada ? undefined : () => responder(m)}
                    onToqueDuplo={enviandoEsta || m.apagada ? undefined : () => { if (!jaReagi(m, "❤️")) void reagir(m, "❤️"); }}
                    onAbrirMenu={m.id.startsWith(PREFIXO_ENVIANDO) ? undefined : () => { setConfirmaApagar(false); setMenuMsg((x) => (x === m.id ? null : m.id)); }}
                    onSegurar={() => { setConfirmaApagar(false); setMenuMsg(m.id); }}
                    onTentarDeNovo={falhou.has(m.id) ? () => tentarDeNovo(m) : undefined}
                    onDescartar={falhou.has(m.id) ? () => descartar(m) : undefined}
                    onReagir={m.id.startsWith(PREFIXO_ENVIANDO) ? undefined : (e) => void reagir(m, e)}
                    menuAberto={menuMsg === m.id} />);
                  if (!selecao) return bolha;
                  // #991 (item 6): na seleção, tocar na linha marca/desmarca (os gestos da bolha ficam parados)
                  if (!podeSelecionar(m)) return <div className="pointer-events-none pl-7 opacity-60">{bolha}</div>;
                  const sel = selecao.includes(m.id);
                  return (
                    <div role="checkbox" aria-checked={sel} tabIndex={0} data-selecionavel="" data-selecionada={sel ? "sim" : undefined}
                      aria-label={`Selecionar: ${previaDaResposta(textoDaPrevia(m.texto))}`}
                      onClick={() => alternarSel(m.id)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); alternarSel(m.id); } }}
                      className={`-mx-3 flex cursor-pointer select-none items-center gap-2 px-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500/60 ${sel ? "bg-cyan-500/10 dark:bg-cyan-300/10" : "hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"}`}>
                      <span aria-hidden className={`mt-2 flex h-5 w-5 shrink-0 items-center justify-center self-center rounded-full border-2 ${sel ? "border-cyan-500 bg-cyan-500 text-white dark:border-cyan-300 dark:bg-cyan-300 dark:text-slate-900" : "border-slate-400 dark:border-white/40"}`}>
                        {sel && <Check className="h-3 w-3" strokeWidth={3} />}
                      </span>
                      <div className="pointer-events-none min-w-0 flex-1">{bolha}</div>
                    </div>
                  ); })()}
                </Fragment>
              );
            })}
          </section>
        ))}
        {/* #963: os três pontinhos também quando é uma PESSOA digitando — no fim da conversa, onde a gente está olhando */}
        {(agenteDigitando || pessoaDigitando) && (
          <div data-digitando-bolha="" className="mt-3 flex items-end gap-2">
            <span data-foto-digitando="" className="flex w-8 shrink-0">
              {agenteDigitando
                ? item.tipo === "agente"
                  ? <AgentAvatar src={item.avatar} nome={item.titulo} size={32} agentId={item.chave} />
                  : ultimoAgente && <AgentAvatar src={ultimoAgente.autorAvatar} nome={ultimoAgente.autorNome ?? ultimoAgente.autorId} size={32} agentId={ultimoAgente.autorId} />
                : item.tipo === "pessoa"
                  ? <AvatarPessoa src={item.avatar} nome={item.titulo} chave={item.chave} tam={32} />
                  : pessoaDigitando && <AvatarPessoa src={null} nome={pessoaDigitando.nome} chave={pessoaDigitando.nome} tam={32} />}
            </span>
            <span className={`rounded-2xl rounded-bl-md px-3.5 py-2.5 ${VIDRO_BOLHA}`}><TresPontos /></span></div>
        )}
        <div ref={fimRef} />
      </div>
      </div>
      {/* #998 (item 2): buscando as antigas — flutua no alto, para a conversa não pular quando aparece e some */}
      {!semConexao && (carregandoAntigas || erroAntigas) && (
        <div data-antigas="" className="pointer-events-none absolute inset-x-3 top-2 z-20 flex justify-center">
          {carregandoAntigas
            ? <span role="status" className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-600 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.25)] ring-1 ring-slate-900/[0.06] dark:bg-[#1a2540] dark:text-slate-300 dark:ring-white/10">Carregando mensagens antigas…</span>
            : <button type="button" onClick={() => void carregarAntigas()} className="pointer-events-auto min-h-[40px] rounded-full bg-white px-4 text-[12px] font-semibold text-cyan-800 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.25)] ring-1 ring-slate-900/[0.08] transition-colors hover:bg-slate-50 dark:bg-[#1a2540] dark:text-cyan-200 dark:ring-white/10 dark:hover:bg-[#22304f]">Não deu para carregar as antigas. Tentar de novo</button>}
        </div>
      )}
      {/* #978 (item 1): lendo lá em cima — a seta leva ao fim e conta as que chegaram */}
      {!noFim && (
        <button type="button" data-ir-fim="" onClick={irParaOFim} aria-label={novasAbaixo ? `Ir para o fim: ${textoNovasAbaixo(novasAbaixo)}` : "Ir para o fim"}
          className="absolute bottom-3 right-3 z-20 flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full bg-white px-2.5 text-[12px] font-semibold text-cyan-800 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/[0.08] transition-colors hover:bg-slate-50 dark:bg-[#1a2540] dark:text-cyan-200 dark:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.7)] dark:ring-white/10 dark:hover:bg-[#22304f]">
          {novasAbaixo > 0 && <span>{textoNovasAbaixo(novasAbaixo)}</span>}
          <ArrowDown className="h-4 w-4" aria-hidden />
        </button>
      )}
      {/* #991 PR 2 (achado 19): fica 4,5 s e não some com o mouse ou o dedo em cima */}
      {aviso && <AvisoCurto data-aviso-curto="" texto={aviso} onSumir={fecharAviso} className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2" />}
      {copiado && (
        <div role="status" data-copiado="" className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-slate-900/90 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.45)] dark:bg-white/95 dark:text-slate-900">
          Copiado
        </div>
      )}
      </div>

      {/* #983 PR 2 (achados D/G): o menu da mensagem flutua por cima de tudo (fora da lista, para não empurrar as mensagens
          nem ser cortado pelo vidro da conversa) */}
      {msgDoMenu && createPortal(menuDaMensagem(msgDoMenu, msgDoMenu.autorId === euId), document.body)}
      {encaminhando && (
        <Encaminhar texto={encaminhando.length === 1 ? textoComFoto(encaminhando[0]) : `${encaminhando.length} mensagens`}
          foto={encaminhando.length === 1 && primeiraFoto(encaminhando[0]) ? { canalId: id, id: primeiraFoto(encaminhando[0])! } : undefined} canalAtual={id} onFechar={() => setEncaminhando(null)}
          onEnviar={async (ds, { nota }) => { const f = await encaminhar(ds, encaminhando, nota); if (!f.length) sairDaSelecao(); return f; }} />
      )}
      <div ref={pisoRef} aria-hidden />
      {erro && <Aviso texto={erro} onFechar={fecharErro} fixo={erroAoAbrir} className="mx-3 mb-1 mt-2" />}
      {/* #991 PR 2 (item 13): a bandeja com um cartão por PDF (antes: uma linha "📎 nome · pronto") */}
      {/* #1026 PR 2: com as fotos grandes na tela, na bandeja ficam só os PDFs */}
      {vendoFotos && (
        <PrepararFotos altura={alturaPreparar} fotos={fotosParaEnviar.map((a) => ({ ...a, semEdicao: a.arquivo?.type === "image/gif" }))} atual={fotoGrande} cabeMais={anexos.length < ANEXOS_POR_MENSAGEM}
          onAtual={setFotoGrande} onFechar={fecharPreparar} onTirar={tirarAnexo} onTentarDeNovo={tentarAnexoDeNovo} onMais={() => fotoRef.current?.click()}
          onGirar={(chave) => editarFoto(chave, girar(anexos.find((a) => a.chave === chave)?.edicao))}
          onCortar={(chave, corte) => editarFoto(chave, { giro: anexos.find((a) => a.chave === chave)?.edicao?.giro ?? 0, corte })}
          inteira={(chave) => { const a = anexos.find((x) => x.chave === chave); return a?.arquivo ? fotoInteira(a.arquivo, a.edicao?.giro ?? 0) : Promise.reject(new Error("sem foto")); }}
          onMover={(chave, alvo) => setAnexos((xs) => mudarOrdem(xs, ehFotoDaBandeja, chave, alvo))} />
      )}
      {!selecao && <BandejaAnexos anexos={vendoFotos ? anexos.filter((a) => !ehFotoDaBandeja(a)) : anexos} onVerFoto={(chave) => { setFotoGrande(chave); setPreparando(true); }} onTirar={tirarAnexo} onTentarDeNovo={item.tipo === "agente" ? undefined : tentarAnexoDeNovo} />}
      {quemLeu && <QuemLeu canalId={id} mensagemId={quemLeu} onFechar={fecharQuemLeu} />}
      {vendoArquivos && <ArquivosDaConversa canalId={id} onAbrir={(a, fotos) => setVendo({ a, fotos })} onFechar={fecharArquivos} />}
      {vendoGrupo && <InfoGrupo canalId={id} eu={euId} onFechar={fecharGrupo} onSaiu={() => { setVendoGrupo(false); onSaiuDoGrupo?.(); }}
        onMudou={(g: DadosGrupo) => {
          onMudou();
          setMencionaveis((xs) => [...g.pessoas.filter((p) => p.id !== euId).map((p) => ({ tipo: "pessoa" as const, id: p.id, nome: p.nome, avatar: p.avatar })), ...xs.filter((x) => x.tipo === "agente")]);
        }} />}
      {vendo && <VerAnexo canalId={id} a={vendo.a} fotos={vendo.fotos} onFechar={fecharAnexo} />}
      {criandoEnquete && <NovaEnquete onFechar={() => setCriandoEnquete(false)} onEnviar={criarEnquete} />}
      {/* #991 (item 6): na seleção, a barra de baixo troca o campo: Encaminhar, Copiar e Apagar (só as minhas) */}
      {selecao ? (
        <div role="toolbar" aria-label="Mensagens selecionadas" data-barra-selecao=""
          className="flex min-h-[60px] items-center gap-1.5 border-t border-white/40 px-3 pt-2 dark:border-white/10" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          {confirmaApagarSel ? (
            <div data-confirma-apagar-sel="" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <p className={`mr-auto text-[13px] font-semibold ${TXT}`}>{selecionadas.length === 1 ? "Apagar 1 mensagem?" : `Apagar ${selecionadas.length} mensagens?`}</p>
              {todosParaTodos && <button type="button" autoFocus onClick={() => void apagarSelecionadas("todos")} className={BOTAO_SEL_PERIGO}>Para todos</button>}
              <button type="button" autoFocus={!todosParaTodos} onClick={() => void apagarSelecionadas("mim")} className={BOTAO_SEL_PERIGO}>Para mim</button>
              <button type="button" onClick={() => setConfirmaApagarSel(false)} className={`${BOTAO_SEL} ${TXT_2}`}>Cancelar</button>
            </div>
          ) : (<>
            <button type="button" onClick={sairDaSelecao} aria-label="Sair da seleção" title="Sair da seleção (Esc)" className={`${BOTAO_TOPO} ${TXT_2}`}><X className="h-5 w-5" /></button>
            <span role="status" className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${TXT}`}>{selecionadas.length === 1 ? "1 selecionada" : `${selecionadas.length} selecionadas`}</span>
            <button type="button" onClick={() => setEncaminhando(selecionadas.filter(podeEncaminhar))} disabled={!selecionadas.some(podeEncaminhar)} aria-label="Encaminhar as selecionadas" title="Encaminhar" className={`${BOTAO_SEL} ${TXT}`}>
              <Forward className="h-[18px] w-[18px]" aria-hidden /><span className="hidden sm:inline">Encaminhar</span>
            </button>
            <button type="button" onClick={() => void copiarSelecionadas()} aria-label="Copiar as selecionadas" title="Copiar" className={`${BOTAO_SEL} ${TXT}`}>
              <Copy className="h-[18px] w-[18px]" aria-hidden /><span className="hidden sm:inline">Copiar</span>
            </button>
            {soMinhasSel && (
              <button type="button" onClick={() => setConfirmaApagarSel(true)} aria-label="Apagar as selecionadas" title="Apagar" className={BOTAO_SEL_PERIGO}>
                <Trash2 className="h-[18px] w-[18px]" aria-hidden /><span className="hidden sm:inline">Apagar</span>
              </button>
            )}
          </>)}
        </div>
      ) : (<>
      {/* #978 PR 2: respondendo a uma mensagem / editando a minha — o aviso fica em cima do campo, com o X para desistir */}
      {(respondendo || editando) && (
        <div data-respondendo={respondendo ? "" : undefined} data-editando={editando ? "" : undefined}
          className="mx-3 mt-2 flex items-center gap-2 rounded-2xl border-l-4 border-cyan-600 bg-cyan-700/[0.06] py-1.5 pl-3 pr-1 dark:border-cyan-300 dark:bg-white/[0.06]">
          {editando ? <Pencil className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden /> : <Reply className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden />}
          {/* #1026 (item 3): respondendo a uma foto → a miniatura */}
          {respondendo && !editando && primeiraFoto(respondendo) && <MiniaturaFoto key={respondendo.id} canalId={id} id={primeiraFoto(respondendo)!} />}
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-cyan-800 dark:text-cyan-200">
              {editando ? "Editando mensagem" : `Respondendo a ${respondendo!.autorId === euId ? "você" : respondendo!.autorNome ?? "alguém"}`}
            </p>
            <p className={`truncate text-[13px] ${TXT_2}`}>{previaDaResposta(textoDaPrevia(editando ? editando.m.texto : textoComFoto(respondendo!)))}</p>
          </div>
          <button type="button" onClick={() => (editando ? cancelarEdicao() : setRespondendo(null))} aria-label={editando ? "Cancelar a edição" : "Cancelar a resposta"}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}><X className="h-4 w-4" aria-hidden /></button>
        </div>
      )}
      <form
        className="relative flex items-end gap-2 px-3 pt-2"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        onSubmit={(e) => { e.preventDefault(); void enviar(); }}
      >
        <input ref={arquivoRef} type="file" accept="application/pdf" multiple hidden onChange={(e) => { void anexar([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <input ref={fotoRef} type="file" accept="image/*" multiple hidden data-entrada-foto="" onChange={(e) => { void anexar([...(e.target.files ?? [])]); e.target.value = ""; }} />
        {/* #1026 PR 2 (item 13): no celular, a câmera separada da galeria ("Foto" abria só a galeria) */}
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden data-entrada-camera="" onChange={(e) => { void anexar([...(e.target.files ?? [])]); e.target.value = ""; }} />
        {/* #998 PR 2 (item 9): o clipe abre "Foto" e "PDF"; no grupo, também "Enquete" (#991 PR 2). Com agente, só o PDF */}
        {item.tipo !== "agente" ? (
          <div className="relative shrink-0">
            <button type="button" onClick={() => setMenuClipe((v) => !v)} aria-label="Anexar" title={item.tipo === "grupo" ? "Mandar foto, PDF ou enquete" : "Mandar foto ou PDF"} aria-haspopup="menu" aria-expanded={menuClipe}
              className={`flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-white/70 text-slate-700 hover:bg-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white/85 dark:hover:bg-white/[0.12]`}><Paperclip className="h-[18px] w-[18px]" aria-hidden /></button>
            {menuClipe && (<>
              <div aria-hidden className="fixed inset-0 z-20" onClick={() => setMenuClipe(false)} />
              <div role="menu" aria-label="Anexar" data-menu-clipe="" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setMenuClipe(false); } }}
                className={`absolute bottom-full left-0 z-30 mb-2 w-[200px] rounded-2xl p-1.5 ${VIDRO_POPOVER_SOLIDO}`}>
                {telaDeToque() && <button type="button" role="menuitem" className={ITEM_MENU_FOTO} onClick={() => { setMenuClipe(false); cameraRef.current?.click(); }}><Camera className="h-4 w-4" aria-hidden /> Câmera</button>}
                <button type="button" role="menuitem" autoFocus className={telaDeToque() ? ITEM_MENU_FOTO : ITEM_MENU} onClick={() => { setMenuClipe(false); fotoRef.current?.click(); }}><ImageIcon className="h-4 w-4" aria-hidden /> {telaDeToque() ? "Galeria" : "Foto"}</button>
                <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => { setMenuClipe(false); arquivoRef.current?.click(); }}><FileUp className="h-4 w-4" aria-hidden /> PDF</button>
                {item.tipo === "grupo" && <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => { setMenuClipe(false); setCriandoEnquete(true); }}><BarChart3 className="h-4 w-4" aria-hidden /> Enquete</button>}
              </div>
            </>)}
          </div>
        ) : (
        <button type="button" onClick={() => arquivoRef.current?.click()} aria-label="Anexar PDF" title="Anexar PDF"
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white/70 text-slate-700 hover:bg-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white/85 dark:hover:bg-white/[0.12]`}><Paperclip className="h-[18px] w-[18px]" aria-hidden /></button>
        )}
        {/* na janelinha da Sala de Estudos (320px) o campo ficaria com 140px — ali o emoji fica com o teclado do aparelho */}
        {!semCabecalho && <div ref={emojisRef} className="shrink-0">
          <button type="button" onClick={() => setEmojisAbertos((v) => !v)} aria-label="Emojis" title="Emojis" aria-haspopup="dialog" aria-expanded={emojisAbertos}
            className={`flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-white/70 text-slate-700 hover:bg-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white/85 dark:hover:bg-white/[0.12]`}><Smile className="h-[18px] w-[18px]" aria-hidden /></button>
          {emojisAbertos && (
            <div role="dialog" aria-label="Emojis" data-emojis="" className={`absolute bottom-full left-3 z-30 mb-2 w-[308px] max-w-[calc(100vw-24px)] rounded-2xl p-2 ${VIDRO_POPOVER_SOLIDO}`}>
              {/* #981/#983: duas abas — os emojis de sempre e as figurinhas dos agentes (tocou, enviou) */}
              <div role="tablist" aria-label="Tipo de emoji" className="mb-1.5 grid grid-cols-2 gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
                {([["emojis", "Emojis"], ["figurinhas", "Figurinhas"]] as const).map(([k, rot]) => (
                  <button key={k} type="button" role="tab" aria-selected={abaEmojis === k} onClick={() => setAbaEmojis(k)}
                    className={`h-9 rounded-lg text-[13px] font-semibold transition-colors ${abaEmojis === k ? "bg-white text-cyan-800 shadow-sm dark:bg-cyan-400/20 dark:text-cyan-100" : `${TXT_2} hover:bg-black/5 dark:hover:bg-white/10`}`}>{rot}</button>
                ))}
              </div>
              {abaEmojis === "emojis" ? (
                <div role="tabpanel" aria-label="Emojis" className="grid grid-cols-6 justify-items-center gap-0.5">
                  {EMOJIS.map((e) => (
                    <button key={e} type="button" onClick={() => porEmoji(e)} aria-label={`Pôr ${e}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-[22px] transition-colors hover:bg-black/5 dark:hover:bg-white/10">{e}</button>
                  ))}
                </div>
              ) : (
                <div role="tabpanel" aria-label="Figurinhas dos agentes" data-figurinhas="" className="max-h-[min(340px,50vh)] space-y-2 overflow-y-auto overflow-x-hidden pr-0.5">
                  {editando ? (
                    <p className={`px-2 py-6 text-center text-[13px] ${TXT_2}`}>Termine de editar a mensagem para mandar uma figurinha.</p>
                  ) : AGENTES_EMOJI.map((a) => (
                    <div key={a.id} role="group" aria-label={a.nome}>
                      <p className={`px-1 pb-0.5 text-[11px] font-semibold ${TXT_2}`}>{a.nome}</p>
                      <div className="grid grid-cols-4 justify-items-center gap-1">
                        {EMOJIS_AGENTES.filter((e) => e.agente === a.id).map((e) => (
                          <button key={e.codigo} type="button" onClick={() => mandarFigurinha(e)} aria-label={`Mandar a figurinha ${e.rotulo}`} title={e.rotulo}
                            className="flex h-[68px] w-[68px] items-center justify-center rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/10"><Figurinha emoji={e} tam={60} grande /></button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {!editando && <p className={`pb-0.5 pt-1 text-center text-[11px] ${TXT_MUDO}`}>Toque para enviar</p>}
                </div>
              )}
            </div>
          )}
        </div>}
        <textarea
          ref={campoRef}
          value={texto}
          onChange={(e) => aoDigitar(e.target.value)}
          // #991 (item 10): Ctrl+V com um PDF (#998 PR 2: ou uma foto) copiado anexa (texto colado continua indo para o campo)
          onPaste={(e) => { const arqs = [...(e.clipboardData?.files ?? [])]; if (!arqs.length) return; e.preventDefault(); void anexar(arqs); }}
          onClick={(e) => olharMencao(texto, e.currentTarget.selectionStart)}
          onKeyDown={(e) => {
            // #991 PR 2 (item 8): com a lista do @ aberta, as setas escolhem, Enter/Tab põe e Esc fecha
            if (opcoesMencao.length && !e.nativeEvent.isComposing) {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setMencaoAtiva((i) => (i + (e.key === "ArrowDown" ? 1 : opcoesMencao.length - 1)) % opcoesMencao.length); return; }
              if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") { e.preventDefault(); escolherMencao(opcoesMencao[Math.min(mencaoAtiva, opcoesMencao.length - 1)]!); return; }
              if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setMencao(null); return; }
            }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void enviar(); }
            else if (e.key === "Escape" && (editando || respondendo)) { e.preventDefault(); if (editando) cancelarEdicao(); else setRespondendo(null); }
            else if (e.key === "ArrowUp" && !texto && !editando && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) { if (editarAUltima()) e.preventDefault(); }
          }}
          rows={1}
          id="mensagens-campo"
          name="mensagem"
          placeholder={anexos.length && item.tipo !== "agente" ? "Adicione uma legenda…" : "Mensagem"}
          aria-label="Mensagem"
          role={item.tipo === "grupo" ? "combobox" : undefined}
          aria-autocomplete={item.tipo === "grupo" ? "list" : undefined}
          aria-expanded={item.tipo === "grupo" ? opcoesMencao.length > 0 : undefined}
          aria-controls={opcoesMencao.length ? "mencao-lista" : undefined}
          aria-activedescendant={opcoesMencao.length ? idDaOpcaoMencao(Math.min(mencaoAtiva, opcoesMencao.length - 1)) : undefined}
          className={`max-h-40 min-h-[44px] flex-1 resize-none overflow-y-hidden rounded-3xl px-4 py-2.5 text-[15px] leading-6 outline-none ${VIDRO_INPUT} ${TXT}`}
        />
        {opcoesMencao.length > 0 && <PopupMencao opcoes={opcoesMencao} ativa={Math.min(mencaoAtiva, opcoesMencao.length - 1)} onEscolher={escolherMencao} onPassar={setMencaoAtiva} />}
        {/* #986 (achado V): perto do limite, o contador (vermelho quando passa) */}
        {texto.length >= CONTADOR_A_PARTIR && (
          <span data-contador="" aria-live="polite" className={`pointer-events-none absolute -top-4 right-16 rounded-full px-2 text-[11px] font-semibold ${texto.length > MAX_TEXTO_MENSAGEM ? "text-rose-600 dark:text-rose-300" : TXT_MUDO}`}>
            {texto.length.toLocaleString("pt-BR")}/{MAX_TEXTO_MENSAGEM.toLocaleString("pt-BR")}
          </span>
        )}
        <button type="submit" disabled={(!texto.trim() && !anexos.some((a) => a.estado === "guardado")) || subindo || texto.length > MAX_TEXTO_MENSAGEM} aria-label={editando ? "Salvar a edição" : "Enviar"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white disabled:bg-slate-300 disabled:text-slate-600 dark:bg-cyan-400 dark:text-slate-900 dark:disabled:bg-cyan-400/40 dark:disabled:text-slate-900/70">➤</button>
      </form>
      </>)}
    </div>
  );
}
