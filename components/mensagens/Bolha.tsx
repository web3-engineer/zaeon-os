"use client";
/**
 * Bolha — uma mensagem das Mensagens: a minha à direita (#963: em ciano, a cor de destaque — antes era um vidro quase
 * igual ao dos outros), a dos outros à esquerda no vidro, com o avatar na primeira de uma sequência; agente em markdown;
 * hora sempre; ✓/✓✓ nas minhas (lib/mensagens/leitura `tique`).
 * #978 PR 2: o trecho da mensagem respondida no alto, "editada" ao lado da hora, "Mensagem apagada", as reações embaixo
 * e o menu de ações (botão ao passar o mouse; no celular, segurar a mensagem; no computador, também o botão direito).
 * #981: as figurinhas dos agentes no texto, no trecho respondido e nas reações (./Figurinha).
 * #983: a mensagem que é só figurinha aparece solta, grande e sem balão, com a hora num selinho no canto (como no WhatsApp).
 * #983 PR 2: o menu de ações não fica mais aqui embaixo (empurrava as mensagens) — a Conversa abre ele flutuando por cima;
 * a citação de uma mensagem minha mostra "Você".
 * #986: no celular, segurar só ABRE o menu (o `contextmenu` do Android vinha logo depois e fechava) e não seleciona
 * texto; a setinha continua para o leitor de tela; a mensagem que falhou tem "Tentar de novo"; a citação de uma
 * figurinha mostra a miniatura e "Figurinha".
 * #988: as mensagens seguidas da mesma pessoa viram um bloco (cantos colados, lib/mensagens/sequencia); com o menu de
 * uma mensagem aberto, a linha dela ganha uma faixa ciano (#988 PR 2 — antes as outras apagavam e as figurinhas viravam
 * "fantasma"); no celular, segurar vibra, arrastar para a direita responde e
 * dois toques rápidos mandam ❤️ (#1026: não em cima de botão ou link); só emoji (até 3) aparece grande e sem balão; link ganha o cartão da prévia.
 */
import { useRef, useState } from "react";
import { Ban, Bookmark, ChevronDown, Reply } from "lucide-react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import AgentAvatar from "@/components/agents/AgentAvatar";
import type { AnexoWire, MensagemWire } from "@/lib/canal/wire";
import type { Tique } from "@/lib/mensagens/leitura";
import { TEXTO_APAGADA } from "@/lib/mensagens/acoes";
import { limparMarkdownDoAgente } from "@/lib/canal/textoAgente";
import { estaEnviando } from "@/lib/canal/conexao";
import { BOLHA_EU, TXT, TXT_2, TXT_MUDO, VIDRO_BOLHA } from "@/lib/canal/vidro";
import AvatarPessoa from "./AvatarPessoa";
import { FigurinhaSolta, ReacaoVisual, TextoComFigurinhas, TextoInline, nomeDaReacao } from "./Figurinha";
import { figurinhasSoltas, textoDaPrevia } from "@/lib/mensagens/emojisAgentes";
import { emojisSoltos } from "@/lib/mensagens/soEmoji";
import { cantosDaBolha, posicaoNoBloco } from "@/lib/mensagens/sequencia";
import { linkDaMensagem } from "@/lib/mensagens/previaLink";
import PreviaLink from "./PreviaLink";
import MiniaturaFoto from "./MiniaturaFoto";
import { CartaoAnexo, CartaoEnquete, FotosDaBolha, TextoComMencoes } from "./ExtrasDaBolha";
import { legendaDe } from "@/lib/mensagens/extras";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
/** #978 PR 2: quanto tempo segurando a mensagem (celular) abre o menu */
export const SEGURAR_MS = 450;
/** #988: quanto arrastar para a direita responde (px) e o máximo que a bolha anda */
export const ARRASTAR_RESPONDE_PX = 56;
const ARRASTAR_MAX_PX = 76;
/** #988: dois toques dentro deste tempo = toque duplo (❤️) */
export const TOQUE_DUPLO_MS = 300;
/** #988: a vibração curtinha (só Android: o iPhone não deixa sites vibrarem) */
export function vibrar(ms = 12): void {
  try { (navigator as Navigator & { vibrate?: (p: number) => boolean }).vibrate?.(ms); } catch { /* ignore */ }
}

