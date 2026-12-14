"use client";
/**
 * ListaConversas — a coluna da esquerda das Mensagens: busca com o lápis de "Nova conversa", "Seus agentes", "Conversas".
 * Cada linha: avatar, nome, prévia da última mensagem, hora e o selo de não lidas (lib/mensagens/lista).
 * #968: os agentes viraram uma fileira de fotos (11 agentes em linhas empurravam as pessoas para fora da tela);
 * a conversa com agente que já tem mensagem aparece embaixo, em "Agentes com conversa". O lápis fica ao lado da busca,
 * fora da rolagem (no fim da lista ele só aparecia rolando).
 * #968 PR 2: conversa com mensagem nova em negrito (nome e prévia) e as fixadas no topo de "Conversas", com o alfinete.
 */
import AgentAvatar from "@/components/agents/AgentAvatar";
import { separarFixadas, type ItemLista } from "@/lib/mensagens/lista";
import { BellOff, Pin, SquarePen } from "lucide-react";
import { useState } from "react";
import AvatarPessoa, { AvatarGrupo } from "./AvatarPessoa";
import { estaOnline } from "@/lib/mensagens/presenca";
import { TXT, TXT_2, TXT_MUDO, VIDRO_INPUT } from "@/lib/canal/vidro";

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const casaBusca = (titulo: string, busca: string) => !busca.trim() || semAcento(titulo).includes(semAcento(busca.trim()));

