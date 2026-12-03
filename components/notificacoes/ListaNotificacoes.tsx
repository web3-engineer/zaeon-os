"use client";
/**
 * ListaNotificacoes — a lista das notificações do Perfil (#914), com o mesmo desenho do sino do Escritório
 * (SinoConvites): foto, frase, "há 5 min", Aceitar / Recusar nos pendentes e o status no histórico.
 * Usada na lista pequena do selo (compacta) e no Perfil, embaixo do card Nível.
 */
import AgentAvatar from "@/components/agents/AgentAvatar";
import { tempoRelativo } from "@/lib/canal/sino";
import { ROTULO_ORIGEM, rotuloAceitar, temHistorico, type Notificacao, type Origem } from "@/lib/notificacoes/central";
import { useNotificacoes } from "./NotificacoesProvider";

const TXT = "text-slate-900 dark:text-white";
const TXT_2 = "text-slate-600 dark:text-white/70";
const TXT_MUDO = "text-slate-500 dark:text-white/45";

const COR_ORIGEM: Record<Origem, string> = {
  board: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-200",
  amizade: "bg-violet-500/15 text-violet-700 dark:text-violet-200",
  escritorio: "bg-amber-400/20 text-amber-800 dark:text-amber-200",
  sala: "bg-sky-500/15 text-sky-700 dark:text-sky-200",
};
const COR_STATUS = {
  aceito: "bg-emerald-400/20 text-emerald-800 dark:text-emerald-200",
  recusado: "bg-rose-400/20 text-rose-700 dark:text-rose-200",
} as const;

export default function ListaNotificacoes({ compacta = false, agora, rodape }: {
  compacta?: boolean;
  /** "agora" para o "há 5 min" (os testes fixam) */
  agora?: number;
  /** a lista pequena põe aqui o "Ver todas no Perfil" */
  rodape?: React.ReactNode;
}) {
  const { itens, ocupado, erro, limpando, responder, limpar } = useNotificacoes();
  const ref = agora ?? Date.now();
  const pendentes = itens.filter((n) => n.acao);
  const historico = itens.filter((n) => !n.acao && n.status !== "pendente");

  const linha = (n: Notificacao) => (
    <li key={n.chave} data-notificacao={n.chave} className={`flex ${compacta ? "items-center" : "items-start sm:items-center"} gap-2.5 px-2 py-2 rounded-xl ${n.acao ? "bg-cyan-500/[0.06]" : ""}`}>
      <AgentAvatar src={n.pessoa.avatar} nome={n.pessoa.nome} size={compacta ? 26 : 30} />
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className={`text-[12.5px] leading-snug ${TXT}`}>
          <span className={`mr-1.5 inline-block rounded-full px-1.5 py-px text-[10.5px] font-bold ${COR_ORIGEM[n.origem]}`}>{ROTULO_ORIGEM[n.origem]}</span>
          {n.texto}
        </span>
        {n.em != null && (
          <time dateTime={new Date(n.em).toISOString()} title={new Date(n.em).toLocaleString("pt-BR")} className={`text-[10.5px] ${TXT_MUDO}`}>{tempoRelativo(n.em, ref)}</time>
        )}
      </span>
      {n.acao ? (
        <span className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => void responder(n, true, { abrir: true })} disabled={ocupado === n.chave}
            className="min-h-[32px] px-2.5 rounded-lg text-[11.5px] font-bold bg-blue-600 text-white dark:bg-cyan-400 dark:text-slate-900 disabled:opacity-40">
            {compacta ? "Aceitar" : rotuloAceitar(n)}
          </button>
          <button type="button" onClick={() => void responder(n, false)} disabled={ocupado === n.chave}
            className={`min-h-[32px] px-2.5 rounded-lg text-[11.5px] font-bold border border-slate-300/70 dark:border-white/10 ${TXT_2} hover:bg-slate-500/10 dark:hover:bg-white/10 disabled:opacity-40`}>
            Recusar
          </button>
        </span>
      ) : n.status !== "pendente" && (
        <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${COR_STATUS[n.status]}`}>{n.status}</span>
      )}
    </li>
  );

  return (
    <div className="flex flex-col gap-1" data-testid="lista-notificacoes">
      <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-1">
        <p className={`text-[11px] font-black uppercase tracking-widest ${TXT_MUDO}`}>
          {compacta ? "Notificações" : "Convites e notificações"}
          {pendentes.length > 0 && <span className="ml-2 rounded-full bg-blue-600 px-1.5 py-px text-[10px] font-bold text-white dark:bg-cyan-400 dark:text-slate-900">{pendentes.length}</span>}
        </p>
        {temHistorico(itens) && (
          <button type="button" onClick={() => void limpar()} disabled={limpando} title="Tirar da lista o que já foi respondido (os pendentes ficam)"
            className={`min-h-[28px] px-2 rounded-lg text-[11px] font-bold text-cyan-600 dark:text-cyan-300 hover:bg-slate-500/10 dark:hover:bg-white/10 disabled:opacity-40`}>
            Limpar
          </button>
        )}
      </div>
      {erro && <p role="alert" className="px-2 text-[11.5px] text-rose-600 dark:text-rose-300">{erro}</p>}
      {!itens.length ? (
        <p className={`px-2 pb-2 text-[12.5px] ${TXT_2}`}>Nenhuma notificação nova.</p>
      ) : (
        <ul className={`flex flex-col gap-1 ${compacta ? "max-h-[50vh] overflow-y-auto" : ""}`}>
          {pendentes.map(linha)}
          {historico.length > 0 && pendentes.length > 0 && <li aria-hidden className="mx-2 my-1 h-px bg-slate-300/60 dark:bg-white/10" />}
          {historico.map(linha)}
        </ul>
      )}
      {rodape}
    </div>
  );
}
