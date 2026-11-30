"use client";
/**
 * Bolha — uma mensagem das Mensagens: a minha à direita (vidro tingido), a dos outros à esquerda com o avatar na
 * primeira de uma sequência; agente em markdown; hora sempre; ✓/✓✓ nas minhas (lib/mensagens/leitura `tique`).
 */
import ChatMarkdown from "@/components/study/ChatMarkdown";
import AgentAvatar from "@/components/agents/AgentAvatar";
import type { MensagemWire } from "@/lib/canal/wire";
import type { Tique } from "@/lib/mensagens/leitura";
import { limparMarkdownDoAgente } from "@/lib/canal/textoAgente";
import { estaEnviando } from "@/lib/canal/conexao";
import { TXT, TXT_MUDO, VIDRO_BOLHA, VIDRO_BOLHA_MINHA } from "@/lib/canal/vidro";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export default function Bolha({ m, minha, primeiraDaSequencia, mostrarNome, tique, erro }: {
  m: MensagemWire;
  minha: boolean;
  primeiraDaSequencia: boolean;
  /** em grupo, o nome de quem falou em cima da primeira bolha */
  mostrarNome: boolean;
  tique: Tique | null;
  erro?: boolean;
}) {
  const enviando = estaEnviando(m.id);
  return (
    <div className={`flex items-end gap-2 ${minha ? "justify-end" : "justify-start"} ${primeiraDaSequencia ? "mt-3" : "mt-1"}`}>
      {!minha && (
        <span className="w-8 shrink-0">
          {primeiraDaSequencia && (m.autorTipo === "agente"
            ? <AgentAvatar src={m.autorAvatar} nome={m.autorNome ?? m.autorId} size={32} agentId={m.autorId} />
            : m.autorAvatar
              ? <img src={m.autorAvatar} alt="" className="h-8 w-8 rounded-full object-cover" />
              : <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-600 dark:bg-white/10 dark:text-white/70">{m.autorNome?.[0]?.toUpperCase() ?? "?"}</span>)}
        </span>
      )}
      <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 ${minha ? `${VIDRO_BOLHA_MINHA} rounded-br-md` : `${VIDRO_BOLHA} rounded-bl-md`} ${TXT}`}>
        {mostrarNome && primeiraDaSequencia && !minha && <div className="mb-0.5 text-[12px] font-semibold text-blue-700 dark:text-cyan-300">{m.autorNome}</div>}
        <div className="break-words text-[15px] leading-relaxed">
          {m.autorTipo === "agente" ? <ChatMarkdown text={limparMarkdownDoAgente(m.texto)} /> : <span className="whitespace-pre-wrap">{m.texto}</span>}
        </div>
        <div className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${TXT_MUDO}`}>
          <span>{hora(m.createdAt)}</span>
          {minha && (erro
            ? <span className="text-red-500" aria-label="não enviada">!</span>
            : enviando
              ? <span aria-label="enviando">🕓</span>
              : tique === "lida"
                ? <span className="text-cyan-500 dark:text-cyan-300" aria-label="lida">✓✓</span>
                : tique === "enviada" ? <span aria-label="enviada">✓</span> : null)}
        </div>
      </div>
    </div>
  );
}
