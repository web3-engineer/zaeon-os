"use client";
/**
 * InfoGrupo — #998 PR 2 (item 12): tocar no nome do grupo mostra quem está nele. Quem criou pode trocar o nome e
 * adicionar pessoas (os contatos dela); qualquer um pode sair. #1026 PR 2: quem criou também remove, com confirmação.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, LogOut, Pencil, UserMinus, UserPlus, X } from "lucide-react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import AvatarPessoa, { AvatarGrupo } from "./AvatarPessoa";
import { casaBusca } from "./ListaConversas";
import TelaPorCima from "./TelaPorCima";
import type { ItemLista } from "@/lib/mensagens/lista";
import { TXT, TXT_2, TXT_MUDO, VIDRO_INPUT } from "@/lib/canal/vidro";

const H = { "Content-Type": "application/json" };
type Foto = { chave: string; nome: string; avatar: string | null };
export type DadosGrupo = {
  titulo: string; souAdmin: boolean; daTurma: boolean;
  pessoas: { id: string; nome: string; avatar: string | null; admin: boolean }[];
  agentes: Foto[];
};
const LINHA = "flex min-h-[52px] w-full items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left";
const ACAO = `${LINHA} text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60`;
const CHEIO = "flex min-h-[44px] items-center justify-center rounded-full bg-cyan-700 px-5 text-[14px] font-semibold text-white transition-colors hover:bg-cyan-800 disabled:opacity-50 dark:hover:bg-cyan-600";

export default function InfoGrupo({ canalId, eu, onFechar, onMudou, onSaiu }: {
  canalId: string;
  eu: string | null;
  onFechar: () => void;
  /** nome novo ou gente nova: a conversa e a lista acompanham */
  onMudou: (g: DadosGrupo) => void;
  onSaiu: () => void;
}) {
  const [g, setG] = useState<DadosGrupo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nome, setNome] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [contatos, setContatos] = useState<Foto[] | null>(null);
  const [busca, setBusca] = useState("");
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [saindo, setSaindo] = useState(false);
  /** quem estou para remover (a confirmação abre embaixo do nome) */
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const campoNome = useRef<HTMLInputElement>(null);

  const pedir = useCallback(async (caminho: string, metodo: "GET" | "PATCH" | "POST", corpo?: unknown) => {
    setErro(null);
    try {
      const r = await fetch(`/api/mensagens/grupo/${canalId}${caminho}`, metodo === "GET" ? undefined : { method: metodo, headers: H, body: JSON.stringify(corpo ?? {}) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j;
      setErro(j?.error && r.status !== 404 ? j.error : "Não deu para abrir as informações do grupo.");
    } catch { setErro("Sem conexão. Tente de novo."); }
    return null;
  }, [canalId]);
  const carregar = useCallback(async () => { const j = await pedir("", "GET"); if (j) setG(j as DadosGrupo); }, [pedir]);
  useEffect(() => { void carregar(); }, [carregar]);
  const editandoNome = nome !== null;
  useEffect(() => { if (editandoNome) campoNome.current?.select(); }, [editandoNome]);

  const mudar = async (corpo: unknown): Promise<boolean> => {
    if (ocupado) return false;
    setOcupado(true);
    const j = await pedir("", "PATCH", corpo);
    setOcupado(false);
    if (!j) return false;
    setG(j as DadosGrupo); onMudou(j as DadosGrupo);
    return true;
  };
  const salvarNome = async () => {
    const t = nome?.trim();
    if (!t) return;
    if (t === g?.titulo || await mudar({ titulo: t })) setNome(null);
  };
  const abrirAdicionar = async () => {
    setAdicionando(true); setEscolhidos([]); setBusca(""); setContatos(null); setErro(null);
    const j = await fetch("/api/mensagens").then((r) => (r.ok ? r.json() : null)).catch(() => null) as { conversas?: ItemLista[]; arquivadas?: ItemLista[] } | null;
    if (!j) setErro("Não deu para carregar os seus contatos.");
    setContatos([...(j?.conversas ?? []), ...(j?.arquivadas ?? [])].filter((c) => c.tipo === "pessoa").map((c) => ({ chave: c.chave, nome: c.titulo, avatar: c.avatar })));
  };
  const adicionar = async () => { if (escolhidos.length && await mudar({ adicionar: escolhidos })) setAdicionando(false); };
  // o foco volta para a linha certa: ao cancelar, o botão da pessoa; ao remover, o título da lista
  const lista = useRef<HTMLHeadingElement>(null);
  const desistirDeRemover = (id: string) => { setRemovendo(null); requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-remover="${id}"]`)?.focus()); };
  const remover = async (id: string) => { if (await mudar({ remover: id })) { setRemovendo(null); lista.current?.focus(); } };
  const sair = async () => {
    if (ocupado) return;
    setOcupado(true);
    const j = await pedir("/sair", "POST");
    setOcupado(false);
    if (j) onSaiu(); else setSaindo(false);
  };
  const aviso = erro && <p role="alert" className="mx-2.5 my-2 text-[13px] font-semibold text-rose-600 dark:text-rose-300">{erro}</p>;

  if (adicionando && g) {
    const jaEsta = new Set(g.pessoas.map((p) => p.id));
    const livres = (contatos ?? []).filter((c) => !jaEsta.has(c.chave));
    const achados = livres.filter((c) => casaBusca(c.nome, busca));
    return (
      <TelaPorCima key="adicionar" titulo="Adicionar pessoas" onFechar={() => { setAdicionando(false); setErro(null); }}>
        {livres.length > 0 && (
          <div className="shrink-0 px-4 pt-3">
            <input id="grupo-buscar-contato" name="buscar-contato" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nos seus contatos" aria-label="Buscar nos seus contatos"
              className={`h-11 w-full rounded-full px-4 text-[14px] outline-none ${VIDRO_INPUT} ${TXT}`} />
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {contatos === null ? <p role="status" className={`px-3 py-6 text-center text-[13px] ${TXT_MUDO}`}>Carregando os seus contatos…</p>
            : !livres.length ? !erro && <p role="status" className={`px-3 py-8 text-center text-[14px] ${TXT_2}`}>Todos os seus contatos já estão no grupo.</p>
            : !achados.length ? <p role="status" className={`px-3 py-8 text-center text-[14px] ${TXT_2}`}>Nenhum contato com esse nome.</p>
            : <ul aria-label="Seus contatos">{achados.map((c) => {
              const ok = escolhidos.includes(c.chave);
              return (
                <li key={c.chave}>
                  <button type="button" role="checkbox" aria-checked={ok} onClick={() => setEscolhidos((xs) => (ok ? xs.filter((x) => x !== c.chave) : [...xs, c.chave]))} className={`${ACAO} ${ok ? "bg-cyan-500/10" : "hover:bg-cyan-500/10"}`}>
                    <AvatarPessoa src={c.avatar} nome={c.nome} chave={c.chave} tam={38} />
                    <span className={`min-w-0 flex-1 truncate ${TXT}`}>{c.nome}</span>
                    <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${ok ? "border-cyan-500 bg-cyan-500 text-white dark:border-cyan-300 dark:bg-cyan-300 dark:text-slate-900" : "border-slate-300 dark:border-white/30"}`}>{ok && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                  </button>
                </li>
              );
            })}</ul>}
        </div>
        {aviso}
        {livres.length > 0 && <div className="shrink-0 px-4 pt-1" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
          <button type="button" onClick={() => void adicionar()} disabled={!escolhidos.length || ocupado} className={`${CHEIO} w-full`}>{ocupado ? "Adicionando…" : escolhidos.length ? `Adicionar (${escolhidos.length})` : "Adicionar"}</button>
        </div>}
      </TelaPorCima>
    );
  }

  return (
    <TelaPorCima key="info" titulo="Informações do grupo" onFechar={onFechar}>
      <div data-info-grupo="" className="min-h-0 flex-1 overflow-y-auto px-2 pb-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        {!g ? (erro
          ? <div className="py-6 text-center">{aviso}<button type="button" onClick={() => void carregar()} className="min-h-[40px] rounded-full px-4 text-[13px] font-semibold text-cyan-800 hover:bg-cyan-500/10 dark:text-cyan-200">Tentar de novo</button></div>
          : <p role="status" className={`py-6 text-center text-[13px] ${TXT_MUDO}`}>Carregando…</p>) : (<>
          <div className="flex flex-col items-center gap-2 px-2 py-5 text-center">
            <AvatarGrupo membros={g.pessoas.filter((p) => p.id !== eu).map((p) => ({ chave: p.id, nome: p.nome, avatar: p.avatar }))} agentes={g.agentes} tam={76} />
            {editandoNome ? (
              <form className="flex w-full max-w-[360px] items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); void salvarNome(); }}>
                <input ref={campoNome} id="grupo-nome" name="nome-do-grupo" autoComplete="off" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} aria-label="Nome do grupo"
                  className={`h-11 min-w-0 flex-1 rounded-full px-4 text-[15px] outline-none ${VIDRO_INPUT} ${TXT}`} />
                <button type="submit" disabled={!nome.trim() || ocupado} aria-label="Salvar o nome" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-cyan-700 text-white hover:bg-cyan-800 disabled:opacity-50"><Check className="h-5 w-5" aria-hidden /></button>
                <button type="button" onClick={() => setNome(null)} aria-label="Cancelar" className={`grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}><X className="h-5 w-5" aria-hidden /></button>
              </form>
            ) : (
              <div className="flex max-w-full items-center gap-1">
                <h3 className={`min-w-0 break-words text-[19px] font-bold ${TXT}`}>{g.titulo}</h3>
                {g.souAdmin && <button type="button" onClick={() => setNome(g.titulo)} aria-label="Trocar o nome do grupo" title="Trocar o nome" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}><Pencil className="h-4 w-4" aria-hidden /></button>}
              </div>
            )}
          </div>
          <h4 ref={lista} tabIndex={-1} className={`px-2.5 pb-1 text-[12px] font-bold outline-none ${TXT_2}`}>{g.pessoas.length === 1 ? "1 pessoa" : `${g.pessoas.length} pessoas`}</h4>
          <ul aria-label="Pessoas do grupo">{g.pessoas.map((p) => (
            <li key={p.id}><div className={LINHA}>
              <AvatarPessoa src={p.avatar} nome={p.nome} chave={p.id} tam={38} />
              <span className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${TXT}`}>{p.id === eu ? "Você" : p.nome}</span>
              {p.admin && <span className={`shrink-0 text-[12px] ${TXT_2}`}>criou o grupo</span>}
              {g.souAdmin && !g.daTurma && !p.admin && p.id !== eu && removendo !== p.id && (
                <button type="button" data-remover={p.id} onClick={() => { setErro(null); setSaindo(false); setRemovendo(p.id); }} aria-label={`Remover ${p.nome} do grupo`} title="Remover do grupo"
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60 dark:hover:bg-rose-400/10 dark:hover:text-rose-300 ${TXT_2}`}><UserMinus className="h-[18px] w-[18px]" aria-hidden /></button>
              )}
            </div>
            {removendo === p.id && (
              <div role="group" aria-label={`Remover ${p.nome} do grupo?`} className="mb-2 rounded-2xl bg-rose-600/[0.07] px-3.5 py-3 dark:bg-rose-400/10">
                <p className={`text-[14px] font-semibold ${TXT}`}>Remover {p.nome} do grupo?</p>
                <p className={`mt-0.5 text-[13px] ${TXT_2}`}>Essa pessoa recebe um aviso e deixa de ver o grupo. O que ela escreveu continua aqui.</p>
                {aviso}
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => void remover(p.id)} disabled={ocupado} className="min-h-[44px] rounded-full bg-rose-600 px-5 text-[14px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50">{ocupado ? "Removendo…" : "Remover"}</button>
                  <button type="button" autoFocus onClick={() => desistirDeRemover(p.id)} className={`min-h-[44px] rounded-full px-5 text-[14px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}>Cancelar</button>
                </div>
              </div>
            )}</li>
          ))}</ul>
          {g.agentes.length > 0 && <>
            <h4 className={`px-2.5 pb-1 pt-3 text-[12px] font-bold ${TXT_2}`}>{g.agentes.length === 1 ? "1 agente" : `${g.agentes.length} agentes`}</h4>
            <ul aria-label="Agentes do grupo">{g.agentes.map((a) => (
              <li key={a.chave} className={LINHA}><AgentAvatar src={a.avatar} nome={a.nome} size={38} agentId={a.chave} decorativa vivo={false} /><span className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${TXT}`}>{a.nome}</span></li>
            ))}</ul>
          </>}
          <div className="mt-3 border-t border-slate-900/[0.08] pt-2 dark:border-white/10">
            {!removendo && aviso}
            {g.daTurma ? <p className={`px-2.5 py-2 text-[13px] ${TXT_2}`}>Este é o grupo da turma de um estudo: quem entra ou sai do estudo entra ou sai daqui.</p>
              : saindo ? (
                <div role="group" aria-label="Sair do grupo?" className="px-2.5 py-1">
                  <p className={`text-[14px] font-semibold ${TXT}`}>Sair do grupo?</p>
                  <p className={`mt-0.5 text-[13px] ${TXT_2}`}>Você deixa de receber as mensagens. Para voltar, {g.souAdmin ? "alguém" : "quem cuida do grupo"} precisa adicionar você.{g.souAdmin && g.pessoas.length > 1 ? " O grupo passa para quem entrou primeiro." : ""}</p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => void sair()} disabled={ocupado} className="min-h-[44px] rounded-full bg-rose-600 px-5 text-[14px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50">{ocupado ? "Saindo…" : "Sair"}</button>
                    <button type="button" autoFocus onClick={() => setSaindo(false)} className={`min-h-[44px] rounded-full px-5 text-[14px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}>Cancelar</button>
                  </div>
                </div>
              ) : (<>
                {g.souAdmin && <button type="button" onClick={() => void abrirAdicionar()} className={`${ACAO} text-cyan-800 hover:bg-cyan-500/10 dark:text-cyan-200`}><UserPlus className="mx-2.5 h-[18px] w-[18px]" aria-hidden /> Adicionar pessoa</button>}
                <button type="button" onClick={() => { setErro(null); setRemovendo(null); setSaindo(true); }} className={`${ACAO} text-rose-700 hover:bg-rose-600/10 dark:text-rose-300 dark:hover:bg-rose-400/10`}><LogOut className="mx-2.5 h-[18px] w-[18px]" aria-hidden /> Sair do grupo</button>
              </>)}
          </div>
        </>)}
      </div>
    </TelaPorCima>
  );
}
