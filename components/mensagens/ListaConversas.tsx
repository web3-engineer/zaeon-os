"use client";
/**
 * ListaConversas — a coluna da esquerda das Mensagens: busca com o lápis de "Nova conversa", "Seus agentes", "Conversas".
 * Cada linha: avatar, nome, prévia da última mensagem, hora e o selo de não lidas (lib/mensagens/lista).
 * #968: os agentes viraram uma fileira de fotos (11 agentes em linhas empurravam as pessoas para fora da tela);
 * a conversa com agente que já tem mensagem aparece embaixo, em "Agentes com conversa". O lápis fica ao lado da busca,
 * fora da rolagem (no fim da lista ele só aparecia rolando).
 * #968 PR 2: conversa com mensagem nova em negrito (nome e prévia) e as fixadas no topo de "Conversas", com o alfinete.
 * #972: esqueleto enquanto a lista carrega (antes dizia "Ninguém ainda"), fileira sem branco embaixo das fotos, agente
 * marcado num lugar só, "ver todos (N)" e alfinete na cor da Zaeon, lápis da altura da busca.
 * #988: busca sem resultado diz o que não achou e tem X para limpar (o Esc também limpa); "ver todos" com 44px de
 * toque; "Agentes com conversa" na ordem da mais recente; a foto ao lado do nome não repete o nome no leitor de tela.
 */
import AgentAvatar from "@/components/agents/AgentAvatar";
import { separarFixadas, type ItemLista } from "@/lib/mensagens/lista";
import { Archive, BellOff, Bookmark, ChevronDown, Pin, SquarePen, X } from "lucide-react";
import Salvas from "./Salvas";
import { useState } from "react";
import AvatarPessoa, { AvatarGrupo } from "./AvatarPessoa";
import { estaOnline } from "@/lib/mensagens/presenca";
import { useRascunhos } from "@/lib/mensagens/rascunho";
import { textoDaPrevia, textoLegivel } from "@/lib/mensagens/emojisAgentes";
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

