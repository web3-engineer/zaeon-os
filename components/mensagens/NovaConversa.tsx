"use client";
/**
 * NovaConversa (#963) — a janela do "+ Nova conversa" das Mensagens. Antes ela reaproveitava a caixa de convite do
 * Escritório (falava em "escritórios de turma e aberto", repetia a explicação duas vezes, não tinha título nem × e só
 * convidava). Agora, como o "Nova conversa" do WhatsApp e o "New message" do Slack:
 *   - título e × (o Esc também fecha); um campo só, já com o cursor: "Buscar pessoa ou digitar e-mail";
 *   - sem nada digitado: os seus contatos e os agentes, com foto — um clique abre a conversa;
 *   - digitando: filtra; sem ninguém na lista, aparece "Convidar …" (pelo e-mail ou pelo nome, a mesma rota de sempre,
 *     POST /api/canal/convites) e a resposta sai ali mesmo, sem fechar a janela.
 * O convite só alcança quem já tem conta na Zaeon (a rota responde "Ninguém com esse e-mail na Zaeon").
 * #963 PR 2:
 *   - "Estudam com você": quem divide um estudo com você (GET /api/mensagens/pessoa) — um clique abre a conversa, sem
 *     convite (POST /api/mensagens/pessoa, a mesma da foto na Sala de Estudo);
 *   - "Criar grupo": nome + quem entra (só os seus contatos) → POST /api/mensagens/grupo, e o grupo abre.
 */
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Search, UserPlus, Users, ChevronLeft, Check, Send } from "lucide-react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import AvatarPessoa, { AvatarGrupo } from "./AvatarPessoa";
import { casaBusca, ESMAECER_BORDAS } from "./ListaConversas";
import { textoDoGrupo, type ItemLista } from "@/lib/mensagens/lista";
import { estaOnline, textoVisto } from "@/lib/mensagens/presenca";
import { TXT, TXT_2, TXT_MUDO, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";

/** quantos de cada grupo aparecem sem busca (a janela não vira uma segunda lista inteira) */
const SUGESTOES = 5;

/** a resposta do convite; `canalId` quando já são contatos (a janela abre essa conversa) */
export type ResultadoConvite = { ok: boolean; msg: string; canalId?: string };

export const pareceEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** quem divide um estudo comigo (GET /api/mensagens/pessoa) */
export type EstudaComigo = { userId: string; nome: string; avatar: string | null; estudoId: string; estudo: string };
const H = { "Content-Type": "application/json" };
const erroDe = async (r: Response, padrao: string) => ((await r.json().catch(() => ({}))) as { error?: string })?.error || padrao;

export default function NovaConversa({ agentes, conversas, onAbrir, onConvidar, onAbrirCanal, onEnviarVarias, onFechar }: {
  agentes: ItemLista[];
  conversas: ItemLista[];
  onAbrir: (item: ItemLista) => void;
  onConvidar: (para: string) => Promise<ResultadoConvite>;
  /** já são contatos: abre a conversa que a rota devolveu (pode não estar na lista) */
  onAbrirCanal?: (canalId: string, titulo: string) => void;
  /** #991 (item 5): escrever uma vez e mandar, separado, para até 5 conversas */
  onEnviarVarias?: () => void;
  onFechar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoConvite | null>(null);
  // #963 PR 2
  const [modo, setModo] = useState<"buscar" | "grupo">("buscar");
  const [estudam, setEstudam] = useState<EstudaComigo[]>([]);
  const [abrindoId, setAbrindoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nomeGrupo, setNomeGrupo] = useState("");
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [criando, setCriando] = useState(false);
  const campoGrupo = useRef<HTMLInputElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const janela = useRef<HTMLDivElement>(null);
  const buscaAtual = useRef("");
  buscaAtual.current = busca.trim();
  const tituloId = useId();

  useEffect(() => { campo.current?.focus(); }, []);
  useEffect(() => {
    let vivo = true;
    fetch("/api/mensagens/pessoa").then((r) => (r.ok ? r.json() : null)).then((j) => { if (vivo && Array.isArray(j?.pessoas)) setEstudam(j.pessoas); }).catch(() => undefined);
    return () => { vivo = false; };
  }, []);
  useEffect(() => { if (modo === "grupo") campoGrupo.current?.focus(); else campo.current?.focus(); }, [modo]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onFechar(); return; }
      // #963: o Tab fica dentro da janela (não escapa para a lista escondida atrás dela)
      if (e.key !== "Tab" || !janela.current) return;
      const foco = [...janela.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, [href], [tabindex]:not([tabindex='-1'])")];
      if (!foco.length) return;
      const [primeiro, ultimo] = [foco[0], foco[foco.length - 1]];
      const dentro = janela.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === primeiro || !dentro)) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && (document.activeElement === ultimo || !dentro)) { e.preventDefault(); primeiro.focus(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFechar]);

  const termo = busca.trim();
  const pessoas = conversas.filter((c) => casaBusca(c.titulo, termo)).slice(0, termo ? undefined : SUGESTOES);
  const soPessoas = pessoas.filter((c) => c.tipo === "pessoa");
  const grupos = pessoas.filter((c) => c.tipo === "grupo");
  const ags = agentes.filter((a) => casaBusca(a.titulo, termo)).slice(0, termo ? undefined : SUGESTOES);
  // quem estuda comigo e ainda não tem conversa comigo (os que têm já aparecem em "Seus contatos")
  const contatos = conversas.filter((c) => c.tipo === "pessoa");
  const jaContato = new Set(contatos.map((c) => c.chave));
  const colegas = estudam.filter((p) => !jaContato.has(p.userId) && casaBusca(p.nome, termo)).slice(0, termo ? undefined : SUGESTOES);
  const ninguem = !!termo && !pessoas.length && !ags.length && !colegas.length;
  const podeConvidar = termo.length >= 3;

  const convidar = async () => {
    if (!podeConvidar || enviando) return;
    setEnviando(true); setResultado(null);
    const pedido = termo;
    try {
      const r = await onConvidar(pedido);
      if (buscaAtual.current !== pedido) return;   // #963: a busca mudou enquanto esperava — a resposta antiga não aparece
      if (r.canalId && onAbrirCanal) { onAbrirCanal(r.canalId, pedido); onFechar(); return; }
      setResultado(r);
    } finally { setEnviando(false); }
  };
  const abrir = (i: ItemLista) => { onAbrir(i); onFechar(); };

  const abrirColega = async (p: EstudaComigo) => {
    if (abrindoId) return;
    setAbrindoId(p.userId); setAviso(null);
    try {
      const r = await fetch("/api/mensagens/pessoa", { method: "POST", headers: H, body: JSON.stringify({ userId: p.userId, estudoId: p.estudoId }) });
      if (!r.ok) { setAviso(await erroDe(r, `Não deu pra abrir a conversa com ${p.nome}.`)); return; }
      const j = await r.json();
      abrir(j.item as ItemLista);
    } catch { setAviso(`Não deu pra abrir a conversa com ${p.nome}.`); }
    finally { setAbrindoId(null); }
  };

  const alternar = (id: string) => setEscolhidos((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
  const podeCriar = !!nomeGrupo.trim() && escolhidos.length > 0 && !criando;
  const criarGrupo = async () => {
    if (!podeCriar) return;
    setCriando(true); setAviso(null);
    try {
      const r = await fetch("/api/mensagens/grupo", { method: "POST", headers: H, body: JSON.stringify({ titulo: nomeGrupo.trim(), membros: escolhidos }) });
      if (!r.ok) { setAviso(await erroDe(r, "Não deu pra criar o grupo.")); return; }
      const j = await r.json();
      abrir(j.item as ItemLista);
    } catch { setAviso("Não deu pra criar o grupo. Confira a internet e tente de novo."); }
    finally { setCriando(false); }
  };

  const titulo3 = (t: string) => <h3 className={`px-2.5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`}>{t}</h3>;
  const avisoErro = aviso && <p role="alert" className="mt-2 rounded-xl bg-rose-500/10 px-3 py-2 text-[13px] text-rose-700 ring-1 ring-inset ring-rose-600/25 dark:text-rose-300">{aviso}</p>;

  // #972: embaixo do nome, o que ajuda a escolher — no lugar de "Contato" e "Grupo", que não diziam nada
  const subtitulo = (i: ItemLista) => i.tipo === "agente" ? i.papel ?? "Agente da Zaeon"
    : i.tipo === "grupo" ? textoDoGrupo(i.membros, i.pessoasNoGrupo, i.agentesNoGrupo)
    : estaOnline(i.vistoEm, Date.now(), i.saiuEm) ? "online" : textoVisto(i.vistoEm) ?? "Conversa privada";
  const linha = (i: ItemLista) => (
    <li key={`${i.tipo}:${i.id ?? i.chave}`}>
      <button type="button" onClick={() => abrir(i)}
        className="group flex w-full min-h-[52px] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left hover:bg-cyan-500/10 focus-visible:bg-cyan-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60">
        {i.tipo === "agente"
          ? <AgentAvatar src={i.avatar} nome={i.titulo} size={38} agentId={i.chave} decorativa />
          : i.tipo === "grupo" ? <AvatarGrupo membros={i.membros} agentes={i.agentesNoGrupo} tam={38} /> : <AvatarPessoa src={i.avatar} nome={i.titulo} chave={i.chave} tam={38} />}
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[14px] font-semibold ${TXT}`}>{i.titulo}</span>
          <span data-subtitulo="" className={`block truncate text-[12px] ${i.tipo === "pessoa" && estaOnline(i.vistoEm, Date.now(), i.saiuEm) ? "text-emerald-700 dark:text-emerald-300" : TXT_MUDO}`}>{subtitulo(i)}</span>
        </span>
        <span className="text-[12px] font-semibold text-cyan-700 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 dark:text-cyan-300">Conversar</span>
      </button>
    </li>
  );

  // #988: o fundo escuro cobre a tela TODA (antes só a área das Mensagens: a barra lateral e o topo ficavam claros)
  return createPortal(
    <div data-nova-conversa-fundo="" className="fixed inset-0 z-[600] flex items-start justify-center bg-slate-900/40 p-4 pt-[8vh] backdrop-blur-[2px] dark:bg-black/60" onClick={onFechar}>
      <div ref={janela} role="dialog" aria-modal="true" aria-labelledby={tituloId} data-nova-conversa-janela=""
        className={`flex max-h-[min(560px,calc(100%-2rem))] w-full max-w-[440px] flex-col rounded-3xl p-4 ${VIDRO_POPOVER_SOLIDO}`}
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            {modo === "grupo" && (
              <button type="button" onClick={() => { setModo("buscar"); setAviso(null); }} aria-label="Voltar"
                className={`-ml-1.5 flex h-9 w-9 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-white/10 ${TXT_2}`}>
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </button>
            )}
            <h2 id={tituloId} className={`text-[17px] font-bold ${TXT}`}>{modo === "grupo" ? "Novo grupo" : "Nova conversa"}</h2>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar"
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 hover:bg-slate-100 dark:border-white/15 dark:hover:bg-white/10 ${TXT_2}`}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {modo === "grupo" ? (
          <>
            <input ref={campoGrupo} id="mensagens-nome-do-grupo" name="nome-do-grupo" value={nomeGrupo} onChange={(e) => setNomeGrupo(e.target.value)} maxLength={80}
              onKeyDown={(e) => { if (e.key === "Enter") void criarGrupo(); }}
              placeholder="Nome do grupo" aria-label="Nome do grupo"
              className={`rounded-2xl border border-cyan-600/50 bg-white px-3.5 py-2.5 text-[14px] outline-none focus:ring-2 focus:ring-cyan-500/40 placeholder:text-slate-500 dark:border-cyan-300/40 dark:bg-white/[0.04] dark:placeholder:text-white/45 ${TXT}`} />
            <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1 pb-1" style={ESMAECER_BORDAS}>
              {titulo3(escolhidos.length ? `Quem entra (${escolhidos.length})` : "Quem entra")}
              {contatos.length ? (
                <ul role="group" aria-label="Quem entra no grupo">
                  {contatos.map((c) => {
                    const sim = escolhidos.includes(c.chave);
                    return (
                      <li key={c.chave}>
                        <button type="button" role="checkbox" aria-checked={sim} onClick={() => alternar(c.chave)}
                          className="flex w-full min-h-[52px] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left hover:bg-cyan-500/10 focus-visible:bg-cyan-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60">
                          <AvatarPessoa src={c.avatar} nome={c.titulo} chave={c.chave} tam={38} />
                          <span className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${TXT}`}>{c.titulo}</span>
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${sim ? "border-cyan-700 bg-cyan-700 text-white dark:border-cyan-300 dark:bg-cyan-300 dark:text-slate-900" : "border-slate-400 dark:border-white/30"}`}>
                            {sim && <Check className="h-3.5 w-3.5" aria-hidden />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className={`px-2.5 pt-2 text-[13px] ${TXT_2}`}>Você ainda não tem contatos. Convide alguém pela busca e, quando aceitar, ela pode entrar num grupo.</p>}
            </div>
            {avisoErro}
            <button type="button" onClick={() => void criarGrupo()} disabled={!podeCriar}
              className="mt-3 min-h-[42px] rounded-full bg-cyan-700 px-4 text-[13.5px] font-bold text-white hover:bg-cyan-800 disabled:opacity-50">
              {criando ? "Criando…" : escolhidos.length ? `Criar grupo com ${escolhidos.length} ${escolhidos.length === 1 ? "pessoa" : "pessoas"}` : "Criar grupo"}
            </button>
            <div className={`mt-2 border-t border-slate-200 pt-3 text-[12px] dark:border-white/10 ${TXT_MUDO}`}>Só os seus contatos podem entrar. Você chama um agente depois, se quiser.</div>
          </>
        ) : (<>
        <label className="flex items-center gap-2.5 rounded-2xl border border-cyan-600/50 bg-white px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-cyan-500/40 dark:border-cyan-300/40 dark:bg-white/[0.04]">
          <Search className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden />
          <input ref={campo} id="mensagens-buscar-pessoa" name="buscar-pessoa" autoComplete="off" value={busca} onChange={(e) => { setBusca(e.target.value); setResultado(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") { if (pessoas.length + ags.length === 1) abrir((pessoas[0] ?? ags[0])!); else if (ninguem) void convidar(); } }}
            placeholder="Buscar pessoa ou digitar e-mail" aria-label="Buscar pessoa ou digitar e-mail"
            className={`min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-slate-500 dark:placeholder:text-white/45 ${TXT}`} />
        </label>

        <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1 pb-1" style={ESMAECER_BORDAS}>
          {!termo && (
            <button type="button" data-criar-grupo="" onClick={() => { setModo("grupo"); setAviso(null); }}
              className="mt-2 flex w-full min-h-[52px] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left hover:bg-cyan-500/10 focus-visible:bg-cyan-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60">
              <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-cyan-700 text-white"><Users className="h-[18px] w-[18px]" aria-hidden /></span>
              <span className={`text-[14px] font-semibold ${TXT}`}>Criar grupo</span>
            </button>
          )}
          {!termo && onEnviarVarias && (
            <button type="button" data-enviar-varias="" onClick={onEnviarVarias}
              className="flex w-full min-h-[52px] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left hover:bg-cyan-500/10 focus-visible:bg-cyan-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60">
              <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-cyan-700 text-white"><Send className="h-[17px] w-[17px]" aria-hidden /></span>
              <span className="min-w-0">
                <span className={`block text-[14px] font-semibold ${TXT}`}>Enviar para várias</span>
                <span className={`block text-[12px] ${TXT_MUDO}`}>A mesma mensagem, separada, para até 5 conversas</span>
              </span>
            </button>
          )}
          {/* #968 PR 2: grupo não é contato — cada um na sua seção */}
          {soPessoas.length > 0 && <>
            {titulo3("Seus contatos")}
            <ul>{soPessoas.map(linha)}</ul>
          </>}
          {grupos.length > 0 && <>
            {titulo3("Grupos")}
            <ul>{grupos.map(linha)}</ul>
          </>}
          {colegas.length > 0 && <>
            {titulo3("Estudam com você")}
            <ul>{colegas.map((p) => (
              <li key={p.userId}>
                <button type="button" onClick={() => void abrirColega(p)} disabled={!!abrindoId}
                  className="group flex w-full min-h-[52px] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left hover:bg-cyan-500/10 focus-visible:bg-cyan-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60 disabled:opacity-60">
                  <AvatarPessoa src={p.avatar} nome={p.nome} chave={p.userId} tam={38} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[14px] font-semibold ${TXT}`}>{p.nome}</span>
                    <span className={`block truncate text-[12px] ${TXT_MUDO}`}>{p.estudo ? `Estuda com você · ${p.estudo}` : "Estuda com você"}</span>
                  </span>
                  <span className="text-[12px] font-semibold text-cyan-700 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 dark:text-cyan-300">{abrindoId === p.userId ? "Abrindo…" : "Conversar"}</span>
                </button>
              </li>
            ))}</ul>
          </>}
          {ags.length > 0 && <>
            <h3 className={`px-2.5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`}>Agentes</h3>
            <ul>{ags.map(linha)}</ul>
          </>}

          {ninguem && (
            <div className="pt-3">
              <h3 className={`px-2.5 pb-1 text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`}>Ninguém na sua lista</h3>
              <div className="flex items-center gap-3 rounded-2xl bg-cyan-500/[0.08] px-2.5 py-2 ring-1 ring-inset ring-cyan-600/25 dark:ring-cyan-300/20">
                <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-cyan-600/15 text-cyan-700 dark:text-cyan-300"><UserPlus className="h-[18px] w-[18px]" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[14px] font-semibold ${TXT}`}>Convidar {termo}</span>
                  <span className={`block text-[12px] ${TXT_MUDO}`}>{pareceEmail(termo) ? "Pelo e-mail da conta dela na Zaeon" : "Pelo nome; se houver dúvida, use o e-mail"}</span>
                </span>
                <button type="button" onClick={() => void convidar()} disabled={!podeConvidar || enviando}
                  className="min-h-[36px] shrink-0 rounded-full bg-cyan-700 px-3.5 text-[12.5px] font-bold text-white hover:bg-cyan-800 disabled:opacity-50">
                  {enviando ? "Convidando…" : "Convidar"}
                </button>
              </div>
              {resultado && (
                <p role={resultado.ok ? "status" : "alert"}
                  className={`mt-2 rounded-xl px-3 py-2 text-[13px] ${resultado.ok ? "bg-emerald-500/10 text-emerald-700 ring-1 ring-inset ring-emerald-600/25 dark:text-emerald-300" : "bg-rose-500/10 text-rose-700 ring-1 ring-inset ring-rose-600/25 dark:text-rose-300"}`}>
                  {resultado.ok ? "✓ " : ""}{resultado.msg}
                </p>
              )}
            </div>
          )}
          {!termo && !pessoas.length && !ags.length && !colegas.length && <p className={`px-2.5 pt-4 text-[13px] ${TXT_2}`}>Digite o e-mail de alguém da Zaeon para convidar.</p>}
          {avisoErro}
        </div>

        <div className={`mt-2 flex items-center justify-between gap-3 border-t border-slate-200 pt-3 text-[12px] dark:border-white/10 ${TXT_MUDO}`}>
          <span>O convite chega no sino da pessoa.</span>
          {/* #968: celular e tablet sem teclado não têm Esc — a dica só aparece com mouse */}
          <span data-dica-esc="" className="hidden md:inline [@media(hover:none)]:hidden"><kbd className="rounded border border-slate-300 px-1 font-sans text-[11px] dark:border-white/20">Esc</kbd> fecha</span>
        </div>
        </>)}
      </div>
    </div>
  , document.body);
}
