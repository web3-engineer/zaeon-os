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
 */
import { useRef } from "react";
import { Ban, ChevronDown } from "lucide-react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import AgentAvatar from "@/components/agents/AgentAvatar";
import type { MensagemWire } from "@/lib/canal/wire";
import type { Tique } from "@/lib/mensagens/leitura";
import { TEXTO_APAGADA } from "@/lib/mensagens/acoes";
import { limparMarkdownDoAgente } from "@/lib/canal/textoAgente";
import { estaEnviando } from "@/lib/canal/conexao";
import { BOLHA_EU, TXT, TXT_2, TXT_MUDO, VIDRO_BOLHA } from "@/lib/canal/vidro";
import AvatarPessoa from "./AvatarPessoa";
import { FigurinhaSolta, ReacaoVisual, TextoComFigurinhas, TextoInline, nomeDaReacao } from "./Figurinha";
import { figurinhasSoltas } from "@/lib/mensagens/emojisAgentes";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
/** #978 PR 2: quanto tempo segurando a mensagem (celular) abre o menu */
export const SEGURAR_MS = 450;

export default function Bolha({ m, minha, primeiraDaSequencia, mostrarNome, tique, erro, eu = null, menuAberto = false, onAbrirMenu, onReagir, onIrPara, destacada = false }: {
  m: MensagemWire;
  minha: boolean;
  primeiraDaSequencia: boolean;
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
  onReagir?: (emoji: string) => void;
  /** #978 PR 2: tocar no trecho respondido leva até a mensagem original */
  onIrPara?: (id: string) => void;
  destacada?: boolean;
}) {
  const enviando = estaEnviando(m.id);
  const segurando = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soltar = () => { if (segurando.current) { clearTimeout(segurando.current); segurando.current = null; } };
  const acoes = onAbrirMenu ? {
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); onAbrirMenu(); },
    onTouchStart: () => { soltar(); segurando.current = setTimeout(() => { segurando.current = null; onAbrirMenu(); }, SEGURAR_MS); },
    onTouchEnd: soltar, onTouchMove: soltar, onTouchCancel: soltar,
  } : {};
  // #983: só figurinha (de uma pessoa, não apagada) → solta, sem balão
  const soltas = !m.apagada && m.autorTipo !== "agente" ? figurinhasSoltas(m.texto) : [];
  const solta = soltas.length > 0;
  // no balão ciano (a minha) o trecho respondido é claro; nos outros casos, o do vidro
  const citacaoClara = minha && !solta;
  // #983 PR 2 (achado A): a citação de uma mensagem minha mostra "Você", não o meu nome
  const citado = m.respondeA ? (eu && m.respondeA.autorId === eu ? "Você" : m.respondeA.autorNome) : "";
  const citacao = m.respondeA && (
    <button type="button" data-citacao="" onClick={() => onIrPara?.(m.respondeA!.id)} aria-label={`Ir para a mensagem de ${citado || "alguém"}`}
      className={`mb-1 block w-full min-w-[120px] rounded-lg border-l-[3px] px-2 py-1 text-left text-[12px] leading-snug ${citacaoClara ? "border-white/80 bg-white/15 text-white" : `border-cyan-600 bg-cyan-700/[0.07] dark:border-cyan-300 dark:bg-white/[0.06] ${solta ? `${VIDRO_BOLHA} ${TXT}` : ""}`}`}>
      {citado && <span className={`block font-semibold ${citacaoClara ? "" : "text-cyan-800 dark:text-cyan-200"}`}>{citado}</span>}
      <span className={`line-clamp-2 ${m.respondeA.apagada ? "italic opacity-80" : "opacity-90"}`}><TextoInline texto={m.respondeA.texto} tam={16} /></span>
    </button>
  );
  const marcas = (
    <>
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
    <div data-msg-id={m.id} className={`flex items-end gap-2 ${minha ? "justify-end" : "justify-start"} ${primeiraDaSequencia ? "mt-3" : "mt-1"}`}>
      {!minha && (
        <span className="w-8 shrink-0 self-start pt-0.5">
          {primeiraDaSequencia && (m.autorTipo === "agente"
            ? <AgentAvatar src={m.autorAvatar} nome={m.autorNome ?? m.autorId} size={32} agentId={m.autorId} />
            : <AvatarPessoa src={m.autorAvatar} nome={m.autorNome ?? "?"} chave={m.autorId} tam={32} />)}
        </span>
      )}
      {/* #972: até 78% da conversa, mas no máximo 640px — em tela grande a linha passava de 150 letras */}
      <div data-balao="" className={`flex max-w-[min(78%,640px)] flex-col ${minha ? "items-end" : "items-start"}`}>
        <div className={`group/msg flex max-w-full items-center gap-1 ${minha ? "flex-row-reverse" : ""}`}>
          {solta ? (
            <div {...acoes} data-solta="" className={`relative min-w-0 rounded-2xl transition-shadow ${destacada ? "ring-2 ring-cyan-400 ring-offset-2 ring-offset-transparent" : ""} ${onAbrirMenu ? "[-webkit-touch-callout:none]" : ""}`}>
              {mostrarNome && primeiraDaSequencia && !minha && <div className="mb-0.5 text-[12px] font-semibold text-blue-700 dark:text-cyan-300">{m.autorNome}</div>}
              {citacao}
              <FigurinhaSolta emojis={soltas} />
              {/* a hora num selinho por cima do canto, legível nos dois temas */}
              <div className="absolute bottom-1 right-1 flex items-center gap-1 rounded-full bg-white/90 px-1.5 py-px text-[11px] text-slate-600 shadow-sm ring-1 ring-slate-900/10 dark:bg-slate-900/80 dark:text-slate-200 dark:ring-white/10">
                {marcas}
              </div>
            </div>
          ) : (
          <div {...acoes} className={`min-w-0 rounded-2xl px-3.5 py-2 transition-shadow ${minha ? `${BOLHA_EU} rounded-br-md` : `${VIDRO_BOLHA} rounded-bl-md ${TXT}`} ${destacada ? "ring-2 ring-cyan-400 ring-offset-2 ring-offset-transparent" : ""} ${onAbrirMenu ? "select-text [-webkit-touch-callout:none]" : ""}`}>
            {mostrarNome && primeiraDaSequencia && !minha && <div className="mb-0.5 text-[12px] font-semibold text-blue-700 dark:text-cyan-300">{m.autorNome}</div>}
            {citacao}
            {m.apagada ? (
              <div data-apagada="" className={`flex items-center gap-1.5 text-[14px] italic ${minha ? "text-cyan-50/90" : TXT_2}`}><Ban className="h-3.5 w-3.5" aria-hidden />{TEXTO_APAGADA}</div>
            ) : (
              <div className="break-words text-[15px] leading-relaxed">
                {m.autorTipo === "agente" ? <ChatMarkdown text={limparMarkdownDoAgente(m.texto)} /> : <TextoComFigurinhas texto={m.texto} />}
              </div>
            )}
            <div className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${minha ? "text-cyan-50/80" : TXT_MUDO}`}>
              {marcas}
            </div>
          </div>
          )}
          {onAbrirMenu && (
            <button type="button" data-acoes-mensagem="" onClick={onAbrirMenu} aria-label="Ações da mensagem" title="Responder, reagir…" aria-haspopup="menu" aria-expanded={menuAberto}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full opacity-0 transition-opacity hover:bg-black/5 focus-visible:opacity-100 group-hover/msg:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:hidden ${menuAberto ? "opacity-100" : ""} ${TXT_2}`}>
              <ChevronDown className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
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
