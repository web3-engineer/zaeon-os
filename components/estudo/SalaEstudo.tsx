"use client";
/**
 * SalaEstudo — o ESTUDO como artefato. Três colunas:
 *   a ÁRVORE do estudo (módulos → lições → pastas, com os arquivos presos a cada nó, desenhada como um esquema de fios) ·
 *   o ARQUIVO aberto em abas (Visor) · a CONVERSA da lição, que salva sozinha na lição escolhida tudo o que gera.
 * Arrastar um arquivo pra outra lição/pasta muda o lugar dele; o menu do nó renomeia, cria e apaga (apagar manda os
 * arquivos pro balde "Sem lugar", no pé da árvore). Leitor só vê: sem menus, sem arrastar, sem conversa.
 *
 * Dois jeitos de abrir:
 *   <SalaEstudo estudoId=… />  → ligada aos dados (useEstudo: /api/estudo/[id], relê a cada 5 s com a aba visível);
 *   <SalaEstudo estudo={…} />  → a prévia /zz-estudo, com o estudo de mentira (lib/estudo/exemplo), tudo em memória.
 * Linguagem visual = a do blueprint da Sala de Estudos (papel azul técnico, traço ciano).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import {
  ArrowLeft, ChevronDown, ChevronRight, Folder, FolderOpen, MessageSquare, X, PanelLeft, BadgeCheck, Bot, CircleDashed, Users, Plus, Inbox, AlertTriangle, Landmark,
  type LucideIcon,
} from "lucide-react";
import { podeAdministrar, podeEscrever } from "@/lib/cartolina/access";
import { adicionarNo, idsDosNos, moverEntreIrmaos, primeiraLicao, removerNo, renomearNo } from "@/lib/estudo/arvore";
import { caminhoDo, idsAbaixo, type Estudo, type NoEstudo, type Revisao } from "@/lib/estudo/tipos";
import { licoesEmOrdem, nomeDeExibicao, progressoNaArvore } from "@/lib/estudo/progressoAluno";
import { pedirTexto } from "@/lib/ui/avisos";
import { useEstudo, type ArquivoSala, type FonteEstudo } from "./useEstudo";
import { useEstudoLocal, ConversaPrevia } from "./previa";
import ConversaDaLicao from "./ConversaDaLicao";
import MenuNo, { CampoNome, MenuEstudo, type Destino } from "./MenuNo";
import Compartilhar from "./Compartilhar";
import Visor, { ConteudoDoArquivo } from "./Visor";
import JanelaDaAura, { ALTURA_AURA_NO_ESTUDO, FOLGA_DO_SOM, LARGURA_AURA } from "./JanelaDaAura";
import ModoEstudo from "./modo/ModoEstudo";
import ResumoDaPessoa from "./modo/ResumoDaPessoa";
import GenteDoEstudo from "./GenteDoEstudo";
import { EngrenagemCircuito, FioCircuito } from "./EngrenagemCircuito";
import { BordaArrastavel, BotoesTamanho, usePaineisSala } from "./Paineis";
import { ArvoreMini } from "./PaineisMini";
import { TrilhoDaSala } from "./TrilhoDaSala";
import { pedidoPraConversa, rascunhoDaDuvida, rascunhoPraConversa, type ModeloArtefato } from "@/lib/estudo/artefatos";
import { larguras, soltarArraste, MEIO_MIN, type Painel } from "@/lib/estudo/paineis";
import { estadoDoModulo, energiaSegue, type EstadoLicao } from "@/lib/estudo/engrenagens";
import JanelasDeChat from "./JanelasDeChat";
import { useIsMobile } from "@/lib/ui/useIsMobile";
import { useFecharNoVoltar } from "@/lib/ui/useFecharNoVoltar";
import { useChatDaSala, type ChatDaSala } from "./useChatDaSala";
import RevisaoEPublicacao from "./RevisaoEPublicacao";
import { C, CSS, ICONE, LETRA, MONO, tom } from "./estilo";

/** a barra vertical da sala (TrilhoDaSala, w-12), só no computador */
const LARGURA_TRILHO = 48;
const SEM_ARQUIVOS: ArquivoSala[] = [];

const TccPanel = dynamic(() => import("@/components/tcc/TccPanel"), { ssr: false });

/**
 * o selo de REVISÃO do conteúdo (agentes ou professor aprovaram). #926: "ainda sem revisão" não mostra nada — o
 * círculo vermelho tracejado parecia um erro ou uma tarefa do aluno; o progresso do aluno é a marca ✓ ▮ ○ da lição.
 */
function MarcaRevisao({ r }: { r?: Revisao }) {
  const [rotulo, Ic, cor] = r === "professor" ? ["Revisada por um professor da área", BadgeCheck, C.verde]
    : r === "agentes" ? ["Revisada pelos agentes", Bot, C.verde]
    : r === "ajustar" ? ["Os agentes pediram ajustes", AlertTriangle, C.ambar]
    : ["Ainda sem revisão", CircleDashed, C.coral];
  return <span role="img" aria-label={rotulo} title={rotulo}><Ic className="h-3.5 w-3.5" style={{ color: cor }} aria-hidden /></span>;
}

/** #926: o MEU progresso na lição — feita · agora (a 1ª não feita) · depois. Visualmente é a engrenagem de circuito
 *  (cor + giro); para o leitor de tela, o estado continua em texto. */
export type { EstadoLicao } from "@/lib/estudo/engrenagens";
function MarcaLicao({ estado, sentido, tipo = "licao" }: { estado: EstadoLicao; sentido: 1 | -1; tipo?: "licao" | "modulo" }) {
  return (
    <span className="grid w-[18px] shrink-0 place-items-center">
      <EngrenagemCircuito estado={estado} sentido={sentido} tipo={tipo} />
      <span className="sr-only">({estado})</span>
    </span>
  );
}

/** quanto tempo o "Desfazer" de apagar arquivo fica na tela (o DELETE só sai depois) */
export const DESFAZER_MS = 6000;
/** quanto tempo o aviso "Ana adicionou…" e a marca "· agora" ficam na árvore */
export const AVISO_OUTRO_MS = 8000;
/** acima disso, a barra de progresso vira uma barra contínua (um tracinho por lição quebrava o topo) */
export const MAX_TRACINHOS = 12;

/** os lugares para onde um arquivo pode ir: lições ("1.2 Limites laterais") e pastas, na ordem da árvore */
export function destinosDaArvore(arvore: NoEstudo[]): Destino[] {
  const out: Destino[] = [];
  const pastas = (nos: NoEstudo[], nivel: number) => {
    for (const n of nos) { if (n.tipo === "pasta") { out.push({ id: n.id, rotulo: n.titulo, nivel }); pastas(n.filhos, nivel + 1); } }
  };
  arvore.forEach((m, i) => {
    if (m.tipo !== "modulo") return;
    m.filhos.forEach((l, j) => {
      if (l.tipo !== "licao") return;
      out.push({ id: l.id, rotulo: `${i + 1}.${j + 1} ${l.titulo}`, nivel: 0 });
      pastas(l.filhos, 1);
    });
  });
  return out;
}

/** "Ana", "Ana e Bruno", "Ana, Bruno e Carla", "Ana, Bruno, Carla e mais 2" */
export function listaDeNomes(nomes: string[]): string {
  const n = nomes.map((x) => x.trim().split(/\s+/)[0] || "alguém");
  if (n.length <= 1) return n[0] ?? "";
  if (n.length <= 3) return `${n.slice(0, -1).join(", ")} e ${n.at(-1)}`;
  return `${n.slice(0, 3).join(", ")} e mais ${n.length - 3}`;
}

/** o aviso da confirmação de apagar o estudo: quem perde o acesso (null = ninguém além do dono) */
export function avisoQuemPerde(nomes: string[]): string | null {
  if (!nomes.length) return null;
  return `${nomes.length} ${nomes.length === 1 ? "pessoa vai" : "pessoas vão"} perder o acesso: ${listaDeNomes(nomes)}.`;
}

/** #930: o 1º arquivo de uma lição (direto nela ou nas pastas dela, o mais antigo) — é o que abre no meio ao chegar no passo */
export function primeiroArquivoDa(arvore: NoEstudo[], arquivos: readonly ArquivoSala[], licaoId: string | null): string | null {
  if (!licaoId) return null;
  const no = caminhoDo(arvore, licaoId).at(-1);
  if (!no) return null;
  const dentro = new Set(idsAbaixo(no));
  const achados = arquivos.filter((a) => dentro.has(a.noId));
  if (!achados.length) return null;
  // primeiro os que estão direto na lição, depois os das pastas; em cada grupo, a EXPLICAÇÃO antes do resto, e então o mais antigo
  return [...achados].sort((x, y) => Number(x.noId !== licaoId) - Number(y.noId !== licaoId) || ordemDeLeitura(x) - ordemDeLeitura(y) || x.criadoEm - y.criadoEm)[0].id;
}

const SEM_RESULTADOS = {};

/**
 * dez/2026: no estudo gerado a lição abria no quiz ou no diagrama (os mais antigos) e a explicação ficava por último.
 * A ordem de leitura do que a IA escreveu: explicação → desenho → código → vídeo → quiz. O que a pessoa criou fica onde está (0).
 */