function Linha({ item, ativo, onAbrir, rascunho }: { item: ItemLista; ativo: boolean; onAbrir: () => void; rascunho?: string }) {
  const nova = item.naoLidas > 0;
  return (
    <button
      type="button"
      data-linha-conversa=""
      onClick={onAbrir}
      aria-current={ativo ? "true" : undefined}
      className={`flex w-full min-h-[64px] items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${ativo ? "bg-blue-500/15 dark:bg-cyan-400/10" : "hover:bg-white/60 dark:hover:bg-white/[0.06]"}`}
    >
      {/* #991 PR 2 (achado 18): a foto fica fora do que o leitor de tela lê — no grupo, o nome do agente da foto vinha
          grudado no nome do grupo ("Aura Meu escritório"); o "online" vai no fim do nome */}
      <span aria-hidden className="relative shrink-0">
        {item.tipo === "agente"
          ? <AgentAvatar src={item.avatar} nome={item.titulo} size={44} agentId={item.chave} decorativa />
          : item.tipo === "grupo"
            ? <AvatarGrupo membros={item.membros} agentes={item.agentesNoGrupo} tam={44} />
            : <AvatarPessoa src={item.avatar} nome={item.titulo} chave={item.chave} tam={44} />}
        {item.tipo === "pessoa" && estaOnline(item.vistoEm) && <BolinhaOnline />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate ${nova ? "font-extrabold" : "font-semibold"} ${TXT}`}>{item.titulo}{item.tipo === "pessoa" && estaOnline(item.vistoEm) && <span className="sr-only">, online</span>}</span>
          {item.ultima && <span className={`shrink-0 text-[11px] ${item.naoLidas ? "text-blue-600 dark:text-cyan-300" : TXT_MUDO}`}>{horaCurta(item.ultima.em)}</span>}
        </span>
        <span className="flex items-center justify-between gap-2">
          <span data-previa="" className={`min-w-0 flex-1 truncate text-[13px] ${nova ? `font-semibold ${TXT}` : TXT_2}`}>
            {/* #978 (item 2): o que ficou meio escrito aparece no lugar da prévia (não na conversa aberta, onde ele está à vista) */}
            {rascunho && !ativo ? <><span data-rascunho="" className="font-semibold text-cyan-700 dark:text-cyan-300">Rascunho: </span>{textoLegivel(rascunho)}</>
              : item.ultima ? `${item.ultima.autorNome && (item.tipo === "grupo" || item.ultima.autorNome === "Você") ? `${item.ultima.autorNome}: ` : ""}${textoDaPrevia(item.ultima.texto)}` : item.tipo === "agente" ? item.papel ?? CONVIDA_AGENTE : ""}
          </span>
          {/* #978 PR 2 (item 11): como no Telegram — com mensagem nova, o número fica no lugar do 📌 (nada anda de lugar) */}
          {item.fixada && !(item.naoLidas > 0) && <Pin data-fixada="" aria-label="fixada" className="h-3.5 w-3.5 shrink-0 rotate-45 fill-current text-cyan-700 dark:text-cyan-300" />}
          {item.silenciada && <BellOff data-silenciada="" aria-label="silenciada" className={`h-3.5 w-3.5 shrink-0 ${TXT_MUDO}`} />}
          {/* #991 PR 2 (item 8): alguém me marcou com @ — o "@" sempre colorido, mesmo silenciada (como no WhatsApp) */}
          {item.mencionado && item.naoLidas > 0 && (
            <span data-mencionado="" aria-label="você foi mencionado" className="grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full bg-blue-600 text-[11px] font-bold leading-none text-white dark:bg-cyan-400 dark:text-slate-900">@</span>
          )}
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
        {/* #972: flex, não block — a foto é inline e o block deixava o espaço da linha do texto embaixo dela (7px de branco) */}
        <span data-moldura-foto="" className="flex rounded-full bg-white dark:bg-[#0b1220]"><AgentAvatar src={item.avatar} nome={item.titulo} size={46} agentId={item.chave} decorativa /></span>
        {item.naoLidas > 0 && (
          <span aria-hidden className={`absolute -right-1 -top-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ring-2 ring-white dark:ring-[#0b1220] ${item.silenciada ? "bg-slate-400 text-white dark:bg-white/30" : "bg-blue-600 text-white dark:bg-cyan-400 dark:text-slate-900"}`}>{textoSelo(item.naoLidas)}</span>
        )}
      </span>
      <span aria-hidden className={`w-full truncate text-center text-[11px] ${ativo ? "font-semibold text-blue-700 dark:text-cyan-200" : TXT_2}`}>{item.titulo}</span>
    </button>
  );
}

/** #972: o desenho da lista enquanto ela carrega — a fileira e 3 linhas, piscando devagar */
function Esqueleto() {
  const bloco = "rounded-full bg-slate-900/[0.07] dark:bg-white/[0.08]";
  return (
    <div data-carregando="" role="status" aria-label="Carregando as conversas" className="animate-pulse motion-reduce:animate-none">
      <div className={`mx-3 mb-3 mt-3 h-2.5 w-24 ${bloco}`} />
      <div className="grid grid-cols-5 gap-1 px-1 pb-1">
        {Array.from({ length: AGENTES_NA_FILEIRA }, (_, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5 py-1.5"><div className={`h-[50px] w-[50px] ${bloco}`} /><div className={`h-2 w-9 ${bloco}`} /></div>
        ))}
      </div>
      <div className={`mx-3 mb-2 mt-5 h-2.5 w-20 ${bloco}`} />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-2.5">
          <div className={`h-11 w-11 shrink-0 ${bloco}`} />
          <div className="flex-1 space-y-2"><div className={`h-3 w-2/5 ${bloco}`} /><div className={`h-2.5 w-4/5 ${bloco}`} /></div>
        </div>
      ))}
    </div>
  );
}

