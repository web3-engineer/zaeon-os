"use client";

import { agenteOrquestra } from "@/lib/orquestra/catalogo";
import { useArmazemDaConta } from "@/lib/chat/contaNoNavegador";
import { useState, useRef, useEffect, useCallback } from "react";
import { BRAZILIAN_UNIVERSITIES } from "@/constants/universities";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import { useSession } from "next-auth/react";
import Image from "next/image";
import "@/src/i18n";

// --- IMPORTS ---
import { Navbar } from "@/components/main/navbar";
import { ChevronDown, Mic, MicOff, Code2, Building2, Loader2, Library, MessageCircle } from "lucide-react";
import { ConversasSlotContext } from "@/components/chat/ConversasSlot";
import { BlueprintsSlotContext } from "@/components/blueprint/BlueprintsSlot";
import ConversasDaSala from "@/components/chat/ConversasDaSala";
import { useEstudoFlag } from "@/components/estudo/useEstudoFlag";
import { useSidebarHover, focoDeTeclado } from "@/components/lab/useSidebarHover";
import { podeTerEstudos, ramosAbertos, type GrupoDaBarra } from "@/lib/lab/ramosDaBarra";
import { useAlturaDoRamo, useGrupoEmFoco } from "@/lib/lab/useRamosDaBarra";
import { useIsMobile, QUERY_CELULAR, QUERY_CELULAR_DEITADO } from "@/lib/ui/useIsMobile";
import { useFecharNoVoltar } from "@/lib/ui/useFecharNoVoltar";
import { emTelaCheia, pedirTelaCheia, sairTelaCheia, SAIDA_FOCO_MS, TOPO_SAIDA_FOCO_PX } from "@/lib/ui/telaCheia";
import { useTecladoAberto } from "@/lib/ui/useTecladoAberto";
import { EVT_PESQUISA_SALVA, contarPalavras } from "@/lib/onboarding/tutorialLab";
import RostoDaAba from "@/components/agents/avatar/RostoDaAba";
import SeletorDeAgente from "@/components/agents/SeletorDeAgente";
import OctaIcon from "@/components/octa/OctaIcon";
import { agenteChat, agentesDisponiveis, agenteValido, type AgenteChatId, agenteNaTela } from "@/lib/agents/chatAgentes";
import { avisarPersona } from "@/lib/research/zaeonEventos";
import { usePluginsChat } from "@/lib/plugins/chatPlugins";
import { usePresenca } from "@/components/agents/avatar/hooks";
import { EVT_ESTUDOS_ABA, abaEstudosAtual, abrirBiblioteca, abrirEstudo, irPraAbaEstudos, type AbaEstudos, type AbaEstudosAnunciada } from "@/lib/chat/conversasNav";
import { useMarketplaceNoLab } from "@/lib/ui/useMarketplaceNoLab";

// Ramo da árvore sob o nome da sala na sidebar: o da sala aberta cresce e rola; o da outra é curto.
// Larguras da sidebar: fechada = trilho de ícones; aberta = o conteúdo inteiro (que tem largura fixa).
const SIDEBAR_FECHADA = 54;
const SIDEBAR_ABERTA = 264;
// Ramo da árvore sob o nome da sala: espaçamentos FIXOS e independentes da largura da sidebar.
// O da sala aberta (lista completa) rola dentro do próprio teto; o da outra sala é curto.
// #938: o teto é o espaço que SOBRA na barra (--ramo-max, medido por useAlturaDoRamo), com um mínimo — a lista não
// encolhe até sumir. (O #936 deixava os grupos encolherem: em tela baixa um ficava por cima do outro e a lista da Aura
// mostrava só "+ Nova" e a busca.) Quando o mínimo não cabe, a barra rola.
const RAMO_ATIVO = "ml-4 pl-2 border-l border-slate-300 dark:border-white/10 max-h-[var(--ramo-max,min(46vh,420px))] min-h-0 flex flex-col text-slate-900 dark:text-white";
/** #936: `custom-scrollbar` e `no-scrollbar` são usadas aqui (sidebar, listas), mas só o Escritório definia as duas — no
 *  Laboratório saía a barra cinza do Windows, com setas. Aqui: fina, na cor da Zaeon; e escondida onde é no-scrollbar.
 *  #998: o desenho (cor do tema, sem setas) é o de app/globals.css; `scrollbar-width`/`scrollbar-color` só no Firefox — no
 *  Chrome novo elas DESLIGAM esse desenho, e a barra do sistema, com setas, voltava. */
const BARRAS_DE_ROLAGEM = `
.custom-scrollbar::-webkit-scrollbar { width: 8px; height: 8px; }
.custom-scrollbar::-webkit-scrollbar-thumb { border-width: 2px; }
@supports not selector(::-webkit-scrollbar) { .custom-scrollbar { scrollbar-width: thin; scrollbar-color: rgba(127,224,255,.3) transparent; } }
.no-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
.no-scrollbar::-webkit-scrollbar { display: none; }
`;
/**
 * #963: tela baixa no computador (o notebook de 1366×768 com o navegador aberto fica com ~630 px): o Laboratório sobe
 * (84 px em vez de 100 do topo) e desce até 24 px do pé — o quadro ganha altura e a barra lateral acompanha.
 */
// (as classes ficam escritas por inteiro no JSX — o Tailwind só gera o que lê literalmente: [@media(min-width:768px)_and_(max-height:720px)])
/** #963: o pé da lista da barra lateral esmaece (em vez de cortar um ícone ao meio) */
const ESMAECER_PE = {
  WebkitMaskImage: "linear-gradient(to bottom, #000 calc(100% - 14px), transparent 100%)",
  maskImage: "linear-gradient(to bottom, #000 calc(100% - 14px), transparent 100%)",
} as const;
const RAMO = "ml-4 pl-2 border-l border-slate-300 dark:border-white/10 max-h-[26vh] overflow-y-auto custom-scrollbar";

/**
 * Um ramo de conversas que abre/fecha na VERTICAL (altura + fade), sempre montado (o chat da sala
 * mantém o portal), e inerte quando fechado (nem clique nem Tab chegam nele).
 */
function Ramo({ aberto, children }: { aberto: boolean; children: React.ReactNode }) {
  return (
    <motion.div
      initial={false}
      animate={{ height: aberto ? "auto" : 0, opacity: aberto ? 1 : 0, marginTop: aberto ? -6 : -12 }}
      transition={{ type: "tween", duration: 0.24, ease: [0.22, 0.61, 0.36, 1] }}
      // #938: não encolhe — a altura da lista vem do --ramo-max (ver RAMO_ATIVO); data-ramo: medida por useAlturaDoRamo
      data-ramo=""
      className="flex shrink-0 flex-col overflow-hidden"
      {...(aberto ? {} : { inert: "" as any })}
      aria-hidden={!aberto}
    >
      {children}
    </motion.div>
  );
}
import dynamic from "next/dynamic";

const StudyRoomContent = dynamic(
  () => import("@/app/workstation/student/StudyRoomContent"),
  { ssr: false },
);
const ResearchesPage = dynamic(
  () => import("@/app/study-rooms/lounge/main-lounge/researches/page"),
  { ssr: false },
);
// A IDE do Octa Code (agente de código) — client-only: Monaco + runner no navegador.
const OctaIDE = dynamic(() => import("@/components/octa/OctaIDE"), { ssr: false });
// #934: a lista dos estudos na sidebar, de qualquer tela (o mesmo pedaço da Sala de Estudos nova)
const EstudosNaSidebar = dynamic(() => import("@/components/estudo/SalaEstudos").then((m) => m.EstudosNaSidebar), { ssr: false });
// Sala Projetos (Zaeon Code) — IDE agêntica. Auto-protegida (eligible interno).
const ProjectsContent = dynamic(
  () => import("@/app/research-lab/projects/ProjectsContent"),
  { ssr: false },
);
// Sala Escritório — os agentes como um lugar. `ssr: false` porque a cena é Three.js/R3F,
// que só existe no navegador (o EscritorioRoom já isola o OfficeScene, mas a sala inteira
// é client-only e não tem por que entrar no bundle de quem nunca abre a aba).
//
// ESTA LINHA FALTAVA. A aba existia, o botão existia, o componente existia — e o `<
// EscritorioRoom />` lá embaixo apontava pra um identificador que nunca foi importado.
// Em runtime isso é `undefined`, React levanta "Element type is invalid" e o usuário vê
// "Application error: a client-side exception has occurred". O `tsc` avisava
// (TS2304: Cannot find name 'EscritorioRoom'), mas next.config.mjs tem
// `typescript: { ignoreBuildErrors: true }` — então o build passou e o erro foi pro ar.
const EscritorioRoom = dynamic(
  () => import("@/components/office/EscritorioRoom"),
  { ssr: false },
);
// Escritório COWORKING (canal em tempo real, estilo Buzz; sem 3D). Entra no lugar do 3D quando
// NEXT_PUBLIC_ESCRITORIO_COWORK=1 (lib/canal/flags). Client-only (Pusher/Notification API).
const TutorialLab = dynamic(() => import("@/components/onboard/TutorialLab"), { ssr: false });
const TourSala = dynamic(() => import("@/components/onboard/TourSala"), { ssr: false });
const TourEscritorio = dynamic(() => import("@/components/onboard/TourEscritorio"), { ssr: false });
const SkinDoLab = dynamic(() => import("@/components/skins/SkinDoLab"), { ssr: false });
const OnboardingTema = dynamic(() => import("@/components/onboard/OnboardingTema"), { ssr: false });
const CoworkingCanal = dynamic(
  () => import("@/components/office/CoworkingCanal"),
  { ssr: false },
);
// Mensagens (P1): conversas estilo WhatsApp sobre os canais do Escritório (flag MENSAGENS, lida no servidor)
const Mensagens = dynamic(() => import("@/components/mensagens/Mensagens"), { ssr: false });

// ── Sidebar liquid-glass: estilo dos botões (mesma lógica das "pills") ──────────
// Vidro translúcido + borda suave + tint no hover; ativo = vidro colorido + ring + glow.
const NAV_BASE = "group flex items-center gap-3 p-2 rounded-2xl border backdrop-blur-md transition-all duration-300";
// CLARO: sidebar vidro-azul → ícones ociosos em cinza-azulado escuro (legíveis).
// ESCURO: sidebar cinza-quase-preto → ícones esmaecidos claros, sem fundo.
const NAV_IDLE = "bg-transparent border-transparent text-slate-500 hover:text-slate-900 hover:bg-blue-500/10 hover:border-blue-300/50 dark:text-white/45 dark:hover:text-white/90 dark:hover:bg-white/[0.07] dark:hover:border-white/10";
const NAV_ACTIVE: Record<string, string> = {
  purple: "bg-purple-500/15 dark:bg-purple-400/20 border-purple-400/50 text-purple-700 dark:text-purple-100 ring-1 ring-purple-400/40 shadow-[0_8px_24px_-8px_rgba(168,85,247,0.55)]",
  blue: "bg-blue-500/15 dark:bg-blue-400/20 border-blue-400/50 text-blue-700 dark:text-blue-100 ring-1 ring-blue-400/40 shadow-[0_8px_24px_-8px_rgba(59,130,246,0.55)]",
  emerald: "bg-emerald-500/15 dark:bg-emerald-400/20 border-emerald-400/50 text-emerald-700 dark:text-emerald-100 ring-1 ring-emerald-400/40 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.55)]",
  violet: "bg-violet-500/15 dark:bg-violet-400/20 border-violet-400/50 text-violet-700 dark:text-violet-100 ring-1 ring-violet-400/40 shadow-[0_8px_24px_-8px_rgba(139,92,246,0.55)]",
  cyan: "bg-gradient-to-r from-violet-500/20 to-cyan-500/20 border-cyan-400/50 text-cyan-700 dark:text-cyan-100 ring-1 ring-cyan-400/40 shadow-[0_8px_24px_-8px_rgba(34,211,238,0.55)]",
};
// Selecionado = pill preta/degradê (mesma cor do framework da Sala de Pesquisa),
// uniforme em claro e escuro — sem mais um arco-íris de cores por aba.
// Selecionado: no ESCURO = mesma pill branca-glass das abas da Sala de Estudos;
// no CLARO = charcoal acinzentado (tom do frame de pesquisa, não um preto chapado).
// Selecionado = pílula BRANCA-glass sobre a sidebar escura (o branco é só do ativo).
// CLARO: pill AZUL glossy (aba selecionada sobre o vidro-azul). ESCURO: pill branca-glass.
const NAV_ACTIVE_PILL =
  "bg-blue-500/20 text-blue-900 border-blue-400/60 ring-1 ring-blue-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_8px_18px_-8px_rgba(37,99,235,0.5)] dark:bg-white/[0.16] dark:text-white dark:border-white/30 dark:ring-white/10 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_8px_18px_-8px_rgba(0,0,0,0.6)]";
function navItem(active: boolean, accent: keyof typeof NAV_ACTIVE) {
  void accent; // accent mantido por compatibilidade; o ativo agora é sempre a pill preta
  return `${NAV_BASE} ${active ? NAV_ACTIVE_PILL : NAV_IDLE}`;
}
// O TRILHO (sidebar descansada): cada ícone na SUA pill (38 px, centrada nos 52 px de dentro); aberta, a pill estica com
// o nome. Só largura/margem/cor animam aqui — a largura da sidebar quem anima é o framer (nada de transition-all nela).
const pill = (aberta: boolean) => `shrink-0 overflow-hidden ${aberta ? "w-full" : "w-[38px]"}`;
// O "Marketplace" (a vitrine) é DESTACADO: degradê violeta→ciano mesmo em repouso.
const DESTAQUE = "bg-gradient-to-r from-violet-500/15 to-cyan-500/15 border-cyan-400/40 text-cyan-800 hover:border-cyan-400/70 dark:text-cyan-100 dark:border-cyan-300/30 shadow-[0_6px_16px_-8px_rgba(34,211,238,0.6)]";
// O agente do chat da Sala de Estudos (a foto e o nome na aba do chat).
const AGENTE_CHAT = { id: "aura", nome: "Aura" } as const;
/** O nome do item: some no trilho (a pill recorta, e a opacidade evita a lasquinha de texto na borda). */
function Rotulo({ v, children }: { v: boolean; children: React.ReactNode }) {
  return <span className={`min-w-0 truncate text-[13px] font-bold tracking-tight transition-opacity duration-200 ${v ? "opacity-100" : "opacity-0"}`}>{children}</span>;
}
import { startTour, getTour, nextTour, TOUR_STEPS } from "@/lib/onboarding/tour";
import { capabilities } from "@/lib/runtime/mode";
import { useLibraryFiles, type LibraryFile } from "@/lib/useLibraryFiles";
import { speakSequence as ttsSpeakSequence, stop as ttsStop } from "@/lib/voice/ttsController";
import { useTTS } from "@/lib/voice/useTTS";
import VoicePlayButton from "@/components/voice/VoicePlayButton";
import RichText from "@/components/research/RichText";
import { useWindowStore } from "@/lib/useWindowStore";

// --- ICONS ---
import {
  PlusIcon,
  ChevronRightIcon,
  BookmarkIcon,
  ClipboardIcon,
  SparklesIcon,
  TrashIcon,
  PaperAirplaneIcon,
  UserCircleIcon,
  ArrowPathIcon,
  CommandLineIcon,
  HeartIcon,
  CalculatorIcon,
  ArrowDownTrayIcon,
  PlayIcon,
  RocketLaunchIcon,
  XMarkIcon,
  ArrowsRightLeftIcon,
  BookOpenIcon,
  DocumentTextIcon,
  PlayCircleIcon,
  EyeIcon,
  PowerIcon,
  BeakerIcon,
  ChatBubbleLeftRightIcon,
  ShoppingBagIcon,
  ClipboardDocumentIcon,
  DocumentChartBarIcon,
  CheckBadgeIcon,
  LanguageIcon,
  PhotoIcon,
  LockClosedIcon,
  GlobeAltIcon,
  PencilSquareIcon,
  CloudArrowUpIcon,
  NewspaperIcon,
  AcademicCapIcon,
  ArrowUturnLeftIcon,
  Bars3Icon,
} from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { musica } from "@/lib/audio/musica";
import { LOUNGE_ROTA, MSG_FECHAR_TABLET, MSG_IA, MSG_LAB_PRONTO, cascaDoCelular, ehMsgAbrirEstudo, ehMsgIrProChat, pedeFoco, pedeTablet, pedeTutorial, tabletVivoLigado } from "@/lib/ui/loungeHub";
import { instalarMonitorIA } from "@/lib/ui/monitorIA";
import { onEnterSubmit } from "@/lib/ui/enterSubmit";
import { escritorioCowork } from "@/lib/canal/flags";
import { useMensagensResumo, abaMensagensBarrada } from "@/lib/mensagens/useMensagensResumo";
import { useTituloComNaoLidas } from "@/lib/mensagens/tituloAba";
import { EV_CONVERSA_NO_CELULAR } from "@/lib/mensagens/abrirConversa";
import { textoSelo } from "@/components/mensagens/ListaConversas";
import SeloNotificacoes from "@/components/notificacoes/SeloNotificacoes";
import { useNotificacoes } from "@/components/notificacoes/NotificacoesProvider";
import PublicarPesquisa from "@/components/estudos/PublicarPesquisa";
import { unifiedResearchRoom, resolveLabTab, isSubTab, projetosOn, type LabTab, type ResearchSubTab } from "@/lib/research/unifiedRoom";
import { EVT_ANEXAR, pdfDaBiblioteca } from "@/components/chat/useAnexoChat";
import { chatUnicoOn, pedidoDoLink, pedirAoChat } from "@/lib/chat/chatUnico";

// Sala de Pesquisa UNIFICADA (Estudos + Pesquisa, sub-abas Chat · Estudos · Pesquisas).
// NEXT_PUBLIC_* é embutida no build → constante de módulo. Off = layout atual intacto.
const UNIFIED = unifiedResearchRoom();
// Aba Projetos (Zaeon Code) escondida até o dono reativar (NEXT_PUBLIC_PROJETOS). Código preservado.
const PROJETOS = projetosOn();
// CHAT ÚNICO (lib/chat/chatUnico): a Sala de Pesquisa vira o MODO PESQUISA do chat da Aura. Off = layout de hoje.
const CHAT_UNICO = chatUnicoOn();

import NewsPanel from "@/components/research/NewsPanel";
import ProfilePanel from "@/components/research/ProfilePanel";
import { EVT_VER_PERFIL, idDoEvento, rotuloVoltarDoPerfil } from "@/lib/perfil/eventos";
import { EVT_ABRIR_PROJETO } from "@/lib/octa/ideNav";
import EditableProfile from "@/components/research/EditableProfile";
import MiniTourToast from "@/components/research/MiniTourToast";
import SavedCitationsSection from "./SavedCitationsSection";
import LibrarySavedFiles from "./LibrarySavedFiles";
import { useSavedCitations } from "@/lib/useSavedCitations";
import { applyCitationDrop } from "@/lib/citationInsert";
import { insertImageMarker, sanitizeFigureTitle } from "@/lib/imageInsert";
import { extractCitationBlock } from "@/lib/scholar/chatCitation";
import ResearchShell from "./ResearchShell";
import TccSugestoes from "@/components/tcc/TccSugestoes";
import { EVT_TCC_MUDOU, TCC_CROSS_ON, tccApi, type Revisao } from "@/lib/tcc/client";
import { mesmoConteudo } from "@/lib/tcc/secoes";
import ResearchReadingView from "./ResearchReadingView";
import AbntToolbar, { type BlocoAbnt } from "@/components/research/AbntToolbar";
import AbntPreview from "@/components/research/AbntPreview";
import { BLOCOS, insertBlock, cleanContent } from "@/lib/abntBlocks";
import AgentAvatar from "@/components/agents/AgentAvatar";
import { avatarPadraoDe } from "@/lib/agents/roster";

/** Rosto da Aura nas bolhas: o idle do avatar vivo quando existe (public/avatars), senão o placeholder. */
const AURA_IMG = avatarPadraoDe("aura") ?? "/agents/aura.png";

// --- COMPONENTS ---
import ResearchCardPDF from "@/components/ui/ResearchCardPDF";
import {
  ABNT_TEMPLATE,
  parseAbntMarkers,
  isEmptyOrTemplate,
  templateFor,
  buildDocFromDraft,
  type WorkType,
  type DraftFields,
} from "@/lib/abntTemplate";

// --- TYPES ---
interface StudyDoc {
  id: string;
  title: string;
  url: string;
  file?: File;
}

// --- UTILS ---
const generateSafeId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

const imageToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
  });
};

// --- SUB-COMPONENTS ---
const IosLoader = ({ status }: { status?: string }) => (
  <div className="flex flex-col items-center justify-center space-y-4 py-4">
    <div className="relative w-8 h-8">
      {[...Array(8)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute w-[2px] h-[8px] bg-black dark:bg-white rounded-full"
          style={{
            left: "50%",
            top: "30%",
            transformOrigin: "50% 180%",
            rotate: i * 45,
          }}
          animate={{ opacity: [0.1, 1, 0.1] }}
          transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.1 }}
        />
      ))}
    </div>
    {/* texto opcional — o load das salas mostra só o ícone + spinner, sem texto */}
    {status ? (
      <span className="text-[10px] font-black text-black dark:text-white uppercase tracking-[0.2em] animate-pulse">
        {status}
      </span>
    ) : null}
  </div>
);

const ActionButton = ({
  icon: Icon,
  label,
  onClick,
  colorClass = "text-black dark:text-white hover:text-cyan-500",
}: any) => (
  <div className="group relative flex flex-col items-center z-[50]">
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      className={`p-2 bg-slate-100 dark:bg-white/10 border border-slate-300 dark:border-white/20 rounded-full transition-all ${colorClass}`}
    >
      <Icon className="w-4 h-4" />
    </button>
    <span className="absolute -top-8 scale-0 group-hover:scale-100 transition-all bg-black dark:bg-white text-white dark:text-black text-[9px] px-2 py-1 rounded font-bold uppercase whitespace-nowrap z-[100] shadow-xl pointer-events-none">
      {label}
    </span>
  </div>
);