export function ordemDeLeitura(a: Pick<ArquivoSala, "origem" | "tipo" | "nome">): number {
  if (a.origem !== "ia") return 0;
  if (/^quiz\b/i.test(a.nome)) return 4;
  if (/^v[ií]deo\b/i.test(a.nome)) return 3;
  if (a.tipo === "codigo") return 2;
  if (a.tipo === "diagrama") return 1;
  return 0;
}

export type OutroEstudo = { id: string; titulo: string; quando: string };
type Comum = {
  /** a PRÉVIA (/zz-estudo) mostra o chat direto com gente de mentira; a sala ligada usa o dela (useChatDaSala) */
  chatPrevia?: ChatDaSala;
  /** os outros estudos da pessoa (a lista na sidebar principal) */
  outros?: OutroEstudo[];
  /** o lugar embaixo de "Sala de Estudos" na sidebar principal (portal, como o BlueprintsSlot) */
  slotSidebar?: HTMLElement | null;
  /** o que ocupa o CENTRO no lugar do arquivo aberto (o documento do "Abrir", o blueprint da conversa — SalaEstudos) */
  centro?: ReactNode;
  /** abriu um arquivo (na árvore ou nas abas): quem pôs o `centro` devolve o lugar pro arquivo */
  onSairDoCentro?: () => void;
  /** o dono apagou o estudo (a lista volta) */
  onEstudoApagado?: () => void;
  /** o nome do estudo mudou (a lista relê) */
  onEstudoMudou?: () => void;
  /** #930: o "← Estudos" de quem abriu a sala, no começo do cabeçalho (um cabeçalho só, numa linha) */
  voltar?: ReactNode;
  /** #930: o documento aberto, no fim do cabeçalho */
  vistas?: ReactNode;
  /** a vista "Estudar": no lugar do arquivo aberto, o anel com o Play e a lição em cards (components/estudo/modo) */
  modoEstudo?: boolean;
  /** a vista "Resumo": fora do "Estudar", uma página só com o que a pessoa estudou e acertou; os arquivos ficam no Editar.
   *  Recebe como abrir "Estudar" (o "Continuar" de cada lição) */
  resumo?: { onEstudar: () => void };
  /** dez/2026: os jeitos de ver o estudo (arquivos, mapa vivo, mapa, grupo) — ícones no topo do lado esquerdo */
  vistasLado?: VistaLado[];
  /** dez/2026: o Conselho mora no FIM da árvore (lado esquerdo), não no cabeçalho */
  conselhoLado?: { ativo: boolean; onClick: () => void } | null;
  /** fatia 2: o estudo lido é do GRUPO (gerado): quem abriu a sala o mostra no "Mapa vivo" (chamado uma vez) */
  onColetivo?: () => void;
  /** o servidor ligou o Conselho para este estudo (`recursos.conselho`): quem monta a sala ganha a vista "Conselho" */
  onConselho?: () => void;
};
/** um jeito de ver o estudo: só o ícone na tela (o nome vai no aria-label e na dica) */
export type VistaLado = { id: string; rotulo: string; Icone: LucideIcon; ativa: boolean; onClick: () => void };

type Props =
  | (Comum & {
      estudoId: string; estudo?: undefined; /** clicar em outro estudo da lista */ onAbrirOutro?: (id: string) => void;
      /** a conversa aberta na coluna da conversa mudou (null = nenhuma) */ onConversaAtiva?: (scopeId: string | null) => void;
    })
  | (Comum & { estudo: Estudo; estudoId?: undefined; onAbrirOutro?: undefined });

export default function SalaEstudo(p: Props) {
  // key: outro estudo = outra sala (abas, lição escolhida, expandidos e o hook começam do zero)
  return p.estudoId ? <SalaDados key={p.estudoId} {...p} estudoId={p.estudoId} /> : <SalaPrevia {...p} estudo={p.estudo!} />;
}

function SalaDados({ estudoId, outros, slotSidebar, onAbrirOutro, onConversaAtiva, centro, onSairDoCentro, onEstudoApagado, onEstudoMudou, voltar, vistas, vistasLado, conselhoLado, modoEstudo, resumo, onColetivo, onConselho }: Comum & {
  estudoId: string; onAbrirOutro?: (id: string) => void; onConversaAtiva?: (scopeId: string | null) => void;
}) {
  const fonte = useEstudo(estudoId);
  // o chat direto com quem divide o estudo (fotos no cabeçalho + janelinhas estilo Facebook); fatia 2: no mesmo canal
  // de presença chegam "licao-pronta"/"geracao" da fila que escreve o estudo gerado → relê
  const recarregar = fonte.recarregar;
  const chat = useChatDaSala(estudoId, { aoGerar: () => void recarregar() });
  const coletivoAvisado = useRef(false);
  const coletivo = fonte.estudo?.coletivo === true;
  useEffect(() => {
    if (!coletivo || coletivoAvisado.current) return;
    coletivoAvisado.current = true;
    onColetivo?.();
  }, [coletivo, onColetivo]);
  const temConselho = fonte.recursos?.conselho === true;
  useEffect(() => { if (temConselho) onConselho?.(); }, [temConselho, onConselho]);
  return (
    <Sala
      chat={chat} fonte={fonte} outros={outros} slotSidebar={slotSidebar} onAbrirOutro={onAbrirOutro} compartilhavel ligada centro={centro} onSairDoCentro={onSairDoCentro}
      onEstudoApagado={onEstudoApagado} onEstudoMudou={onEstudoMudou} voltar={voltar} vistas={vistas} vistasLado={vistasLado} conselhoLado={conselhoLado} modoEstudo={modoEstudo} resumo={resumo}
      conversa={(c) => (
        <ConversaDaLicao estudoId={estudoId} noId={c.licao} papel={fonte.papel} arvore={c.arvore} onEscolherLicao={c.escolherLicao} aoSalvar={() => { void fonte.recarregar(); c.respondeu(); }} onConversaAtiva={onConversaAtiva} />
      )}
    />
  );
}

function SalaPrevia({ estudo, outros, slotSidebar, chatPrevia, modoEstudo, resumo, vistasLado, onSairDoCentro }: Comum & { estudo: Estudo }) {
  const fonte = useEstudoLocal(estudo);
  return (
    <Sala
      chat={chatPrevia} fonte={fonte} outros={outros} slotSidebar={slotSidebar} previaCurso modoEstudo={modoEstudo} resumo={resumo} vistasLado={vistasLado} onSairDoCentro={onSairDoCentro}
      inicial={{ abertos: ["a1"], expandidos: ["m1", "l11", "p11", "m2"], licao: "l11" }}
      conversa={(c) => (
        <ConversaPrevia
          licao={c.licao} arvore={c.arvore} arquivos={fonte.arquivos} abrir={c.abrir}
          onArquivo={(a) => { fonte.adicionarArquivo(a); c.revelar(a.noId); c.carimbar(a.id); c.abrir(a.id); }}
        />
      )}
    />
  );
}

type Ctx = { licao: string | null; arvore: NoEstudo[]; escolherLicao: (id: string) => void; abrir: (id: string) => void; carimbar: (id: string) => void; revelar: (noId: string) => void;
  /** a Aura acabou de responder (minimizada, a janelinha avisa) */ respondeu: () => void };