export default function Bolha({ m, minha, primeiraDaSequencia, ultimaDaSequencia = true, mostrarNome, tique, erro, eu = null, menuAberto = false, onAbrirMenu, onSegurar, onReagir, onIrPara, onTentarDeNovo, onDescartar, onResponder, onToqueDuplo, destacada = false, nomesMencao = [], onVotar, onAbrirAnexo }: {
  m: MensagemWire;
  /** #998 PR 2 (itens 9 e 14): abrir o PDF ou a foto por cima da conversa */
  onAbrirAnexo?: (a: AnexoWire) => void;
  /** #991 PR 2 (item 8): os nomes (pessoas e agentes) que ficam em destaque quando vêm depois de um @ */
  nomesMencao?: readonly string[];
  /** #991 PR 2 (item 9): votar na enquete desta mensagem (null tira o voto) */
  onVotar?: (opcao: number | null) => void;
  minha: boolean;
  primeiraDaSequencia: boolean;
  /** #988: a última do bloco (os cantos colados dependem das duas pontas) */
  ultimaDaSequencia?: boolean;
  /** #988: arrastar para a direita (celular) responde */
  onResponder?: () => void;
  /** #988: dois toques rápidos (celular) */
  onToqueDuplo?: () => void;
  /** em grupo, o nome de quem falou em cima da primeira bolha */
  mostrarNome: boolean;
  tique: Tique | null;
  erro?: boolean;
  /** #978 PR 2: quem sou eu (as minhas reações ficam marcadas) */
  eu?: string | null;
  /** #983 PR 2: o menu de ações desta mensagem está aberto (a Conversa desenha ele flutuando) */
  menuAberto?: boolean;
  /** #978 PR 2: sem isto a mensagem não tem ações (enviando, falhou) */
  onAbrirMenu?: () => void;
  /** #986: segurar / botão direito só ABREM o menu (nunca fecham); sem isto, usa o onAbrirMenu */
  onSegurar?: () => void;
  /** #986 (achado W): a mensagem que falhou pode ser mandada de novo ou descartada */
  onTentarDeNovo?: () => void;
  onDescartar?: () => void;
  onReagir?: (emoji: string) => void;
  /** #978 PR 2: tocar no trecho respondido leva até a mensagem original */
  onIrPara?: (id: string) => void;
  destacada?: boolean;
}) {
  const enviando = estaEnviando(m.id);
  const segurando = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soltar = () => { if (segurando.current) { clearTimeout(segurando.current); segurando.current = null; } };
  // #986 (achados Q e R): no Android, segurar dispara o nosso cronômetro E, logo depois, o `contextmenu` do aparelho.
  // Os dois só abrem (abrir de novo não fecha), e a seleção que o aparelho tenha começado é limpa.
  const abrirSegurando = () => { window.getSelection?.()?.removeAllRanges(); (onSegurar ?? onAbrirMenu)?.(); };
  // #988: o toque — onde começou, se virou arrasto para o lado, e o último toque curto (para o toque duplo)
  const toque = useRef<{ x: number; y: number; em: number; lado: boolean | null; abriu: boolean } | null>(null);
  const ultimoToque = useRef(0);
  const [arrasto, setArrasto] = useState(0);
  const podeArrastar = !!onResponder && !m.apagada;
  const acoes = onAbrirMenu ? {
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); abrirSegurando(); },
    onTouchStart: (e: React.TouchEvent) => {
      soltar();
      const t = e.touches?.[0];
      toque.current = { x: t?.clientX ?? 0, y: t?.clientY ?? 0, em: Date.now(), lado: null, abriu: false };
      segurando.current = setTimeout(() => {
        segurando.current = null;
        if (toque.current) toque.current.abriu = true;
        vibrar();
        abrirSegurando();
      }, SEGURAR_MS);
    },
    onTouchMove: (e: React.TouchEvent) => {
      const t = e.touches?.[0], ini = toque.current;
      if (!t || !ini) { soltar(); return; }
      const dx = t.clientX - ini.x, dy = t.clientY - ini.y;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) soltar();
      // decide uma vez: para o lado (responder) ou para cima/baixo (rolar a conversa, que é do navegador)
      if (ini.lado === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) ini.lado = podeArrastar && dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.3;
      if (ini.lado) {
        const novo = Math.max(0, Math.min(dx, ARRASTAR_MAX_PX));
        if (novo >= ARRASTAR_RESPONDE_PX && arrasto < ARRASTAR_RESPONDE_PX) vibrar(8);
        setArrasto(novo);
      }
    },
    onTouchEnd: (e: React.TouchEvent) => {
      soltar();
      const ini = toque.current;
      toque.current = null;
      if (ini?.lado) {
        if (arrasto >= ARRASTAR_RESPONDE_PX) onResponder?.();
        setArrasto(0);
        return;
      }
      // toque curto, sem mexer e sem ter aberto o menu: conta para o toque duplo
      if (!ini || ini.abriu || ini.lado !== null || Date.now() - ini.em > 250 || !onToqueDuplo) return;
      // #1026 (item 5): votar e tirar o voto depressa mandava ❤️ — o toque em botão ou link é dele, não da mensagem
      if ((e.target as Element | null)?.closest?.("button, a")) { ultimoToque.current = 0; return; }
      const agora = Date.now();
      if (agora - ultimoToque.current < TOQUE_DUPLO_MS) { ultimoToque.current = 0; vibrar(8); onToqueDuplo(); }
      else ultimoToque.current = agora;
    },
    onTouchCancel: () => { soltar(); toque.current = null; setArrasto(0); },
  } : {};
  // #983: só figurinha (de uma pessoa, não apagada) → solta, sem balão
  // #991 PR 2: com PDF ou enquete a mensagem nunca é "solta" (o texto é "📎 nome" / "📊 pergunta")
  const comExtra = !m.apagada && (!!m.anexos?.length || !!m.enquete);
  const soltas = !m.apagada && !comExtra && m.autorTipo !== "agente" ? figurinhasSoltas(m.texto) : [];
  // #988: só emoji (de 1 a 3, sem texto) também fica solto e grande
  const emojis = !m.apagada && !comExtra && m.autorTipo !== "agente" && !soltas.length ? emojisSoltos(m.texto) : [];
  // #991 PR 2 (item 13): o texto automático "📎 nome.pdf" não aparece embaixo do cartão; a legenda sim
  const legenda = legendaDe(m);
  const fotos = m.anexos?.filter((a) => a.tipo === "foto") ?? [];
  const solta = soltas.length > 0 || emojis.length > 0;
  const cantos = cantosDaBolha(posicaoNoBloco(primeiraDaSequencia, ultimaDaSequencia), minha);
  // #988 (ideia 8): o primeiro link da mensagem de uma pessoa ganha o cartão da prévia (as respostas dos agentes trazem
  // várias fontes — ali o cartão seria barulho)
  const link = !m.apagada && !comExtra && m.autorTipo !== "agente" && !solta && !enviando ? linkDaMensagem(m.texto) : null;
  // #988 PR 2 (item 10): a escolhida ganha a faixa ciano na linha inteira (como no WhatsApp do Android); nada mais apaga.
  // O -mx-3/px-3 acompanha o espaço da lista (px-3 em Conversa), para a faixa ir de ponta a ponta.
  const faixa = menuAberto ? "-mx-3 px-3 bg-cyan-500/10 shadow-[inset_3px_0_0_0_rgb(34_211_238)] dark:bg-cyan-300/10" : "";
  // no balão ciano (a minha) o trecho respondido é claro; nos outros casos, o do vidro
  const citacaoClara = minha && !solta;
  // #983 PR 2 (achado A): a citação de uma mensagem minha mostra "Você", não o meu nome
  const citado = m.respondeA ? (eu && m.respondeA.autorId === eu ? "Você" : m.respondeA.autorNome) : "";
  // #1026 (item 4): a mensagem apagada não mostra mais a quem respondia
  const citacao = m.respondeA && !m.apagada && (
    <button type="button" data-citacao="" onClick={() => onIrPara?.(m.respondeA!.id)} aria-label={`Ir para a mensagem de ${citado || "alguém"}`}
      className={`mb-1 block w-full min-w-[120px] rounded-lg border-l-[3px] px-2 py-1 text-left text-[12px] leading-snug ${citacaoClara ? "border-white/80 bg-white/15 text-white" : `border-cyan-600 bg-cyan-700/[0.07] dark:border-cyan-300 dark:bg-white/[0.06] ${solta ? `${VIDRO_BOLHA} ${TXT}` : ""}`}`}>
      {citado && <span className={`block font-semibold ${citacaoClara ? "" : "text-cyan-800 dark:text-cyan-200"}`}>{citado}</span>}
      {/* #986 (achado N): citou uma figurinha → a miniatura e "Figurinha" (antes era só o rostinho de 16px) */}
      {!m.respondeA.apagada && figurinhasSoltas(m.respondeA.texto).length ? (
        <span data-citacao-figurinha="" className="flex items-center gap-1.5 opacity-90"><TextoInline texto={m.respondeA.texto} tam={32} /><span>{textoDaPrevia(m.respondeA.texto)}</span></span>
      ) : m.respondeA.foto && !m.respondeA.apagada ? (
        // #1026 (item 3): respondeu a uma foto → a miniatura dela
        <span className="flex items-center gap-2">
          <MiniaturaFoto canalId={m.canalId} id={m.respondeA.foto} />
          <span className="line-clamp-2 min-w-0 opacity-90"><TextoInline texto={m.respondeA.texto} tam={16} /></span>
        </span>
      ) : (
        <span className={`line-clamp-2 ${m.respondeA.apagada ? "italic opacity-80" : "opacity-90"}`}><TextoInline texto={m.respondeA.texto} tam={16} /></span>
      )}
    </button>
  );
  const marcas = (
    <>
      {/* #991 PR 2 (item 7): salva por mim; #998 (item 6): só o contorno, menor e mais apagado que a hora */}
      {m.salva && !m.apagada && <Bookmark data-salva="" role="img" aria-label="salva" className="h-2.5 w-2.5 opacity-70" />}
      {m.editada && !m.apagada && <span data-editada="">editada</span>}
      <span>{hora(m.createdAt)}</span>
      {minha && (erro
        ? <span className={`font-bold ${solta ? "text-rose-600 dark:text-rose-300" : "text-rose-200"}`} aria-label="não enviada">!</span>
        : enviando
          ? <span aria-label="enviando">🕓</span>
          : tique === "lida"
            ? <span className={`font-bold ${solta ? "text-cyan-700 dark:text-cyan-300" : "text-white"}`} aria-label="lida">✓✓</span>
            : tique === "enviada" ? <span aria-label="enviada">✓</span> : null)}
    </>
  );
  return (
    <div data-msg-id={m.id} data-escolhida={menuAberto ? "sim" : undefined}
      className={`relative flex items-end gap-2 transition-colors duration-200 ${minha ? "justify-end" : "justify-start"} ${primeiraDaSequencia ? "mt-3" : "mt-0.5"} ${faixa}`}>
      {/* #988 (ideia 3): arrastando para a direita aparece a setinha de responder */}
      {arrasto > 0 && (
        <span data-arrastando="" aria-hidden className="pointer-events-none absolute left-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-cyan-700/15 text-cyan-700 dark:bg-cyan-300/15 dark:text-cyan-200"
          style={{ opacity: Math.min(1, arrasto / ARRASTAR_RESPONDE_PX), transform: `translateY(-50%) scale(${arrasto >= ARRASTAR_RESPONDE_PX ? 1.1 : 0.85})` }}>
          <Reply className="h-4 w-4" />
        </span>
      )}
      {!minha && (
        <span className="w-8 shrink-0 self-start pt-0.5">
          {primeiraDaSequencia && (m.autorTipo === "agente"
            ? <AgentAvatar src={m.autorAvatar} nome={m.autorNome ?? m.autorId} size={32} agentId={m.autorId} />
            : <AvatarPessoa src={m.autorAvatar} nome={m.autorNome ?? "?"} chave={m.autorId} tam={32} />)}
        </span>
      )}
      {/* #972: até 78% da conversa, mas no máximo 640px — em tela grande a linha passava de 150 letras */}
      <div data-balao="" className={`flex max-w-[min(78%,640px)] flex-col ${minha ? "items-end" : "items-start"} ${arrasto ? "" : "transition-transform duration-200"}`}
        style={arrasto ? { transform: `translateX(${arrasto}px)` } : undefined}>
        <div className={`group/msg flex max-w-full items-center gap-1 ${minha ? "flex-row-reverse" : ""}`}>
          {solta ? (
            <div {...acoes} data-solta="" className={`relative min-w-0 touch-pan-y rounded-2xl transition-shadow ${destacada ? "ring-2 ring-cyan-400 ring-offset-2 ring-offset-transparent" : ""} ${onAbrirMenu ? "[-webkit-touch-callout:none] [@media(hover:none)]:select-none" : ""}`}>
              {mostrarNome && primeiraDaSequencia && !minha && <div className="mb-0.5 text-[12px] font-semibold text-blue-700 dark:text-cyan-300">{m.autorNome}</div>}
              {citacao}
              {soltas.length ? <FigurinhaSolta emojis={soltas} /> : (
                <div data-so-emoji="" role="img" aria-label={m.texto.trim()} className={`select-text px-1 pb-5 pt-1 leading-none ${emojis.length === 1 ? "text-[56px]" : "text-[44px]"}`}>{emojis.join("")}</div>
              )}
              {/* a hora num selinho por cima do canto, legível nos dois temas */}
              <div className="absolute bottom-1 right-1 flex items-center gap-1 rounded-full bg-white/90 px-1.5 py-px text-[11px] text-slate-600 shadow-sm ring-1 ring-slate-900/10 dark:bg-slate-900/80 dark:text-slate-200 dark:ring-white/10">
                {marcas}
              </div>
            </div>
          ) : (
          <div {...acoes} className={`min-w-0 touch-pan-y rounded-2xl px-3.5 py-2 transition-shadow ${minha ? `${BOLHA_EU} ${cantos}` : `${VIDRO_BOLHA} ${cantos} ${TXT}`} ${destacada ? "ring-2 ring-cyan-400 ring-offset-2 ring-offset-transparent" : ""} ${onAbrirMenu ? "select-text [-webkit-touch-callout:none] [@media(hover:none)]:select-none" : ""}`}>
            {mostrarNome && primeiraDaSequencia && !minha && <div className="mb-0.5 text-[12px] font-semibold text-blue-700 dark:text-cyan-300">{m.autorNome}</div>}
            {citacao}
            {m.apagada ? (
              <div data-apagada="" className={`flex items-center gap-1.5 text-[14px] italic ${minha ? "text-cyan-50/90" : TXT_2}`}><Ban className="h-3.5 w-3.5" aria-hidden />{TEXTO_APAGADA}</div>
            ) : m.enquete ? (
              <CartaoEnquete e={m.enquete} eu={eu} minha={minha} onVotar={enviando ? undefined : onVotar} />
            ) : (
              <>
                {fotos.length > 0 && <FotosDaBolha canalId={m.canalId} fotos={fotos} onAbrir={onAbrirAnexo} />}
                {m.anexos?.map((a) => a.tipo !== "foto" && <CartaoAnexo key={a.id} canalId={m.canalId} a={a} minha={minha} onAbrir={onAbrirAnexo} />)}
                {legenda && (
                  <div className="break-words text-[15px] leading-relaxed">
                    {m.autorTipo === "agente" ? <ChatMarkdown text={limparMarkdownDoAgente(legenda)} />
                      : nomesMencao.length ? <TextoComMencoes texto={legenda} nomes={nomesMencao} minha={minha} /> : <TextoComFigurinhas texto={legenda} />}
                  </div>
                )}
              </>
            )}
            {link && <PreviaLink url={link} minha={minha} />}
            <div className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${minha ? "text-cyan-50/80" : TXT_MUDO}`}>
              {marcas}
            </div>
          </div>
          )}
          {onAbrirMenu && (
            <button type="button" data-acoes-mensagem="" onClick={onAbrirMenu} aria-label="Ações da mensagem" title="Responder, reagir…" aria-haspopup="menu" aria-expanded={menuAberto}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full opacity-0 transition-opacity hover:bg-black/5 focus-visible:opacity-100 group-hover/msg:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:sr-only ${menuAberto ? "opacity-100" : ""} ${TXT_2}`}>
              <ChevronDown className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        {/* #986 (achado W): não enviada — dá para mandar de novo ou descartar (antes era só um "!" da cor da hora) */}
        {minha && erro && (onTentarDeNovo || onDescartar) && (
          <div data-nao-enviada="" role="group" aria-label="Mensagem não enviada" className="mt-1 flex items-center gap-1 text-[12px]">
            <span className="font-semibold text-rose-600 dark:text-rose-300">Não enviada</span>
            {onTentarDeNovo && <button type="button" onClick={onTentarDeNovo} className="rounded-full px-2 py-1 font-semibold text-cyan-800 underline-offset-2 hover:underline dark:text-cyan-200">Tentar de novo</button>}
            {onDescartar && <button type="button" onClick={onDescartar} className={`rounded-full px-2 py-1 hover:underline ${TXT_2}`}>Descartar</button>}
          </div>
        )}
        {!!m.reacoes?.length && !m.apagada && (
          <div data-reacoes="" className={`-mt-1 flex flex-wrap gap-1 px-2 ${minha ? "justify-end" : ""}`}>
            {m.reacoes.map((r) => {
              const minhaReacao = !!eu && r.quem.includes(eu);
              return (
                <button key={r.emoji} type="button" onClick={() => onReagir?.(r.emoji)} disabled={!onReagir} aria-pressed={minhaReacao}
                  aria-label={`${nomeDaReacao(r.emoji)} ${r.quem.length}${minhaReacao ? ", você reagiu (tocar tira)" : ""}`}
                  className={`flex h-7 items-center gap-1 rounded-full px-2 text-[14px] shadow-sm ring-1 transition-colors ${minhaReacao ? "bg-cyan-50 ring-cyan-600/50 dark:bg-cyan-400/15 dark:ring-cyan-300/50" : "bg-white ring-slate-900/10 hover:bg-slate-50 dark:bg-[#1a2540] dark:ring-white/10 dark:hover:bg-[#22304f]"}`}>
                  <ReacaoVisual emoji={r.emoji} />
                  {r.quem.length > 1 && <span aria-hidden className={`text-[11px] font-semibold ${TXT_2}`}>{r.quem.length}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