// 🔥 CHAT BUBBLE REDESENHADO (Avatar + Nome na Esquerda)
const ChatBubble = ({
  role,
  text,
  agentName,
  agentImg,
  userImg,
}: {
  role: string;
  text: string;
  agentName: string;
  agentImg: string;
  userImg?: string | null;
}) => {
  const isUser = role === "user";
  return (
    <div
      className={`flex w-full ${isUser ? "justify-end" : "justify-start"} mb-6`}
    >
      {!isUser && (
        <div className="flex flex-col items-start gap-1.5 mr-3 max-w-[85%]">
          <div className="flex items-center gap-2 px-1">
            <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-300 dark:border-white/20 shadow-sm flex items-center justify-center bg-white dark:bg-black shrink-0">
              <img
                src={agentImg}
                alt={agentName}
                className="w-full h-full object-cover"
                onError={(e) =>
                  (e.currentTarget.src = `https://ui-avatars.com/api/?name=${agentName}&background=random`)
                }
              />
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              {agentName}
            </span>
          </div>
          <div className="p-4 rounded-2xl rounded-tl-sm text-[13px] md:text-[14px] leading-relaxed shadow-sm font-medium bg-slate-100 dark:bg-white/10 text-black dark:text-white border border-slate-300 dark:border-white/20">
            <RichText text={text} />
          </div>
        </div>
      )}
      {isUser && (
        <div className="flex items-end gap-2 max-w-[85%]">
          <div className="p-4 rounded-2xl rounded-tr-sm text-[13px] md:text-[14px] leading-relaxed shadow-sm w-fit font-medium bg-cyan-600 text-white">
            <RichText text={text} />
          </div>
          <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 border border-slate-300 dark:border-white/20 shadow-sm flex items-center justify-center bg-white dark:bg-black mb-1">
            {userImg ? (
              <img
                src={userImg}
                alt="User"
                className="w-full h-full object-cover"
              />
            ) : (
              <UserCircleIcon className="w-5 h-5 text-black dark:text-white" />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// 🔥 COMPONENTE DE INPUT UNIFICADO (COM VOZ)
const ChatInput = ({
  value,
  onChange,
  onSend,
  isTyping,
  placeholder,
  lang = "pt-BR",
}: any) => {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = lang;

      recognitionRef.current.onresult = (event: any) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        onChange(transcript);
      };

      recognitionRef.current.onerror = () => setIsListening(false);
      recognitionRef.current.onend = () => setIsListening(false);
    }
  }, [lang, onChange]);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      onChange("");
      recognitionRef.current?.start();
      setIsListening(true);
    }
  };

  const handleSendClick = () => {
    if (isListening) toggleListening();
    onSend();
  };

  return (
    <div className="flex flex-col gap-2 w-full mt-2">
      <AnimatePresence>
        {isListening && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex justify-center items-center gap-2 mb-1"
          >
            <span className="w-1.5 h-1.5 bg-cyan-500 rounded-full animate-pulse" />
            <span className="text-[9px] font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-tighter">
              Ouvindo...
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex items-center gap-2 bg-white dark:bg-black/60 rounded-full border border-slate-300 dark:border-white/20 p-1.5 pl-4 focus-within:ring-2 focus-within:ring-cyan-500/30 transition-all shadow-sm">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onEnterSubmit(handleSendClick)}
          disabled={isTyping}
          placeholder={isListening ? "Fale agora..." : placeholder}
          className="flex-1 bg-transparent border-none outline-none text-[13px] text-black dark:text-white placeholder:text-slate-400"
        />
        <button
          onClick={toggleListening}
          disabled={isTyping}
          className={`w-9 h-9 rounded-full flex items-center justify-center transition-all shrink-0 ${isListening ? "bg-red-500/20 text-red-500 shadow-[0_0_10px_rgba(239,68,68,0.3)]" : "bg-slate-100 dark:bg-white/10 text-slate-500 hover:text-cyan-500"}`}
        >
          {isListening ? (
            <motion.div
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ repeat: Infinity, duration: 1 }}
            >
              <MicOff size={14} />
            </motion.div>
          ) : (
            <Mic size={14} />
          )}
        </button>
        <button
          onClick={handleSendClick}
          disabled={isTyping || !value.trim()}
          className="w-9 h-9 rounded-full bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white flex items-center justify-center shrink-0 transition-colors shadow-sm"
        >
          <PaperAirplaneIcon className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const MuralCard = ({
  post,
  currentUserEmail,
  onLike,
  onAddComment,
  onDeleteComment,
  showToast,
}: {
  post: any;
  currentUserEmail: string;
  onLike: (id: string) => void;
  onAddComment: (postId: string, text: string) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  showToast: (msg: string) => void;
}) => {
  const [isCommentOpen, setIsCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const isLiked = post.likes?.includes(currentUserEmail);
  const isPrivate = post.tags?.includes("private");

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="p-6 rounded-[32px] border-2 border-slate-300 dark:border-white/10 bg-white dark:bg-[#0f172a] shadow-xl flex flex-col gap-4 relative overflow-hidden text-left"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-300 dark:border-white/20 bg-slate-100 dark:bg-black flex items-center justify-center shrink-0">
          <img
            src={post.userImage || "/agents/aura.png"}
            alt={post.user}
            className="w-full h-full object-cover"
            onError={(e) =>
              (e.currentTarget.src = `https://ui-avatars.com/api/?name=${post.user}&background=random`)
            }
          />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2">
            <span className="text-sm font-black text-black dark:text-white truncate">
              {post.user}
            </span>
            {post.isSeed ? (
              <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/30">
                ledger
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                user
              </span>
            )}
            {isPrivate ? (
              <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30 flex items-center gap-1">
                <LockClosedIcon className="w-2.5 h-2.5" /> privado
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <GlobeAltIcon className="w-2.5 h-2.5" /> público
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-400 font-bold uppercase">
            {new Date(post.createdAt).toLocaleDateString()}
          </span>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-black text-black dark:text-white mb-2 leading-snug">
          {post.title}
        </h3>
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
          {post.content}
        </p>
      </div>

      {post.images && post.images.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-2">
          {post.images.map((img: string, i: number) => (
            <div
              key={i}
              className="rounded-xl overflow-hidden aspect-video border border-slate-300 dark:border-white/10 bg-black cursor-pointer hover:opacity-90 transition-opacity"
            >
              <img
                src={
                  img.startsWith("data:") ? img : `data:image/png;base64,${img}`
                }
                alt={`Imagem ${i + 1}`}
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      )}

      {((post.attachments?.files && post.attachments.files.length > 0) ||
        (post.attachments?.citations &&
          post.attachments.citations.length > 0)) && (
        <div className="mt-2 bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/5 rounded-2xl p-4 flex flex-col gap-3">
          <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
            <BookOpenIcon className="w-3.5 h-3.5" /> Bibliotecas e Fontes
          </span>

          {post.attachments.files && post.attachments.files.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {post.attachments.files.map((file: string, i: number) => (
                <span
                  key={i}
                  className="px-3 py-1 rounded-xl text-[10px] font-bold bg-white dark:bg-white/5 border border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shadow-sm"
                >
                  <DocumentTextIcon className="w-3.5 h-3.5 text-red-500" />
                  {file}
                </span>
              ))}
            </div>
          )}

          {post.attachments.citations &&
            post.attachments.citations.length > 0 && (
              <div className="flex flex-col gap-1.5 border-t border-slate-200 dark:border-white/5 pt-2.5">
                {post.attachments.citations.map((cit: any, i: number) => (
                  <div
                    key={i}
                    className="text-xs text-slate-600 dark:text-slate-400 font-serif italic border-l-2 border-cyan-500 pl-3 py-0.5 leading-normal"
                  >
                    {typeof cit === "string" ? cit : cit.text}
                  </div>
                ))}
              </div>
            )}
        </div>
      )}

      <div className="flex items-center gap-6 border-t border-slate-200 dark:border-white/5 pt-4 mt-auto">
        <button
          onClick={() => {
            if (post.isSeed) {
              showToast("LEDGER de nó integrado: interação desabilitada.");
              return;
            }
            onLike(post.id);
          }}
          className={`flex items-center gap-2 text-xs font-black uppercase tracking-wider transition-colors ${isLiked ? "text-rose-500" : "text-slate-500 hover:text-rose-500"}`}
        >
          <HeartIcon
            className={`w-5 h-5 ${isLiked ? "fill-rose-500 text-rose-500" : ""}`}
          />
          <span>{post.likes?.length || 0}</span>
        </button>

        {!isPrivate && (
          <button
            onClick={() => setIsCommentOpen(!isCommentOpen)}
            className={`flex items-center gap-2 text-xs font-black uppercase tracking-wider transition-colors ${isCommentOpen ? "text-cyan-500" : "text-slate-500 hover:text-cyan-500"}`}
          >
            <ChatBubbleLeftRightIcon className="w-5 h-5" />
            <span>{post.comments?.length || 0}</span>
          </button>
        )}

        {isPrivate && (
          <span className="text-[10px] text-slate-500 font-bold uppercase ml-auto tracking-widest flex items-center gap-1">
            <LockClosedIcon className="w-3.5 h-3.5" /> Interações restritas
          </span>
        )}
      </div>

      <AnimatePresence>
        {isCommentOpen && !isPrivate && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-t border-slate-200 dark:border-white/5 pt-4 flex flex-col gap-4"
          >
            {post.comments && post.comments.length > 0 && (
              <div className="flex flex-col gap-3 max-h-[200px] overflow-y-auto custom-scrollbar pr-1 bg-slate-50/50 dark:bg-black/20 p-3 rounded-2xl">
                {post.comments.map((comment: any) => (
                  <div
                    key={comment.id}
                    className="flex gap-2.5 items-start text-xs border-b border-slate-100 dark:border-white/5 pb-2.5 last:border-b-0 last:pb-0 text-left"
                  >
                    <div className="w-7 h-7 rounded-full overflow-hidden border border-slate-300 dark:border-white/20 bg-slate-100 dark:bg-black flex items-center justify-center shrink-0">
                      <img
                        src={comment.userImage || "/logo.png"}
                        alt={comment.user}
                        className="w-full h-full object-cover"
                        onError={(e) =>
                          (e.currentTarget.src = `https://ui-avatars.com/api/?name=${comment.user}&background=random`)
                        }
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-black dark:text-white truncate">
                          {comment.user}
                        </span>
                        <span className="text-[9px] text-slate-400 font-bold">
                          {new Date(comment.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 font-medium leading-relaxed mt-0.5">
                        {comment.content}
                      </p>
                    </div>
                    {(comment.userEmail === currentUserEmail ||
                      comment.userId === currentUserEmail) && (
                      <button
                        onClick={() => onDeleteComment(post.id, comment.id)}
                        className="p-1 hover:bg-red-500/20 text-slate-400 hover:text-red-500 rounded-lg transition-colors shrink-0"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 bg-slate-100 dark:bg-black/60 rounded-full border border-slate-300 dark:border-white/20 p-1.5 pl-4 focus-within:ring-2 focus-within:ring-cyan-500/30 transition-all shadow-sm">
              <input
                type="text"
                placeholder="Adicione um comentário..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && commentText.trim()) {
                    onAddComment(post.id, commentText);
                    setCommentText("");
                  }
                }}
                className="flex-1 bg-transparent border-none outline-none text-[12px] text-black dark:text-white placeholder:text-slate-400"
              />
              <button
                onClick={() => {
                  if (commentText.trim()) {
                    onAddComment(post.id, commentText);
                    setCommentText("");
                  }
                }}
                disabled={!commentText.trim()}
                className="w-8 h-8 rounded-full bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white flex items-center justify-center shrink-0 transition-colors shadow-sm"
              >
                <PaperAirplaneIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default function HomeworkPage({
  isEmbedded = false,
}: {
  isEmbedded?: boolean;
}) {
  const { t } = useTranslation();
  const { data: session, status } = useSession();

  // T4: registra esta sala como "última sala" pra o voltar da Sala de Plugins retornar aqui.
  useEffect(() => {
    if (isEmbedded) return;
    try { sessionStorage.setItem("zaeon.lastRoom", window.location.pathname + window.location.search); } catch { /* */ }
  }, [isEmbedded]);

  // --- TAB STATES ---
  // Inicializa JÁ a partir do ?tab= da URL (deep-link do menu inicial), pra a aba certa
  // nascer no 1º render — sem depender de efeito (que tinha corrida e fazia "Estudos" cair
  // em "pesquisa", o default). SSR cai no default; o cliente corrige no mount.
  const initialNav = ((): { tab: LabTab; subTab?: ResearchSubTab } => {
    // 1ª vez de todas: Sala de Estudos (a primeira das duas salas).
    const fallback = { tab: "sala-de-estudos" as const };
    if (typeof window === "undefined") return { tab: "pesquisa" };
    const params = new URLSearchParams(window.location.search);
    // ?sub=chat|pesquisas (só vale na sala unificada, dentro de "pesquisa")
    const sub = params.get("sub");
    const withSub = (r: { tab: LabTab; subTab?: ResearchSubTab }) =>
      UNIFIED && r.tab === "pesquisa" && isSubTab(sub) ? { ...r, subTab: sub } : r;
    const t = resolveLabTab(params.get("tab"), UNIFIED);
    if (t) return withSub(t);                                        // deep-link explícito de aba ganha
    if (params.get("session") || params.get("worktype") || (CHAT_UNICO && params.get("work"))) return CHAT_UNICO ? { tab: "sala-de-estudos" } : { tab: "pesquisa", subTab: UNIFIED ? "pesquisas" : "chat" }; // deep-links de pesquisa (folha; no chat único, o modo pesquisa)
    if (params.get("onboard")) return resolveLabTab("sala-de-estudos", UNIFIED)!; // tour começa nos Estudos
    // PERSISTÊNCIA: volta pra ÚLTIMA sala visitada.
    try {
      const saved = resolveLabTab(localStorage.getItem("zaeon.lab.lastTab"), UNIFIED);
      if (saved) return saved;
    } catch { /* ignore */ }
    return fallback;
  })();
  const [activeTab, setActiveTabRaw] = useState<LabTab>(initialNav.tab);
  const mensagensResumo = useMensagensResumo();
  // #978 (item 4): "(2) Zaeon" no título da aba quando há mensagens não lidas
  useTituloComNaoLidas(mensagensResumo.naoLidas);
  // #914: o número de notificações novas (amizades e convites) — selo no botão Perfil
  const { contador: notificacoesNovas } = useNotificacoes();
  // ?tab=mensagens (link, aba lembrada) com a flag desligada → volta pra Sala de Estudos em vez de uma tela vazia
  useEffect(() => {
    if (abaMensagensBarrada(activeTab, mensagensResumo)) setActiveTabRaw("sala-de-estudos");
  }, [activeTab, mensagensResumo]);
  // #427: perfil de OUTRA pessoa aberto pelo "Ver perfil" do escritório (null = o seu)
  const [perfilVisitado, setPerfilVisitado] = useState<string | null>(null);
  // #968: de onde o perfil foi aberto (Mensagens ou Escritório) — o voltar leva de volta pra lá
  const [abaDoPerfil, setAbaDoPerfil] = useState<LabTab>("escritorio");
  const abaAtualRef = useRef<LabTab>(activeTab);
  abaAtualRef.current = activeTab;
  // Sub-aba da Sala de Pesquisa unificada. Sem pedido explícito → a última usada → Chat.
  const [subTab, setSubTab] = useState<ResearchSubTab>(() => {
    if (initialNav.subTab) return initialNav.subTab;
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem("zaeon.lab.lastSub") : null;
      if (isSubTab(saved)) return saved;
    } catch { /* ignore */ }
    return "chat";
  });
  // Sub-visão da sub-aba Pesquisas: "salvas" = a lista de pesquisas; "minhas" = a pesquisa em
  // FOLHA (editor + Salvar/Publicar + documentos), como na antiga sala de pesquisa.
  const [pesqView, setPesqView] = useState<"salvas" | "minhas">(() => {
    try {
      const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      if (q && (q.get("session") || q.get("worktype") || q.get("work"))) return "minhas"; // deep-links abrem a folha
    } catch { /* ignore */ }
    return "salvas";
  });
  // TODA troca de aba passa por aqui: valida e, na sala unificada, converte as abas antigas
  // (sala-de-estudos / pesquisas) em sub-abas — links, tour e eventos de voz não quebram.
  const setActiveTab = useCallback((t: LabTab | string) => {
    const r = resolveLabTab(t, UNIFIED);
    if (!r) return;
    // Chat único: pedir a Sala de Pesquisa (sidebar antiga, tour, voz, deep-link) = abrir a CONVERSA da Aura com o
    // modo pesquisa ligado.
    if (CHAT_UNICO && (t === "pesquisa" || t === "pesquisas")) { irPraAbaEstudos("meus-estudos"); pedirAoChat({ modoPesquisa: true }); }
    setActiveTabRaw(r.tab);
    if (r.subTab) setSubTab(r.subTab);
  }, []);
  // Abrir um trabalho/pesquisa na folha: Sala de Pesquisa → Pesquisas → "Minhas pesquisas".
  const showResearchDoc = useCallback(() => {
    setActiveTab("pesquisa");
    setSubTab("pesquisas");
    setPesqView("minhas");
    try { window.dispatchEvent(new CustomEvent("zaeon:research:showdoc")); } catch { /* ignore */ }
  }, [setActiveTab]);
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [muralSearchQuery, setMuralSearchQuery] = useState("");
  const [muralPosts, setMuralPosts] = useState<any[]>([]);
  const [isMuralLoading, setIsMuralLoading] = useState(false);
  // --- CORE STATES ---
  const [mounted, setMounted] = useState(false);
  // Sidebar POR HOVER: passar o mouse em cima abre; tirar o mouse a devolve pro canto (o trilho de ícones). Ela passa
  // POR CIMA do módulo do chat. A lógica (e o porquê de ela ficar presa aberta antes) mora em components/lab/useSidebarHover.
  const { aberta: isSidebarOpen, navRef, handlers: hoverSidebar } = useSidebarHover<HTMLElement>();
  // as CONVERSAS do chat só expandem com o mouse/foco NA ÁREA DO CHAT (o agente + a lista); hover/foco nas outras pills
  // abre o trilho mas não as conversas. As guardas de relatedTarget cobrem o PORTAL da lista (o cursor entrando nela não
  // conta como sair) e o FOCO de teclado (chegar na pill do agente por Tab também abre). No celular a gaveta mostra tudo.
  const estudosChatRef = useRef<HTMLDivElement>(null);
  const pesquisaChatRef = useRef<HTMLDivElement>(null);
  // os ESTUDOS (blueprints) da Sala de Estudos: a mesma regra das conversas — o ramo só abre com o mouse/foco na área dela
  const salaEstudosRef = useRef<HTMLDivElement>(null);
  // #938: UM grupo por vez (Aura, Sala, Pesquisa). Entrar abre na hora e fecha o outro; sair fecha depois de 300 ms —
  // rolar a lista com a roda do mouse (o conteúdo passa por baixo do mouse parado) não a fecha mais.
  const { emFoco, abrir: abrirGrupo, fecharDepois: fecharGrupoDepois, fecharJa: fecharGrupos } = useGrupoEmFoco();
  const handlersChat = (ref: React.RefObject<HTMLDivElement>, g: GrupoDaBarra) => ({
    onMouseEnter: () => abrirGrupo(g),
    // SÓ o foco de TECLADO (Tab) abre — o foco PROGRAMÁTICO (criar uma nova conversa, a resposta chegando, a lista
    // re-renderizando) não; senão a sidebar "voltava ao comportamento antigo" (conversas presas abertas) depois de uma ação.
    onFocusCapture: () => { if (focoDeTeclado()) abrirGrupo(g); },
    onMouseLeave: (e: React.MouseEvent) => { if (!ref.current?.contains(e.relatedTarget as Node | null)) fecharGrupoDepois(g); },
    onBlurCapture: (e: React.FocusEvent) => { if (!ref.current?.contains(e.relatedTarget as Node | null)) fecharGrupoDepois(g); },
  });
  // #755: a seção de conversas NÃO pode ficar presa aberta. Regra: ao SAIR da sidebar ela se retrai — só segue aberta se
  // houver input ativo NO CHAT (a pessoa digitando no compositor, fora da barra). Como o useSidebarHover fecha a barra de
  // forma confiável quando o mouse sai (tem rede de segurança por pointermove), zeramos o estado junto: acaba o "stuck open"
  // de voltar pra barra e achar a seção ainda aberta. Clicar noutra pill também sai do wrapper → o onMouseLeave já fecha.
  const digitandoNoChat = useCallback(() => {
    const el = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    if (!el) return false;
    const campo = /^(INPUT|TEXTAREA)$/.test(el.tagName) || el.isContentEditable;
    return campo && !navRef.current?.contains(el);
  }, [navRef]);
  useEffect(() => {
    if (isSidebarOpen || digitandoNoChat()) return;
    fecharGrupos();
  }, [isSidebarOpen, digitandoNoChat, fecharGrupos]);
  // CELULAR (≤767px): não existe hover — um toque abria a sidebar por cima de tudo e ela nunca fechava. Lá a sidebar
  // vira GAVETA (☰ na barra de baixo, fecha ao escolher) e a barra de baixo leva às salas; o conteúdo usa a largura toda.
  // #832: deitado (baixo e de toque) também é celular — o layout de computador não deixava nenhuma linha de conversa
  const celular = useIsMobile(QUERY_CELULAR);
  const deitado = useIsMobile(QUERY_CELULAR_DEITADO);
  // #837: com o teclado aberto a barra de baixo some (ela comia 60 px da conversa e da caixa de escrever)
  // (aqui em cima, junto dos outros ganchos: mais embaixo há um `return` cedo e o gancho viraria condicional)
  const teclado = useTecladoAberto(celular);
  // #988: com uma conversa aberta nas Mensagens (celular), a barra de baixo sai (como no WhatsApp)
  const [conversaNoCelular, setConversaNoCelular] = useState(false);
  useEffect(() => {
    const f = (e: Event) => setConversaNoCelular(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener(EV_CONVERSA_NO_CELULAR, f);
    return () => window.removeEventListener(EV_CONVERSA_NO_CELULAR, f);
  }, []);
  const [gaveta, setGaveta] = useState(false);
  // #832: o ◀ do Android fecha a gaveta (antes voltava para a página anterior com ela aberta)
  useFecharNoVoltar(celular && gaveta, () => setGaveta(false));
  // #1026 (item 6): a escolha na setinha dos Estudos vale enquanto o Menu está aberto
  const [estudosNaSetinha, setEstudosNaSetinha] = useState<boolean | null>(null);
  useEffect(() => { if (!gaveta) setEstudosNaSetinha(null); }, [gaveta]);
  // #713: celular — escolher um destino na gaveta fecha a gaveta (menus/campos dentro dela, não). Ouvinte do DOM porque a
  // lista de conversas é um portal: o clique de dentro dele não chegava a um onClickCapture do React.
  useEffect(() => {
    const el = navRef.current; if (!el) return;
    const fechar = (e: MouseEvent) => {
      if (!window.matchMedia("(max-width: 1023px)").matches) return;
      const tocado = e.target as HTMLElement;
      // (renomear/excluir/abrir sub-temas de conversa marcam `data-gaveta-fica`: mexem na lista, não saem dela)
      if (tocado.closest("button, a") && !tocado.closest("[aria-haspopup], [role=menu], [data-gaveta-fica]")) setTimeout(() => setGaveta(false), 0);
    };
    el.addEventListener("click", fechar, true);
    return () => el.removeEventListener("click", fechar, true);
  });
  // a aba em que a Sala de Estudos está (a conversa, Meus Estudos ou Estudos) — os subitens dela moram na sidebar
  const [abaEstudos, setAbaEstudos] = useState<AbaEstudosAnunciada>("meus-estudos");
  useEffect(() => {
    setAbaEstudos(abaEstudosAtual());
    const f = (e: Event) => setAbaEstudos((e as CustomEvent<AbaEstudosAnunciada>).detail);
    window.addEventListener(EVT_ESTUDOS_ABA, f);
    return () => window.removeEventListener(EVT_ESTUDOS_ABA, f);
  }, []);
  const irEstudos = (aba: AbaEstudos) => { setActiveTab("sala-de-estudos"); irPraAbaEstudos(aba); };
  // #824: o menu principal entra por /marketplace (→ ?aba=marketplace) e o item "Marketplace" acende enquanto a vitrine
  // está aberta — endereço, voltar do navegador e o "Laboratório" do menu ficam de acordo (lib/ui/useMarketplaceNoLab)
  useMarketplaceNoLab(activeTab === "sala-de-estudos" && abaEstudos === "community", irEstudos);
  // O AGENTE da aba de conversa (o rosto na sidebar). Clicar no rosto abre o seletor; cada agente tem a sua tela:
  // Aura = o chat da Sala de Estudos, Octa Code = a IDE dele (só depois de adicionado no Marketplace).
  const agentesPlugados = usePluginsChat();
  const [agenteId, setAgenteId] = useState<AgenteChatId>("aura");
  const [seletorAgente, setSeletorAgente] = useState<DOMRect | null>(null);
  const [trocandoPara, setTrocandoPara] = useState<AgenteChatId | null>(null);
  useEffect(() => {
    let salvo: string | null = null;
    try { salvo = localStorage.getItem("zaeon.lab.agente"); } catch { /* storage bloqueado: fica a Aura */ }
    const valido = agenteValido(salvo, agentesPlugados);
    setAgenteId(valido); avisarPersona(valido);   // o avatar do painel dos documentos é o do agente (o Octa: nenhum)
  }, [agentesPlugados]);
  // #666: a lateral mostra o agente que está na tela. O Octa salvo não reabre a IDE sozinho, então no chat vale a Aura.
  const agente = agenteChat(agenteNaTela(agenteId, activeTab));
  useEffect(() => { avisarPersona(agente.id); }, [agente.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // "octa" não passa pelo setActiveTab (que só aceita as abas de link/restauração): a IDE só abre por aqui.
  const abrirAgente = (a = agente) => (a.tela === "ide" ? setActiveTabRaw("octa") : irEstudos("meus-estudos"));
  const trocarAgente = async (id: AgenteChatId) => {
    setSeletorAgente(null);
    setTrocandoPara(id);
    const t0 = Date.now();
    // a tela do novo agente carrega ANTES de trocar (a IDE é um chunk à parte) — o loading cobre essa espera
    if (agenteChat(id).tela === "ide") await import("@/components/octa/OctaIDE").catch(() => null);
    await new Promise((r) => setTimeout(r, Math.max(0, 450 - (Date.now() - t0))));
    setAgenteId(id);
    try { localStorage.setItem("zaeon.lab.agente", id); } catch { /* */ }
    avisarPersona(id);
    abrirAgente(agenteChat(id));
    setTrocandoPara(null);
  };
  // o agente está pensando/respondendo? (a presença que o chat publica — components/agents/avatar) → o nome brilha
  const { sinal: sinalAgente } = usePresenca(AGENTE_CHAT.id);
  const agenteProcessando = sinalAgente === "pensando" || sinalAgente === "falando";
  // Onde o chat da sala ativa desenha a lista de conversas (portal) — components/chat/ConversasSlot.
  const [slotConversas, setSlotConversas] = useState<HTMLDivElement | null>(null);
  // Onde a Sala de Estudos desenha a lista dos estudos (portal) — components/blueprint/BlueprintsSlot.
  const [slotBlueprints, setSlotBlueprints] = useState<HTMLDivElement | null>(null);
  // #934: com o estudo como artefato, a lista dos estudos fica na sidebar de qualquer tela (null = ainda não sei)
  const estudoArtefato = useEstudoFlag();
  // #938: a altura da lista aberta da barra = o espaço que sobra nela (com um mínimo); ver lib/lab/useRamosDaBarra
  const listaDaBarra = useRef<HTMLDivElement>(null);
  useAlturaDoRamo(listaDaBarra, celular, mounted && status !== "loading");
  const [isChatLeft, setIsChatLeft] = useState(false);
  const router = useRouter();
  const [isFocusMode, setIsFocusMode] = useState(false);
  // #991 (achado 2): o Foco pediu tela cheia e o navegador aceitou
  const telaCheiaDoFoco = useRef(false);
  const [telaCheiaFoco, setTelaCheiaFoco] = useState(false);
  const [activeSection, setActiveSection] = useState<
    "pdf" | "examiner" | "doc" | null
  >(null);
  const [showTour, setShowTour] = useState(false);
  const [onboardSaved, setOnboardSaved] = useState(false);
  const [miniTourTab, setMiniTourTab] = useState<string | null>(null);
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(new Set());

  // --- NOTIFICATION STATE ---
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);

  // --- WORK STATES ---
  const [workType, setWorkType] = useState<
    "Artigo" | "Relatório" | "TCC" | null
  >(null);
  const [editorZoom, setEditorZoom] = useState(1); // zoom da fonte do editor (0.7–2.2)
  const editorRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Editor "inteligente": preserva scroll + caret por trabalho (workType), pra voltar
  // exatamente onde estava ao sair pro chat/PDF e voltar (item 10 do handoff).
  const caretStoreRef = useRef<Record<string, { scroll: number; start: number; end: number }>>({});
  const saveEditorCaret = () => {
    const ta = textareaRef.current; if (!ta) return;
    const key = workType || "default";
    const data = { scroll: ta.scrollTop, start: ta.selectionStart ?? 0, end: ta.selectionEnd ?? 0 };
    caretStoreRef.current[key] = data;
    try { localStorage.setItem(`zaeon.research.caret.${key}`, JSON.stringify(data)); } catch { /* */ }
  };
  const [citInsertFlash, setCitInsertFlash] = useState(false); // barrinha sutil ao soltar citação
  const [abntPrevia, setAbntPrevia] = useState(false); // Escrever | Prévia ABNT
  const [isWorkTypeMenuOpen, setIsWorkTypeMenuOpen] = useState(false);
  const [docTitle, setDocTitle] = useState("minha_pesquisa.pdf");
  const [docContent, setDocContent] = useState(ABNT_TEMPLATE);
  // MEMÓRIA POR TIPO: cada formato (TCC/Artigo/Relatório) é uma sessão de escrita própria.
  const docsRef = useRef<Record<string, { content: string; title: string }>>({});
  const workTypeRef = useRef<WorkType | null>(null);
  const [hintOpen, setHintOpen] = useState(true);
  const [reviewMode, setReviewMode] = useState(false);
  const [activeProject, setActiveProject] = useState<any>(null);

  // Restaura scroll + caret do editor quando ele volta a ficar visível (mesmo trabalho).
  // Sessão diferente (outro workType sem posição salva) → começa do topo.
  useEffect(() => {
    if (reviewMode) return;
    const ta = textareaRef.current; if (!ta) return;
    const key = workType || "default";
    let data = caretStoreRef.current[key];
    if (!data) { try { const raw = localStorage.getItem(`zaeon.research.caret.${key}`); if (raw) data = JSON.parse(raw); } catch { /* */ } }
    if (!data) return;
    const id = requestAnimationFrame(() => {
      try { ta.scrollTop = data!.scroll; ta.setSelectionRange(data!.start, data!.end); } catch { /* */ }
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewMode, workType]);

  // --- DATA STATES ---
  const [studyFiles, setStudyFiles] = useState<StudyDoc[]>([]);
  const [pendingUpload, setPendingUpload] = useState<File | null>(null);
  const [activeFileContext, setActiveFileContext] = useState<string | null>(
    null,
  );
  const [liteContext, setLiteContext] = useState<string | null>(null); // resumo leve (Vercel): metadados, sem PDF
  // Conversar com o DOCUMENTO GERADO (estudo/pesquisa do editor): usa o texto que o app
  // já tem (docContent), não o proxy de PDF (que dá 403 p/ docs internos). → /api/ai/doc/chat.
  const [internalDoc, setInternalDoc] = useState<{ title: string; content: string } | null>(null);
  // Cache do PDF no Vertex (token-saving): o chat usa o cacheName em vez de reenviar o PDF.
  const [pdfCache, setPdfCache] = useState<{ name: string; expireTime: string } | null>(null);
  const { files: libraryFiles, save: saveLibraryFile, saveFile: saveLibraryFileBytes } = useLibraryFiles();
  // Window store SUBIDO pra cá — pra o merge também abrir abas (não só o play).
  const {
    windows: wWindows,
    activeId: wActiveId,
    setActiveId: wSetActiveId,
    addWindow: wAddWindow,
    removeWindow: wRemoveWindow,
  } = useWindowStore();
  const [relSummaries, setRelSummaries] = useState<
    Record<string, { title: string; text: string; loading?: boolean }>
  >({});
  // id da janela (pdf-…) → arquivo aberto no viewer de PDF (arrastar pra folha / botão ＋).
  const [pdfDocs, setPdfDocs] = useState<Record<string, LibraryFile>>({});
  const [processingFileId, setProcessingFileId] = useState<string | null>(null);
  const [processingStage, setProcessingStage] = useState<"pdf" | "ai" | null>(
    null,
  );
  const [activePdfTab, setActivePdfTab] = useState<"chat" | "citations">(
    "chat",
  );

  const { citations: persistedCitations, save: savePersistedCitation } =
    useSavedCitations();
  const [savedChatCits, setSavedChatCits] = useState<string[]>([]);
  // Forma legada {id, text} usada pela publicação/attachments (preserva o contrato dos consumidores).
  const citationNotes = persistedCitations.map((c) => ({
    id: c.id,
    text: c.abnt,
  }));

  // "Minhas coisas" (painel 📁): os TRABALHOS reais do usuário (ResearchWork), não o
  // histórico de buscas (ScholarSession = as antigas "pesquisas fantasmas").
  const [sessions, setSessions] = useState<
    { id: string; title: string; updatedAt?: string }[]
  >([]);
  const [currentWorkId, setCurrentWorkId] = useState<string | null>(null);
  const currentWorkIdRef = useRef<string | null>(null);
  currentWorkIdRef.current = currentWorkId;
  // TCC cross-sala: o trabalho aberto é o MESMO TCC que a Sala de Estudos escreve. Aqui a folha
  // sincroniza com o servidor e o chat lapida com rigor — tudo que ele muda nasce como sugestão.
  const [tccWorkId, setTccWorkId] = useState<string | null>(null);
  const tccWorkIdRef = useRef<string | null>(null);
  tccWorkIdRef.current = tccWorkId;
  const [tccSugestoes, setTccSugestoes] = useState<Revisao[]>([]);
  const [tccPodeEscrever, setTccPodeEscrever] = useState(false);
  // BASE do merge de 3 vias: a versão do servidor da qual a folha deriva. Folha == base = sem
  // edição pendente (dá pra puxar o que a outra sala escreveu sem atropelar ninguém).
  const tccBaseRef = useRef<string | null>(null);
  const docContentRef = useRef<string>("");
  docContentRef.current = docContent;

  // Poll do TCC aberto: sugestões novas da própria Pesquisa e o que a Sala de Estudos escreveu.
  // Só troca a folha quando ela está LIMPA (== base) — nunca por cima de digitação pendente.
  const sincronizarTcc = useCallback(async () => {
    const id = tccWorkIdRef.current;
    if (!id) return;
    try {
      const d = await tccApi.ler(id);
      if (tccWorkIdRef.current !== id) return;
      setTccSugestoes(d.sugestoes);
      setTccPodeEscrever(d.tcc.papel === "dono" || d.tcc.papel === "editor");
      const limpa = tccBaseRef.current === null || docContentRef.current === tccBaseRef.current;
      if (limpa && !mesmoConteudo(d.tcc.content, docContentRef.current)) {
        tccBaseRef.current = d.tcc.content;
        setDocContent(d.tcc.content);
      }
    } catch { /* offline/sem acesso: a folha segue como está */ }
  }, []);
  useEffect(() => {
    if (!tccWorkId) return;
    void sincronizarTcc();
    const t = setInterval(() => { if (!document.hidden) void sincronizarTcc(); }, 6000);
    const onMudou = (e: any) => { if (e?.detail?.workId === tccWorkIdRef.current) void sincronizarTcc(); };
    window.addEventListener(EVT_TCC_MUDOU, onMudou);
    return () => { clearInterval(t); window.removeEventListener(EVT_TCC_MUDOU, onMudou); };
  }, [tccWorkId, sincronizarTcc]);
  const loadWorks = useCallback(() => {
    fetch("/api/research-works")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.sessions)) {
          setSessions(
            data.sessions.map(
              (s: { id: string; title?: string; updatedAt?: string }) => ({
                id: s.id,
                title: s.title ?? "Pesquisa sem título",
                updatedAt: s.updatedAt
                  ? new Date(s.updatedAt).toLocaleDateString("pt-BR")
                  : undefined,
              }),
            ),
          );
        }
      })
      .catch(() => {});
  }, []);
  useEffect(() => { loadWorks(); }, [loadWorks]);
  // PUBLICAR NA VITRINE (lib/estudos/pesquisas): o status de cada trabalho já mandado (workId → status) e a janelinha
  const [publicacoes, setPublicacoes] = useState<Record<string, { status: string; motivo?: string | null }>>({});
  const [publicando, setPublicando] = useState<{ id: string; title: string } | null>(null);
  const loadPublicacoes = useCallback(() => {
    fetch("/api/estudos/vitrine/pesquisas?minhas=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!Array.isArray(d?.minhas)) return;
        const m: Record<string, { status: string; motivo?: string | null }> = {};
        for (const p of d.minhas as { workId?: string | null; status: string; motivo?: string | null }[]) if (p.workId) m[p.workId] = { status: p.status, motivo: p.motivo };
        setPublicacoes(m);
      })
      .catch(() => {});
  }, []);
  useEffect(() => { loadPublicacoes(); }, [loadPublicacoes]);
  const [citationContent, setCitationContent] = useState<string | null>(null);
  const [activeCitationText, setActiveCitationText] = useState<string | null>(
    null,
  );

  // 🔥 ESTADOS CONTROLADOS PARA OS PROMPTS (Para a voz funcionar perfeitamente)
  const [pdfPrompt, setPdfPrompt] = useState("");
  const [examinerPrompt, setExaminerPrompt] = useState("");

  const [pdfChatHistory, setPdfChatHistory] = useState<
    { role: "ai" | "user"; text: string }[]
  >([]);
  const [specialistChatHistory, setSpecialistChatHistory] = useState<{
    examiner: { role: "ai" | "user"; text: string }[];
  }>({ examiner: [] });

  // ─── Chat de PDF POR JANELA (corrige: o resumo de um trabalho vazava pra TODAS as abas) ───
  // Os singletons (pdfChatHistory/activeFileContext/pdfCache/liteContext) são a CÓPIA DE
  // TRABALHO da aba ATIVA. Como só a aba ativa fica visível, ao trocar de aba salvamos a
  // cópia da anterior e restauramos a da nova → cada aba de documento mostra a SUA. Escopo
  // restrito a janelas abertas por "play" de um doc salvo (editor/Conversar/relações intactos).
  const docWinsRef = useRef<
    Record<
      string,
      {
        chat: { role: "ai" | "user"; text: string }[];
        fileContext: string | null;
        cache: { name: string; expireTime: string } | null;
        lite: string | null;
      }
    >
  >({});
  const playedDocIdsRef = useRef<Set<string>>(new Set());
  const prevWinRef = useRef<string>(wActiveId);
  // refs espelhando os singletons — pra ler no efeito sem re-disparar a cada mensagem.
  const chatValRef = useRef(pdfChatHistory);
  chatValRef.current = pdfChatHistory;
  const fileCtxValRef = useRef(activeFileContext);
  fileCtxValRef.current = activeFileContext;
  const cacheValRef = useRef(pdfCache);
  cacheValRef.current = pdfCache;
  const liteValRef = useRef(liteContext);
  liteValRef.current = liteContext;

  useEffect(() => {
    const prev = prevWinRef.current;
    const next = wActiveId;
    if (prev === next) return;
    // Salva a aba anterior (se for um doc tocado).
    if (playedDocIdsRef.current.has(prev)) {
      docWinsRef.current[prev] = {
        chat: chatValRef.current,
        fileContext: fileCtxValRef.current,
        cache: cacheValRef.current,
        lite: liteValRef.current,
      };
    }
    // Restaura a nova (se for um doc tocado) — senão deixa os singletons como estão.
    if (playedDocIdsRef.current.has(next)) {
      const s = docWinsRef.current[next];
      setPdfChatHistory(s?.chat ?? []);
      setActiveFileContext(s?.fileContext ?? null);
      setPdfCache(s?.cache ?? null);
      setLiteContext(s?.lite ?? null);
    }
    prevWinRef.current = next;
  }, [wActiveId]);

  // --- LOADING & ACTION STATES ---
  const [isPdfTyping, setIsPdfTyping] = useState(false);
  // Erro do resumo (mostra mensagem + botão "Tentar de novo" no painel) e o último
  // arquivo tocado, pra o retry reabrir exatamente ele.
  const [pdfError, setPdfError] = useState<string | null>(null);
  const lastPlayedFileRef = useRef<{ id: string; title: string; pdfUrl: string } | null>(null);
  const [isExaminerTyping, setIsExaminerTyping] = useState(false);
  const [isCitationTyping, setIsCitationTyping] = useState(false);
  const [isSystemProcessing, setIsSystemProcessing] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle",
  );

  // --- ABNT EXPORT STATES ---
  const [abntStep, setAbntStep] = useState<1 | 2>(1);
  const [abntMeta, setAbntMeta] = useState({
    institution: "",
    advisor: "",
    city: "",
    year: new Date().getFullYear().toString(),
    fontChoice: "Times New Roman" as "Times New Roman" | "Arial",
  });
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<string[]>([]);
  const [abntWarnings, setAbntWarnings] = useState<string[]>([]);

  // --- MODALS ---
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const [publishFormat, setPublishFormat] = useState<"pdf" | "docx" | null>(
    null,
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfChatRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [voiceLoadingId, setVoiceLoadingId] = useState<number | null>(null);
  const examinerChatRef = useRef<HTMLDivElement>(null);

  const fetchMuralData = async () => {
    setIsMuralLoading(true);
    try {
      const [resResearch, resPosts] = await Promise.all([
        fetch("/api/research"),
        fetch("/api/posts?room=research"),
      ]);
      const researchData = await resResearch.json();
      const postsData = await resPosts.json();

      const mappedResearch = researchData.map((project: any) => {
        return {
          id: `seed-${project.id}`,
          user: "AI Core Ledger",
          userId: "system",
          userEmail: "system@zaeon.ai",
          userImage: "/logo.png",
          title: project.title,
          content: `Iniciamos a pesquisa do protocolo de nível ${project.details?.rank || "A"}. Participantes ativos: ${project.participants?.grads || 0} Graduandos, ${project.participants?.masters || 0} Mestrandos e ${project.participants?.phds || 0} Doutores. O progresso atual do desenvolvimento é de ${project.progress}%. Agentes envolvidos no processamento de nós: ${project.details?.agents?.join(", ") || "Nenhum"}.`,
          images: [],
          tags: ["Ledger", project.details?.rank || "A", project.status].filter(
            Boolean,
          ),
          attachments: {
            citations: [
              {
                id: `cit-${project.id}`,
                text: `Protocol Node ${project.id} - Rank ${project.details?.rank}`,
              },
            ],
            files:
              project.details?.agents?.map(
                (a: string) =>
                  `${a.toLowerCase().replace(/ /g, "_")}_report.pdf`,
              ) || [],
          },
          createdAt: new Date(
            Date.now() - 1000 * 60 * 60 * 24 * (Number(project.id) % 10 || 1),
          ).toISOString(),
          likes: ["system@zaeon.ai"],
          room: "research",
          comments: [],
          isSeed: true,
        };
      });

      const combined = [...postsData, ...mappedResearch].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      setMuralPosts(combined);
    } catch (error) {
      console.error("Erro ao carregar Mural:", error);
      showToast("Erro ao carregar dados do Mural.");
    } finally {
      setIsMuralLoading(false);
    }
  };

  const handleLikePost = async (postId: string) => {
    try {
      const response = await fetch("/api/posts/like", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId }),
      });
      if (response.ok) {
        const data = await response.json();
        setMuralPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, likes: data.likes } : p)),
        );
      } else {
        showToast("Erro ao curtir pesquisa.");
      }
    } catch (error) {
      console.error(error);
      showToast("Erro ao conectar ao servidor.");
    }
  };

  const handleAddComment = async (postId: string, text: string) => {
    try {
      const response = await fetch("/api/posts/comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, content: text }),
      });
      if (response.ok) {
        const newComment = await response.json();
        setMuralPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              return {
                ...p,
                comments: [...(p.comments || []), newComment],
              };
            }
            return p;
          }),
        );
        showToast("Comentário publicado!");
      } else {
        showToast("Erro ao comentar.");
      }
    } catch (error) {
      console.error(error);
      showToast("Erro ao conectar ao servidor.");
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    try {
      const response = await fetch(`/api/posts/comment?id=${commentId}`, {
        method: "DELETE",
      });
      if (response.ok) {
        setMuralPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              return {
                ...p,
                comments: (p.comments || []).filter(
                  (c: any) => c.id !== commentId,
                ),
              };
            }
            return p;
          }),
        );
        showToast("Comentário removido.");
      } else {
        showToast("Erro ao remover comentário.");
      }
    } catch (error) {
      console.error(error);
      showToast("Erro ao conectar ao servidor.");
    }
  };

  const handlePublishToMural = async (visibility: "public" | "private") => {
    setIsSystemProcessing(true);
    try {
      const payload = {
        content: docContent || "Nenhum conteúdo descritivo fornecido.",
        room: "research",
        title: docTitle || "Pesquisa sem título",
        images: selectedImages,
        tags: [visibility, workType].filter(Boolean),
        attachments: {
          citations: citationNotes,
          files: studyFiles.map((f) => f.title),
        },
      };

      const response = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error("Erro ao publicar pesquisa.");
      }

      showToast(
        `Pesquisa publicada como ${visibility === "public" ? "Pública" : "Privada"}!`,
      );
      setIsPublishOpen(false);

      await fetchMuralData();
      setActiveTab("pesquisas");
    } catch (error) {
      console.error(error);
      showToast("Erro ao publicar na rede.");
    } finally {
      setIsSystemProcessing(false);
    }
  };

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const savedProject = localStorage.getItem("zaeon_active_project");
      if (savedProject) {
        try {
          const parsed = JSON.parse(savedProject);
          setActiveProject(parsed);
        } catch (e) {
          console.error(e);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (status !== "loading") {
      fetchMuralData();
    }
  }, [status]);

  useEffect(() => {
    const el = pdfChatRef.current;
    if (!el) return;
    // rAF: espera o layout medir a altura antes de pular pro FIM (instantâneo) — assim,
    // ao abrir/voltar pro painel, a conversa já aparece no fim, não no começo.
    const id = requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
    return () => cancelAnimationFrame(id);
  }, [pdfChatHistory, isPdfTyping, activePdfTab]);
  useEffect(() => {
    if (examinerChatRef.current)
      examinerChatRef.current.scrollTo({
        top: examinerChatRef.current.scrollHeight,
        behavior: "smooth",
      });
  }, [specialistChatHistory.examiner, isExaminerTyping]);

  // Voz GLOBAL da Aura: lê a ÚLTIMA resposta sob demanda (botão Play característico em cima),
  // pelo controlador único (ttsController via useTTS) → nunca toca duas vozes ao mesmo tempo.
  const auraTts = useTTS();
  const toggleAuraVoice = () => {
    if (auraTts.speaking || auraTts.loading) { auraTts.stop(); return; }
    const lastAi = [...pdfChatHistory].reverse().find((m) => m.role === "ai");
    if (!lastAi) return;
    const { clean } = extractCitationBlock(lastAi.text);
    void auraTts.speakSequence([clean || lastAi.text]);
  };
  // Sem voz sobreposta: ao trocar de aba (chat/citações) ou desmontar o painel, corta a fala.
  useEffect(() => { ttsStop(); }, [activePdfTab]);
  useEffect(() => () => { ttsStop(); }, []);

  // Zoom do editor por Ctrl/Cmd + scroll (passive:false p/ não deixar a PÁGINA dar zoom)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setEditorZoom((z) =>
          Math.min(2.2, Math.max(0.7, +(z - e.deltaY * 0.0015).toFixed(3))),
        );
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // PERSISTÊNCIA POR TIPO — cada formato (TCC/Artigo/Relatório) guarda seu próprio
  // rascunho (sessão). Trocar de tipo NÃO converte: abre a sessão daquele tipo.
  // #666: os rascunhos são da conta logada. Espera a sessão; trocar de conta limpa a tela antes de ler a área da outra.
  const areaDaConta = useArmazemDaConta();
  const docsDaConta = useRef<string | null>(null);
  // estado, e não ref: chega à gravação no MESMO render do rascunho lido; antes dele, ela gravaria a tela da conta anterior
  const [docsProntosDe, setDocsProntosDe] = useState<string | null>(null);
  useEffect(() => {
    if (!areaDaConta) return;
    if (docsDaConta.current === areaDaConta.conta) return;
    if (docsDaConta.current !== null) { docsRef.current = {}; setWorkType(null); setDocContent(ABNT_TEMPLATE); setDocTitle("minha_pesquisa.pdf"); }
    docsDaConta.current = areaDaConta.conta;
    setDocsProntosDe(areaDaConta.conta);
    try {
      const raw = areaDaConta.armazem.getItem("zaeon_research_docs");
      if (raw) {
        const d = JSON.parse(raw);
        if (d.docs && typeof d.docs === "object") docsRef.current = d.docs;
        const wt: WorkType | null = d.activeWorkType ?? null;
        if (wt && docsRef.current[wt]) {
          setWorkType(wt);
          setDocContent(docsRef.current[wt].content);
          setDocTitle(docsRef.current[wt].title);
          return;
        }
        if (wt) setWorkType(wt);
        return;
      }
      // Compat: rascunho antigo (único) → migra pra sessão do tipo salvo (ou TCC).
      const legacy = areaDaConta.armazem.getItem("zaeon_research_draft");
      if (legacy) {
        const d = JSON.parse(legacy);
        const wt: WorkType = d.workType || "TCC";
        if (typeof d.docContent === "string" && d.docContent.trim()) {
          docsRef.current[wt] = { content: d.docContent, title: d.docTitle || docTitle };
          setWorkType(wt);
          setDocContent(d.docContent);
          if (d.docTitle) setDocTitle(d.docTitle);
        }
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaDaConta]);
  useEffect(() => {
    // só grava depois de ler a área desta conta, senão o documento do começo apagaria o rascunho
    if (!areaDaConta || docsProntosDe !== areaDaConta.conta) return;
    try {
      if (workType) docsRef.current[workType] = { content: docContent, title: docTitle };
      areaDaConta.armazem.setItem(
        "zaeon_research_docs",
        JSON.stringify({ docs: docsRef.current, activeWorkType: workType }),
      );
    } catch {}
  }, [docContent, docTitle, workType, areaDaConta, docsProntosDe]);

  // Troca o tipo SEM converter: salva a sessão atual e abre a do novo tipo (ou template vazio).
  const switchWorkType = (next: WorkType) => {
    if (next === workType) return;
    // O TCC cross-sala é um trabalho próprio: trocar de tipo SOLTA ele (o autosave não pode
    // gravar o template de outro tipo por cima do TCC que a Sala de Estudos está escrevendo).
    if (tccWorkIdRef.current) { soltarTcc(); setCurrentWorkId(null); }
    if (workType) docsRef.current[workType] = { content: docContent, title: docTitle };
    const saved = docsRef.current[next];
    if (saved) {
      setDocContent(saved.content);
      setDocTitle(saved.title);
    } else {
      setDocContent(templateFor(next));
      setDocTitle("minha_pesquisa.pdf"); // cada tipo começa com título PRÓPRIO (não herda o do anterior)
    }
    setWorkType(next);
  };
  workTypeRef.current = workType; // mantém o ref do tipo ativo p/ handlers de evento

  // Cria um ResearchWork e o torna o trabalho ATUAL (ao iniciar pesquisa ou "novo trabalho").
  const createWork = useCallback(async (init?: { title?: string; content?: string; workType?: string }) => {
    try {
      const data = { title: init?.title ?? "", content: init?.content ?? "", workType: init?.workType ?? workTypeRef.current ?? undefined };
      const r = await fetch("/api/research-works", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (r.ok) {
        const w = await r.json();
        setCurrentWorkId(w.id);
        setSessions((prev) => [
          { id: w.id, title: (w.title && w.title.trim()) || "Pesquisa sem título", updatedAt: new Date().toLocaleDateString("pt-BR") },
          ...prev.filter((s) => s.id !== w.id),
        ]);
        return w.id as string;
      }
    } catch { /* */ }
    return null;
  }, []);

  const soltarTcc = () => { setTccWorkId(null); setTccSugestoes([]); tccBaseRef.current = null; };

  // "Minhas coisas": NOVO trabalho (cria work + folha limpa), ABRIR e EXCLUIR um trabalho.
  const handleNewWork = () => {
    soltarTcc();
    setDocTitle("");
    setDocContent(templateFor(workType));
    setCurrentWorkId(null);
    void createWork({ workType: workType ?? undefined });
    if (UNIFIED) showResearchDoc(); // "novo trabalho" na biblioteca → abre a aba do trabalho
  };
  const handleOpenWork = useCallback(async (id: string) => {
    try {
      const r = await fetch(`/api/research-works?id=${id}`);
      if (!r.ok) return;
      const w = await r.json();
      const ehTcc = TCC_CROSS_ON && Array.isArray(w.secoes);
      setTccWorkId(ehTcc ? id : null);
      setTccSugestoes([]);
      tccBaseRef.current = ehTcc ? (w.content || "") : null;
      setDocTitle(w.title || "");
      setDocContent(w.content || templateFor(workTypeRef.current ?? "TCC"));
      if (w.workType) setWorkType(w.workType);
      setCurrentWorkId(id);
      showResearchDoc();
    } catch { /* */ }
  }, [showResearchDoc]);
  const handleDeleteWork = (id: string) => {
    fetch(`/api/research-works?id=${id}`, { method: "DELETE" })
      .then(() => { setSessions((prev) => prev.filter((s) => s.id !== id)); if (currentWorkIdRef.current === id) { setCurrentWorkId(null); soltarTcc(); } })
      .catch(() => {});
  };

  // Autosave (debounce ~1s) do trabalho ATUAL → ResearchWork. Só salva quando há work ativo,
  // então abrir a Sala de Estudos / a folha-template NÃO cria trabalho fantasma.
  useEffect(() => {
    const id = currentWorkId;
    if (!id) return;
    const t = setTimeout(() => {
      const ehTcc = tccWorkIdRef.current === id;
      const data = { id, title: docTitle, content: docContent, workType, ...(ehTcc && tccBaseRef.current !== null ? { tccBase: tccBaseRef.current } : {}) };
      const enviado = docContent;
      fetch("/api/research-works", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
        .then((r) => (r.ok ? r.json() : null))
        .then((w) => {
          if (!w) return;
          setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title: (w.title && w.title.trim()) || "Pesquisa sem título" } : s)));
          if (ehTcc && tccWorkIdRef.current === id && typeof w.content === "string") {
            // O servidor fez o merge por seção. Folha intocada desde o envio → mostra o resultado
            // (com o que a outra sala escreveu); se o aluno seguiu digitando, a base vira o enviado.
            if (docContentRef.current === enviado) {
              if (!mesmoConteudo(w.content, enviado)) setDocContent(w.content);
              tccBaseRef.current = mesmoConteudo(w.content, enviado) ? enviado : w.content;
            } else {
              tccBaseRef.current = enviado;
            }
          }
        })
        .catch(() => {});
    }, 1000);
    return () => clearTimeout(t);
  }, [docTitle, docContent, workType, currentWorkId]);

  useEffect(() => {
    return () => {
      window.dispatchEvent(
        new CustomEvent("zaeon-focus-mode", { detail: false }),
      );
    };
  }, []);

  // Save onboard cookie data after OAuth if present
  useEffect(() => {
    if (status !== "authenticated" || onboardSaved) return;
    if (!document.cookie.includes("zaeon_onboard=")) return;
    fetch("/api/onboard/save", { method: "POST" })
      .then(() => setOnboardSaved(true))
      .catch(console.error);
  }, [status, onboardSaved]);

  // Mount tour on first login when ?tour=true
  useEffect(() => {
    if (status === "authenticated") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("tour") === "true") {
        const timer = setTimeout(() => setShowTour(true), 800);
        return () => clearTimeout(timer);
      }
    }
  }, [status]);

  // NO TABLET (o laboratório num iframe por cima do cyberespaço): decidido UMA vez, na montagem — nada que mude a URL
  // depois faz o "Voltar" carregar um cyberespaço DENTRO do tablet (era a tela de loading de novo)
  const noTablet = useRef(false);
  // o laboratório no tablet do TUTORIAL do novato (`?tutorial=1`): roda o tour da 1ª missão
  const [tutorialLab, setTutorialLab] = useState(false);
  // coworking vivo (fatia "tablet"): no tablet, o celular mantém a barra de baixo mesmo em foco (lib/ui/loungeHub cascaDoCelular)
  const [tabletVivo, setTabletVivo] = useState(false);
  // a raiz do laboratório: embutido na workstation, a skin de cores fica só aqui dentro (components/skins/SkinDoLab).
  // Fica AQUI, com os outros hooks — antes do retorno antecipado do carregamento.
  const raizDoLab = useRef<HTMLDivElement>(null);
  useEffect(() => {
    noTablet.current = window.parent !== window && (pedeTablet(window.location.search) || (() => { try { return window.parent.location.pathname.startsWith(LOUNGE_ROTA); } catch { return false; } })());
    if (noTablet.current && pedeTutorial(window.location.search)) setTutorialLab(true);
    if (!noTablet.current) return;
    if (tabletVivoLigado()) setTabletVivo(true);
    // a CONCORRÊNCIA: o trabalho de IA que roda aqui (qualquer aba/sub-aba) vai pra barra de IA do HUD do cyberespaço
    const pararMonitor = instalarMonitorIA((estado) => window.parent.postMessage({ type: MSG_IA, estado }, window.location.origin));
    // a tela de estudos da nave (coworking vivo) pede um estudo: abre nele, na Sala de Estudos. O id é validado na
    // mensagem (mesma origem + formato); quem decide se a pessoa pode ver o estudo continua sendo a rota do estudo.
    const aoPedido = (e: MessageEvent) => {
      if (e.source !== window.parent) return;
      // o botão "Chat" da moldura do tablet: volta pro chat da Aura
      if (ehMsgIrProChat(e.data, e.origin, window.location.origin)) { window.dispatchEvent(new CustomEvent("zaeon:set-tab", { detail: "sala-de-estudos" })); irPraAbaEstudos("meus-estudos"); return; }
      if (!ehMsgAbrirEstudo(e.data, e.origin, window.location.origin)) return;
      abrirEstudo(e.data.estudoId);
      window.dispatchEvent(new CustomEvent("zaeon:set-tab", { detail: "sala-de-estudos" }));
    };
    window.addEventListener("message", aoPedido);
    window.parent.postMessage({ type: MSG_LAB_PRONTO }, window.location.origin);
    return () => { pararMonitor(); window.removeEventListener("message", aoPedido); };
  }, []);

  // ?foco=1 (entrada pelo "Estudar" do cyberespaço): abre JÁ em modo foco — a navbar global ouve o evento e some
  useEffect(() => {
    if (!pedeFoco(window.location.search)) return;
    setIsFocusMode(true);
    window.dispatchEvent(new CustomEvent("zaeon-focus-mode", { detail: true }));
  }, []);

  // Handle ?tab= query param for deep linking (validado + alias pela setActiveTab)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    if (tabParam) setActiveTab(tabParam);
    const subParam = params.get("sub");
    if (UNIFIED && isSubTab(subParam)) setSubTab(subParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // PERSISTÊNCIA da sala: guarda a última aba visitada. Ao voltar ao laboratório
  // (sem deep-link), o initialTab restaura daqui — cai exatamente onde parou.
  useEffect(() => {
    try { localStorage.setItem("zaeon.lab.lastTab", activeTab); } catch { /* ignore */ }
  }, [activeTab]);
  useEffect(() => {
    if (!UNIFIED) return;
    try { localStorage.setItem("zaeon.lab.lastSub", subTab); } catch { /* ignore */ }
  }, [subTab]);

  // O tour de onboarding COMEÇA no menu inicial (passos "chat" e "menu-estudos", ambos
  // onMenu). Ao chegar aqui no lab (a pessoa abriu a Sala de Estudos), pula TODOS os
  // passos de menu de uma vez e cai no passo de pesquisar (que já preenche a barra).
  useEffect(() => {
    try {
      let guard = 0;
      while (getTour().active && TOUR_STEPS[getTour().index]?.onMenu && guard++ < 12) nextTour();
      if (getTour().active) setActiveTab("sala-de-estudos");
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep-link ?work=<id> (aba TCC da Sala de Estudos → "lapidar na Sala de Pesquisa"): abre
  // aquele trabalho na folha. O GET de research-works já filtra pelo dono (sem IDOR).
  // Chat único: os links antigos da Sala de Pesquisa viram pedido ao chat (modo pesquisa + abrir o trabalho no editor).
  useEffect(() => {
    if (CHAT_UNICO) {
      const p = pedidoDoLink(new URLSearchParams(window.location.search));
      if (p) { irPraAbaEstudos("meus-estudos"); pedirAoChat(p); }
      return;
    }
    const wid = new URLSearchParams(window.location.search).get("work");
    if (wid && /^[a-f0-9]{24}$/i.test(wid)) void handleOpenWork(wid);
  }, [handleOpenWork]);

  // Deep-link ?session=<id> (vindo do menu inicial → Pesquisas): abre a ABA PESQUISA e
  // carrega aquela pesquisa salva como DOCUMENTO (título + conteúdo) na folha de escrita.
  useEffect(() => {
    const sid = new URLSearchParams(window.location.search).get("session");
    if (!sid || CHAT_UNICO) return; // chat único: a folha não existe (o efeito do ?work= já pediu o modo pesquisa)
    showResearchDoc();
    fetch(`/api/ai/scholar/sessions?id=${sid}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const s = d?.session ?? d;
        if (!s) return;
        if (s.query) setDocTitle(String(s.query).slice(0, 120));
        const ans =
          (typeof s?.thread?.answer === "string" && s.thread.answer) ||
          (typeof s?.thread?.synthesized === "string" && s.thread.synthesized) ||
          (typeof s?.thread === "string" && s.thread) || "";
        if (ans) setDocContent(String(ans));
      })
      .catch(() => {});
  }, []);

  // Troca de sala em TEMPO REAL (tour/voz/agente): quem dispara zaeon:set-tab troca a aba
  // mesmo já estando no research-lab — o deep-link só roda no mount. Na sala unificada,
  // "sala-de-estudos"/"pesquisas" caem nas sub-abas (alias na setActiveTab).
  useEffect(() => {
    const onSetTab = (e: any) => setActiveTab(e?.detail); // inválida é ignorada na setActiveTab
    window.addEventListener("zaeon:set-tab", onSetTab);
    return () => window.removeEventListener("zaeon:set-tab", onSetTab);
  }, []);
  // Ponte REA → Octa: o cartão do Blueprint dispara EVT_ABRIR_PROJETO com o projetoId; aqui só trocamos
  // para a aba da IDE (que não aceita setActiveTab). Quem abre o projeto CERTO é a própria OctaIDE, que
  // escuta o mesmo evento (e, se ainda vai montar, lê o handoff pendente no boot).
  useEffect(() => {
    const onAbrirOcta = () => setActiveTabRaw("octa");
    window.addEventListener(EVT_ABRIR_PROJETO, onAbrirOcta);
    return () => window.removeEventListener(EVT_ABRIR_PROJETO, onAbrirOcta);
  }, []);
  // #427: "Ver perfil" no escritório → aba Perfil com o perfil daquela pessoa (só leitura, sem cérebros)
  useEffect(() => {
    const onVerPerfil = (e: Event) => {
      const id = idDoEvento(e); if (!id) return;
      if (abaAtualRef.current !== "profile") setAbaDoPerfil(abaAtualRef.current === "mensagens" ? "mensagens" : "escritorio");
      setPerfilVisitado(id); setActiveTab("profile");
    };
    window.addEventListener(EVT_VER_PERFIL, onVerPerfil);
    return () => window.removeEventListener(EVT_VER_PERFIL, onVerPerfil);
  }, [setActiveTab]);
  // saiu da aba Perfil → da próxima vez abre o SEU perfil
  useEffect(() => { if (activeTab !== "profile") setPerfilVisitado(null); }, [activeTab]);

  // "Iniciar pesquisa" (sugestão) → abre um DOCUMENTO NOVO na aba Pesquisa com o título.
  // Pesquisa é estritamente pesquisa (não joga pra Sala de Estudos).
  useEffect(() => {
    const onNewDoc = (e: any) => {
      const t = e?.detail?.title;
      const fields = e?.detail?.fields as DraftFields | undefined;
      const c = e?.detail?.content;
      // O chat da Sala de Pesquisa manda o TIPO pedido (Artigo/Relatório/TCC) → gera nele.
      const reqWt = e?.detail?.workType;
      if (typeof t === "string" && t.trim()) {
        soltarTcc();
        const wt: WorkType =
          (reqWt === "TCC" || reqWt === "Artigo" || reqWt === "Relatório")
            ? reqWt
            : (workTypeRef.current ?? "TCC");
        setDocTitle(t.trim().slice(0, 120));
        // Esboço gerado → encaixa os CAMPOS no framework do tipo (sem repetir as seções).
        if (fields && typeof fields === "object") {
          setDocContent(buildDocFromDraft(wt, fields));
        } else {
          setDocContent(typeof c === "string" && c.trim() ? c : templateFor(wt));
        }
        setWorkType(wt);
        setActiveTab("pesquisa");
        setSubTab("pesquisas"); // o trabalho gerado aparece na folha: Pesquisas → Minhas pesquisas
        setPesqView("minhas");
        // Inicia um TRABALHO real em "Minhas coisas" (o autosave preenche o conteúdo).
        void createWork({ title: t.trim().slice(0, 120), workType: workTypeRef.current ?? "TCC" });
      }
    };
    window.addEventListener("zaeon:research:newdoc", onNewDoc);
    return () => window.removeEventListener("zaeon:research:newdoc", onNewDoc);
  }, []);

  // Deep-link ?worktype=TCC|Artigo|Relatório (menu inicial → Pesquisas): abre a aba
  // Pesquisa NAQUELE tipo (a sessão salva dele), sem cair na Sala de Estudos.
  useEffect(() => {
    const wt = new URLSearchParams(window.location.search).get("worktype");
    if (wt !== "TCC" && wt !== "Artigo" && wt !== "Relatório") return;
    showResearchDoc();
    const saved = docsRef.current[wt];
    if (saved) { setDocContent(saved.content); setDocTitle(saved.title); }
    else setDocContent(templateFor(wt as WorkType));
    setWorkType(wt as WorkType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tour guiado de onboarding: começa quando vem ?onboard=1 (card de boas-vindas) e o
  // usuário ainda não fez (localStorage). O registro no servidor (User.tourDone) é
  // feito ao concluir/pular — UMA VEZ por usuário. Garante a aba inicial = Sala de Estudos.
  useEffect(() => {
    try {
      const onboardParam = new URLSearchParams(window.location.search).get("onboard");
      const done = localStorage.getItem("zaeon.tourDone") === "1";
      if (onboardParam === "1" && !done) {
        setActiveTab("sala-de-estudos");
        setTimeout(() => startTour(), 600);
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleFocusMode = () => {
    const newMode = !isFocusMode;
    setIsFocusMode(newMode);
    // #991 (achado 2): no celular o Foco é tela cheia de verdade (somem a hora e os botões do Android). Só dá para pedir
    // dentro do toque; no iPhone o navegador recusa e o Foco segue como era
    if (newMode && celular && !isEmbedded) void pedirTelaCheia().then((ok) => { telaCheiaDoFoco.current = ok; setTelaCheiaFoco(ok); });
    if (!newMode) { telaCheiaDoFoco.current = false; setTelaCheiaFoco(false); void sairTelaCheia(); }
    if (typeof window !== "undefined") {
      const event = new CustomEvent("zaeon-focus-mode", { detail: newMode });
      window.dispatchEvent(event);
    }
  };
  // #845: no celular o Foco esconde a barra de baixo e o ☰ — o único caminho até o botão "Foco". Sem isto ficava
  // preso: agora o ◀ do Android desliga o Foco, e um botão "Sair do foco" fica à vista (lá embaixo).
  const sairDoFoco = () => {
    telaCheiaDoFoco.current = false; setTelaCheiaFoco(false);
    void sairTelaCheia();
    setIsFocusMode(false);
    window.dispatchEvent(new CustomEvent("zaeon-focus-mode", { detail: false }));
  };
  const casca = cascaDoCelular({ celular, embutido: isEmbedded, foco: isFocusMode, tabletVivo });
  const focoNoCelular = casca.saidaDoFoco;
  useFecharNoVoltar(focoNoCelular, sairDoFoco);
  // #991 (achado 2): a pessoa saiu da tela cheia pelo sistema (◀ ou gesto) → o Foco sai junto
  useEffect(() => {
    const mudou = () => { if (!emTelaCheia() && telaCheiaDoFoco.current) sairDoFoco(); };
    document.addEventListener("fullscreenchange", mudou);
    return () => document.removeEventListener("fullscreenchange", mudou);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // #991 (achado 2): o "Sair do foco" fica no alto, no meio, e some sozinho em 3 s (antes ficava em cima do enviar);
  // tocar no alto da tela (ou focar o botão pelo teclado) traz de volta — sem cobrir nada: o toque segue para o ‹ da conversa
  const [saidaVisivel, setSaidaVisivel] = useState(false);
  const mostrarSaida = useCallback(() => setSaidaVisivel(true), []);
  useEffect(() => { setSaidaVisivel(focoNoCelular); }, [focoNoCelular]);
  useEffect(() => {
    if (!focoNoCelular) return;
    // #991 PR 2 (achado 17): no SOLTAR o dedo (antes era no encostar) — a pílula agora empurra a tela para baixo, e um toque
    // no ‹ da conversa precisa terminar antes de a tela andar
    const toque = (e: PointerEvent) => { if (e.clientY <= TOPO_SAIDA_FOCO_PX) setSaidaVisivel(true); };
    window.addEventListener("pointerup", toque, { capture: true, passive: true });
    return () => window.removeEventListener("pointerup", toque, { capture: true });
  }, [focoNoCelular]);
  useEffect(() => {
    if (!saidaVisivel || !focoNoCelular) return;
    const t = setTimeout(() => setSaidaVisivel(false), SAIDA_FOCO_MS);
    return () => clearTimeout(t);
  }, [saidaVisivel, focoNoCelular]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3000);
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const pdfFiles = Array.from(files).filter(
      (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name),
    );
    // Sala unificada: sem modal de prévia — guarda, abre no leitor e o chat já lê (o mesmo do arrastar/📎).
    if (UNIFIED && pdfFiles.length > 0) void receberPdfs(pdfFiles);
    else if (pdfFiles.length > 0) {
      setPendingUpload(pdfFiles[0]);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const confirmUpload = async () => {
    if (!pendingUpload) return;
    const file = pendingUpload;
    const id = generateSafeId();
    // blob URL só pra USO/preview NESTA sessão — NUNCA persistir (morre no reload).
    const sessionUrl = URL.createObjectURL(file);
    setStudyFiles((prev) => [
      ...prev,
      { id, title: file.name, url: sessionUrl, file },
    ]);
    // Persistência na biblioteca: data: URL (base64) sobrevive ao reload. A blob:
    // antiga dava "WebKitBlobResource error 1" ao recarregar. Guarda de quota: se o
    // arquivo for grande demais p/ o localStorage, fica só na sessão (sem persistir).
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(file);
      });
      saveLibraryFile({ id, title: file.name, pdfUrl: dataUrl, source: "upload", savedAt: Date.now() });
    } catch {
      /* arquivo grande / quota excedida → mantém só na sessão */
    }
    setPendingUpload(null);
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve((reader.result as string).split(",")[1]);
      reader.onerror = (error) => reject(error);
    });
  };

  const buildSystemContext = () => {
    let ctx = "";
    if (activeProject)
      ctx += `[ACTIVE PROJECT]: ${JSON.stringify(activeProject)}\n`;
    if (workType)
      ctx += `[TARGET WORK TYPE]: User is writing a ${workType.toUpperCase()}.\n`;
    return ctx;
  };

  // 🔥 FETCH CORRECTO PARA O RESUMO DO PDF
  const handlePlayDocument = async (doc: StudyDoc) => {
    if (!doc.file || isPdfTyping || processingFileId) return;
    setProcessingFileId(doc.id);
    setIsPdfTyping(true);
    setActiveSection("pdf");
    try {
      const base64Data = await fileToBase64(doc.file);
      setActiveFileContext(base64Data);
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: `Analise o documento "${doc.title}" e gere um resumo.`,
          agent: "aura",
          fileData: base64Data,
          systemContext: buildSystemContext(),
        }),
      });
      const data = await response.json();
      if (data.text) setPdfChatHistory([{ role: "ai", text: data.text }]);
    } catch (e) {
      showToast("Erro ao processar o PDF.");
    } finally {
      setIsPdfTyping(false);
      setProcessingFileId(null);
    }
  };

  // Play de um arquivo SALVO (remoto): busca o PDF pelo proxy → base64 → workspace + resumo da Aura.
  const handlePlaySavedDoc = async (file: {
    id: string;
    title: string;
    pdfUrl: string;
  }) => {
    if (isPdfTyping || processingFileId) return;
    playedDocIdsRef.current.add(file.id); // esta janela participa do chat-por-janela
    setProcessingFileId(file.id);
    setProcessingStage("pdf");
    setIsPdfTyping(true);
    setActiveSection("pdf");
    setInternalDoc(null); // sai do modo "documento gerado" ao abrir um arquivo da biblioteca
    setPdfCache(null); // cache do PDF anterior não vale mais
    setPdfError(null); // limpa erro anterior
    lastPlayedFileRef.current = file; // pro botão "Tentar de novo"

    // MODO LEVE (Vercel): resume do abstract/metadados — NÃO baixa o PDF, sem 502, via Groq.
    if (!capabilities().heavyRag) {
      setProcessingStage("ai");
      try {
        const r = await fetch("/api/ai/summarize-lite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pdfUrl: file.pdfUrl, title: file.title }),
        });
        const d = await r.json();
        setActiveFileContext(null);
        setPdfCache(null);
        setLiteContext(d.context || null);
        setPdfChatHistory([
          { role: "ai", text: d.text || "Não consegui resumir agora." },
        ]);
      } catch {
        setPdfError("Não consegui gerar o resumo agora.");
      } finally {
        setIsPdfTyping(false);
        setProcessingFileId(null);
        setProcessingStage(null);
      }
      return;
    }

    try {
      const res = await fetch(
        `/api/ai/scholar/pdf?url=${encodeURIComponent(file.pdfUrl)}`,
      );
      if (!res.ok) {
        // O proxy de PDF falhou (400/403: upload/blob ou paper fora das referências).
        // Em vez de travar, cai no resumo LEVE por metadados → dá pra conversar pelo
        // abstract em vez de não abrir nada.
        setProcessingStage("ai");
        try {
          const r = await fetch("/api/ai/summarize-lite", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pdfUrl: file.pdfUrl, title: file.title }),
          });
          const d = await r.json();
          setActiveFileContext(null);
          setPdfCache(null);
          setLiteContext(d.context || null);
          setPdfChatHistory([
            {
              role: "ai",
              text:
                d.text ||
                "Não consegui abrir o PDF, mas posso conversar pelos metadados deste trabalho.",
            },
          ]);
        } catch {
          setPdfError("Não consegui abrir esse arquivo agora.");
        }
        return; // o finally externo limpa os estados de processamento
      }
      const blob = await res.blob();
      const base64Data: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(blob);
        reader.onload = () => resolve((reader.result as string).split(",")[1]);
        reader.onerror = reject;
      });
      setActiveFileContext(base64Data);
      setProcessingStage("ai");
      // Cacheia o PDF uma vez (Vertex) → os turnos seguintes usam o cacheName (sem reenviar
      // o PDF). Falhou/pequeno demais → cache null e seguimos inline (base64Data).
      let cache: { name: string; expireTime: string } | null = null;
      try {
        const cr = await fetch("/api/ai/pdf/cache", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileData: base64Data, title: file.title }),
        });
        const cd = await cr.json().catch(() => null);
        if (cd?.cacheName) cache = { name: cd.cacheName, expireTime: cd.expireTime || "" };
      } catch {
        /* sem cache → inline */
      }
      setPdfCache(cache);
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: `Analise o documento "${file.title}" e gere um resumo.`,
          agent: "aura",
          ...(cache ? { cacheName: cache.name } : { fileData: base64Data }),
          systemContext: buildSystemContext(),
        }),
      });
      const data = await response.json();
      if (data.text) setPdfChatHistory([{ role: "ai", text: data.text }]);
      else setPdfError("A IA não retornou o resumo. Tente de novo.");
    } catch (e) {
      setPdfError("Erro ao abrir o arquivo. Toque em tentar de novo.");
    } finally {
      setIsPdfTyping(false);
      setProcessingFileId(null);
      setProcessingStage(null);
    }
  };

  // Reabre o último arquivo tocado — botão "Tentar de novo" do painel de resumo.
  const retryPlaySavedDoc = () => {
    const f = lastPlayedFileRef.current;
    if (!f) return;
    setPdfError(null);
    void handlePlaySavedDoc(f);
  };

  // ───────── SALA UNIFICADA (abas): o PDF e o chat ─────────
  // • 📎 / soltar na conversa → a IA lê (components/chat/useAnexoChat) — NÃO abre o leitor.
  // • ▶ de um documento da biblioteca → o chat lê e já pede o resumo (na aba de conversa).
  // • leitor de PDF = arrastar o documento da biblioteca pra sala (handleViewDoc → aba do PDF).
  // • ＋ da barra de documentos / soltar arquivo na folha ou na barra → só guarda na biblioteca.
  const anexarAoChat = async (f: LibraryFile, perguntar?: string) => {
    const dataUrl = await pdfDaBiblioteca(f);
    if (!dataUrl) { showToast("Não consegui ler esse PDF agora — tente de novo."); return; }
    window.dispatchEvent(new CustomEvent(EVT_ANEXAR, { detail: { sala: "pesquisa", id: f.id, nome: f.title, dataUrl, perguntar } }));
  };
  const receberPdfs = async (files: File[]) => {
    const pdfs = files.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    let n = 0;
    for (const [i, file] of pdfs.entries()) {
      const lf = await saveLibraryFileBytes({ id: `pdf-${Date.now()}-${i}`, title: file.name.replace(/\.pdf$/i, ""), source: "upload", savedAt: Date.now() }, file);
      if (lf) n++; else showToast(`Não consegui guardar "${file.name}" neste navegador.`);
    }
    if (n) showToast(n === 1 ? "PDF na biblioteca — arraste pra sala pra abrir no leitor, ou ▶ pra conversar sobre ele." : `${n} PDFs na biblioteca.`);
  };

  // Baixa um PDF salvo pelo proxy e devolve base64 (ou null se falhar — upload/blob/403/400).
  // Abrir o PDF REAL na folha (arrastar pra folha, ou o botão ＋ verde do ícone). Estava
  // sem fio em page.tsx (recurso perdido num refactor) → arrastar pra ver "não fazia nada".
  const handleViewDoc = async (fileId: string) => {
    const file = libraryFiles.find((f) => f.id === fileId);
    if (!file) { showToast("Documento não encontrado na biblioteca."); return; }
    if (!file.pdfUrl) { showToast("Esse documento não tem PDF para visualizar."); return; }
    const winId = `pdf-${file.id}`;
    if (wWindows.some((w) => w.id === winId)) { wSetActiveId(winId); return; } // já aberto → só ativa
    // Upload (blob:) de uma sessão anterior morre no reload → verifica antes de abrir.
    if (file.pdfUrl.startsWith("blob:")) {
      try {
        const r = await fetch(file.pdfUrl);
        if (!r.ok) throw new Error();
      } catch {
        showToast("Esse upload expirou ao recarregar. Suba o PDF de novo para visualizar.");
        return;
      }
    }
    setPdfDocs((prev) => ({ ...prev, [winId]: file }));
    wAddWindow({ id: winId, label: file.title.slice(0, 18), emoji: "📄", type: "pdfview" });
    wSetActiveId(winId);
  };

  // Seleção no PDF gerou uma citação → salva na aba de citações.
  const handleSaveCite = (c: import("@/lib/useSavedCitations").SavedCitation) => {
    savePersistedCitation(c);
    showToast(
      c.incomplete
        ? "Citação salva — falta a fonte para creditar (complete no painel)."
        : "Citação salva na aba Citações.",
    );
  };

  // Nível do engine de citação conforme o runtime (Vercel simples vs container robusto).
  const citeMode: "vercel" | "gemini" = capabilities().heavyRag ? "gemini" : "vercel";

  const fetchPdfBase64 = async (pdfUrl: string): Promise<string | null> => {
    try {
      const res = await fetch(`/api/ai/scholar/pdf?url=${encodeURIComponent(pdfUrl)}`);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(blob);
        reader.onload = () => resolve((reader.result as string).split(",")[1] || null);
        reader.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  };

  // DESATIVADO: a comparação "arraste um documento sobre o outro" não estava funcionando
  // de forma confiável e foi removida da UI (sem prop onRelate; ver DocIcon). A rota
  // /api/ai/relate continua existindo, mas não é mais acionada pela folha.

  // 🔥 FETCH CORRECTO PARA CHAT AURA
  const handlePdfQuestion = async () => {
    if (!pdfPrompt.trim() || (!activeFileContext && !liteContext && !internalDoc))
      return;
    const currentPrompt = pdfPrompt;
    setPdfPrompt("");
    setPdfChatHistory((prev) => [
      ...prev,
      { role: "user", text: currentPrompt },
    ]);
    setIsPdfTyping(true);

    try {
      const historyForGemini = pdfChatHistory.map((m) => ({
        role: m.role === "ai" ? "model" : "user",
        parts: [{ text: m.text }],
      }));

      // DOCUMENTO INTERNO GERADO → conversa pelo texto (sem PDF, sem 403). Gemini/Vertex.
      if (internalDoc && !activeFileContext) {
        const r = await fetch("/api/ai/doc/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: currentPrompt,
            title: internalDoc.title,
            content: internalDoc.content,
            history: historyForGemini,
          }),
        });
        const d = await r.json();
        if (d.text)
          setPdfChatHistory((prev) => [...prev, { role: "ai", text: d.text }]);
        setIsPdfTyping(false);
        return;
      }

      // PDF cacheado → manda o cacheName (sem reenviar o PDF). Cache expirou
      // ({ cacheExpired }) → recria UMA vez a partir do base64 e tenta de novo; se não
      // der, cai pro inline daquele turno.
      const chatBody = (extra: Record<string, unknown>) => ({
        prompt: currentPrompt,
        agent: liteContext && !activeFileContext ? "groq_bypassed" : "aura",
        history: historyForGemini,
        systemContext:
          buildSystemContext() +
          (liteContext && !activeFileContext
            ? `\n\n[DOCUMENTO (metadados do artigo)]:\n${liteContext}`
            : ""),
        ...extra,
      });
      const post = (extra: Record<string, unknown>) =>
        fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(chatBody(extra)),
        }).then((r) => r.json());

      let data: any;
      if (pdfCache) {
        data = await post({ cacheName: pdfCache.name });
        if (data?.cacheExpired) {
          let recreated: { name: string; expireTime: string } | null = null;
          if (activeFileContext) {
            try {
              const cr = await fetch("/api/ai/pdf/cache", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ fileData: activeFileContext }),
              });
              const cd = await cr.json().catch(() => null);
              if (cd?.cacheName) recreated = { name: cd.cacheName, expireTime: cd.expireTime || "" };
            } catch {
              /* segue pro inline */
            }
          }
          setPdfCache(recreated);
          data = recreated
            ? await post({ cacheName: recreated.name })
            : await post(activeFileContext ? { fileData: activeFileContext } : {});
        }
        // Turno cacheado falhou sem ser cacheExpired (ex.: 500) → tenta inline uma vez,
        // pra não engolir a pergunta em silêncio.
        if (!data?.text && !data?.cacheExpired && activeFileContext) {
          data = await post({ fileData: activeFileContext });
        }
      } else {
        data = await post(activeFileContext ? { fileData: activeFileContext } : {});
      }
      if (data?.text) {
        setPdfChatHistory((prev) => [...prev, { role: "ai", text: data.text }]);
      } else if (!data?.cacheExpired) {
        // resposta sem texto (erro do servidor) → avisa em vez de sumir com o turno
        showToast("Não consegui responder agora.");
      }
    } catch (e) {
      console.error(e);
      showToast("Falha de conexão.");
    } finally {
      setIsPdfTyping(false);
    }
  };

  // 🔊 Voz da Aura — SEMPRE a voz premium (engine HQ via /api/ai/voice).
  // Nada de speechSynthesis do navegador (a "voz do Google" foi removida de vez).
  const playVoice = async (text: string, msgId?: number) => {
    const clean = text.trim();
    if (!clean) return;

    if (msgId != null) setVoiceLoadingId(msgId);
    setSummaryRead(clean); // liga o karaokê INLINE no painel do resumo (mesmos pedaços da voz)
    try {
      // speakSequence QUEBRA o resumo em pedaços de ~420 chars (1 POST /api/ai/voice por
      // pedaço). O resumo é LONGO; mandado inteiro, o Gemini-TTS estoura 30s e dá 503
      // "aborted" (o speak() comum manda tudo de uma vez — por isso só funcionava com
      // textos curtos, tipo o chat widget). Em pedaços curtos, cada chamada responde rápido.
      void audioRef; // (legado — o áudio é gerido pelo ttsController global)
      await ttsSpeakSequence([clean]); // mesmos pedaços do TCC → voz sai certa e o karaokê casa
    } catch {
      showToast("Voz indisponível agora.");
    } finally {
      if (msgId != null) setVoiceLoadingId(null);
      setSummaryRead(null); // leitura terminou → tira o destaque
    }
  };

  // Ler a PESQUISA inteira (texto do editor) em voz — COM curinga de cold-start (é documento
  // longo). Play/stop no lugar do caderninho da aba (WindowSwitcher), na voz escolhida.
  const [readingResearch, setReadingResearch] = useState(false);
  // Karaokê INLINE do resumo por voz: o texto sendo lido no painel do resumo (sem sair dele).
  const [summaryRead, setSummaryRead] = useState<string | null>(null);
  const readResearch = async () => {
    if (readingResearch) { ttsStop(); setReadingResearch(false); return; }
    if (!docContent.trim()) { showToast("Escreva algo na pesquisa primeiro."); return; }
    setReadingResearch(true);
    try {
      await ttsSpeakSequence([docContent], { filler: true });
    } finally {
      setReadingResearch(false);
    }
  };

  const handleGenerateCitations = async () => {
    if (!activeFileContext) return;
    setIsCitationTyping(true);
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "Gere 3 citações ABNT",
          agent: "scholar",
          fileData: activeFileContext,
        }),
      });
      const data = await response.json();
      if (data.text) setCitationContent(data.text);
    } catch (e) {
      console.error(e);
    } finally {
      setIsCitationTyping(false);
    }
  };

  const handleSaveCitation = () => {
    if (!citationContent) return;
    savePersistedCitation({
      id: generateSafeId(),
      abnt: citationContent,
      title: docTitle || "Citação",
      authors: [],
      savedAt: Date.now(),
    });
    setActiveCitationText(citationContent);
    setCitationContent(null);
    showToast("Citação salva na aba Citações.");
  };

  // Salva uma citação proposta pela Aura no chat (store persistente → aba Citações).
  const saveChatCitation = (citation: string) => {
    savePersistedCitation({
      id: generateSafeId(),
      abnt: citation,
      title: docTitle || "Citação do chat",
      authors: [],
      savedAt: Date.now(),
    });
    setSavedChatCits((prev) =>
      prev.includes(citation) ? prev : [...prev, citation],
    );
    showToast("Citação salva na aba Citações.");
  };

  // Soltar uma citação salva no editor: a FRASE vai onde o cursor estava, a REFERÊNCIA (ABNT) vai pras Referências.
  const handleCitationDrop = (e: React.DragEvent<HTMLTextAreaElement>) => {
    const raw = e.dataTransfer.getData("text/zaeon-citation");
    if (!raw) return; // não é uma citação nossa → deixa o comportamento padrão
    e.preventDefault();
    let cit: { quote: string; abnt: string };
    try {
      cit = JSON.parse(raw);
    } catch {
      return;
    }
    const ta = textareaRef.current;
    // O caret já está no ponto do drop (o browser move durante o dragover).
    const cursor = ta
      ? (ta.selectionStart ?? docContent.length)
      : docContent.length;
    const next = applyCitationDrop(docContent, cursor, cit);
    setDocContent(next);
    // barrinha sutil de confirmação (regra de UX: nada agressivo)
    setCitInsertFlash(true);
    setTimeout(() => setCitInsertFlash(false), 650);
    showToast("Citação inserida — referência adicionada às Referências.");
  };

  // Arrastar IMAGEM (biblioteca ou desktop) → marcador de figura da engine.
  const IMG_MAX_BYTES = 8 * 1024 * 1024;
  const isImageName = (s: string) => /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(s || "");
  const readFileAsDataUri = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ""));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });
  const urlToDataUri = async (url: string): Promise<string> => {
    const res = await fetch(url);
    const blob = await res.blob();
    return readFileAsDataUri(new File([blob], "img", { type: blob.type }));
  };

  const insertDroppedImage = async (
    filename: string,
    cursor: number,
    getUri: () => Promise<string>,
    size?: number,
  ) => {
    if (size && size > IMG_MAX_BYTES) {
      showToast("Imagem muito grande para embutir (máx. 8 MB).");
      return;
    }
    let dataUri = "";
    try {
      dataUri = await getUri();
    } catch {
      showToast("Não consegui ler a imagem.");
      return;
    }
    if (!dataUri.startsWith("data:image")) {
      showToast("Arquivo não é uma imagem válida.");
      return;
    }
    if (dataUri.length > IMG_MAX_BYTES * 1.4) {
      showToast("Imagem muito grande para embutir (máx. 8 MB).");
      return;
    }
    const title = sanitizeFigureTitle(filename);
    setDocContent((prev) =>
      insertImageMarker(prev, Math.min(cursor, prev.length), { title, dataUri }),
    );
    setCitInsertFlash(true);
    setTimeout(() => setCitInsertFlash(false), 650);
    showToast("Imagem inserida como figura — ajuste o título/fonte no texto.");
  };

  // Barra do editor: insere o bloco ABNT no caret como bloco próprio e seleciona o que o aluno vai reescrever.
  const inserirBlocoAbnt = (b: BlocoAbnt) => {
    const ta = textareaRef.current;
    const cursor = ta ? (ta.selectionStart ?? docContent.length) : docContent.length;
    const { block, select } = BLOCOS[b];
    const r = insertBlock(docContent, cursor, block, select);
    setDocContent(r.value);
    requestAnimationFrame(() => {
      const t = textareaRef.current; if (!t) return;
      t.focus();
      try { t.setSelectionRange(r.start, r.end); } catch { /* */ }
    });
  };
  const inserirImagemAbnt = (file: File) => {
    const ta = textareaRef.current;
    const cursor = ta ? (ta.selectionStart ?? docContent.length) : docContent.length;
    void insertDroppedImage(file.name, cursor, () => readFileAsDataUri(file), file.size);
  };

  // Handler único do editor: citação (intacto) → imagem do desktop → imagem da biblioteca.
  const handleEditorDrop = (e: React.DragEvent<HTMLTextAreaElement>) => {
    if (e.dataTransfer.getData("text/zaeon-citation")) {
      handleCitationDrop(e);
      return;
    }
    // Lê tudo de forma SÍNCRONA (dataTransfer some após await).
    const ta = textareaRef.current;
    const cursor = ta ? (ta.selectionStart ?? docContent.length) : docContent.length;
    const imgFile = Array.from(e.dataTransfer.files || []).find((f) =>
      f.type.startsWith("image/"),
    );
    if (imgFile) {
      e.preventDefault();
      void insertDroppedImage(imgFile.name, cursor, () => readFileAsDataUri(imgFile), imgFile.size);
      return;
    }
    const fileId = e.dataTransfer.getData("text/zaeon-file");
    if (fileId) {
      const lib = libraryFiles.find((f) => f.id === fileId);
      if (lib && (isImageName(lib.title) || isImageName(lib.pdfUrl))) {
        e.preventDefault();
        void insertDroppedImage(lib.title, cursor, () => urlToDataUri(lib.pdfUrl));
      }
    }
  };

  // 🔥 FETCH CORRECTO PARA O EXAMINER (Quiz)
  const handleSpecialistQuery = async (
    specialistType: "examiner",
    inputVal: string,
  ) => {
    if (!inputVal.trim()) return;
    setIsExaminerTyping(true);
    setExaminerPrompt("");

    setSpecialistChatHistory((prev) => ({
      ...prev,
      [specialistType]: [
        ...prev[specialistType],
        { role: "user", text: inputVal },
      ],
    }));

    try {
      const currentHistory = specialistChatHistory[specialistType];
      const historyForGemini = currentHistory.map((m) => ({
        role: m.role === "ai" ? "model" : "user",
        parts: [{ text: m.text }],
      }));

      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: inputVal,
          agent: specialistType,
          fileData: activeFileContext,
          history: historyForGemini,
          systemContext: buildSystemContext(),
        }),
      });
      const data = await response.json();

      if (data.text) {
        setSpecialistChatHistory((prev) => ({
          ...prev,
          [specialistType]: [
            ...prev[specialistType],
            { role: "ai", text: data.text },
          ],
        }));
      }
    } catch (e) {
      console.error(e);
      showToast("Falha de conexão.");
    } finally {
      setIsExaminerTyping(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copiado para a área de transferência!");
    } catch (err) {
      console.error(err);
    }
  };

  /** a pesquisa ficou SALVA de verdade (exportou ou o servidor confirmou): quem quiser saber escuta (o tutorial do tablet) */
  const avisarPesquisaSalva = () => {
    try { window.dispatchEvent(new CustomEvent(EVT_PESQUISA_SALVA, { detail: { titulo: docTitle.replace(/\.(pdf|docx)$/i, ""), palavras: contarPalavras(docContent), workId: currentWorkIdRef.current } })); } catch { /* */ }
  };
  const handleSaveWorkspace = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (saveState === "saving") return;

    setSaveState("saving");
    try {
      const payload = {
        userId: session?.user?.email || "anonymous_user",
        workTitle: docTitle,
        workContent: docContent,
        workType: workType,
        citations: JSON.stringify(citationNotes),
      };

      const r = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw new Error(`workspace ${r.status}`);

      setSaveState("saved");
      avisarPesquisaSalva();
      setTimeout(() => setSaveState("idle"), 2500);
    } catch (error) {
      console.error(error);
      setSaveState("idle");
      showToast("Erro ao salvar progresso.");
    }
  };

  const handlePublish = async () => {
    if (!publishFormat) return;
    setIsSystemProcessing(true);
    try {
      const blob = new Blob([docContent], {
        type:
          publishFormat === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${docTitle.replace(/\s+/g, "_")}.${publishFormat === "pdf" ? "pdf" : "docx"}`;
      a.click();
      URL.revokeObjectURL(url);
      setIsPublishOpen(false);
      setPublishFormat(null);
      showToast("Documento publicado com sucesso.");
    } catch (e) {
      console.error(e);
    } finally {
      setIsSystemProcessing(false);
    }
  };

  const handleABNTExport = async (format: "pdf" | "docx") => {
    setIsExporting(true);
    setAbntWarnings([]);
    setExportProgress(["Estruturando seções com IA (ABNT Structurer)..."]);

    // Tenta parsear marcadores estruturados do editor
    // Contrato editor → motor: cada seção sai em blocos limpos (o motor normaliza de novo; isto
    // garante que o que a Prévia ABNT mostrou é o que vai pro Word).
    const parsedSections = parseAbntMarkers(docContent)?.map((s) => ({
      ...s,
      content: cleanContent(s.content),
      subsections: s.subsections.map((sub) => ({ ...sub, content: cleanContent(sub.content) })),
    })) ?? null;

    try {
      const response = await fetch("/api/documents/abnt-export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: docTitle.replace(/\.pdf$/i, "").replace(/\.docx$/i, ""),
          content: docContent,
          workType: workType || "Artigo",
          // envia campos estruturados (NBR 6023:2018) + text como fallback
          citations: persistedCitations.map((c) => ({
            id: c.id,
            text: c.abnt,
            authors: c.authors,
            title: c.title,
            year: c.year,
            venue: c.venue,
            doi: c.doi,
            url: c.url,
          })),
          author: session?.user?.name || "Autor",
          institution: abntMeta.institution,
          course: (session?.user as any)?.course || "",
          advisor: abntMeta.advisor || undefined,
          city: abntMeta.city,
          year: abntMeta.year,
          format,
          fontChoice: abntMeta.fontChoice,
          parsedSections: parsedSections ?? undefined,
          researchWorkId: currentWorkIdRef.current ?? undefined, // conquista "trabalho concluído" → credencial Solana
        }),
      });

      setExportProgress((prev) => [
        ...prev,
        "Aplicando normas NBR 14724:2011...",
        "Gerando arquivo final...",
      ]);

      if (response.status === 503) {
        const json = await response.json();
        showToast("Serviço ABNT offline. Rode o abnt-service na porta 8001.");
        return;
      }

      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        showToast(json.error || "Erro ao gerar documento ABNT.");
        return;
      }

      // Exibe warnings retornados pelo agente
      const warningsHeader = response.headers.get("X-ABNT-Warnings");
      if (warningsHeader) {
        const warns = JSON.parse(warningsHeader) as string[];
        if (warns.length > 0) setAbntWarnings(warns);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = (docTitle || "pesquisa")
        .replace(/\s+/g, "_")
        .replace(/[^a-zA-Z0-9_\-]/g, "");
      a.download = `${safeName}_ABNT.${format === "pdf" ? "pdf" : "docx"}`;
      a.click();
      URL.revokeObjectURL(url);

      showToast(`Documento ABNT exportado com sucesso!`);
      avisarPesquisaSalva();
      setIsSaveModalOpen(false);
      setAbntStep(1);
    } catch (err) {
      console.error(err);
      showToast("Erro inesperado ao exportar documento ABNT.");
    } finally {
      setIsExporting(false);
      setExportProgress([]);
    }
  };

  const getCardStyle = (sectionName: string) => {
    const isActive = activeSection === sectionName;
    return `transition-all duration-300 border-2 ${isActive ? "border-cyan-500 ring-4 ring-cyan-500/10" : "border-slate-300 dark:border-white/10"} bg-white dark:bg-[#0f172a] shadow-xl`;
  };

  const triggerMiniTour = (tab: string) => {
    if (["news", "profile"].includes(tab)) {
      setMiniTourTab(tab);
      setTimeout(() => setMiniTourTab(null), 6000);
    }
  };

  const handleTabChange = (tab: string) => {
    if (!visitedTabs.has(tab)) {
      setVisitedTabs((prev) => new Set([...prev, tab]));
      triggerMiniTour(tab);
    }
    setActiveTab(tab as any);
  };

  const isTeacher = (session?.user as any)?.role === "teacher";

  const getTabMeta = () => {
    switch (activeTab) {
      case "sala-de-estudos":
        return {
          title: "Sala de Estudos",
          subtitle: "Aulas, comunidade, provas e projetos do seu curso",
        };
      case "pesquisas":
        return {
          title: "Pesquisas",
          subtitle: "Todas as pesquisas iniciadas via agente",
        };
      case "escritorio":
        return {
          title: "Escritório",
          subtitle: "Coworking com a turma e os agentes — @agente convoca",
        };
      case "mensagens":
        return {
          title: "Mensagens",
          subtitle: "Converse com seus agentes e com quem você conhece",
        };
      case "pevem":
        return {
          title: "Pevem News",
          subtitle: "Notificações e atualizações do sistema Pevem",
        };
      case "news":
        return {
          title: "Central de Notícias",
          subtitle:
            "Atualizações, relatórios e eventos do ecossistema acadêmico",
        };
      case "profile":
        return {
          title: "Identidade Neural",
          subtitle: "Seu perfil, conquistas e rede de colaboração",
        };
      default:
        return {
          title: "Sala de Pesquisa",
          subtitle: "Agente de pesquisa, biblioteca de PDFs e exportação ABNT",
        };
    }
  };
  const tabMeta = getTabMeta();

  if (!mounted || status === "loading") {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 dark:bg-skfundo">
        <IosLoader />
      </div>
    );
  }

  const salaComChat = activeTab === "sala-de-estudos" || activeTab === "pesquisa";
  // no celular a gaveta mostra sempre os rótulos (é a sidebar aberta, só que escondida até o ☰)
  const sidebarAberta = celular ? true : isSidebarOpen;
  // EXTRAS — layout, foco e voltar: colados no pé da sidebar (pedido do dono — mais espaço pras salas e conversas)
  const extras = (
    <div className={`flex flex-col gap-1.5 shrink-0 ${deitado ? "" : "px-[7px] pt-2 pb-3"}`}>
      <div className="h-[1px] bg-slate-300 dark:bg-white/10" />
      <button
        data-tour="layout-toggle"
        onClick={() => setIsChatLeft(!isChatLeft)}
        className={`flex items-center gap-3 p-2 rounded-xl border border-transparent hover:bg-slate-100 dark:hover:bg-white/10 text-black dark:text-white group ${pill(sidebarAberta)}`}
      >
        <ArrowsRightLeftIcon className="w-5 h-5 shrink-0 group-hover:text-cyan-500" />
        <Rotulo v={sidebarAberta}>{t("labSidebar.layout")}</Rotulo>
      </button>
      <button
        data-tour="focus-mode"
        onClick={toggleFocusMode}
        className={`flex items-center gap-3 p-2 rounded-xl border ${isFocusMode ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/30" : "border-transparent text-black dark:text-white hover:bg-slate-100 dark:hover:bg-white/5"} ${pill(sidebarAberta)}`}
      >
        {isFocusMode ? (
          <EyeIcon className="w-5 h-5 shrink-0" />
        ) : (
          <PowerIcon className="w-5 h-5 shrink-0" />
        )}
        <Rotulo v={sidebarAberta}>{t("labSidebar.focus")}</Rotulo>
      </button>
      {/* Voltar: de volta ao cyberespaço (o lounge só é carregado enquanto se está nele). */}
      <button
        data-tour="voltar-cyberespaco"
        onClick={() => {
          // no TABLET (o lab aberto por cima do cyberespaço): só guarda o tablet — o cyberespaço já está ali atrás
          if (noTablet.current || (window.parent !== window && pedeTablet(window.location.search))) { window.parent.postMessage({ type: MSG_FECHAR_TABLET }, window.location.origin); return; }
          musica().destravar(); router.push(LOUNGE_ROTA);
        }}
        aria-label={t("labSidebar.return")}
        className={`flex items-center gap-3 p-2 rounded-xl border border-transparent text-black dark:text-white hover:bg-slate-100 dark:hover:bg-white/5 group ${pill(sidebarAberta)}`}
      >
        <ArrowUturnLeftIcon className="w-5 h-5 shrink-0 group-hover:text-cyan-500" />
        {/* #837: no celular, "Voltar" sozinho confundia com o ◀ do aparelho — lá ele diz pra onde vai */}
        <Rotulo v={sidebarAberta}>{celular ? t("labSidebar.cyberspace") : t("labSidebar.back")}</Rotulo>
      </button>
    </div>
  );
  // #938: quais listas da barra ficam abertas — uma por vez (celular: pela aba; computador: pelo mouse)
  const ramos = ramosAbertos({ celular, sidebarAberta, activeTab, abaEstudos, telaChat: agente.tela === "chat", estudoArtefato, emFoco, estudosNaSetinha });
  // #1026 (item 6): celular — a setinha que abre e fecha a lista dos estudos em qualquer tela
  const setinhaEstudos = celular && podeTerEstudos({ sidebarAberta, activeTab, abaEstudos, estudoArtefato });
  // Aberta, a sidebar passa POR CIMA do conteúdo — a página nunca se reorganiza por causa dela.
  const recuoSidebar: React.CSSProperties = isEmbedded || celular ? {} : { [isChatLeft ? "paddingRight" : "paddingLeft"]: SIDEBAR_FECHADA + 26 };
  const barraCelular = casca.barra;
  const mostrarBarra = barraCelular && !teclado && !(activeTab === "mensagens" && conversaNoCelular);

  return (
    <ConversasSlotContext.Provider value={isEmbedded ? null : { el: slotConversas, sala: activeTab === "pesquisa" ? "pesquisa" : activeTab === "sala-de-estudos" ? "estudos" : null }}>
    <BlueprintsSlotContext.Provider value={isEmbedded ? null : { el: slotBlueprints }}>
    <style>{BARRAS_DE_ROLAGEM}</style>
    <div
      ref={raizDoLab}
      // #991 PR 2 (achado 14): a altura é a da tela VISÍVEL (100dvh). Antes as duas classes vinham juntas ("h-screen
      // h-[100dvh]") e no CSS gerado a .h-screen (100vh) vinha depois e vencia: no Chrome do Android 100vh conta a tela
      // sem a barra de endereço, então a página ficava ~56px mais alta que o que se vê — rolava, o topo da conversa
      // sumia debaixo da barra da ZAEON e o campo ficava cortado (no Foco, sem a barra de endereço, cabia). No estilo, o
      // 100dvh sempre vence; navegador antigo, sem dvh, ignora e fica a .h-screen.
      style={isEmbedded ? undefined : { height: "100dvh" }}
      className={`relative transition-all duration-500 overflow-hidden flex font-sans w-full bg-slate-100 dark:bg-skfundo
            ${isEmbedded ? "h-full" : "h-screen"}
            ${!isEmbedded ? (isFocusMode ? (deitado ? "pt-1" : "pt-[max(1rem,env(safe-area-inset-top))]") : celular ? (deitado ? "pt-[46px]" : "pt-[calc(68px+env(safe-area-inset-top))]") : `pt-[68px] md:pt-[100px] [@media(min-width:768px)_and_(max-height:720px)]:!pt-[84px]`) : ""}
        `}
    >
      {/* NOTIFICAÇÃO FLUTUANTE (TOAST) */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[9999] bg-black dark:bg-white text-white dark:text-black px-6 py-3 rounded-full shadow-2xl text-[11px] font-bold tracking-widest flex items-center gap-3 border border-slate-800 dark:border-slate-200"
          >
            <CheckBadgeIcon className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navbar — apenas fora do modo embutido */}
      {!isEmbedded && (
        <AnimatePresence>
          {!isFocusMode && (
            <motion.div
              initial={{ opacity: 0, y: -50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -100 }}
              className="absolute top-0 left-0 w-full z-[595]"
            >
              <Navbar />
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* SIDEBAR — fina (ícones) ou FIXADA aberta com as conversas da sala ativa (estilo ChatGPT).
          Oculta quando embutido (workstation provê a navegação). */}
      {!isEmbedded && (
        <>
        {/* celular: o fundo escuro da gaveta aberta (toque fora = fecha) */}
        {celular && gaveta && <div aria-hidden className="fixed inset-0 z-[589] bg-black/45 backdrop-blur-[2px]" onClick={() => setGaveta(false)} />}
        <motion.nav
          ref={navRef}
          {...(celular ? {} : hoverSidebar)}
          // celular: escolher um destino na gaveta fecha a gaveta (menus/campos dentro dela, não)
          // (#713: o fechar-ao-escolher mora num ouvinte do DOM — a lista de conversas entra aqui por PORTAL, e o
          //  clique de dentro de um portal não passava por um onClickCapture do React deste elemento)
          aria-hidden={celular && !gaveta ? true : undefined}
          initial={false}
          animate={{ width: sidebarAberta ? SIDEBAR_ABERTA : SIDEBAR_FECHADA, x: celular && !gaveta ? -(SIDEBAR_ABERTA + 24) : 0 }}
          transition={{ type: "tween", duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
          className={`fixed ${celular ? "left-2" : isChatLeft ? "right-4" : "left-4"} z-[590] [font-family:var(--font-tech),sans-serif] ${deitado ? "py-2.5" : "py-6"} rounded-[24px] border backdrop-blur-2xl overflow-hidden transition-colors
            bg-gradient-to-b from-sky-100/90 to-blue-200/80 border-blue-300/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]
            dark:from-transparent dark:to-transparent dark:border-white/10 dark:shadow-[0_12px_40px_-12px_rgba(0,0,0,0.6)]
            ${celular ? "dark:bg-skgaveta/[0.96] bg-sky-50" : "dark:bg-skvidro/55"}
            ${isFocusMode && barraCelular ? "top-[max(1rem,env(safe-area-inset-top))] h-[calc(100dvh-76px-max(1rem,env(safe-area-inset-top))-env(safe-area-inset-bottom))]" : isFocusMode ? "top-4 h-[calc(100vh-32px)]" : celular ? "top-[calc(68px+env(safe-area-inset-top))] h-[calc(100dvh-68px-76px-env(safe-area-inset-top)-env(safe-area-inset-bottom))]" : `top-[100px] h-[calc(100vh-140px)] [@media(min-width:768px)_and_(max-height:720px)]:!top-[84px] [@media(min-width:768px)_and_(max-height:720px)]:!h-[calc(100vh-108px)]`}`}
        >
          {/* Conteúdo com LARGURA FIXA: a sidebar só recorta (54 ↔ 264 px) — nada se reorganiza no meio da animação.
              DESCANSADA (o trilho): cada ícone na sua pill, os rótulos somem; ABERTA: as pills se esticam com o nome. */}
          <div className="h-full flex flex-col" style={{ width: SIDEBAR_ABERTA - 2 }}>
          {/* #938: sem `title` nos botões da barra — a caixinha cinza do navegador ficava fora do design da Zaeon, e o nome
              já aparece escrito (passar o mouse abre a barra; no celular ela está sempre aberta). Quem lê tela ouve o nome. */}
          {/* #963: numa tela baixa (o notebook, 1366×768) a lista não cabia e o último ícone (o Perfil, com o número das
              notificações) saía cortado ao meio, com a linha passando nele: os vãos encolhem e o pé esmaece — quando
              ainda não couber, dá para ver que a lista rola */}
          <div ref={listaDaBarra} data-lista-barra="" className={`flex-1 min-h-0 flex flex-col gap-3 [@media(min-width:768px)_and_(max-height:720px)]:gap-2 px-[7px] overflow-y-auto overflow-x-hidden ${sidebarAberta ? "custom-scrollbar" : "no-scrollbar"}`} style={ESMAECER_PE}>
            {/* O CHAT tem a aba dele: a FOTO e o NOME do agente (o nome brilha enquanto a resposta é processada), com as
                conversas embaixo. Depois a "Sala de Estudos" (o board). O "Marketplace" (a vitrine, destacado) mora no pé da
                lista, acima do Perfil. Sem pills no topo da sala — tudo aqui. */}
            <div ref={estudosChatRef} {...handlersChat(estudosChatRef, "aura")} className="flex shrink-0 flex-col gap-3">
            <button
              data-tour="estudos"
              onClick={() => abrirAgente()}
              aria-label={trocandoPara ? t("labSidebar.switching", { name: agenteChat(trocandoPara).nome }) : agente.tela === "chat" && agenteProcessando ? t("labSidebar.replying", { name: agente.nome }) : t("labSidebar.talk", { name: agente.nome })}
              className={`${navItem(agente.tela === "ide" ? activeTab === "octa" : activeTab === "sala-de-estudos" && abaEstudos === "meus-estudos", "blue")} ${pill(sidebarAberta)} !p-[7px]`}
            >
              {/* o ROSTO: clicar nele abre o seletor de agente (o resto da pill abre a conversa do agente atual) */}
              <span
                role="button"
                tabIndex={0}
                aria-haspopup="menu"
                aria-expanded={!!seletorAgente}
                aria-label={t("labSidebar.change", { name: agente.nome })}
                onClick={(e) => { e.stopPropagation(); setSeletorAgente(seletorAgente ? null : e.currentTarget.getBoundingClientRect()); }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setSeletorAgente(e.currentTarget.getBoundingClientRect()); } }}
                className={`relative grid place-items-center shrink-0 w-[22px] h-[22px] rounded-full cursor-pointer hover:ring-2 hover:ring-cyan-300/70 ${agente.tela === "chat" && agenteProcessando && !trocandoPara ? "ring-2 ring-cyan-300/80 shadow-[0_0_14px_rgba(34,211,238,0.85)] motion-safe:animate-pulse" : ""}`}
              >
                {trocandoPara ? (
                  <Loader2 className="w-[18px] h-[18px] animate-spin text-cyan-500 dark:text-cyan-300" aria-hidden />
                ) : agente.id === "octa" ? (
                  <OctaIcon size={22} className="text-cyan-700 dark:text-cyan-200" />
                ) : agente.id !== "aura" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/avatars/${agente.id}/idle.sm.webp`} alt="" width={22} height={22} className="h-[22px] w-[22px] rounded-full object-cover object-top" />
                ) : (
                  <RostoDaAba agentId={AGENTE_CHAT.id} nome={AGENTE_CHAT.nome} ativa={activeTab === "sala-de-estudos" && abaEstudos === "meus-estudos"} size={22}>
                    <span className="text-[13px] leading-none text-cyan-500 dark:text-cyan-300">⟁</span>
                  </RostoDaAba>
                )}
              </span>
              <Rotulo v={sidebarAberta}>
                <span className={agente.tela === "chat" && agenteProcessando ? "nome-agente-brilhando" : "normal-case text-[12px] tracking-wide"}>{trocandoPara ? agenteChat(trocandoPara).nome : agente.nome}</span>
              </Rotulo>
            </button>
            {seletorAgente && (
              <SeletorDeAgente
                ancora={seletorAgente}
                agentes={agentesDisponiveis(agentesPlugados)}
                atual={agente.id}
                // eslint-disable-next-line @next/next/no-img-element
                icone={(id) => {
                  if (id === "octa") return <OctaIcon size={20} />;
                  // agente da orquestra (plugado na Loja): selo com a sigla e a cor do laboratório — não tem avatar 3D
                  const orq = agenteOrquestra(id);
                  if (orq) return <span className="flex h-8 w-8 items-center justify-center rounded-full font-mono text-[11px] font-black text-white ring-1 ring-white/20" style={{ background: `linear-gradient(135deg, ${orq.cor}, #0b1020)` }}>{orq.sigla}</span>;
                  return <img src={`/avatars/${id}/idle.sm.webp`} alt="" width={32} height={32} className="h-8 w-8 rounded-full object-cover object-top" />;
                }}
                onEscolher={(id) => void trocarAgente(id)}
                onFechar={() => setSeletorAgente(null)}
              />
            )}
            {/* Só o módulo ATUAL abre os submódulos (conversas); os outros ficam fechadinhos. */}
            {/* #938: uma lista por vez (ramosAbertos) — no celular, quem escolhe é a aba; no computador, o mouse */}
            <Ramo aberto={ramos.aura}>
              {activeTab === "sala-de-estudos"
                ? <div ref={setSlotConversas} className={RAMO_ATIVO} />
                : <div className={RAMO}><ConversasDaSala sala="estudos" onEntrar={() => setActiveTab("sala-de-estudos")} /></div>}
            </Ramo>
            </div>
            {/* Sala de Estudos: os ESTUDOS moram embaixo dela, em gavetas por dia — como as conversas do chat.
                #934: com o estudo como artefato, a lista aparece de QUALQUER tela (EstudosNaSidebar, que carrega sozinha),
                com "Em grupo" (coletivos e boards) embaixo. Sem a flag, a Sala de antes desenha os blueprints aqui por
                portal (components/blueprint/BlueprintsSlot), só com ela na tela. */}
            <div ref={salaEstudosRef} {...handlersChat(salaEstudosRef, "sala")} className="flex shrink-0 flex-col gap-3">
            <div className="relative flex flex-col">
            <button
              data-tour="tab-feed"
              onClick={() => irEstudos("feed")}
              className={`${navItem(activeTab === "sala-de-estudos" && abaEstudos === "feed", "blue")} ${pill(sidebarAberta)}`}
            >
              <DocumentTextIcon className="w-5 h-5 shrink-0" />
              {/* #845: no celular, o mesmo nome da barra de baixo ("Estudos") */}
              <Rotulo v={sidebarAberta}>{celular ? t("labSidebar.studies") : t("labSidebar.study")}</Rotulo>
            </button>
            {setinhaEstudos && (
              <button type="button" data-setinha-estudos="" data-gaveta-fica="" onClick={() => setEstudosNaSetinha(!ramos.sala)} aria-expanded={ramos.sala} aria-label={t("labSidebar.studiesList")}
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-slate-600 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60 dark:text-white/70 dark:hover:bg-white/10">
                <ChevronDown className={`h-5 w-5 transition-transform duration-200 motion-reduce:transition-none ${ramos.sala ? "rotate-180" : ""}`} aria-hidden />
              </button>
            )}
            </div>
            <Ramo aberto={ramos.sala}>
              {estudoArtefato
                ? <div className={`${RAMO_ATIVO} overflow-y-auto custom-scrollbar`}><EstudosNaSidebar ativo={ramos.sala} onEntrar={() => setActiveTab("sala-de-estudos")} /></div>
                : <div ref={setSlotBlueprints} className={RAMO_ATIVO} />}
            </Ramo>
            </div>
            {/* #845: no celular a Biblioteca (documentos, citações, pasta) abre daqui — a faixa saiu da conversa */}
            {celular && (
              <button type="button" onClick={() => { irEstudos("meus-estudos"); abrirBiblioteca(); }}
                className={`${navItem(false, "blue")} ${pill(sidebarAberta)}`}>
                <Library className="w-5 h-5 shrink-0" />
                <Rotulo v={sidebarAberta}>{t("labSidebar.library")}</Rotulo>
              </button>
            )}

            {/* Sala de Pesquisa — no chat único ela é o MODO PESQUISA do chat da Aura (sem item próprio) */}
            {!CHAT_UNICO && (
            <div ref={pesquisaChatRef} {...handlersChat(pesquisaChatRef, "pesquisa")} className="flex shrink-0 flex-col gap-3">
              <button
                data-tour="pesquisa"
                onClick={() => setActiveTab("pesquisa")}
                className={`${navItem(activeTab === "pesquisa", "purple")} ${pill(sidebarAberta)}`}
              >
                <AcademicCapIcon className="w-5 h-5 shrink-0" />
                <Rotulo v={sidebarAberta}>{t("labSidebar.research")}</Rotulo>
              </button>
              {UNIFIED && (
                <Ramo aberto={ramos.pesquisa}>
                  {activeTab === "pesquisa"
                    ? <div ref={setSlotConversas} className={RAMO_ATIVO} />
                    : <div className={RAMO}><ConversasDaSala sala="pesquisa" onEntrar={() => setActiveTab("pesquisa")} /></div>}
                </Ramo>
              )}
            </div>
            )}

            {/* Projetos — Zaeon Code (IDE agêntica; auto-protegida por plano/curso). ESCONDIDA até
                NEXT_PUBLIC_PROJETOS=on (vira feature depois; o código segue aqui). */}
            {PROJETOS && (
            <button
              onClick={() => setActiveTab("projetos")}
              className={`${navItem(activeTab === "projetos", "cyan")} ${pill(sidebarAberta)}`}
            >
              <Code2 className="w-5 h-5 shrink-0" />
              <Rotulo v={sidebarAberta}>{t("labSidebar.projects")}</Rotulo>
            </button>
            )}

            {/* Escritório: os agentes da Zaeon como um lugar */}
            <button
              onClick={() => setActiveTab("escritorio")}
              className={`${navItem(activeTab === "escritorio", "cyan")} ${pill(sidebarAberta)}`}
            >
              <Building2 className="w-5 h-5 shrink-0" />
              <Rotulo v={sidebarAberta}>{t("labSidebar.office")}</Rotulo>
            </button>

            {/* Mensagens (P1): só com a flag ligada (o resumo responde 200); o selo = não lidas */}
            {mensagensResumo.ligado && (
              <button
                onClick={() => setActiveTab("mensagens")}
                className={`${navItem(activeTab === "mensagens", "cyan")} ${pill(sidebarAberta)} relative`}
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <Rotulo v={sidebarAberta}>{t("labSidebar.messages")}</Rotulo>
                {mensagensResumo.naoLidas > 0 && (
                  <span aria-label={t("mensagens.unread", { count: mensagensResumo.naoLidas })} className="absolute right-1.5 top-1 rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white dark:bg-cyan-400 dark:text-slate-900">
                    {textoSelo(mensagensResumo.naoLidas)}
                  </span>
                )}
              </button>
            )}

            {/* #845: no celular o traço + os vãos viravam um buraco entre Escritório e Marketplace */}
            {!celular && <div className="h-[1px] bg-slate-300 dark:bg-white/10 my-1" />}

            {/* Marketplace — área especial: fora da lista das salas, logo acima do Perfil (pedido do dono). */}
            <button
              data-tour="tab-community"
              onClick={() => irEstudos("community")}
              // #837: no celular o destaque permanente parecia "aceso" junto com a aba aberta (Perfil e Marketplace ao mesmo
              // tempo) — lá ele só acende quando a vitrine está aberta; no computador segue destacado (pedido do dono)
              className={`${activeTab === "sala-de-estudos" && abaEstudos === "community" ? `${NAV_BASE} ${NAV_ACTIVE_PILL} !ring-cyan-400/50` : celular ? navItem(false, "blue") : `${NAV_BASE} ${DESTAQUE}`} ${pill(sidebarAberta)}`}
            >
              <ShoppingBagIcon className="w-5 h-5 shrink-0" />
              <Rotulo v={sidebarAberta}>{t("siteNav.market")}</Rotulo>
            </button>

            {/* Perfil — #914: o número azul abre a lista pequena; o botão abre o Perfil (lista completa) */}
            <SeloNotificacoes barraAberta={sidebarAberta} onVerTodas={() => { setPerfilVisitado(null); setActiveTab("profile"); }}>
            <button
              data-tour="profile-tab"
              onClick={() => { setPerfilVisitado(null); setActiveTab("profile"); }}
              className={`${navItem(activeTab === "profile", "violet")} ${pill(sidebarAberta)}`}
            >
              <UserCircleIcon className="w-5 h-5 shrink-0" />
              <Rotulo v={sidebarAberta}>{t("labSidebar.profile")}</Rotulo>
            </button>
            </SeloNotificacoes>
            {/* #998 PR 2 (item 19): com o celular deitado o pé fixo (153px) tomava o Menu e a lista sumia — lá ele rola junto */}
            {deitado && extras}
          </div>
          {!deitado && extras}
          </div>
        </motion.nav>
        {/* celular: a BARRA DE BAIXO — ☰ abre a gaveta (conversas, Marketplace, layout…); o resto leva direto às salas */}
        {mostrarBarra && (
          <nav aria-label={t("labSidebar.navigation")} className="fixed inset-x-0 bottom-0 z-[591] [font-family:var(--font-tech),sans-serif] flex items-stretch justify-around border-t border-slate-200 bg-white/95 backdrop-blur-xl dark:border-white/10 dark:bg-[#0b0b16]/95"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
            {[
              { id: "menu", rotulo: t("labSidebar.menu"), icone: <Bars3Icon className="w-5 h-5" />, ativo: gaveta, onClick: () => setGaveta((v) => !v) },
              { id: "aura", rotulo: agente.nome, icone: <span className="text-[18px] leading-none text-cyan-500 dark:text-cyan-300">⟁</span>, ativo: !gaveta && (agente.tela === "ide" ? activeTab === "octa" : activeTab === "sala-de-estudos" && abaEstudos === "meus-estudos"), onClick: () => { setGaveta(false); abrirAgente(); } },
              { id: "estudos", rotulo: t("labSidebar.studies"), icone: <DocumentTextIcon className="w-5 h-5" />, ativo: !gaveta && activeTab === "sala-de-estudos" && abaEstudos === "feed", onClick: () => { setGaveta(false); irEstudos("feed"); } },
              // Mensagens (P1) ligadas: o lugar do Escritório na barra vira Mensagens (o Escritório segue no ☰)
              mensagensResumo.ligado
                ? { id: "mensagens", rotulo: t("labSidebar.messages"), icone: <span className="relative"><MessageCircle className="w-5 h-5" />{mensagensResumo.naoLidas > 0 && <span className="absolute -right-2.5 -top-1.5 rounded-full bg-blue-600 px-1 text-[9px] font-bold leading-[14px] text-white dark:bg-cyan-400 dark:text-slate-900">{textoSelo(mensagensResumo.naoLidas)}</span>}</span>, ativo: !gaveta && activeTab === "mensagens", onClick: () => { setGaveta(false); setActiveTab("mensagens"); } }
                : { id: "escritorio", rotulo: t("labSidebar.office"), icone: <Building2 className="w-5 h-5" />, ativo: !gaveta && activeTab === "escritorio", onClick: () => { setGaveta(false); setActiveTab("escritorio"); } },
              { id: "perfil", rotulo: t("labSidebar.profile"), icone: <span className="relative"><UserCircleIcon className="w-5 h-5" />{notificacoesNovas > 0 && <span data-testid="selo-perfil-celular" className="absolute -right-2.5 -top-1.5 rounded-full bg-blue-600 px-1 text-[9px] font-bold leading-[14px] text-white dark:bg-cyan-400 dark:text-slate-900">{textoSelo(notificacoesNovas)}</span>}</span>, ativo: !gaveta && activeTab === "profile", onClick: () => { setGaveta(false); setPerfilVisitado(null); setActiveTab("profile"); } },
            ].map((b) => (
              <button key={b.id} type="button" onClick={b.onClick} aria-current={b.ativo ? "page" : undefined}
                aria-label={b.rotulo}
                className={`flex ${deitado ? "min-h-[44px]" : "min-h-[60px]"} flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-bold tracking-tight transition-colors ${b.ativo ? "text-blue-600 dark:text-cyan-300" : "text-slate-500 dark:text-white/55"}`}>
                {/* #832: deitado, a barra fica baixa (só os ícones) — cada pixel de altura é da conversa */}
                {b.icone}{!deitado && <span className="max-w-[72px] truncate">{b.rotulo}</span>}
              </button>
            ))}
          </nav>
        )}
        </>
      )}

      {/* #845: celular em modo Foco — a saída à vista (o ◀ também sai)
          #991 (achado 2): no alto, no meio, e some sozinha em 3 s (antes ficava embaixo, em cima do botão de enviar);
          tocar no alto da tela traz de volta */}
      {focoNoCelular && (
        <>
          {/* #991 PR 2 (achados 15 e 17): uma peça só, menor e colada no alto — a dica vai DENTRO da pílula, numa linha menor
              e cinza (antes era um balão claro solto no tema escuro); enquanto ela aparece, a tela desce (o <main> abaixo)
              e nada do cabeçalho da conversa fica coberto */}
          <div data-saida-foco={saidaVisivel ? "sim" : "nao"}
            className={`fixed left-1/2 z-[592] flex -translate-x-1/2 justify-center transition-opacity duration-300 ${saidaVisivel ? "opacity-100" : "pointer-events-none opacity-0"}`}
            style={{ top: "calc(4px + env(safe-area-inset-top))" }}>
            <button type="button" onClick={sairDoFoco} onFocus={mostrarSaida}
              className={`inline-flex items-center gap-2 border border-cyan-500/40 bg-white/95 px-4 text-slate-800 shadow-lg backdrop-blur-xl dark:bg-[#0b0b16]/95 dark:text-white ${telaCheiaFoco ? "min-h-[44px] rounded-[22px] py-1" : "min-h-[40px] rounded-full"}`}>
              <EyeIcon className="h-4 w-4 shrink-0 text-cyan-500 dark:text-cyan-300" aria-hidden />
              <span className="flex flex-col items-start leading-tight">
                <span className="text-[13px] font-bold">{t("labSidebar.exitFocus")}</span>
                {telaCheiaFoco && (
                  <span data-dica-tela-cheia="" className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t("labSidebar.exitFocusHint", "Deslize da borda para ver os botões do celular")}
                  </span>
                )}
              </span>
            </button>
          </div>
        </>
      )}
      {/* LOADING da troca de agente: cobre a área até a tela do novo agente estar pronta */}
      {trocandoPara && (
        <div role="status" className="fixed inset-0 z-[580] grid place-items-center bg-white/40 dark:bg-black/40 backdrop-blur-sm pointer-events-none">
          <div className="flex items-center gap-3 px-5 py-3 rounded-2xl border bg-white/90 border-blue-200 text-slate-800 dark:bg-skvidro/90 dark:border-white/10 dark:text-white shadow-xl">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-500" />
            <span className="text-[13px] font-bold">{t("labSidebar.switching", { name: agenteChat(trocandoPara).nome })}</span>
          </div>
        </div>
      )}
      <main
        // #991 (achado 2): o "Sair do foco" foi para o alto e some sozinho — o pé não precisa mais ficar livre (#947 PR 2 guardava
        // 44 px + 12 embaixo para ele, mas nas Mensagens ele ainda cobria o enviar). Antes do #947
        // ele cobria o fim da lista e o canto do quadro
        // #991 PR 2 (achado 17): no Foco do celular, enquanto a pílula "Sair do foco" aparece, a tela desce a altura dela
        style={barraCelular ? { ...recuoSidebar, paddingBottom: mostrarBarra ? `calc(${deitado ? 48 : 66}px + env(safe-area-inset-bottom))` : "env(safe-area-inset-bottom)" } : focoNoCelular ? { ...recuoSidebar, paddingBottom: "env(safe-area-inset-bottom)", paddingTop: saidaVisivel ? (deitado ? 48 : 40) : 0, transition: "padding-top 200ms ease" } : recuoSidebar}
        data-foco-desce={focoNoCelular ? (saidaVisivel ? "sim" : "nao") : undefined}
        className={`flex-1 flex flex-col h-full overflow-hidden ${barraCelular
          // celular: largura toda e o pé livre pra barra de baixo (60px + a área segura do iPhone)
          ? `px-1.5 pt-1 gap-3 ${activeTab === "sala-de-estudos" || activeTab === "pesquisa" || activeTab === "escritorio" || activeTab === "mensagens" ? "" : "px-3"}`
          : `${(activeTab === "sala-de-estudos" || activeTab === "pesquisa") ? `px-6 pb-10 [@media(min-width:768px)_and_(max-height:720px)]:!pb-6` : activeTab === "mensagens" ? `px-4 pb-10 [@media(min-width:768px)_and_(max-height:720px)]:!pb-6` : activeTab === "escritorio" ? "px-4 pt-4 pb-4" : "p-6"} gap-6`}`}
      >
        {/* CABEÇALHO — oculto na Sala de Estudos: a barra do Omega assume o topo,
                    alinhada à borda superior da sidebar */}
        {!["sala-de-estudos", "pesquisa", "profile", "pesquisas", "projetos", "escritorio", "mensagens", "octa"].includes(activeTab) && (
          <div className="flex items-end justify-between shrink-0">
            <div>
              <h1 className="text-2xl md:text-3xl font-black uppercase tracking-wider bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-600 bg-clip-text text-transparent">
                {tabMeta.title}
              </h1>
              <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mt-1">
                {tabMeta.subtitle}
              </p>
            </div>
          </div>
        )}

        {/* SALA UNIFICADA: sem sub-abas — a Sala de Pesquisa É a folha ("Minhas pesquisas": documento gerado /
            leitura do PDF) com o chat ao lado, na mesma tela. */}

        {/* Unificada: min-h-0 (em vez de h-full) pra a sala caber ABAIXO das linhas de pills sem estourar. */}
        <div className={`flex-1 flex gap-8 overflow-hidden ${UNIFIED ? "min-h-0" : "h-full"}`}>
          {activeTab === "pesquisa" && (
            // Na sala unificada o shell fica MONTADO nas outras sub-abas (só escondido):
            // trocar pra Estudos/Pesquisas não derruba uma resposta do chat em andamento.
            <div className="flex-1 overflow-hidden">
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="application/pdf"
                multiple
                onChange={(e) => handleFiles(e.target.files)}
              />
              {publicando && (
                <PublicarPesquisa
                  work={publicando}
                  jaEnviado={publicacoes[publicando.id]}
                  onFechar={() => setPublicando(null)}
                  onEnviado={loadPublicacoes}
                />
              )}
              <ResearchShell
                tccWorkId={tccWorkId}
                flipped={isChatLeft}
                workType={workType}
                // Sala unificada: sem toggle TCC/Artigo/Relatório — a IA infere o tipo pela
                // intenção no chat (research_generate). O workType segue interno.
                onWorkType={UNIFIED ? undefined : switchWorkType}
                unifiedView={UNIFIED ? "abas" : undefined}
                onDropFiles={UNIFIED ? receberPdfs : undefined}
                chatActive={activeTab === "pesquisa"}
                onReadResearch={readResearch}
                isReadingResearch={readingResearch}
                onViewDoc={handleViewDoc}
                pdfDocs={pdfDocs}
                onCite={handleSaveCite}
                citeMode={citeMode}
                windows={wWindows}
                activeId={wActiveId}
                onSelectWindow={wSetActiveId}
                addWindow={wAddWindow}
                removeWindow={wRemoveWindow}
                relSummaries={relSummaries}
                processingFileId={processingFileId}
                processingStage={processingStage}
                onPlayFile={UNIFIED ? (f) => void anexarAoChat(f, "Resuma este documento: objetivo, método, principais resultados e conclusões (cite as páginas).") : handlePlaySavedDoc}
                onAdd={() => fileInputRef.current?.click()}
                sessions={sessions}
                onNewWork={handleNewWork}
                onDeleteWork={handleDeleteWork}
                onPublishWork={(id) => setPublicando({ id, title: sessions.find((x) => x.id === id)?.title ?? "Pesquisa sem título" })}
                publicacoes={publicacoes}
                onOpenSession={handleOpenWork}
                researchWindowContent={
                  <div
                    onClick={() => setActiveSection("doc")}
                    className={`h-full flex flex-col bg-white dark:bg-[#0f172a] overflow-hidden transition-all border-4 ${readingResearch ? "border-cyan-500 ring-8 ring-cyan-500/10" : "border-transparent"}`}
                  >
                    {/* CABEÇALHO DA FOLHA — só o título (texto). Abas e tipo vivem nos pills, ACIMA da linha. */}
                    <div className="h-14 flex items-center px-8 shrink-0 border-b border-slate-100 dark:border-white/5 bg-transparent">
                      <input
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        placeholder="Minha Pesquisa"
                        className="bg-transparent text-black dark:text-white text-lg font-black focus:outline-none w-full placeholder:text-slate-300"
                      />
                    </div>

                    {/* ÁREA DE TEXTO DA FOLHA — abaixo da linha, SÓ TEXTO */}
                    <div
                      ref={editorRef}
                      className="relative flex-1 px-8 md:px-12 py-8 overflow-y-auto custom-scrollbar flex flex-col gap-4"
                    >
                      {/* KARAOKÊ: ao ler a pesquisa em voz (▶ da aba), cobre o editor com a
                          camada de leitura que destaca o trecho falado. */}
                      {readingResearch && (
                        <ResearchReadingView text={docContent} onStop={readResearch} />
                      )}
                      {/* Barrinha sutil: pisca ao soltar uma citação */}
                      {citInsertFlash && (
                        <div
                          className="absolute top-0 left-0 right-0 h-[3px] overflow-hidden z-10"
                          style={{ background: "rgba(120,120,150,0.12)" }}
                        >
                          <div
                            className="h-full rounded-full animate-pulse"
                            style={{
                              width: "100%",
                              background:
                                "linear-gradient(90deg,#8b5cf6,#22d3ee)",
                            }}
                          />
                        </div>
                      )}
                      {/* TCC cross-sala: o mesmo documento da Sala de Estudos. O que o chat daqui
                          propõe aparece como sugestão — o aluno decide, nada muda em silêncio. */}
                      {tccWorkId && !reviewMode && (
                        <div className="shrink-0 flex flex-col gap-2">
                          <p className="text-[12px] text-slate-500 dark:text-white/50">
                            TCC compartilhado com a Sala de Estudos · o que o chat daqui mudar entra como sugestão, com fonte verificada.
                          </p>
                          <TccSugestoes compacto workId={tccWorkId} sugestoes={tccSugestoes} podeDecidir={tccPodeEscrever} onDecidida={() => void sincronizarTcc()} />
                        </div>
                      )}
                      {!reviewMode && (
                        <AbntToolbar onInsert={inserirBlocoAbnt} onImagem={inserirImagemAbnt} previa={abntPrevia} onPrevia={setAbntPrevia} />
                      )}
                      {!reviewMode && abntPrevia && (
                        <AbntPreview content={docContent} titulo={docTitle.replace(/\.(pdf|docx)$/i, "").replace(/_/g, " ")} />
                      )}
                      {!reviewMode && (
                        <textarea
                          ref={textareaRef}
                          hidden={abntPrevia}
                          value={docContent}
                          onChange={(e) => setDocContent(e.target.value)}
                          onSelect={saveEditorCaret}
                          onScroll={saveEditorCaret}
                          onBlur={saveEditorCaret}
                          onDragOver={(e) => {
                            // Vários navegadores NÃO listam tipos MIME custom no dragover
                            // (só no drop): permitimos o drop sempre e o handleEditorDrop
                            // decide se é citação, imagem da biblioteca ou do desktop.
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "copy";
                          }}
                          onDrop={handleEditorDrop}
                          style={{
                            fontSize: `${Math.round(17 * editorZoom)}px`,
                          }}
                          className="w-full flex-1 min-h-[400px] resize-none outline-none bg-transparent leading-loose text-black dark:text-white placeholder:text-slate-400 font-serif"
                          placeholder="Sua pesquisa começa aqui..."
                        />
                      )}
                    </div>

                    {/* RODAPÉ DA FOLHA (AÇÕES) */}
                    <div className="p-6 flex justify-between items-center px-10 bg-slate-50/50 dark:bg-black/20 border-t border-slate-100 dark:border-white/5">
                      {/* Zoom do editor — liquid glass. Ctrl/Cmd + scroll, ou os botões */}
                      <div
                        className="flex items-center gap-1 p-1 rounded-[12px] bg-white/50 dark:bg-black/30 border border-slate-200 dark:border-white/10 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                        title="Ctrl/Cmd + scroll para dar zoom no texto"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditorZoom((z) =>
                              Math.max(0.7, +(z - 0.1).toFixed(2)),
                            );
                          }}
                          className="w-7 h-7 rounded-[9px] text-slate-500 dark:text-white/60 hover:text-cyan-500 hover:bg-cyan-500/10 font-black text-lg leading-none transition-colors"
                        >
                          −
                        </button>
                        <span className="text-[10px] font-black tabular-nums text-slate-500 dark:text-white/60 w-12 text-center">
                          {Math.round(editorZoom * 100)}%
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditorZoom((z) =>
                              Math.min(2.2, +(z + 0.1).toFixed(2)),
                            );
                          }}
                          className="w-7 h-7 rounded-[9px] text-slate-500 dark:text-white/60 hover:text-cyan-500 hover:bg-cyan-500/10 font-black text-lg leading-none transition-colors"
                        >
                          +
                        </button>
                      </div>

                      <div className="flex gap-3">
                        {/* BOTÃO SALVAR QUE ABRE O MODAL */}
                        <button
                          data-tour="salvar-pesquisa"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsSaveModalOpen(true);
                          }}
                          className="px-6 py-2.5 rounded-full text-[11px] font-black flex items-center gap-2 border-2 border-black dark:border-white text-black dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 uppercase tracking-widest transition-colors w-[120px] justify-center"
                        >
                          <ArrowDownTrayIcon className="w-4 h-4" /> Salvar
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsPublishOpen(true);
                          }}
                          className="px-8 py-2.5 rounded-full text-[11px] font-black flex items-center gap-2 bg-black dark:bg-white text-white dark:text-black hover:scale-105 transition-all uppercase tracking-widest shadow-xl"
                        >
                          Publicar
                        </button>
                      </div>
                    </div>
                  </div>
                }
                documentWindowContent={
                  <div className="relative h-full flex flex-col bg-white dark:bg-[#0f172a]">
                    {/* Karaokê INLINE do resumo por voz — fica DENTRO deste painel (absolute
                        inset-0), destaca trecho a trecho e NÃO sai do tamanho do painel. */}
                    {summaryRead && (
                      <ResearchReadingView text={summaryRead} onStop={() => { ttsStop(); setSummaryRead(null); }} />
                    )}
                    <div className="flex items-center justify-end px-4 pt-3 shrink-0">
                      <VoicePlayButton
                        playing={auraTts.speaking}
                        loading={auraTts.loading}
                        onClick={toggleAuraVoice}
                        disabled={!pdfChatHistory.some((m) => m.role === "ai")}
                        size={40}
                        label={auraTts.speaking ? "Parar a leitura" : "Ouvir a última resposta da Aura"}
                      />
                    </div>
                    <div
                      ref={pdfChatRef}
                      className="flex-1 px-5 py-3 overflow-y-auto space-y-2 custom-scrollbar bg-slate-50 dark:bg-black/50"
                    >
                      {/* ERRO + tentar de novo (substitui o antigo "Nenhum resumo gerado") */}
                      {pdfError && !isPdfTyping && (
                        <div className="flex flex-col items-start gap-2 p-3 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-300/60 dark:border-red-400/20">
                          <p className="text-[12px] text-red-700 dark:text-red-300 font-medium leading-snug">
                            ⚠️ {pdfError}
                          </p>
                          <button
                            onClick={retryPlaySavedDoc}
                            className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide px-3.5 py-1.5 rounded-full bg-red-600 hover:bg-red-500 text-white transition-colors"
                          >
                            ↻ Tentar de novo
                          </button>
                        </div>
                      )}
                      {pdfChatHistory.map((msg, i) => {
                        if (msg.role !== "ai")
                          return (
                            <ChatBubble
                              key={i}
                              role={msg.role}
                              text={msg.text}
                              agentName="Aura"
                              agentImg={AURA_IMG}
                              userImg={session?.user?.image}
                            />
                          );
                        const parsed = extractCitationBlock(msg.text);
                        const already = savedChatCits.includes(
                          parsed.citation || "",
                        );
                        return (
                          <div key={i}>
                            <ChatBubble
                              role={msg.role}
                              text={parsed.clean || msg.text}
                              agentName="Aura"
                              agentImg={AURA_IMG}
                              userImg={session?.user?.image}
                            />
                            {parsed.citation && (
                              <div className="ml-12 mt-1 mb-2 p-3 rounded-2xl bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-300/60 dark:border-cyan-400/20">
                                <p className="text-[8px] font-black uppercase tracking-widest text-cyan-700 dark:text-cyan-300 mb-1">
                                  ✦ Citação sugerida
                                </p>
                                <p className="text-[12px] italic text-slate-700 dark:text-white/80 leading-snug">
                                  {parsed.citation}
                                </p>
                                <button
                                  onClick={() =>
                                    saveChatCitation(parsed.citation!)
                                  }
                                  disabled={already}
                                  className={`mt-2 inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wide px-3 py-1.5 rounded-full text-white transition-colors ${already ? "bg-emerald-600" : "bg-cyan-600 hover:bg-cyan-500"}`}
                                >
                                  {already
                                    ? "Salva ✓"
                                    : "Salvar na aba Citações"}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {/* ESTADO DE ESPERA RICO — mostra o que a Aura está fazendo + três pontinhos. */}
                      {isPdfTyping && (
                        <div className="flex items-center gap-3 px-1 py-2">
                          <AgentAvatar
                            agentId="aura"
                            src={AURA_IMG}
                            nome="Aura"
                            size={28}
                            estado="pensando"
                            className="ring-2 ring-cyan-400/40"
                          />
                          <div className="flex flex-col gap-1.5">
                            <span className="text-[12px] font-bold text-cyan-700 dark:text-cyan-300">
                              {processingStage === "pdf"
                                ? "Baixando e lendo o documento"
                                : processingStage === "ai"
                                  ? "Escrevendo o resumo"
                                  : "Aura está pensando"}
                            </span>
                            <span className="flex items-center gap-1" aria-hidden>
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-bounce" style={{ animationDelay: "0ms" }} />
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-bounce" style={{ animationDelay: "150ms" }} />
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-bounce" style={{ animationDelay: "300ms" }} />
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="p-4 border-t border-slate-100 dark:border-white/10 shrink-0">
                      <ChatInput
                        value={pdfPrompt}
                        onChange={setPdfPrompt}
                        onSend={handlePdfQuestion}
                        isTyping={isPdfTyping}
                        placeholder={internalDoc ? "Pergunte sobre este documento..." : "Pergunte ao PDF..."}
                      />
                    </div>
                  </div>
                }
              />
            </div>
          )}

          {/* Sempre montado (escondido fora da aba) — preserva a pesquisa do Omega
                        em andamento ao trocar de aba (não reseta o stream/estado). */}
          <div
            className={`w-full h-full overflow-hidden ${activeTab === "sala-de-estudos" ? "" : "hidden"}`}
          >
            {/* Sala de Estudos = Chat (Aura objetiva) · Meus Estudos · Estudos. */}
            <StudyRoomContent flushTop unified={UNIFIED} abasNaSidebar />
          </div>

          {!UNIFIED && activeTab === "pesquisas" && (
            <div className="w-full h-full overflow-y-auto custom-scrollbar">
              <ResearchesPage />
            </div>
          )}

          {activeTab === "escritorio" && (
            <div className="w-full h-full">
              {escritorioCowork() ? (
                // Coworking: "falar com agente" = prefixar @agente NO CANAL (nunca mais Sala de Estudos).
                <CoworkingCanal />
              ) : (
                <EscritorioRoom
                  aoAbrirChat={(slug) => {
                    // (legado 3D) Falar com um agente = ir pra Sala de Estudos JÁ com ele escolhido.
                    window.dispatchEvent(new CustomEvent("zaeon:mentor", { detail: { slug } }));
                    setActiveTab("sala-de-estudos");
                  }}
                />
              )}
            </div>
          )}

          {activeTab === "mensagens" && mensagensResumo.ligado && (
            <div className="w-full h-full">
              <Mensagens />
            </div>
          )}

          {activeTab === "pevem" && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-6">
              <div className="w-20 h-20 rounded-[28px] bg-orange-500/10 flex items-center justify-center">
                <RocketLaunchIcon className="w-10 h-10 text-orange-500" />
              </div>
              <div className="text-center max-w-sm">
                <h2 className="text-xl font-black text-slate-800 dark:text-white uppercase tracking-widest mb-2">
                  Pevem News
                </h2>
                <p className="text-xs text-slate-500 dark:text-white/40 leading-relaxed">
                  Esta seção estará disponível em breve. Aqui você receberá
                  notificações e atualizações do sistema Pevem integrado à
                  Zaeon.
                </p>
              </div>
              <span className="text-[9px] font-black text-orange-500 uppercase tracking-[0.3em] border border-orange-500/30 px-4 py-2 rounded-full bg-orange-500/5">
                Em Desenvolvimento
              </span>
            </div>
          )}

          {/* OCTA CODE — o agente de código: a tela dele é a IDE PRÓPRIA (components/octa/OctaIDE) com a janela do agente ao lado */}
          {activeTab === "octa" && agente.id === "octa" && (
            <div className="w-full h-full overflow-hidden">
              <OctaIDE />
            </div>
          )}

          {PROJETOS && activeTab === "projetos" && (
            <div className="w-full h-full overflow-hidden">
              <ProjectsContent />
            </div>
          )}

          {activeTab === "news" && (
            <div className="w-full h-full overflow-y-auto custom-scrollbar">
              <NewsPanel className="pb-24" />
            </div>
          )}

          {activeTab === "profile" && (
            <div className="w-full h-full overflow-hidden">
              <EditableProfile visitante={perfilVisitado} rotuloVoltar={rotuloVoltarDoPerfil(abaDoPerfil)} onVoltar={() => { setPerfilVisitado(null); setActiveTab(abaDoPerfil); }} />
            </div>
          )}
        </div>
      </main>

      {/* MODALS - CONFIRMAR PREVIEW PDF */}
      <AnimatePresence>
        {pendingUpload && (
          <div className="fixed inset-0 z-[700] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPendingUpload(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative w-full max-w-4xl bg-white dark:bg-[#0a0a0a] rounded-[32px] overflow-hidden shadow-2xl border border-slate-200 dark:border-white/10 flex flex-col h-[80vh]"
            >
              <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5">
                <div>
                  <h3 className="text-lg font-black text-black dark:text-white">
                    Previsão do Documento
                  </h3>
                  <p className="text-xs font-medium text-slate-500">
                    {pendingUpload.name}
                  </p>
                </div>
                <button
                  onClick={() => setPendingUpload(null)}
                  className="p-2 bg-slate-200 dark:bg-white/10 rounded-full hover:bg-slate-300 dark:hover:bg-white/20 transition-colors"
                >
                  <XMarkIcon className="w-5 h-5 text-black dark:text-white" />
                </button>
              </div>
              <div className="flex-1 bg-slate-200 dark:bg-black/50 p-4 overflow-hidden">
                <iframe
                  src={URL.createObjectURL(pendingUpload)}
                  className="w-full h-full rounded-xl border border-slate-300 dark:border-white/10"
                />
              </div>
              <div className="p-6 bg-white dark:bg-[#0a0a0a] border-t border-slate-100 dark:border-white/5 flex justify-end gap-4">
                <button
                  onClick={() => setPendingUpload(null)}
                  className="px-6 py-3 rounded-full text-xs font-black border-2 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 uppercase tracking-widest transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmUpload}
                  className="px-8 py-3 rounded-full text-xs font-black bg-black dark:bg-white text-white dark:text-black hover:scale-105 uppercase tracking-widest shadow-xl transition-all"
                >
                  Confirmar Upload
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL — SALVAR & EXPORTAR ABNT */}
      <AnimatePresence>
        {isSaveModalOpen && (
          <div className="fixed inset-0 z-[600] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!isExporting) {
                  setIsSaveModalOpen(false);
                  setAbntStep(1);
                  setAbntWarnings([]);
                }
              }}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 32 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 32 }}
              data-tour="modal-salvar"
              className="relative w-full max-w-md bg-white dark:bg-[#0a0a0a] rounded-[32px] p-8 shadow-2xl border border-slate-200 dark:border-white/10 text-left"
            >
              {!isExporting && (
                <button
                  onClick={() => {
                    setIsSaveModalOpen(false);
                    setAbntStep(1);
                    setAbntWarnings([]);
                  }}
                  className="absolute top-4 right-4 p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              )}

              {/* ── PROCESSANDO ── */}
              {isExporting && (
                <div className="flex flex-col items-center gap-6 py-4">
                  <div className="relative w-12 h-12">
                    {[...Array(8)].map((_, i) => (
                      <motion.div
                        key={i}
                        className="absolute w-[2px] h-[10px] bg-cyan-500 rounded-full"
                        style={{
                          left: "50%",
                          top: "20%",
                          transformOrigin: "50% 200%",
                          rotate: i * 45,
                        }}
                        animate={{ opacity: [0.1, 1, 0.1] }}
                        transition={{
                          repeat: Infinity,
                          duration: 0.8,
                          delay: i * 0.1,
                        }}
                      />
                    ))}
                  </div>
                  <div className="w-full flex flex-col gap-2">
                    {exportProgress.map((step, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="flex items-center gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider"
                      >
                        <span className="w-2 h-2 rounded-full bg-cyan-500 shrink-0" />
                        {step}
                      </motion.div>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-300 uppercase tracking-widest animate-pulse">
                    Aguarde — formatando seu trabalho…
                  </p>
                </div>
              )}

              {/* ── PASSO 1: METADADOS ── */}
              {!isExporting && abntStep === 1 && (
                <>
                  <div className="mb-6">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-black uppercase tracking-[0.3em] text-cyan-500">
                        Passo 1 de 2
                      </span>
                    </div>
                    <h3 className="text-2xl font-black text-black dark:text-white">
                      Exportar seu trabalho
                    </h3>
                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-1 uppercase tracking-wider">
                      Formatação acadêmica automática
                    </p>
                  </div>

                  {/* Warnings de sessões anteriores */}
                  {abntWarnings.length > 0 && (
                    <div className="mb-4 p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-500/30">
                      {abntWarnings.map((w, i) => (
                        <p
                          key={i}
                          className="text-[10px] text-amber-700 dark:text-amber-400 font-bold"
                        >
                          ⚠ {w}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-3">
                    <div>
                      <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                        Instituição *
                      </label>
                      <input
                        list="zaeon-universities"
                        value={abntMeta.institution}
                        onChange={(e) =>
                          setAbntMeta((prev) => ({
                            ...prev,
                            institution: e.target.value,
                          }))
                        }
                        placeholder="Busque sua instituição"
                        className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-black dark:text-white text-sm focus:border-cyan-500 outline-none transition-colors"
                      />
                      {/* Busca por nome/sigla das instituições reais; permite digitar "outra" livremente. */}
                      <datalist id="zaeon-universities">
                        {BRAZILIAN_UNIVERSITIES.map((u) => (
                          <option key={u.id} value={u.name}>{u.acronym} — {u.city}/{u.state}</option>
                        ))}
                      </datalist>
                    </div>

                    {workType === "TCC" && (
                      <div>
                        <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                          Orientador(a)
                        </label>
                        <input
                          value={abntMeta.advisor}
                          onChange={(e) =>
                            setAbntMeta((prev) => ({
                              ...prev,
                              advisor: e.target.value,
                            }))
                          }
                          placeholder="Prof. Dr. Nome Sobrenome"
                          className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-black dark:text-white text-sm focus:border-cyan-500 outline-none transition-colors"
                        />
                      </div>
                    )}

                    <div className="flex gap-3">
                      <div className="flex-1">
                        <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                          Cidade *
                        </label>
                        <input
                          value={abntMeta.city}
                          onChange={(e) =>
                            setAbntMeta((prev) => ({
                              ...prev,
                              city: e.target.value,
                            }))
                          }
                          placeholder=""
                          className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-black dark:text-white text-sm focus:border-cyan-500 outline-none transition-colors"
                        />
                      </div>
                      <div className="w-24">
                        <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                          Ano *
                        </label>
                        <input
                          value={abntMeta.year}
                          onChange={(e) =>
                            setAbntMeta((prev) => ({
                              ...prev,
                              year: e.target.value,
                            }))
                          }
                          placeholder="2026"
                          maxLength={4}
                          className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-black dark:text-white text-sm focus:border-cyan-500 outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-2">
                        Fonte
                      </label>
                      <div className="flex gap-2">
                        {(["Times New Roman", "Arial"] as const).map((f) => (
                          <button
                            key={f}
                            onClick={() =>
                              setAbntMeta((prev) => ({
                                ...prev,
                                fontChoice: f,
                              }))
                            }
                            className={`flex-1 py-2.5 rounded-xl text-[11px] font-black border-2 transition-all ${abntMeta.fontChoice === f ? "border-cyan-500 bg-cyan-50 dark:bg-cyan-950/30 text-cyan-600 dark:text-cyan-400" : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"}`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Salvar na nuvem — mantém funcionalidade original */}
                    <div className="pt-1 border-t border-slate-100 dark:border-white/5">
                      <button
                        onClick={async (e) => {
                          setIsSaveModalOpen(false);
                          await handleSaveWorkspace(e);
                        }}
                        className="w-full py-3 px-4 rounded-2xl text-[11px] font-black border-2 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-cyan-500 hover:text-cyan-500 flex items-center gap-3 transition-all"
                      >
                        <CloudArrowUpIcon className="w-5 h-5 text-cyan-500 shrink-0" />
                        Salvar rascunho (sem formatar)
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-end mt-6">
                    <button
                      onClick={() => setAbntStep(2)}
                      disabled={
                        !abntMeta.institution.trim() ||
                        !abntMeta.city.trim() ||
                        !abntMeta.year.trim()
                      }
                      className="px-8 py-3 rounded-full text-[11px] font-black bg-gradient-to-r from-violet-600 to-cyan-500 hover:from-violet-500 hover:to-cyan-400 disabled:opacity-40 text-white uppercase tracking-widest shadow-xl shadow-cyan-500/20 transition-all flex items-center gap-2"
                    >
                      Próximo → Formato
                    </button>
                  </div>
                </>
              )}

              {/* ── PASSO 2: ESCOLHA DO FORMATO ── */}
              {!isExporting && abntStep === 2 && (
                <>
                  <div className="mb-6">
                    <div className="flex items-center gap-2 mb-1">
                      <button
                        onClick={() => setAbntStep(1)}
                        className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-400 hover:text-cyan-500 transition-colors"
                      >
                        ← Voltar
                      </button>
                      <span className="text-[9px] font-black uppercase tracking-[0.3em] text-cyan-500">
                        Passo 2 de 2
                      </span>
                    </div>
                    <h3 className="text-xl font-black text-black dark:text-white">
                      Escolha o formato
                    </h3>
                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-1">
                      A IA formata o documento automaticamente.{" "}
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400">padrão acadêmico · NBR 14724</span>
                    </p>
                  </div>

                  {/* Resumo dos metadados */}
                  <div className="mb-4 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-[10px] text-slate-600 dark:text-slate-300 space-y-0.5">
                    <p>
                      <span className="font-black text-black dark:text-white">
                        Instituição:
                      </span>{" "}
                      {abntMeta.institution}
                    </p>
                    {abntMeta.advisor && (
                      <p>
                        <span className="font-black text-black dark:text-white">
                          Orientador:
                        </span>{" "}
                        {abntMeta.advisor}
                      </p>
                    )}
                    <p>
                      <span className="font-black text-black dark:text-white">
                        Local/Ano:
                      </span>{" "}
                      {abntMeta.city}, {abntMeta.year}
                    </p>
                    <p>
                      <span className="font-black text-black dark:text-white">
                        Fonte:
                      </span>{" "}
                      {abntMeta.fontChoice}
                    </p>
                    <p>
                      <span className="font-black text-black dark:text-white">
                        Citações:
                      </span>{" "}
                      {citationNotes.length} referência(s) salva(s)
                    </p>
                  </div>

                  {/* Painel: Formatação ABNT — defaults da norma já aplicados */}
                  <div className="mb-4 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[9px] font-black uppercase tracking-[0.3em] text-cyan-500">
                        Formatação ABNT (NBR 14724)
                      </p>
                      <span className="inline-flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-slate-400">
                        <LockClosedIcon className="w-2.5 h-2.5" /> Padrão da norma
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-slate-500">
                      <p>
                        <span className="font-black text-black dark:text-white">
                          Fonte:
                        </span>{" "}
                        <span className="text-cyan-600 dark:text-cyan-400 font-black">
                          {abntMeta.fontChoice}
                        </span>
                      </p>
                      <p>
                        <span className="font-black text-black dark:text-white">
                          Tamanho:
                        </span>{" "}
                        12 pt
                      </p>
                      <p>
                        <span className="font-black text-black dark:text-white">
                          Entrelinha:
                        </span>{" "}
                        1,5
                      </p>
                      <p>
                        <span className="font-black text-black dark:text-white">
                          Alinhamento:
                        </span>{" "}
                        Justificado
                      </p>
                      <p className="col-span-2">
                        <span className="font-black text-black dark:text-white">
                          Margens:
                        </span>{" "}
                        3 cm sup/esq · 2 cm inf/dir
                      </p>
                      <p className="col-span-2">
                        <span className="font-black text-black dark:text-white">
                          Recuo de parágrafo:
                        </span>{" "}
                        1,25 cm (1ª linha)
                      </p>
                      <p className="col-span-2">
                        <span className="font-black text-black dark:text-white">
                          Citação longa:
                        </span>{" "}
                        recuo 4 cm · 10 pt · espaço simples
                      </p>
                      <p className="col-span-2">
                        <span className="font-black text-black dark:text-white">
                          Numeração:
                        </span>{" "}
                        canto superior direito
                      </p>
                      <p className="col-span-2">
                        <span className="font-black text-black dark:text-white">
                          Referências:
                        </span>{" "}
                        à esquerda, espaço simples, espaço entre entradas
                      </p>
                    </div>
                    <p className="mt-2 text-[9px] text-slate-400 leading-relaxed">
                      Aplicado automaticamente conforme a NBR 14724. Apenas a{" "}
                      <span className="text-cyan-600 dark:text-cyan-400 font-black">
                        fonte
                      </span>{" "}
                      é configurável (Passo 1).
                    </p>
                  </div>

                  <div
                    className="flex flex-col gap-3"
                    data-tour="save-research"
                  >
                    <button
                      onClick={() => handleABNTExport("pdf")}
                      className="w-full py-5 px-5 rounded-2xl text-xs font-black border-2 border-slate-200 dark:border-white/20 text-black dark:text-white hover:border-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 flex items-center gap-4 transition-all text-left"
                    >
                      <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-900/30 flex items-center justify-center shrink-0">
                        <DocumentTextIcon className="w-5 h-5 text-red-600" />
                      </div>
                      <div>
                        <div className="font-black text-sm text-black dark:text-white">
                          PDF — ABNT
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-300 font-normal normal-case mt-0.5">
                          Download em PDF com formatação acadêmica completa
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => handleABNTExport("docx")}
                      className="w-full py-5 px-5 rounded-2xl text-xs font-black border-2 border-slate-200 dark:border-white/20 text-black dark:text-white hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/20 flex items-center gap-4 transition-all text-left"
                    >
                      <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center shrink-0">
                        <DocumentTextIcon className="w-5 h-5 text-blue-600" />
                      </div>
                      <div>
                        <div className="font-black text-sm text-black dark:text-white">
                          Word (.docx) — ABNT
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-300 font-normal normal-case mt-0.5">
                          Download editável com todas as normas aplicadas
                        </div>
                      </div>
                    </button>
                  </div>

                  <p className="mt-4 text-[9px] text-slate-400 text-center leading-relaxed">
                    A IA irá estruturar, revisar e formatar seu texto conforme a
                    norma.
                  </p>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODALS - PUBLICAR NO MURAL */}
      <AnimatePresence>
        {isPublishOpen && (
          <div className="fixed inset-0 z-[600] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsPublishOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 40 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 40 }}
              className="relative w-full max-w-md bg-white dark:bg-[#0a0a0a] rounded-[32px] p-8 shadow-2xl border border-slate-200 dark:border-white/10 text-left"
            >
              <button
                onClick={() => setIsPublishOpen(false)}
                className="absolute top-4 right-4 p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
              <h3 className="text-xl font-black text-black dark:text-white mb-2">
                Publicar no Mural
              </h3>
              <p className="text-xs font-bold text-slate-500 mb-6 uppercase tracking-wider">
                Escolha a visibilidade da publicação:
              </p>

              <div className="flex flex-col gap-3">
                {/* Opção Público */}
                <button
                  onClick={() => handlePublishToMural("public")}
                  className="w-full py-4 px-5 rounded-2xl text-xs font-black border-2 border-slate-200 dark:border-white/20 text-black dark:text-white hover:border-cyan-500 hover:text-cyan-500 flex items-center gap-4 transition-all text-left uppercase tracking-wider"
                >
                  <GlobeAltIcon className="w-6 h-6 text-cyan-500 shrink-0" />
                  <div>
                    <div className="font-black text-sm">Público</div>
                    <div className="text-[10px] text-slate-500 normal-case font-normal font-sans">
                      Aparece no Mural de todos. Permite likes e comentários.
                    </div>
                  </div>
                </button>

                {/* Opção Privado */}
                <button
                  onClick={() => handlePublishToMural("private")}
                  className="w-full py-4 px-5 rounded-2xl text-xs font-black border-2 border-slate-200 dark:border-white/20 text-black dark:text-white hover:border-purple-500 hover:text-purple-500 flex items-center gap-4 transition-all text-left uppercase tracking-wider"
                >
                  <LockClosedIcon className="w-6 h-6 text-purple-500 shrink-0" />
                  <div>
                    <div className="font-black text-sm">Privado</div>
                    <div className="text-[10px] text-slate-500 normal-case font-normal font-sans">
                      Fica visível apenas para você no seu Mural feed.
                    </div>
                  </div>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* o TUTORIAL da 1ª missão (só no tablet aberto pelo tutorial do cyberespaço — lib/onboarding/tutorialLab) */}
      {tutorialLab && <TutorialLab />}
      {/* fora do tutorial: na 1ª vez, a Aura guia o caminho de ouro do laboratório (lib/onboarding/tourSala) */}
      <TourSala noTutorial={tutorialLab} />
      {/* e na 1ª vez que abre o Escritório, o tutorial dele (lib/onboarding/tourEscritorio) */}
      <TourEscritorio naAba={activeTab === "escritorio"} noTutorial={tutorialLab} />
      {/* o ENCAIXE do onboarding novo, por tema (lib/onboarding/porTema): não aparece sem a flag ou sem passos */}
      <OnboardingTema noTutorial={tutorialLab} />
      {/* a SKIN de cores do laboratório (lib/skins): vale só aqui dentro; o original é o padrão */}
      <SkinDoLab escopo={isEmbedded ? raizDoLab : undefined} />
    </div>
    </BlueprintsSlotContext.Provider>
    </ConversasSlotContext.Provider>
  );
}