function Sala({ chat, fonte, outros = [], slotSidebar, inicial, conversa, compartilhavel, ligada, previaCurso, onAbrirOutro, centro, onSairDoCentro, onEstudoApagado, onEstudoMudou, voltar, vistas, vistasLado, conselhoLado, modoEstudo, resumo }: Comum & {
  fonte: FonteEstudo;
  /** a prévia já abre com um arquivo e uma lição escolhidos */
  inicial?: { abertos: string[]; expandidos: string[]; licao: string };
  conversa: (c: Ctx) => ReactNode;
  /** "Compartilhar" (só o dono; a prévia não tem) */
  compartilhavel?: boolean;
  /** ligada aos dados (o Visor lê o Studio/Pesquisa pela rota do estudo; a prévia não tem rota) */
  ligada?: boolean;
  /** a prévia mostra a revisão e a publicação (simuladas em previa.tsx), sem perguntar à rede */
  previaCurso?: boolean;
  /** o chat direto com quem divide o estudo (só ligada; a prévia não tem) */
  chat?: ChatDaSala;
  onAbrirOutro?: (id: string) => void;
}) {
  const { estudo, arquivos: todosArquivos, papel } = fonte;
  // as engrenagens e faíscas param com a aba escondida (a classe no <html> pausa as animações, em estilo.ts)
  useEffect(() => {
    const ver = () => document.documentElement.classList.toggle("z-pausado", document.visibilityState === "hidden");
    ver(); document.addEventListener("visibilitychange", ver);
    return () => { document.removeEventListener("visibilitychange", ver); document.documentElement.classList.remove("z-pausado"); };
  }, []);
  const arvore = useMemo(() => estudo?.arvore ?? [], [estudo]);

  // apagar arquivo com "Desfazer" (#896 item 05): some da tela na hora; o DELETE só sai quando o aviso some,
  // ou quando a sala fecha (outro estudo, outra aba do app). Desfazer não precisa recriar nada.
  const [apagandoArq, setApagandoArq] = useState<{ id: string; nome: string } | null>(null);
  const apagandoArqRef = useRef<{ id: string; nome: string } | null>(null);
  const timerArq = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fonteRef = useRef(fonte); fonteRef.current = fonte;
  const confirmarApagarArq = useCallback(() => {
    const x = apagandoArqRef.current; if (!x) return;
    if (timerArq.current) { clearTimeout(timerArq.current); timerArq.current = null; }
    apagandoArqRef.current = null; setApagandoArq(null);
    void fonteRef.current.apagarArquivo(x.id);
  }, []);
  const desfazerApagarArq = () => {
    if (timerArq.current) { clearTimeout(timerArq.current); timerArq.current = null; }
    apagandoArqRef.current = null; setApagandoArq(null);
  };
  useEffect(() => () => confirmarApagarArq(), [confirmarApagarArq]);
  const arquivos = useMemo(() => (apagandoArq ? todosArquivos.filter((a) => a.id !== apagandoArq.id) : todosArquivos), [todosArquivos, apagandoArq]);

  // o que OUTRA pessoa acabou de pôr no estudo (#896 item 07): marca "Ana · agora" na linha e o aviso no topo
  const [doOutro, setDoOutro] = useState<{ ids: Set<string>; texto: string } | null>(null);
  useEffect(() => { if (!doOutro) return; const t = setTimeout(() => setDoOutro(null), AVISO_OUTRO_MS); return () => clearTimeout(t); }, [doOutro]);
  const [tituloInteiro, setTituloInteiro] = useState(false);
  const edita = podeEscrever(papel);
  const [abertos, setAbertos] = useState<string[]>(inicial?.abertos ?? []);
  const [ativo, setAtivo] = useState<string | null>(inicial?.abertos[0] ?? null);
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set(inicial?.expandidos ?? []));
  const [licao, setLicao] = useState<string | null>(inicial?.licao ?? null);
  const [recem, setRecem] = useState<string | null>(null);
  const [alvoDrop, setAlvoDrop] = useState<string | null>(null);
  // #930: a conversa começa FECHADA (computador e celular) e abre pelo "Tirar dúvida" do passo (ou pelo botão Conversa).
  // A prévia (/zz-estudo) mostra tudo aberto, como antes.
  const [chatAberto, setChatAberto] = useState(!!inicial);
  const [arvoreMovel, setArvoreMovel] = useState(false);
  // celular: o ◀ do aparelho (e o gesto de voltar) fecha o que está por cima da sala antes de sair dela
  const celular = useIsMobile();
  useFecharNoVoltar(celular && arvoreMovel, () => setArvoreMovel(false));
  useFecharNoVoltar(celular && chatAberto, () => setChatAberto(false));
  // #936: a gaveta "Lições" do celular também fecha com Esc (e pelo × no topo dela)
  useEffect(() => {
    if (!arvoreMovel) return;
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") setArvoreMovel(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [arvoreMovel]);
  const [compartilhar, setCompartilhar] = useState(false);
  const [novoModulo, setNovoModulo] = useState(false);
  const [tcc, setTcc] = useState<string | null>(null);
  // os painéis (computador): mini · normal · expandido, por pessoa; a largura da sala decide quanto cabe
  const paineis = usePaineisSala(fonte.eu);
  const [arrastando, setArrastando] = useState<{ painel: Painel; px: number } | null>(null);
  const [salaW, setSalaW] = useState(1200);
  const salaRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = salaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // no computador a barra vertical (TrilhoDaSala) come a sua faixa: os painéis dividem o resto
    const ro = new ResizeObserver(([e]) => { if (e?.contentRect.width) setSalaW(e.contentRect.width - (e.contentRect.width >= 768 ? LARGURA_TRILHO : 0)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ligada aos dados: na 1ª leitura abre os módulos e a 1ª lição
  const iniciado = useRef(!!inicial);
  useEffect(() => {
    if (iniciado.current || !estudo) return;
    iniciado.current = true;
    // #926: abre no passo de agora (a 1ª lição que eu ainda não fiz); tudo feito = a 1ª
    const l = progressoNaArvore(estudo.arvore, fonte.feitas ?? []).atual?.no.id ?? primeiraLicao(estudo.arvore);
    setLicao(l);
    setExpandidos(new Set([...estudo.arvore.map((n) => n.id), ...(l ? caminhoDo(estudo.arvore, l).map((n) => n.id) : [])]));
    // #930: o arquivo do passo de agora já abre no meio (sem "Escolha um arquivo na árvore")
    const arq = primeiroArquivoDa(estudo.arvore, todosArquivos, l);
    if (arq) { setAbertos([arq]); setAtivo(arq); }
  // só na 1ª leitura (o estudo e o progresso chegam juntos, na mesma resposta)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estudo]);

  // arquivo novo que chegou pela leitura (a conversa salvou, ou outra pessoa): carimbo "salvo" e o caminho aberto
  const conhecidos = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!estudo) return;
    const antes = conhecidos.current;
    conhecidos.current = new Set(todosArquivos.map((a) => a.id));
    if (!antes || inicial) return;
    const novos = todosArquivos.filter((a) => !antes.has(a.id));
    const novo = novos.at(-1);
    if (novo) { setRecem(novo.id); setExpandidos((s) => new Set([...s, ...caminhoDo(arvore, novo.noId).map((n) => n.id)])); }
    const deOutros = novos.filter((a) => a.autorId && fonte.eu && a.autorId !== fonte.eu);
    if (deOutros.length) {
      const a = deOutros.at(-1)!, lugar = caminhoDo(arvore, a.noId).at(-1)?.titulo ?? "Sem lugar";
      const texto = deOutros.length === 1 ? `${a.autorNome ?? "Outra pessoa"} adicionou “${a.nome}” em ${lugar}` : `${deOutros.length} arquivos novos de outras pessoas`;
      setDoOutro({ ids: new Set(deOutros.map((x) => x.id)), texto });
    }
  }, [todosArquivos, estudo, arvore, inicial, fonte.eu]);

  const ids = useMemo(() => idsDosNos(arvore), [arvore]);
  const porNo = useMemo(() => {
    const m = new Map<string, ArquivoSala[]>();
    for (const a of arquivos) m.set(a.noId, [...(m.get(a.noId) ?? []), a]);
    for (const l of m.values()) l.sort((x, y) => ordemDeLeitura(x) - ordemDeLeitura(y) || x.criadoEm - y.criadoEm);
    return m;
  }, [arquivos]);
  // a lição inteira na ordem de leitura: o que está direto nela e depois o das pastas dela
  const porLicao = useMemo(() => new Map(licoesEmOrdem(arvore).map(({ no }) => [no.id, idsAbaixo(no).flatMap((id) => porNo.get(id) ?? [])])), [arvore, porNo]);
  const arquivosDa = useCallback((id: string) => porLicao.get(id) ?? SEM_ARQUIVOS, [porLicao]);
  const semLugar = useMemo(() => arquivos.filter((a) => !ids.has(a.noId)).sort((x, y) => x.criadoEm - y.criadoEm), [arquivos, ids]);
  // #926: o MEU progresso (as lições que marquei) — o topo, as marcas da árvore e a barra do passo
  const feitasSet = useMemo(() => new Set(fonte.feitas ?? []), [fonte.feitas]);
  const prog = useMemo(() => progressoNaArvore(arvore, fonte.feitas ?? []), [arvore, fonte.feitas]);
  const ordem = useMemo(() => licoesEmOrdem(arvore), [arvore]);
  // onde a pessoa está: a lição escolhida (ou a 1ª que falta); é a engrenagem que gira
  const aqui = licao && ordem.some((l) => l.no.id === licao) ? licao : prog.atual?.no.id ?? null;
  const agora = aqui && !feitasSet.has(aqui) ? aqui : prog.atual?.no.id;
  const estadoDa = (id: string): EstadoLicao => (feitasSet.has(id) ? "feita" : agora === id ? "agora" : "depois");
  // a vista "Estudar": a árvore fica recolhida nas engrenagens até a pessoa abrir
  const noModo = !!modoEstudo && !centro && prog.licoes > 0;
  // a vista "Resumo" abre a página da pessoa; "Editar" (ou abrir um arquivo) mostra os arquivos, como sempre foi
  const [editando, setEditando] = useState(false), [comecar, setComecar] = useState<string | null>(null);
  useEffect(() => { if (modoEstudo) setEditando(false); else setComecar(null); }, [modoEstudo]);
  const noResumo = !!resumo && !modoEstudo && !centro && !editando && prog.licoes > 0, limpo = noModo || noResumo;
  const [arvoreSolta, setArvoreSolta] = useState(false);
  // a Aura respondeu com a janelinha recolhida: a barra ganha um ponto até a pessoa abrir
  const [novaDaAura, setNovaDaAura] = useState(false);
  const minimizada = useRef(false);
  const respondeu = () => { if (minimizada.current) setNovaDaAura(true); };
  useEffect(() => { if (paineis.estado.conversa.tamanho !== "mini") setNovaDaAura(false); }, [paineis.estado.conversa.tamanho]);
  const [boa, setBoa] = useState<string | null>(null);
  useEffect(() => { if (!boa) return; const t = setTimeout(() => setBoa(null), 5000); return () => clearTimeout(t); }, [boa]);
  const arquivoAtivo = arquivos.find((a) => a.id === ativo) ?? null;
  // fatia 2: a lição escolhida ainda sem nada enquanto a IA escreve o estudo gerado (ou que a IA não conseguiu escrever)
  const geracao = estudo?.geracao ?? null;
  const licaoVazia = !!licao && !(porNo.get(licao)?.length);
  const licaoFalhou = !!geracao && licaoVazia && geracao.falharam.includes(licao!);
  // só as lições que a geração vai escrever (uma lição criada à mão no meio não está na ordem)
  const licaoGerando = !!geracao && geracao.estado === "gerando" && licaoVazia && !licaoFalhou && geracao.ordem.includes(licao!);
  const vazioDa = (id: string): string => (geracao?.falharam.includes(id) ? "Não deu para gerar esta lição."
    : geracao?.estado === "gerando" && geracao.ordem.includes(id) ? "Escrevendo esta lição… ela aparece aqui sozinha."
    : edita ? "Esta lição ainda está vazia. Peça algo na conversa e aparece aqui." : "Esta lição ainda está vazia.");
  // quem abre uma lição ainda vazia a passa pra frente na fila (uma vez por lição)
  const priorizadas = useRef(new Set<string>());
  useEffect(() => {
    if (!ligada || !estudo || !licaoGerando || !licao || priorizadas.current.has(licao)) return;
    priorizadas.current.add(licao);
    void fetch(`/api/estudo/${encodeURIComponent(estudo.id)}/gerar/priorizar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ noId: licao }) }).catch(() => undefined);
  }, [ligada, estudo, licaoGerando, licao]);
  // a lição escolhida pediu ajustes: os problemas dela ficam acima do arquivo
  const licaoNo = licao ? caminhoDo(arvore, licao).at(-1) : undefined;
  const ajustes = licaoNo?.tipo === "licao" && licaoNo.revisao === "ajustar" ? licaoNo.problemas ?? [] : [];

  // no celular a conversa cobre a tela: começa fechada (a prévia também)
  useEffect(() => { if (window.matchMedia?.("(max-width: 767px)").matches) setChatAberto(false); }, []);
  useEffect(() => { if (!recem) return; const t = setTimeout(() => setRecem(null), 2600); return () => clearTimeout(t); }, [recem]);

  const alternar = (id: string) => setExpandidos((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const revelar = (noId: string) => setExpandidos((s) => new Set([...s, ...caminhoDo(arvore, noId).map((n) => n.id)]));
  const abrir = (id: string) => { setAbertos((a) => (a.includes(id) ? a : [...a, id])); setAtivo(id); setEditando(true); setArvoreMovel(false); onSairDoCentro?.(); };
  // o "+" da barra: cria o artefato na lição aberta (ou na 1ª) e abre já no editor
  const [noEditor, setNoEditor] = useState<string | null>(null);
  const fechar = (id: string) => {
    setAbertos((a) => {
      const resto = a.filter((x) => x !== id);
      if (ativo === id) setAtivo(resto[resto.length - 1] ?? null);
      return resto;
    });
  };
  const escolherLicao = (n: NoEstudo) => {
    const lic = n.tipo === "licao" ? n : caminhoDo(arvore, n.id).find((x) => x.tipo === "licao");
    if (lic) { setLicao(lic.id); if (noModo) setArvoreMovel(false); }
  };
  const escolherPorId = (id: string) => { setLicao(id); revelar(id); };

  /** #926: marca a lição escolhida como feita e já leva para a próxima que falta (dez/2026: pela caixa ao lado do passo, sem botão) */
  const concluir = async (id: string) => {
    if (!fonte.marcarLicao) return;
    const i = ordem.findIndex((l) => l.no.id === id);
    const proxima = [...ordem.slice(i + 1), ...ordem.slice(0, Math.max(0, i))].find((l) => !feitasSet.has(l.no.id) && l.no.id !== id) ?? null;
    if (!(await fonte.marcarLicao(id, true))) return;
    if (proxima) {
      escolherPorId(proxima.no.id);
      setBoa(`Boa! Próximo: ${proxima.numero} ${proxima.no.titulo}`);
      // #930: e o arquivo do próximo passo já abre
      const arq = primeiroArquivoDa(arvore, arquivos, proxima.no.id);
      if (arq && !limpo) abrir(arq); // em "Estudar", quem troca é o feed; no Resumo, a página fica
    }
    else setBoa("Você terminou todas as lições deste estudo.");
  };
  /** #926: estudo sem lição — cria a 1ª (e o módulo, se ainda não houver) e já escolhe ela */
  const criarPrimeiraLicao = async () => {
    const titulo = await pedirTexto({ titulo: "Nome da 1ª lição", dica: "Ex.: Introdução", botao: "Criar" });
    if (!titulo) return;
    let nova: string | null = null, mod: string | null = null;
    const ok = await fonte.salvarArvore((a) => {
      let r = a, modulo = a.find((n) => n.tipo === "modulo")?.id ?? null;
      if (!modulo) { const m = adicionarNo(r, null, { tipo: "modulo", titulo: "Módulo 1" }); r = m.arvore; modulo = m.id; }
      const l = adicionarNo(r, modulo, { tipo: "licao", titulo });
      nova = l.id; mod = modulo;
      return l.arvore;
    });
    // #930 (defeito A): abre o módulo e a lição pelos ids — o `revelar` olha a árvore de ANTES e não acha a lição nova
    if (ok && nova) { setLicao(nova); setExpandidos((s) => new Set([...s, ...(mod ? [mod] : []), nova!])); }
  };

  const soltar = (e: DragEvent, noId: string) => {
    e.preventDefault();
    setAlvoDrop(null);
    if (!edita) return;
    const id = e.dataTransfer.getData("text/zaeon-arquivo");
    const a = arquivos.find((x) => x.id === id);
    if (!a || a.noId === noId) return;
    void fonte.moverArquivo(id, noId);
    revelar(noId);
    setRecem(id);
  };

  const destinos = useMemo(() => destinosDaArvore(arvore), [arvore]);
  const moverPara = (id: string, noId: string) => { void fonte.moverArquivo(id, noId); revelar(noId); setRecem(id); };
  const apagarArquivo = (a: ArquivoSala) => {
    confirmarApagarArq(); // um segundo apagar confirma o primeiro
    const x = { id: a.id, nome: a.nome };
    apagandoArqRef.current = x; setApagandoArq(x);
    fechar(a.id);
    timerArq.current = setTimeout(confirmarApagarArq, DESFAZER_MS);
  };
  /** só o dono pergunta: quem são os membros que perdem o acesso */
  const quemPerde = useCallback(async () => {
    if (!estudo) return null;
    const r = await fetch(`/api/estudo/${encodeURIComponent(estudo.id)}/pessoas?membros=1`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return null;
    const d = await r.json().catch(() => ({}));
    const nomes: string[] = Array.isArray(d?.membros) ? d.membros.map((m: { nome?: string }) => String(m?.nome ?? "")) : [];
    return avisoQuemPerde(nomes);
  }, [estudo]);
  const teclaAba = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const lista = abertos.filter((x) => arquivos.some((a) => a.id === x));
    const i = lista.indexOf(id);
    const focar = (j: number) => {
      const abas = e.currentTarget.closest('[role="tablist"]')?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      setTimeout(() => abas?.[j]?.focus(), 0);
    };
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const j = (i + (e.key === "ArrowRight" ? 1 : -1) + lista.length) % lista.length;
      setAtivo(lista[j]!); onSairDoCentro?.(); focar(j);
    } else if (e.key === "Delete") {
      e.preventDefault();
      fechar(id); focar(Math.max(0, Math.min(i, lista.length - 2)));
    }
  };
  const arquivosAbaixo = (n: NoEstudo) => { const s = new Set(idsAbaixo(n)); return arquivos.filter((a) => s.has(a.noId)).length; };
  const novoFilho = (n: NoEstudo, titulo: string) => {
    void fonte.salvarArvore((a) => adicionarNo(a, n.id, { tipo: n.tipo === "modulo" ? "licao" : "pasta", titulo }).arvore);
    setExpandidos((s) => new Set([...s, n.id]));
  };

  // render functions (não componentes): o arrastar não pode remontar a árvore no meio
  function linhaArquivo(a: ArquivoSala) {
    const Ic = ICONE[a.tipo], sel = ativo === a.id;
    const deOutro = !!(a.autorId && fonte.eu && a.autorId !== fonte.eu && a.autorNome);
    const chegou = !!doOutro?.ids.has(a.id);
    return (
      <div
        key={a.id} data-arquivo={a.id}
        draggable={edita}
        onDragStart={edita ? (e) => { e.dataTransfer.setData("text/zaeon-arquivo", a.id); e.dataTransfer.effectAllowed = "move"; } : undefined}
        className="z-ramo relative flex items-center"
      >
        <button
          type="button" onClick={() => abrir(a.id)}
          className="z-foco z-alvo flex min-w-0 flex-1 items-center gap-2 rounded-[3px] py-[5px] pl-2 pr-2 text-left"
          style={{ background: sel ? "rgba(255,211,107,.12)" : chegou ? "rgba(255,211,107,.08)" : undefined, outline: chegou ? `1px dashed ${C.ambar}` : undefined, color: sel ? C.tinta : C.suave }}
        >
          <Ic className="h-3.5 w-3.5 shrink-0" style={{ color: sel ? C.ambarTexto : C.traco }} />
          <span className="truncate text-[12.5px]">{nomeDeExibicao(a.nome)}</span>
          {chegou ? <span className="ml-auto shrink-0 rounded-[2px] border px-1.5 text-[12px] font-semibold" style={{ borderColor: C.ambar, color: C.ambarTexto }}>{a.autorNome ?? "outra pessoa"} · agora</span>
            : deOutro ? <span className="ml-auto shrink-0 text-[12px]" style={{ color: C.apagado }}>{a.autorNome}</span>
            : a.origem === "voce" ? <span className="ml-auto shrink-0 text-[12px]" style={{ color: C.apagado }}>você</span> : null}
        </button>
        {recem === a.id && <span className="z-carimbo pointer-events-none absolute right-1 rounded-[2px] border px-1.5 text-[12px] font-semibold" style={{ borderColor: C.ambar, color: C.ambarTexto }}>salvo</span>}
      </div>
    );
  }

  // o estado (engrenagem/fio) de cada nó: lição = o meu progresso; módulo = o das lições dele; pasta = o do pai
  const estadoDoNo = (n: NoEstudo, pai: EstadoLicao): EstadoLicao =>
    n.tipo === "licao" ? estadoDa(n.id) : n.tipo === "modulo" ? estadoDoModulo(n, estadoDa) : pai;

  function ramo(nos: NoEstudo[], nivel: number, pai: EstadoLicao = "depois") {
    const estados = nos.map((n) => estadoDoNo(n, pai));
    return (
      <ul>
        {nos.map((n, i) => {
          const estado = estados[i], sentido: 1 | -1 = i % 2 ? -1 : 1;
          const aberto = expandidos.has(n.id), arqs = porNo.get(n.id) ?? [];
          const ehLicaoAtual = n.id === licao, drop = alvoDrop === n.id, aceita = edita && n.tipo !== "modulo";
          const numero = n.tipo === "modulo" ? `${i + 1}` : n.tipo === "licao" ? `${caminhoDo(arvore, n.id)[0] ? arvore.indexOf(caminhoDo(arvore, n.id)[0]) + 1 : ""}.${i + 1}` : "";
          const Pasta = aberto ? FolderOpen : Folder;
          return (
            <li key={n.id} className={nivel ? "z-ramo relative" : "mb-3"}>
              {nivel > 0 && <FioCircuito estado={estado} segue={energiaSegue(estados, i)} />}
              <div
                onDragOver={aceita ? (e) => { e.preventDefault(); setAlvoDrop(n.id); } : undefined}
                onDragLeave={aceita ? () => setAlvoDrop((x) => (x === n.id ? null : x)) : undefined}
                onDrop={aceita ? (e) => soltar(e, n.id) : undefined}
                className="z-linha flex items-center gap-1 rounded-[3px]"
                style={{ outline: drop ? `1px dashed ${C.ambar}` : undefined, background: drop ? "rgba(255,211,107,.08)" : undefined }}
              >
                <button type="button" aria-expanded={aberto} aria-label={aberto ? `Fechar ${n.titulo}` : `Abrir ${n.titulo}`} onClick={() => alternar(n.id)} className="z-foco z-icone grid h-6 w-6 shrink-0 place-items-center rounded-[3px]" style={{ color: C.apagado }}>
                  {aberto ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
                {n.tipo === "licao" && fonte.marcarLicao ? (
                  <button type="button" onClick={() => marcarOuDesmarcar(n.id)} aria-pressed={estado === "feita"}
                    aria-label={estado === "feita" ? `Passo feito: ${n.titulo} (desmarcar)` : `Marcar como feito: ${n.titulo}`}
                    title={estado === "feita" ? "Feito — clique para desmarcar" : "Marcar como feito"}
                    className="z-foco z-icone grid shrink-0 place-items-center rounded-[3px]">
                    <MarcaLicao estado={estado} sentido={sentido} />
                  </button>
                ) : n.tipo !== "pasta" && <MarcaLicao estado={estado} sentido={sentido} tipo={n.tipo === "modulo" ? "modulo" : "licao"} />}
                <button
                  type="button" aria-label={n.titulo} aria-current={ehLicaoAtual ? "step" : undefined} onClick={() => { escolherLicao(n); if (!aberto) alternar(n.id); }}
                  className="z-foco z-alvo flex min-w-0 flex-1 items-center gap-2 rounded-[3px] py-1 pr-2 text-left"
                  style={{ color: n.tipo === "modulo" ? C.tinta : ehLicaoAtual ? C.ambarTexto : C.suave }}
                >
                  {n.tipo === "pasta" ? <Pasta className="h-3.5 w-3.5 shrink-0" style={{ color: C.traco }} />
                    : <span className="w-7 shrink-0 tabular-nums text-[12px]" style={{ color: n.tipo === "modulo" ? C.traco : "inherit", opacity: n.tipo === "modulo" ? 1 : 0.75 }}>{numero}</span>}
                  <span className={`truncate ${n.tipo === "modulo" ? "text-[14px] font-semibold" : "text-[13px]"}`}>{n.titulo}</span>
                  {n.tipo === "licao" && <span className="ml-auto shrink-0"><MarcaRevisao r={n.revisao} /></span>}
                </button>
                {edita && (
                  <MenuNo
                    no={n} arquivosAbaixo={arquivosAbaixo(n)}
                    onRenomear={(t) => void fonte.salvarArvore((a) => renomearNo(a, n.id, t))}
                    onNovo={(t) => novoFilho(n, t)}
                    onApagar={() => void fonte.salvarArvore((a) => removerNo(a, n.id).arvore)}
                    onSubir={i > 0 ? () => void fonte.salvarArvore((a) => moverEntreIrmaos(a, n.id, -1)) : undefined}
                    onDescer={i < nos.length - 1 ? () => void fonte.salvarArvore((a) => moverEntreIrmaos(a, n.id, 1)) : undefined}
                  />
                )}
              </div>
              {aberto && (n.filhos.length > 0 || arqs.length > 0) && (
                <div className="z-fios ml-[11px] pl-[13px]">
                  {n.filhos.length > 0 && ramo(n.filhos, nivel + 1, estado)}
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

  // dez/2026 (pedido do Martinez): a barra "Passo N · título" do lado direito saiu — repetia o passo já destacado na
  // árvore. Marcar como feito é clicar na engrenagem da lição (na árvore); a dúvida sai de dentro do texto (Visor).
  const marcarOuDesmarcar = (id: string) => {
    if (!fonte.marcarLicao) return;
    if (feitasSet.has(id)) void fonte.marcarLicao(id, false); else void concluir(id);
  };

  const iconesDeVista = (className: string) => (vistasLado && vistasLado.length > 1 ? (
    <div role="toolbar" aria-label="Como ver o estudo" className={className}>
      {vistasLado.map((v) => (
        <button key={v.id} type="button" onClick={() => { v.onClick(); setArvoreMovel(false); }} aria-pressed={v.ativa} aria-label={v.rotulo} title={v.rotulo}
          className="z-foco z-alvo grid h-8 w-8 shrink-0 place-items-center rounded-[4px] border"
          style={{ borderColor: v.ativa ? C.ambar : C.linha, color: v.ativa ? C.ambarTexto : C.traco, background: v.ativa ? "rgba(255,211,107,.08)" : undefined }}>
          <v.Icone className="h-4 w-4" aria-hidden />
        </button>
      ))}
    </div>
  ) : null);
  const painelArvore = (
    <nav aria-label="Árvore do estudo" className="h-full overflow-y-auto px-3 py-4">
      {/* dez/2026: os jeitos de ver o estudo moram aqui, só com o ícone (o nome aparece na dica) */}
      {iconesDeVista("mb-3 flex items-center gap-1 px-1")}
      {prog.licoes > 0 && fonte.marcarLicao && (
        <p aria-label="Legenda: feita, agora, depois" className="mb-2 flex items-center gap-1.5 px-1 text-[12px]" style={{ color: C.apagado }}>
          <EngrenagemCircuito estado="feita" tam={11} /><span aria-hidden>feita</span>
          <EngrenagemCircuito estado="agora" tam={11} /><span aria-hidden>agora</span>
          <EngrenagemCircuito estado="depois" tam={11} /><span aria-hidden>depois</span>
        </p>
      )}
      {ramo(arvore, 0)}
      {edita && (novoModulo ? (
        <div className="mb-3 px-1"><CampoNome rotulo="Nome do módulo" acao="Criar" onCancelar={() => setNovoModulo(false)} onOk={(t) => { setNovoModulo(false); void fonte.salvarArvore((a) => adicionarNo(a, null, { tipo: "modulo", titulo: t }).arvore); }} /></div>
      ) : (
        <button type="button" onClick={() => setNovoModulo(true)} className="z-foco mb-2 flex items-center gap-1.5 rounded-[3px] px-1.5 py-1 text-[12.5px]" style={{ color: C.traco }}>
          <Plus className="h-3.5 w-3.5" aria-hidden /> Novo módulo
        </button>
      ))}
      {/* dez/2026: o Conselho fica no FIM do estudo (é o passo de levar o estudo ao mundo), no lado esquerdo */}
      {conselhoLado && (
        <button type="button" onClick={() => { conselhoLado.onClick(); setArvoreMovel(false); }} aria-pressed={conselhoLado.ativo}
          className="z-foco z-alvo mt-2 flex w-full items-center gap-2 rounded-[3px] border-t px-1.5 pb-1 pt-3 text-left text-[13px] font-semibold"
          style={{ borderColor: C.linha, color: conselhoLado.ativo ? C.ambarTexto : C.traco }}>
          <Landmark className="h-3.5 w-3.5 shrink-0" aria-hidden /> Conselho
        </button>
      )}
      {semLugar.length > 0 && (
        <section role="region" aria-label="Sem lugar" className="mt-4 border-t pt-3" style={{ borderColor: C.linha }}>
          <h3 className="flex items-center gap-1.5 px-1 text-[12.5px] font-semibold" style={{ color: C.suave }}><Inbox className="h-3.5 w-3.5" aria-hidden /> Sem lugar</h3>
          <p className="px-1 pb-1 text-[12px] leading-snug" style={{ color: C.apagado }}>Arquivos de lições apagadas.{edita ? <> Abra o arquivo e use “Mover para…”<span className="z-so-mouse">, ou arraste para uma lição</span>.</> : ""}</p>
          <div className="z-fios ml-[11px] pl-[13px]">{semLugar.map((a) => linhaArquivo(a))}</div>
        </section>
      )}
      {/* #930: a dica de arrastar só quando há arquivo para arrastar */}
      {edita && arquivos.length > 0 && <p className="z-so-mouse mt-4 px-1 text-[12px] leading-relaxed" style={{ color: C.apagado }}>Arraste um arquivo para outra lição ou pasta para mudar o lugar dele (ou abra o arquivo e use “Mover para…”).</p>}
    </nav>
  );

  // na sidebar principal, só a lista dos estudos; as lições ficam na coluna da sala
  const atual = estudo ? { id: estudo.id, titulo: estudo.titulo, quando: "Hoje" } : null;
  const todos = atual ? (outros.some((o) => o.id === atual.id) ? outros : [atual, ...outros]) : outros;
  const grupos = [...new Set(todos.map((e) => e.quando))];
  const listaNaSidebar = slotSidebar ? createPortal(
    <div className="pb-1 pl-2 pr-1" style={{ fontFamily: LETRA, color: C.tinta }}>
      {grupos.map((g) => (
        <div key={g} className="mb-2">
          <p className="px-2 pb-1 pt-1 text-[12px]" style={{ color: C.apagado }}>{g}</p>
          {todos.filter((e) => e.quando === g).map((e) => {
            const aberto = e.id === estudo?.id;
            return (
              <div key={e.id}>
                <button type="button" onClick={aberto ? undefined : () => onAbrirOutro?.(e.id)} className="z-foco w-full truncate rounded-[10px] px-2 py-1.5 text-left text-[13px]" style={{ color: aberto ? C.ambarTexto : C.suave, background: aberto ? "rgba(255,211,107,.08)" : undefined }}>{e.titulo}</button>
              </div>
            );
          })}
        </div>
      ))}
    </div>,
    slotSidebar,
  ) : null;
  const estadoPaineis = limpo && !arvoreSolta ? { ...paineis.estado, arvore: { tamanho: "mini" as const } } : paineis.estado;
  const arvoreMini = estadoPaineis.arvore.tamanho === "mini", conversaMini = paineis.estado.conversa.tamanho === "mini";
  const w = larguras(estadoPaineis, salaW, { arvore: true, conversa: false });
  if (arrastando) w[arrastando.painel] = Math.max(40, arrastando.px);
  const auraNaTela = chatAberto && !conversaMini, auraGrande = auraNaTela && paineis.estado.conversa.tamanho === "expandido";
  minimizada.current = chatAberto && conversaMini;
  // o mapa (ou o arquivo) no centro chega para o lado da janela, se sobrar lugar: os grafos não ficam tampados
  const recuoDaAura = auraNaTela && !auraGrande && salaW - w.arvore - LARGURA_AURA - 24 >= 520 ? LARGURA_AURA + 24 : 0;
  // px que a janela da Aura ocupa na ponta direita (a expandida cobre a tela por cima, ninguém chega para o lado)
  const espacoDaAura = !chatAberto ? 0 : (conversaMini ? 240 : LARGURA_AURA) + 12;
  // onde o "+" cria: a lição (ou pasta) escolhida; sem escolha, a 1ª lição do estudo
  const lugarDeCriar = licao ?? primeiraLicao(arvore) ?? null;
  const criarArtefato = async (m: ModeloArtefato) => {
    if (!fonte.criarArquivo || !lugarDeCriar) return;
    const id = await fonte.criarArquivo({ noId: lugarDeCriar, nome: m.arquivo, tipo: m.tipo, conteudo: m.conteudo, ...(m.lang ? { lang: m.lang } : {}) });
    if (!id) return;
    revelar(lugarDeCriar);
    setNoEditor(id);
    abrir(id);
  };
  // dez/2026: a dúvida de dentro do texto abre a conversa com a pergunta começada pelo assunto
  const duvidaNoTexto = (assunto: string) => {
    setChatAberto(true);
    if (conversaMini) paineis.mudar("conversa", { tamanho: "normal" });
    rascunhoPraConversa(rascunhoDaDuvida(assunto));
  };
  const pedirNaConversa = (texto: string) => {
    setChatAberto(true);
    if (conversaMini) paineis.mudar("conversa", { tamanho: "normal" });
    pedidoPraConversa(texto);
  };
  const maxDe = (p: Painel) => Math.max(0, salaW - MEIO_MIN - (p === "arvore" ? w.conversa : w.arvore));
  const borda = (p: Painel) => (
    <BordaArrastavel
      painel={p} lado={p === "arvore" ? "direita" : "esquerda"} largura={w[p]} max={maxDe(p)}
      onArrastando={(px) => setArrastando(px === null ? null : { painel: p, px })}
      onSoltar={(px) => paineis.mudar(p, soltarArraste(p, px, salaW, p === "arvore" ? w.conversa : w.arvore))}
      onNormal={() => paineis.mudar(p, { tamanho: "normal" })}
    />
  );
  // a engrenagem de cada item da árvore minimizada (módulo = o estado das lições dele)
  const estadoDoTrilho = (n: { id: string; tipo: "modulo" | "licao" }): EstadoLicao => {
    if (n.tipo === "licao") return estadoDa(n.id);
    const m = arvore.find((x) => x.id === n.id);
    return m ? estadoDoModulo(m, estadoDa) : "depois";
  };

  if (!estudo) {
    return (
      // #930: o "← Estudos" também aqui (abrindo ou com erro), já que não há mais a barra de cima
      <div className="relative grid h-full place-items-center p-8 text-center" style={{ background: C.fundo, color: C.tinta, fontFamily: LETRA }}>
        {voltar && <div className="absolute left-3 top-2.5">{voltar}</div>}
        {fonte.carregando ? <p className="text-[14px]" style={{ color: C.suave }}>Abrindo o estudo…</p>
          : fonte.erro === "nao_existe" ? <p className="text-[14px]" style={{ color: C.suave }}>Este estudo não existe, ou você não tem acesso a ele.</p>
          : (
            <div>
              <p className="text-[14px]" style={{ color: C.suave }}>Não consegui abrir o estudo agora.</p>
              <button type="button" onClick={() => void fonte.recarregar()} className="z-foco mt-3 rounded-[3px] border px-3 py-1 text-[13px]" style={{ borderColor: C.fio }}>Tentar de novo</button>
            </div>
          )}
      </div>
    );
  }

  return (
    <div className="z-sala z-tema flex h-full flex-col" style={{ background: C.fundo, color: C.tinta, fontFamily: LETRA }}>
      {/* como HTML cru: em texto, o servidor escapa ">" e '"' e a hidratação reclama */}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {listaNaSidebar}

      {/* topo */}
      {/* #930: um cabeçalho só. Computador: "← Estudos" · título · progresso · menu … "Ver mapa" · Compartilhar · Conversa,
          numa linha. Celular: 1ª linha "← Estudos" · "Lições ▾" · menu · "Ver mapa"; 2ª linha o título e o progresso */}
      {/* #947: celular DEITADO (baixo e de toque — o mesmo QUERY_CELULAR_DEITADO do laboratório): as três barras de cima
          (cabeçalho, passo, abas dos arquivos) ficam mais finas — antes comiam ~315 dos 390 px e sobrava ~75 px para ler */}
      <header className="z-barra-fina flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2.5 md:gap-x-4 md:px-5 [@media(max-height:500px)_and_(pointer:coarse)]:py-1" style={{ borderColor: C.linha }}>
        {voltar}
        {/* #926: no celular a árvore abre por um botão com nome, não por um ícone solto */}
        <button type="button" onClick={() => setArvoreMovel(true)} className="z-foco z-alvo flex items-center gap-1 rounded-[3px] border px-2.5 py-1 text-[13px] md:hidden" style={{ borderColor: C.fio, color: C.tinta }} aria-label="Mostrar as lições">
          <PanelLeft className="h-4 w-4" aria-hidden /> Lições <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </button>
        <div className="order-last flex w-full min-w-0 items-center gap-3 md:order-none md:w-auto md:flex-1">
        <h1 className="min-w-0 flex-1 text-[17px] font-semibold tracking-[-0.01em] md:flex-initial md:text-[18px]">
          {/* título longo: 1 linha com "…"; tocar (ou clicar) mostra inteiro (#896 item 09) */}
          <button type="button" onClick={() => setTituloInteiro((v) => !v)} aria-expanded={tituloInteiro}
            className={`z-foco max-w-full break-words rounded-[3px] text-left ${tituloInteiro ? "" : "line-clamp-1"}`}>
            {estudo.titulo}
            {/* a lição aberta aparece aqui, ao lado do nome do estudo: o feed não repete mais o título num card */}
            {noModo && licaoNo ? <span className="font-normal" style={{ color: C.suave }}> · {licaoNo.titulo}</span> : null}
          </button>
        </h1>
        {/* #926: o MEU progresso (lições que marquei como feitas), não a revisão do conteúdo */}
        {prog.licoes > 0 && (
          <div role="img" aria-label={`${prog.feitas} de ${prog.licoes} ${prog.licoes === 1 ? "passo feito" : "passos feitos"}`} className="flex shrink-0 items-center gap-2.5">
            {prog.licoes > MAX_TRACINHOS ? (
              // muitas lições: barra contínua, que não empurra os botões (#896 item 08)
              <span aria-hidden className="relative inline-block h-[6px] w-[90px] rounded-[1px]" style={{ background: tom(C.traco, 16) }}>
                <span className="absolute inset-y-0 left-0 rounded-[1px]" style={{ width: `${Math.round((prog.feitas / prog.licoes) * 100)}%`, background: C.verde }} />
              </span>
            ) : (
              <div className="flex gap-[3px]" aria-hidden>
                {Array.from({ length: prog.licoes }, (_, i) => <i key={i} className="h-[6px] w-4 rounded-[1px]" style={{ background: i < prog.feitas ? C.verde : tom(C.traco, 16) }} />)}
              </div>
            )}
          </div>
        )}
        </div>
        {papel === "leitor" && <span className="rounded-[3px] border px-2 py-0.5 text-[12px]" style={{ borderColor: C.linha, color: C.suave }}>Só leitura</span>}
        {edita && (
          <MenuEstudo
            titulo={estudo.titulo}
            onRenomear={fonte.renomearEstudo ? (t) => { void fonte.renomearEstudo!(t).then((ok) => { if (ok) onEstudoMudou?.(); }); } : undefined}
            onApagar={fonte.apagarEstudo && podeAdministrar(papel) ? () => { void fonte.apagarEstudo!().then((ok) => { if (ok) onEstudoApagado?.(); }); } : undefined}
            quemPerde={ligada && podeAdministrar(papel) ? quemPerde : undefined}
          />
        )}
        {(ligada || previaCurso) && <RevisaoEPublicacao fonte={fonte} ligadoDireto={!ligada} />}
        <div className="ml-auto flex items-center gap-2">
          {/* no computador, as fotos, o Compartilhar e a Conversa moram na barra vertical ao lado da conversa (TrilhoDaSala) */}
          {chat && <div className="md:hidden"><GenteDoEstudo gente={chat.gente} online={chat.online} naoLidas={chat.naoLidas} podeConversar={chat.ligado} onAbrir={(u) => void chat.abrir(u)} /></div>}
          {vistas}
          {compartilhavel && podeAdministrar(papel) && (
            <button type="button" aria-label="Compartilhar" onClick={() => setCompartilhar(true)} className="z-foco z-alvo flex items-center gap-1.5 rounded-[3px] border px-2.5 py-1 text-[13px] md:hidden" style={{ borderColor: C.fio, color: C.tinta }}>
              <Users className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Compartilhar</span>
            </button>
          )}
          {/* no celular a conversa abre por aqui (no computador, pelo ✦ da barra vertical ou pela dúvida dentro do texto) */}
          <button type="button" onClick={() => setChatAberto((v) => !v)} className={`z-foco z-alvo flex items-center gap-1.5 rounded-[3px] border px-2.5 py-1 text-[13px] md:hidden`} style={{ borderColor: C.fio, color: chatAberto ? C.ambarTexto : C.tinta }} aria-pressed={chatAberto}>
            <MessageSquare className="h-4 w-4" /> Conversa
          </button>
        </div>
      </header>
      {fonte.aviso && (
        <div role="status" className="flex items-center gap-3 border-b px-4 py-2 text-[13px] md:px-6" style={{ borderColor: C.linha, background: "rgba(255,211,107,.08)", color: C.ambarTexto }}>
          <span>{fonte.aviso}</span>
          <button type="button" onClick={fonte.limparAviso} aria-label="Fechar o aviso" className="z-foco ml-auto rounded-[3px] p-1"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {doOutro && (
        <div role="status" className="border-b px-4 py-2 text-[13px] md:px-6" style={{ borderColor: C.linha, color: C.ambarTexto }}>{doOutro.texto}</div>
      )}
      {/* marcou um passo pela engrenagem: o "Boa! Próximo…" aparece embaixo, sem barra fixa no topo */}
      {boa && !apagandoArq && (
        <div role="status" className="fixed bottom-5 left-1/2 z-50 max-w-[calc(100%-24px)] -translate-x-1/2 truncate rounded-[4px] border px-4 py-2.5 text-[13px] font-semibold shadow-[0_12px_32px_-12px_rgba(0,0,0,.7)]" style={{ borderColor: C.verde, background: C.folha, color: C.verde }}>{boa}</div>
      )}
      {apagandoArq && (
        <div role="status" className="fixed bottom-5 left-1/2 z-50 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-4 rounded-[4px] border px-4 py-2.5 text-[13px] shadow-[0_12px_32px_-12px_rgba(0,0,0,.7)]" style={{ borderColor: C.ambar, background: C.folha, color: C.tinta }}>
          <span className="min-w-0 truncate">Arquivo “{apagandoArq.nome}” apagado</span>
          <button type="button" onClick={desfazerApagarArq} className="z-foco z-alvo shrink-0 rounded-[3px] px-2 py-1 font-semibold" style={{ color: C.ambarTexto }}>Desfazer</button>
        </div>
      )}

      <div ref={salaRef} className="relative flex min-h-0 flex-1">
        {/* árvore: minimizada vira a coluna de engrenagens */}
        <aside data-tamanho={estadoPaineis.arvore.tamanho} className={`z-painel relative hidden shrink-0 border-r md:block ${arrastando ? "z-arrastando" : ""}`} style={{ borderColor: C.linha, width: w.arvore }}>
          {arvoreMini ? (
            <ArvoreMini arvore={arvore} estadoDe={estadoDoTrilho} licao={aqui} onEscolher={escolherPorId} topo={iconesDeVista("mb-3 flex flex-col items-center gap-1")}
              onAbrir={() => { setArvoreSolta(true); if (paineis.estado.arvore.tamanho === "mini") paineis.mudar("arvore", { tamanho: "normal" }); }} />
          ) : (
            <div className="flex h-full flex-col">
              <div className="flex shrink-0 justify-end px-2 pt-1.5"><BotoesTamanho painel="arvore" tamanho={paineis.estado.arvore.tamanho} onTamanho={(t) => { if (limpo && t === "mini") setArvoreSolta(false); else paineis.mudar("arvore", { tamanho: t }); }} /></div>
              <div className="min-h-0 flex-1">{painelArvore}</div>
            </div>
          )}
          {borda("arvore")}
        </aside>
        {arvoreMovel && (
          <div className="fixed inset-0 z-40 md:hidden" style={{ background: "rgba(5,15,30,.6)" }} onClick={() => setArvoreMovel(false)}>
            <aside aria-label="Lições" className="flex h-full w-[86%] max-w-[320px] flex-col border-r" style={{ background: C.fundo, borderColor: C.linha }} onClick={(e) => e.stopPropagation()}>
              {/* #936: um × de verdade (antes só fechava tocando num arquivo ou na faixa de fora) */}
              <div className="flex shrink-0 items-center border-b pl-4 pr-1" style={{ borderColor: C.linha }}>
                <span className="text-[13px] font-semibold" style={{ color: C.suave }}>Lições</span>
                <button type="button" onClick={() => setArvoreMovel(false)} aria-label="Fechar as lições" className="z-foco ml-auto grid h-11 w-11 place-items-center rounded-[3px]" style={{ color: C.suave }}>
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
              <div className="min-h-0 flex-1">{painelArvore}</div>
            </aside>
          </div>
        )}

        {/* arquivo aberto */}
        {/* #947: era um <main> dentro do <main> do laboratório (só pode haver um); a área do arquivo é uma região com nome */}
        <section aria-label="Arquivo aberto" className="flex min-w-0 flex-1 flex-col">
          {!!resumo && editando && !centro && !modoEstudo && (
            <div className="shrink-0 border-b px-3 py-1.5" style={{ borderColor: C.linha }}>
              <button type="button" onClick={() => setEditando(false)} className="z-foco z-alvo inline-flex items-center gap-1.5 rounded-[3px] px-1.5 py-1 text-[13px] font-semibold" style={{ color: C.traco }}><ArrowLeft className="h-4 w-4" aria-hidden /> Resumo</button>
            </div>
          )}
          {!limpo && abertos.length > 0 && (
            <div role="tablist" className="z-barra-fina flex overflow-x-auto border-b" style={{ borderColor: C.linha }}>
              {abertos.map((id) => {
                const a = arquivos.find((x) => x.id === id); if (!a) return null;
                const Ic = ICONE[a.tipo], sel = id === ativo;
                return (
                  <div key={id} className="flex shrink-0 items-center border-r" style={{ borderColor: C.linha, background: sel ? C.folha : undefined, boxShadow: sel ? `inset 0 -2px 0 ${C.ambar}` : undefined }}>
                    <button role="tab" aria-selected={sel && !centro} tabIndex={sel ? 0 : -1} type="button" onClick={() => { setAtivo(id); onSairDoCentro?.(); }} onKeyDown={(e) => teclaAba(e, id)} className="z-foco z-alvo flex items-center gap-1.5 py-2 pl-3 pr-1 text-[12.5px] [@media(max-height:500px)_and_(pointer:coarse)]:py-1" style={{ color: sel ? C.tinta : C.suave }}>
                      <Ic className="h-3.5 w-3.5" style={{ color: sel ? C.ambarTexto : C.traco }} />{nomeDeExibicao(a.nome)}
                    </button>
                    <button type="button" tabIndex={-1} aria-label={`Fechar ${a.nome}`} onClick={() => fechar(id)} className="z-foco z-icone z-toque mr-1 grid h-6 w-6 place-items-center rounded-[2px]" style={{ color: C.apagado }}><X className="h-3.5 w-3.5" /></button>
                  </div>
                );
              })}
            </div>
          )}
          {!centro && !limpo && ajustes.length > 0 && (
            <section role="region" aria-label="Ajustes pedidos pelo revisor" className="border-b px-4 py-2.5 text-[13px] md:px-6" style={{ borderColor: C.linha, background: "rgba(255,211,107,.08)" }}>
              <p className="flex items-center gap-1.5 font-semibold" style={{ color: C.ambarTexto }}><AlertTriangle className="h-3.5 w-3.5" aria-hidden />O revisor pediu ajustes:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-6" style={{ color: C.tinta }}>
                {ajustes.map((p, i) => {
                  const a = p.arquivoId ? arquivos.find((x) => x.id === p.arquivoId) : undefined;
                  return (
                    <li key={i} className="leading-snug">
                      {a && <><span style={{ fontFamily: MONO, color: C.traco }}>{nomeDeExibicao(a.nome)}</span>{": "}</>}
                      <span>{p.texto}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <div data-centro="" className={`z-papel min-h-0 flex-1 ${noModo ? "overflow-hidden" : "overflow-y-auto"}`} style={{ paddingRight: noModo ? undefined : recuoDaAura || undefined }}>
            {centro ? centro : noModo ? (
              <ModoEstudo
                aura={auraNaTela && !auraGrande ? { largura: FOLGA_DO_SOM + LARGURA_AURA + 12, altura: ALTURA_AURA_NO_ESTUDO + 8 } : undefined}
                estudoId={estudo.id} titulo={estudo.titulo} arvore={arvore} feitas={feitasSet} licao={licao} onLicao={setLicao}
                arquivosDa={arquivosDa} vazioDa={vazioDa} onDuvida={ligada ? duvidaNoTexto : undefined}
                resultados={fonte.resultados} onAnotar={fonte.anotar} comecar={comecar}
                onConcluir={(id) => (fonte.marcarLicao ? fonte.marcarLicao(id, true) : Promise.resolve(true))}
                conteudoDoArquivo={(a, palco) => <ConteudoDoArquivo a={a} palco={palco} estudoId={ligada ? estudo.id : undefined} eu={fonte.eu} edita={edita} onAbrirTcc={setTcc} onDuvida={ligada ? duvidaNoTexto : undefined} />}
              />
            ) : noResumo ? (
              <ResumoDaPessoa titulo={estudo.titulo} arvore={arvore} feitas={feitasSet} resultados={fonte.resultados ?? SEM_RESULTADOS} arquivosDa={arquivosDa} licao={licao} edita={edita}
                onEstudar={(id) => { setLicao(id); setComecar(id); resumo!.onEstudar(); }}
                onEditar={() => { setEditando(true); setArvoreSolta(false); if (aqui) revelar(aqui); if (!arquivoAtivo) { const x = primeiroArquivoDa(arvore, arquivos, aqui); if (x) abrir(x); } }} />
            ) : arquivoAtivo ? (
              <Visor
                a={arquivoAtivo} arvore={arvore} eu={fonte.eu} onAbrirTcc={setTcc} estudoId={ligada ? estudo.id : undefined} edita={edita}
                onDuvida={ligada ? duvidaNoTexto : undefined}
                onRenomear={edita ? (nome) => void fonte.renomearArquivo(arquivoAtivo.id, nome) : undefined}
                onApagar={edita ? () => apagarArquivo(arquivoAtivo) : undefined}
                destinos={edita ? destinos : undefined}
                onMover={edita ? (noId) => moverPara(arquivoAtivo.id, noId) : undefined}
                onSalvar={edita && fonte.salvarConteudo ? (c) => fonte.salvarConteudo!(arquivoAtivo.id, c) : undefined}
                editarJa={noEditor === arquivoAtivo.id}
                key={arquivoAtivo.id}
              />
            ) : (
              <div className="grid h-full place-items-center p-8 text-center">
                {licaoGerando ? (
                  <p role="status" className="max-w-[34ch] text-[14px] leading-relaxed" style={{ color: C.suave }}>Gerando esta lição…</p>
                ) : licaoFalhou ? (
                  <p role="status" className="max-w-[34ch] text-[14px] leading-relaxed" style={{ color: C.suave }}>Não deu para gerar esta lição.</p>
                ) : prog.licoes === 0 ? (
                  // #926: estudo sem lição — um caminho só, em vez de mandar abrir a conversa
                  <div>
                    <p className="max-w-[34ch] text-[15px] font-semibold">Crie a 1ª lição para começar</p>
                    <p className="mt-1 max-w-[34ch] text-[13.5px] leading-relaxed" style={{ color: C.suave }}>{edita ? "Cada lição é um passo do estudo." : "Este estudo ainda não tem lições."}</p>
                    {edita && <button type="button" onClick={() => void criarPrimeiraLicao()} className="z-foco z-alvo mt-4 rounded-[3px] px-4 py-2 text-[14px] font-semibold" style={{ background: C.ambar, color: C.sobre }}>Criar a 1ª lição</button>}
                  </div>
                ) : (
                  <p className="max-w-[34ch] text-[14px] leading-relaxed" style={{ color: C.suave }}>
                    {edita ? "Escolha um arquivo na árvore, ou peça algo na conversa." : "Escolha um arquivo na árvore para abrir aqui."}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* a conversa da Aura: uma janelinha, como a das pessoas (JanelaDaAura) */}
        {chatAberto && (
          <JanelaDaAura tamanho={paineis.estado.conversa.tamanho} onTamanho={(t) => paineis.mudar("conversa", { tamanho: t })} onFechar={() => setChatAberto(false)}
            licao={licaoNo?.titulo} novidade={novaDaAura} noEstudo={noModo}>
            {conversa({ licao, arvore, escolherLicao: escolherPorId, abrir, carimbar: setRecem, revelar, respondeu })}
          </JanelaDaAura>
        )}

        <TrilhoDaSala
          chat={chat}
          auraAberta={auraNaTela}
          onAura={() => { if (auraNaTela) setChatAberto(false); else { setChatAberto(true); if (conversaMini) paineis.mudar("conversa", { tamanho: "normal" }); } }}
          criar={edita && fonte.criarArquivo && lugarDeCriar ? { onCriar: (m) => void criarArtefato(m), onPedir: pedirNaConversa } : undefined}
          onCompartilhar={compartilhavel && podeAdministrar(papel) ? () => setCompartilhar(true) : undefined}
        />

        {/* o trabalho da pesquisa (ref.research) abre no editor do TCC, por cima da sala */}
        {tcc && (
          <div className="absolute inset-y-0 right-0 z-40 w-full sm:w-[min(620px,100%)] shadow-[-24px_0_60px_-30px_rgba(15,23,42,0.5)]">
            <TccPanel key={tcc} workId={tcc} onFechar={() => setTcc(null)} />
          </div>
        )}
      </div>

      {compartilhar && <Compartilhar estudoId={estudo.id} onFechar={() => setCompartilhar(false)} />}
      {/* as janelinhas do chat direto ficam à esquerda da janela da Aura */}
      {chat && <JanelasDeChat chat={chat} direita={(noModo ? 0 : espacoDaAura) + LARGURA_TRILHO + 16} auraAberta={auraNaTela} auraGrande={auraGrande} />}
    </div>
  );
}