export default function ListaConversas({ agentes, conversas, arquivadas = [], busca, onBusca, ativoId, ativoChave, onAbrir, onNova, carregando = false, onIrParaSalva }: {
  agentes: ItemLista[];
  conversas: ItemLista[];
  /** #978 PR 2 (item 10): as que eu arquivei — embaixo, num grupo que abre e fecha */
  arquivadas?: ItemLista[];
  busca: string;
  onBusca: (v: string) => void;
  ativoId: string | null;
  ativoChave: string | null;
  onAbrir: (item: ItemLista) => void;
  onNova: () => void;
  /** #972: a primeira lista ainda não chegou do servidor */
  carregando?: boolean;
  /** #991 PR 2 (item 7): tocar numa salva — abre a conversa dela, já indo até a mensagem */
  onIrParaSalva?: (canalId: string, mensagemId: string) => void;
}) {
  const [vendoSalvas, setVendoSalvas] = useState(false);
  const [todos, setTodos] = useState(false);
  const [verArquivadas, setVerArquivadas] = useState(false);
  const arqs = arquivadas.filter((c) => casaBusca(c.titulo, busca));
  const rascunhos = useRascunhos();
  const ags = agentes.filter((a) => casaBusca(a.titulo, busca));
  const cvs = conversas.filter((c) => casaBusca(c.titulo, busca));
  // a conversa com agente que já tem mensagem também fica embaixo, com a prévia e a hora
  // #968 PR 2: as fixadas sobem para o topo de "Conversas" (a de agente sai de "Agentes com conversa")
  const { conversas: cvsOrdem, agentes: agsComConversa } = separarFixadas(cvs, ags.filter((a) => a.id && a.ultima && !a.arquivada));
  const ativo = (i: ItemLista) => (i.id ? i.id === ativoId : i.chave === ativoChave);
  // #972: o agente com conversa fica marcado só embaixo (em "Agentes com conversa" ou nas fixadas), não também na fileira
  const ativoNaFileira = (a: ItemLista) => ativo(a) && !(a.id && a.ultima);
  const sobra = !busca && ags.length > AGENTES_NA_FILEIRA;
  // #968 PR 2: a fileira fechada mostra só os 5 primeiros, inteiros (rolando para o lado, a 5ª ou a 6ª foto saía
  // cortada na borda). Os outros ficam no "ver todos", que avisa se algum deles tem mensagem nova.
  const naFileira = sobra && !todos ? ags.slice(0, AGENTES_NA_FILEIRA) : ags;
  const novasEscondidas = sobra && !todos ? ags.slice(AGENTES_NA_FILEIRA).reduce((s, a) => s + (a.silenciada ? 0 : a.naoLidas), 0) : 0;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 p-3">
        <div className="relative min-w-0 flex-1">
          <input
            id="mensagens-buscar-conversa"
            name="buscar-conversa"
            value={busca}
            onChange={(e) => onBusca(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape" && busca) { e.preventDefault(); onBusca(""); } }}
            placeholder="Buscar conversa"
            aria-label="Buscar conversa"
            autoComplete="off"
            className={`h-10 w-full rounded-full pl-4 pr-10 text-sm outline-none ${VIDRO_INPUT} ${TXT}`}
          />
          {/* #988: o X limpa a busca (o Esc também) */}
          {busca && (
            <button type="button" onClick={() => onBusca("")} aria-label="Limpar a busca"
              className={`absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}>
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        {onIrParaSalva && (
          <button type="button" data-ver-salvas="" onClick={() => setVendoSalvas((v) => !v)} aria-label="Mensagens salvas" title="Mensagens salvas" aria-pressed={vendoSalvas}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${vendoSalvas ? "border-cyan-600 bg-cyan-500/15 text-cyan-800 dark:border-cyan-300/60 dark:bg-cyan-300/15 dark:text-cyan-100" : "border-slate-300 bg-white/70 text-slate-700 hover:bg-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white/85 dark:hover:bg-white/[0.12]"}`}>
            <Bookmark className={`h-[17px] w-[17px] ${vendoSalvas ? "fill-current" : ""}`} aria-hidden />
          </button>
        )}
        <button type="button" data-nova-conversa="" onClick={onNova} aria-label="Nova conversa" title="Nova conversa"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-cyan-700 bg-cyan-700 text-white shadow-[0_8px_20px_-10px_rgba(14,116,144,0.7)] transition-colors hover:bg-cyan-800 dark:border-cyan-300/40 dark:bg-cyan-700 dark:hover:bg-cyan-600">
          <SquarePen className="h-[17px] w-[17px]" />
        </button>
      </div>
      {/* #991 PR 2 (item 7): as salvas ocupam o lugar da lista; ◀ volta */}
      {vendoSalvas && onIrParaSalva ? (
        <Salvas onVoltar={() => setVendoSalvas(false)} onIr={onIrParaSalva}
          conversaDe={(cid) => [...conversas, ...agentes, ...arquivadas].find((c) => c.id === cid)} />
      ) : (<>
      <div data-lista-conversas="" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" style={ESMAECER_BORDAS}>
        {carregando ? <Esqueleto /> : <>
        {ags.length > 0 && (
          <section aria-label="Seus agentes">
            <div className="flex items-center justify-between px-3 pb-1 pt-2">
              <h3 className={TITULO_SECAO}>Seus agentes</h3>
              {sobra && (
                <button type="button" onClick={() => setTodos((v) => !v)} aria-expanded={todos}
                  aria-label={todos ? "ver menos" : `ver todos os ${ags.length} agentes${novasEscondidas ? `, ${novasEscondidas} não lidas` : ""}`}
                  className="-my-2 flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-cyan-700 hover:underline dark:text-cyan-300">
                  {todos ? "ver menos" : `ver todos (${ags.length})`}
                  {novasEscondidas > 0 && <span data-novas-escondidas="" aria-hidden className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white dark:bg-cyan-400 dark:text-slate-900">{textoSelo(novasEscondidas)}</span>}
                </button>
              )}
            </div>
            <div data-fileira-agentes="" className="grid grid-cols-5 gap-1 px-1 pb-1">
              {naFileira.map((a) => <AgenteNaFileira key={`a:${a.chave}`} item={a} ativo={ativoNaFileira(a)} onAbrir={() => onAbrir(a)} />)}
            </div>
          </section>
        )}
        {(cvsOrdem.length > 0 || !busca) && <h3 className={`px-3 pb-1 pt-4 ${TITULO_SECAO}`}>Conversas</h3>}
        {cvsOrdem.map((c) => <Linha key={`c:${c.id}`} item={c} ativo={ativo(c)} onAbrir={() => onAbrir(c)} rascunho={c.id ? rascunhos.get(c.id) : undefined} />)}
        {!cvsOrdem.length && !busca && <p className={`px-3 py-2 text-[13px] ${TXT_MUDO}`}>Ninguém ainda. Use o lápis para começar uma conversa.</p>}
        {/* #988: buscou e não achou nada (nem agente, nem conversa, nem arquivada) — diz o quê, com um jeito de limpar */}
        {!!busca.trim() && !ags.length && !cvsOrdem.length && !agsComConversa.length && !arqs.length && (
          <div data-busca-vazia="" role="status" className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <p className={`text-[13px] ${TXT_2}`}>Nenhuma conversa encontrada para “{busca.trim()}”</p>
            <button type="button" onClick={() => onBusca("")} className="min-h-[40px] rounded-full px-4 text-[13px] font-semibold text-cyan-700 hover:bg-cyan-700/10 dark:text-cyan-300 dark:hover:bg-cyan-300/10">Limpar a busca</button>
          </div>
        )}
        {agsComConversa.length > 0 && (
          <>
            <h3 className={`px-3 pb-1 pt-4 ${TITULO_SECAO}`}>Agentes com conversa</h3>
            {agsComConversa.map((a) => <Linha key={`ac:${a.chave}`} item={a} ativo={ativo(a)} onAbrir={() => onAbrir(a)} rascunho={a.id ? rascunhos.get(a.id) : undefined} />)}
          </>
        )}
        {/* #978 PR 2 (item 10): as arquivadas ficam fechadas embaixo; buscando, abrem sozinhas */}
        {arqs.length > 0 && (
          <section aria-label="Arquivadas" data-arquivadas="">
            <button type="button" onClick={() => setVerArquivadas((v) => !v)} aria-expanded={verArquivadas || !!busca}
              className={`mt-3 flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-black/5 dark:hover:bg-white/[0.06] ${TITULO_SECAO}`}>
              <Archive className="h-3.5 w-3.5" aria-hidden />
              <span className="flex-1">Arquivadas ({arqs.length})</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${verArquivadas || busca ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {(verArquivadas || !!busca) && arqs.map((c) => <Linha key={`arq:${c.id}`} item={c} ativo={ativo(c)} onAbrir={() => onAbrir(c)} rascunho={c.id ? rascunhos.get(c.id) : undefined} />)}
          </section>
        )}
        </>}
      </div>
      </>)}
    </div>
  );
}