export function horaCurta(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const mesmoDia = d.toDateString() === agora.toDateString();
  if (mesmoDia) return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  if (d.toDateString() === ontem.toDateString()) return "ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export const textoSelo = (n: number) => (n > 99 ? "99+" : String(n));

/** #963 PR 2: a bolinha verde de "online" no canto da foto (só conversa com pessoa) */
export function BolinhaOnline({ tam = 12 }: { tam?: number }) {
  return <span data-online="" role="img" aria-label="online" className="absolute bottom-0 right-0 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0b1220]" style={{ width: tam, height: tam }} />;
}

/** #963: "Toque para conversar" era palavra de celular. #968: no lugar do "Conversar", o papel do agente */
export const CONVIDA_AGENTE = "Conversar";

/** #968: a fileira mostra estes agentes, inteiros; o resto aparece no "ver todos" */
export const AGENTES_NA_FILEIRA = 5;

const TITULO_SECAO = `text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`;

/**
 * #963: a lista esmaece no topo e no pé em vez de cortar seco embaixo da busca (o item pela metade parecia defeito).
 * Também usada na conversa aberta.
 */
export const ESMAECER_BORDAS = {
  WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 14px, #000 calc(100% - 18px), transparent 100%)",
  maskImage: "linear-gradient(to bottom, transparent 0, #000 14px, #000 calc(100% - 18px), transparent 100%)",
} as const;

function Linha({ item, ativo, onAbrir }: { item: ItemLista; ativo: boolean; onAbrir: () => void }) {
  const nova = item.naoLidas > 0;
  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-current={ativo ? "true" : undefined}
      className={`flex w-full min-h-[64px] items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${ativo ? "bg-blue-500/15 dark:bg-cyan-400/10" : "hover:bg-white/60 dark:hover:bg-white/[0.06]"}`}
    >
      <span className="relative shrink-0">
        {item.tipo === "agente"
          ? <AgentAvatar src={item.avatar} nome={item.titulo} size={44} agentId={item.chave} />
          : item.tipo === "grupo"
            ? <AvatarGrupo membros={item.membros} nome={item.titulo} chave={item.chave} tam={44} />
            : <AvatarPessoa src={item.avatar} nome={item.titulo} chave={item.chave} tam={44} />}
        {item.tipo === "pessoa" && estaOnline(item.vistoEm) && <BolinhaOnline />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate ${nova ? "font-extrabold" : "font-semibold"} ${TXT}`}>{item.titulo}</span>
          {item.ultima && <span className={`shrink-0 text-[11px] ${item.naoLidas ? "text-blue-600 dark:text-cyan-300" : TXT_MUDO}`}>{horaCurta(item.ultima.em)}</span>}
        </span>
        <span className="flex items-center justify-between gap-2">
          <span data-previa="" className={`truncate text-[13px] ${nova ? `font-semibold ${TXT}` : TXT_2}`}>
            {item.ultima ? `${item.ultima.autorNome && (item.tipo === "grupo" || item.ultima.autorNome === "Você") ? `${item.ultima.autorNome}: ` : ""}${item.ultima.texto}` : item.tipo === "agente" ? item.papel ?? CONVIDA_AGENTE : ""}
          </span>
          {item.fixada && <Pin data-fixada="" aria-label="fixada" className={`h-3.5 w-3.5 shrink-0 rotate-45 ${TXT_MUDO}`} />}
          {item.silenciada && <BellOff data-silenciada="" aria-label="silenciada" className={`h-3.5 w-3.5 shrink-0 ${TXT_MUDO}`} />}
          {item.naoLidas > 0 && (
            <span aria-label={`${item.naoLidas} não lidas`} className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${item.silenciada ? "bg-slate-400/70 text-white dark:bg-white/25 dark:text-white" : "bg-blue-600 text-white dark:bg-cyan-400 dark:text-slate-900"}`}>
              {textoSelo(item.naoLidas)}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

/** #968: um agente na fileira — a foto, o nome embaixo e o número de não lidas no canto */
function AgenteNaFileira({ item, ativo, onAbrir }: { item: ItemLista; ativo: boolean; onAbrir: () => void }) {
  const rotulo = `${item.titulo}${item.papel ? ` — ${item.papel}` : ""}${item.naoLidas ? `, ${item.naoLidas} não lidas` : ""}`;
  return (
    <button type="button" onClick={onAbrir} aria-label={rotulo} title={item.papel ?? item.titulo} aria-current={ativo ? "true" : undefined}
      className="group flex w-full min-w-0 flex-col items-center gap-1 rounded-2xl py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
      <span className={`relative rounded-full p-[2px] transition-colors ${ativo ? "bg-blue-500 dark:bg-cyan-300" : "bg-blue-300/50 group-hover:bg-blue-400/70 dark:bg-cyan-300/30 dark:group-hover:bg-cyan-300/60"}`}>
        <span className="block rounded-full bg-white dark:bg-[#0b1220]"><AgentAvatar src={item.avatar} nome={item.titulo} size={46} agentId={item.chave} /></span>
        {item.naoLidas > 0 && (
          <span aria-hidden className={`absolute -right-1 -top-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ring-2 ring-white dark:ring-[#0b1220] ${item.silenciada ? "bg-slate-400 text-white dark:bg-white/30" : "bg-blue-600 text-white dark:bg-cyan-400 dark:text-slate-900"}`}>{textoSelo(item.naoLidas)}</span>
        )}
      </span>
      <span aria-hidden className={`w-full truncate text-center text-[11px] ${ativo ? "font-semibold text-blue-700 dark:text-cyan-200" : TXT_2}`}>{item.titulo}</span>
    </button>
  );
}

export default function ListaConversas({ agentes, conversas, busca, onBusca, ativoId, ativoChave, onAbrir, onNova }: {
  agentes: ItemLista[];
  conversas: ItemLista[];
  busca: string;
  onBusca: (v: string) => void;
  ativoId: string | null;
  ativoChave: string | null;
  onAbrir: (item: ItemLista) => void;
  onNova: () => void;
}) {
  const [todos, setTodos] = useState(false);
  const ags = agentes.filter((a) => casaBusca(a.titulo, busca));
  const cvs = conversas.filter((c) => casaBusca(c.titulo, busca));
  // a conversa com agente que já tem mensagem também fica embaixo, com a prévia e a hora
  // #968 PR 2: as fixadas sobem para o topo de "Conversas" (a de agente sai de "Agentes com conversa")
  const { conversas: cvsOrdem, agentes: agsComConversa } = separarFixadas(cvs, ags.filter((a) => a.id && a.ultima));
  const ativo = (i: ItemLista) => (i.id ? i.id === ativoId : i.chave === ativoChave);
  const sobra = !busca && ags.length > AGENTES_NA_FILEIRA;
  // #968 PR 2: a fileira fechada mostra só os 5 primeiros, inteiros (rolando para o lado, a 5ª ou a 6ª foto saía
  // cortada na borda). Os outros ficam no "ver todos", que avisa se algum deles tem mensagem nova.
  const naFileira = sobra && !todos ? ags.slice(0, AGENTES_NA_FILEIRA) : ags;
  const novasEscondidas = sobra && !todos ? ags.slice(AGENTES_NA_FILEIRA).reduce((s, a) => s + (a.silenciada ? 0 : a.naoLidas), 0) : 0;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 p-3">
        <input
          value={busca}
          onChange={(e) => onBusca(e.target.value)}
          placeholder="Buscar conversa"
          aria-label="Buscar conversa"
          className={`min-w-0 flex-1 rounded-full px-4 py-2.5 text-sm outline-none ${VIDRO_INPUT} ${TXT}`}
        />
        <button type="button" data-nova-conversa="" onClick={onNova} aria-label="Nova conversa" title="Nova conversa"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-cyan-700 bg-cyan-700 text-white shadow-[0_8px_20px_-10px_rgba(14,116,144,0.7)] transition-colors hover:bg-cyan-800 dark:border-cyan-300/40 dark:bg-cyan-700 dark:hover:bg-cyan-600">
          <SquarePen className="h-[18px] w-[18px]" />
        </button>
      </div>
      <div data-lista-conversas="" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" style={ESMAECER_BORDAS}>
        {ags.length > 0 && (
          <section aria-label="Seus agentes">
            <div className="flex items-center justify-between px-3 pb-1 pt-2">
              <h3 className={TITULO_SECAO}>Seus agentes</h3>
              {sobra && (
                <button type="button" onClick={() => setTodos((v) => !v)} aria-expanded={todos}
                  aria-label={todos ? "ver menos" : `ver todos os ${ags.length} agentes${novasEscondidas ? `, ${novasEscondidas} não lidas` : ""}`}
                  className="flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold text-blue-700 hover:underline dark:text-cyan-300">
                  {todos ? "ver menos" : "ver todos"}
                  {novasEscondidas > 0 && <span data-novas-escondidas="" aria-hidden className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white dark:bg-cyan-400 dark:text-slate-900">{textoSelo(novasEscondidas)}</span>}
                </button>
              )}
            </div>
            <div data-fileira-agentes="" className="grid grid-cols-5 gap-1 px-1 pb-1">
              {naFileira.map((a) => <AgenteNaFileira key={`a:${a.chave}`} item={a} ativo={ativo(a)} onAbrir={() => onAbrir(a)} />)}
            </div>
          </section>
        )}
        <h3 className={`px-3 pb-1 pt-4 ${TITULO_SECAO}`}>Conversas</h3>
        {cvsOrdem.map((c) => <Linha key={`c:${c.id}`} item={c} ativo={ativo(c)} onAbrir={() => onAbrir(c)} />)}
        {!cvsOrdem.length && !busca && <p className={`px-3 py-2 text-[13px] ${TXT_MUDO}`}>Ninguém ainda. Use o lápis para começar uma conversa.</p>}
        {agsComConversa.length > 0 && (
          <>
            <h3 className={`px-3 pb-1 pt-4 ${TITULO_SECAO}`}>Agentes com conversa</h3>
            {agsComConversa.map((a) => <Linha key={`ac:${a.chave}`} item={a} ativo={ativo(a)} onAbrir={() => onAbrir(a)} />)}
          </>
        )}
      </div>
    </div>
  );
}
