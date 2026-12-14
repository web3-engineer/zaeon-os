"use client";
/**
 * Bolha — uma mensagem das Mensagens: a minha à direita (#963: em ciano, a cor de destaque — antes era um vidro quase
 * igual ao dos outros), a dos outros à esquerda no vidro, com o avatar na primeira de uma sequência; agente em markdown;
 * hora sempre; ✓/✓✓ nas minhas (lib/mensagens/leitura `tique`).
 */
import ChatMarkdown from "@/components/study/ChatMarkdown";
import AgentAvatar from "@/components/agents/AgentAvatar";
import type { MensagemWire } from "@/lib/canal/wire";
import type { Tique } from "@/lib/mensagens/leitura";
import { limparMarkdownDoAgente } from "@/lib/canal/textoAgente";
import { estaEnviando } from "@/lib/canal/conexao";
import { BOLHA_EU, TXT, TXT_MUDO, VIDRO_BOLHA } from "@/lib/canal/vidro";
import AvatarPessoa from "./AvatarPessoa";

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
            : <AvatarPessoa src={m.autorAvatar} nome={m.autorNome ?? "?"} chave={m.autorId} tam={32} />)}
        </span>
      )}
      {/* #972: até 78% da conversa, mas no máximo 640px — em tela grande a linha passava de 150 letras */}
      <div data-balao="" className={`max-w-[min(78%,640px)] rounded-2xl px-3.5 py-2 ${minha ? `${BOLHA_EU} rounded-br-md` : `${VIDRO_BOLHA} rounded-bl-md ${TXT}`}`}>
        {mostrarNome && primeiraDaSequencia && !minha && <div className="mb-0.5 text-[12px] font-semibold text-blue-700 dark:text-cyan-300">{m.autorNome}</div>}
        <div className="break-words text-[15px] leading-relaxed">
          {m.autorTipo === "agente" ? <ChatMarkdown text={limparMarkdownDoAgente(m.texto)} /> : <span className="whitespace-pre-wrap">{m.texto}</span>}
        </div>
        <div className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${minha ? "text-cyan-50/80" : TXT_MUDO}`}>
          <span>{hora(m.createdAt)}</span>
          {minha && (erro
            ? <span className="font-bold text-rose-200" aria-label="não enviada">!</span>
            : enviando
              ? <span aria-label="enviando">🕓</span>
              : tique === "lida"
                ? <span className="font-bold text-white" aria-label="lida">✓✓</span>
                : tique === "enviada" ? <span aria-label="enviada">✓</span> : null)}
        </div>
      </div>
    </div>
  );
}
