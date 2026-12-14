"use client";
/**
 * Conversa — a coluna da direita das Mensagens: cabeçalho (avatar, nome, "digitando…"), bolhas com separador de dia,
 * e o campo de mensagem (Enter envia, Shift+Enter quebra a linha, 📎 PDF). Usa as MESMAS rotas do Escritório
 * (/api/canal/[id], /mensagem, /digitando) e o mesmo canal ao vivo (Pusher `private-canal-<id>`); sem Pusher configurado
 * a conversa se atualiza a cada poucos segundos. Ao ler (aberta e no fim), grava o cursor (POST /lida).
 * #968 PR 2: conversa vazia que convida (sugestões do agente, "Dizer oi"), a linha "N mensagens novas" e o fixar no menu.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import PusherClient from "pusher-js";
import { Bell, BellOff, ChevronLeft, MoreVertical, Paperclip, Pin, PinOff, Search, UserRound, X } from "lucide-react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import { TresPontos } from "@/components/office/Presenca";
import Bolha from "./Bolha";
import AvatarPessoa, { AvatarGrupo } from "./AvatarPessoa";
import { BolinhaOnline, casaBusca, ESMAECER_BORDAS } from "./ListaConversas";
import { estaOnline, textoVisto } from "@/lib/mensagens/presenca";
import { abrirPerfil } from "@/lib/perfil/eventos";
import { lembrarConversaAberta } from "@/lib/mensagens/abrirConversa";
import { textoDoGrupo, type ItemLista } from "@/lib/mensagens/lista";
import { primeiraNova, textoNovas, tique } from "@/lib/mensagens/leitura";
import { apresentacaoDoAgente, sugestoesDoAgente, TEXTO_DIZER_OI, textoPessoaSemConversa } from "@/lib/mensagens/conversaVazia";
import { agruparPorDia } from "@/lib/mensagens/agrupar";
import { canalChannel, EV_DIGITANDO, EV_HUMANO_DIGITANDO, EV_LIDA, EV_MENSAGEM, type MensagemWire } from "@/lib/canal/wire";
import type { AvisoMensagem } from "@/lib/canal/aviso";
import { chegouAoVivo, confirmarEnviada, mensagemDeErro, PREFIXO_ENVIANDO } from "@/lib/canal/conexao";
import { deveAvisarDigitando, TTL_DIGITANDO_MS } from "@/lib/canal/presenca";
import { estaAtivo, normalizarEstado } from "@/lib/canal/estadoAgente";
import { mensagemComAnexos, separarArquivos } from "@/lib/canal/anexos";
import { enviarLote, type EstadoEnvio } from "@/lib/chat/enviarBase";
import { TXT, TXT_2, TXT_MUDO, VIDRO_BOLHA, VIDRO_INPUT, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";

const H = { "Content-Type": "application/json" };
const POLL_SEM_PUSHER_MS = 5_000;

/**
 * #963: o que aparece embaixo do nome. Na conversa a dois, "digitando…" (o nome já está logo acima — antes saía
 * "Fulano está digitando…" embaixo de "Fulano"); no grupo, quem está digitando.
 */
export function textoDoStatus(tipo: ItemLista["tipo"], agenteDigitando: boolean, pessoaDigitando: string | null, vistoEm?: string | null, agora: Date = new Date()): string {
  if (agenteDigitando) return "digitando…";
  if (pessoaDigitando) return tipo === "grupo" ? `${pessoaDigitando} está digitando…` : "digitando…";
  // #963 PR 2: a pessoa também tem "online" / "visto por último" (lib/mensagens/presenca)
  if (tipo === "pessoa") return estaOnline(vistoEm, agora.getTime()) ? "online" : textoVisto(vistoEm, agora) ?? "";
  return tipo === "agente" ? "online" : tipo === "grupo" ? "grupo" : "";
}

/** #963 PR 2: a busca dentro da conversa — as mensagens que têm o termo (sem acento, sem maiúscula); sem termo, todas */
export const filtrarMensagens = (msgs: readonly MensagemWire[], termo: string): MensagemWire[] =>
  termo.trim() ? msgs.filter((m) => m.autorTipo !== "sistema" && casaBusca(m.texto, termo)) : [...msgs];

const BOTAO_TOPO = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10";
const ESPERA_LIDA_MS = 1_500;

type Detalhe = { mensagens: MensagemWire[]; eu: { id: string; nome: string; avatar: string | null } };

export default function Conversa({ item, onVoltar, textoInicial, onLida, onMudou, onSilenciar, onFixar, semCabecalho = false }: {
  item: ItemLista & { id: string };
  /** celular: volta pra lista */
  onVoltar?: () => void;
  textoInicial?: string;
  /** li até aqui → a lista zera o selo desta conversa */
  onLida: (canalId: string) => void;
  /** chegou/saiu mensagem → a lista recarrega a prévia */
  onMudou: () => void;
  /** #963 PR 2: o menu do topo silencia/reativa (true = deu certo) */
  onSilenciar?: (silenciada: boolean) => Promise<boolean>;
  /** #968 PR 2: o menu do topo fixa/desafixa no topo da lista (true = deu certo) */
  onFixar?: (fixada: boolean) => Promise<boolean>;
  /** dentro de uma janelinha que já tem a barra com o nome (a Sala de Estudo): sem o cabeçalho, só o "digitando…" */
  semCabecalho?: boolean;
}) {
  // #963 PR 2: buscar na conversa e o menu (silenciar)
  const [buscando, setBuscando] = useState(false);
  const [termo, setTermo] = useState("");
  const [menuAberto, setMenuAberto] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuAberto) return;
    const fora = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuAberto(false); };
    document.addEventListener("mousedown", fora); window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); window.removeEventListener("keydown", esc); };
  }, [menuAberto]);
  const fecharBusca = () => { setBuscando(false); setTermo(""); };
  const id = item.id;
  const [msgs, setMsgs] = useState<MensagemWire[]>([]);
  const [eu, setEu] = useState<Detalhe["eu"] | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [falhou, setFalhou] = useState<Set<string>>(new Set());
  const [texto, setTexto] = useState(textoInicial ?? "");
  // #968 PR 2 (item 11): as não lidas de quando a conversa abriu — a linha "N mensagens novas" fica parada ali (a lista
  // zera o número logo depois de ler); some quando eu respondo
  const [novasAoAbrir, setNovasAoAbrir] = useState(item.naoLidas);
  const [outroLidoAte, setOutroLidoAte] = useState<string | null>(null);
  const [agenteDigitando, setAgenteDigitando] = useState(false);
  const [pessoaDigitando, setPessoaDigitando] = useState<{ nome: string; ate: number } | null>(null);
  const [anexos, setAnexos] = useState<{ chave: string; nome: string; estado: EstadoEnvio }[]>([]);
  const fimRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const ultimoDigitando = useRef<number | null>(null);
  const msgsRef = useRef<MensagemWire[]>([]);
  msgsRef.current = msgs;
  const euId = eu?.id ?? null;
  // o Pusher lê "quem sou eu" por ref: se fosse dependência do efeito, a conexão cairia e voltaria quando o `eu`
  // chega (e o que chegasse nesse vão se perdia)
  const euIdRef = useRef<string | null>(null);
  euIdRef.current = euId;

  // ── carregar (tudo) e atualizar (só o que veio depois da última)
  const atualizarDesde = useCallback(async () => {
    const ult = msgsRef.current.filter((m) => !m.id.startsWith(PREFIXO_ENVIANDO)).at(-1);
    const r = await fetch(`/api/canal/${id}${ult ? `?desde=${encodeURIComponent(ult.createdAt)}` : ""}`).catch(() => null);
    if (!r?.ok) return;
    const j = (await r.json()) as Detalhe;
    setMsgs((atual) => {
      let out = atual;
      for (const m of j.mensagens ?? []) out = chegouAoVivo(out, m, j.eu?.id ?? null);
      return out;
    });
  }, [id]);

  useEffect(() => {
    let vivo = true;
    setCarregando(true); setErro(null); setMsgs([]); setOutroLidoAte(null);
    (async () => {
      try {
        const r = await fetch(`/api/canal/${id}`);
        if (!r.ok) throw new Error(`status ${r.status}`);
        const j = (await r.json()) as Detalhe;
        if (!vivo) return;
        setMsgs(j.mensagens ?? []); setEu(j.eu ?? null);
        if (item.tipo === "pessoa") {
          const l = await fetch(`/api/canal/${id}/lida`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
          if (vivo && l?.leituras?.[0]) setOutroLidoAte(l.leituras[0].lidoAte);
        }
      } catch (e) {
        if (vivo) setErro(mensagemDeErro(e, "não deu pra abrir a conversa"));
      } finally {
        if (vivo) setCarregando(false);
      }
    })();
    return () => { vivo = false; };
  }, [id, item.tipo]);

  // ── ao vivo (Pusher) ou, sem ele, de tempos em tempos
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
    if (!key || !cluster) {
      const t = setInterval(() => { void atualizarDesde(); }, POLL_SEM_PUSHER_MS);
      return () => clearInterval(t);
    }
    const p = new PusherClient(key, { cluster, channelAuthorization: { endpoint: "/api/canal/pusher-auth", transport: "ajax" } });
    const ch = p.subscribe(canalChannel(id));
    ch.bind(EV_MENSAGEM, (m: AvisoMensagem) => {
      if (m.cortada) void atualizarDesde();
      else setMsgs((atual) => chegouAoVivo(atual, m, euIdRef.current));
      if (m.autorTipo === "agente") setAgenteDigitando(false);
      onMudou();
    });
    ch.bind(EV_DIGITANDO, (d: { estado: string }) => setAgenteDigitando(estaAtivo(normalizarEstado(d.estado))));
    ch.bind(EV_HUMANO_DIGITANDO, (d: { userId: string; nome: string }) => {
      if (d?.userId && d.userId !== euIdRef.current) setPessoaDigitando({ nome: d.nome || "Alguém", ate: Date.now() + TTL_DIGITANDO_MS });
    });
    ch.bind(EV_LIDA, (d: { userId: string; lidoAte: string }) => { if (d?.userId && d.userId !== euIdRef.current) setOutroLidoAte(d.lidoAte); });
    return () => { try { p.unsubscribe(canalChannel(id)); p.disconnect(); } catch { /* ignore */ } };
  }, [id, atualizarDesde, onMudou]);

  // "digitando…" de pessoa some sozinho
  useEffect(() => {
    if (!pessoaDigitando) return;
    const t = setTimeout(() => setPessoaDigitando(null), Math.max(0, pessoaDigitando.ate - Date.now()));
    return () => clearTimeout(t);
  }, [pessoaDigitando]);

  // ── rolar pro fim e marcar como lida (aberta, visível e no fim)
  const pessoaEstaDigitando = !!pessoaDigitando;
  useEffect(() => { fimRef.current?.scrollIntoView?.({ block: "end" }); }, [msgs.length, agenteDigitando, pessoaEstaDigitando]);
  useEffect(() => {
    if (carregando || !msgs.length) return;
    const t = setTimeout(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const el = listaRef.current;
      if (el && el.scrollHeight - el.scrollTop - el.clientHeight > 80) return;   // lendo lá em cima
      onLida(id);
      void fetch(`/api/canal/${id}/lida`, { method: "POST" }).catch(() => undefined);
    }, ESPERA_LIDA_MS);
    return () => clearTimeout(t);
  }, [id, msgs.length, carregando, onLida]);

  // ── enviar
  const subindo = anexos.some((a) => a.estado === "na_fila" || a.estado === "enviando");
  // `direto`: o texto de uma sugestão ou do "Dizer oi" (#968) — vai sem mexer no que está escrito no campo
  const enviar = useCallback(async (direto?: string) => {
    const guardados = direto ? [] : anexos.filter((a) => a.estado === "guardado").map((a) => a.nome);
    const t = (direto ?? mensagemComAnexos(texto.trim(), guardados)).trim();
    if (!t || (!direto && subindo) || !euId) return;
    const tempId = `${PREFIXO_ENVIANDO}${Date.now()}`;
    const temp: MensagemWire = { id: tempId, canalId: id, autorTipo: "humano", autorId: euId, texto: t, mencoes: [], createdAt: new Date().toISOString(), autorNome: eu?.nome ?? "Você", autorAvatar: eu?.avatar ?? null };
    setMsgs((m) => [...m, temp]); setErro(null); setNovasAoAbrir(0);
    if (!direto) { setTexto(""); setAnexos([]); }
    if (item.tipo === "agente") setAgenteDigitando(true);
    try {
      const r = await fetch(`/api/canal/${id}/mensagem`, { method: "POST", headers: H, body: JSON.stringify({ texto: t }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.mensagem) throw new Error(j?.error || `status ${r.status}`);
      setMsgs((m) => confirmarEnviada(m, tempId, j.mensagem as MensagemWire));
      onMudou();
    } catch (e) {
      setFalhou((f) => new Set(f).add(tempId));
      setAgenteDigitando(false);
      setErro(mensagemDeErro(e, "a mensagem não foi enviada"));
    }
  }, [anexos, texto, subindo, euId, eu, id, item.tipo, onMudou]);

  const aoDigitar = (v: string) => {
    setTexto(v);
    const agora = Date.now();
    if (item.tipo !== "agente" && deveAvisarDigitando(ultimoDigitando.current, agora, v)) {
      ultimoDigitando.current = agora;
      void fetch(`/api/canal/${id}/digitando`, { method: "POST" }).catch(() => undefined);
    }
  };

  const anexar = async (lista: File[]) => {
    const { pdfs, recusados } = separarArquivos(lista);
    if (recusados.length) setErro(`Por aqui vai PDF: ${recusados.map((f) => f.name).join(", ")} ficou de fora.`);
    if (!pdfs.length) return;
    const base = Date.now();
    const novos = pdfs.map((f, i) => ({ chave: `${base}-${i}`, nome: f.name, estado: "na_fila" as EstadoEnvio }));
    setAnexos((xs) => [...xs, ...novos]);
    const r = await enviarLote(pdfs, { aoMudar: (i, estado) => setAnexos((xs) => xs.map((a) => (a.chave === novos[i].chave ? { ...a, estado } : a))) });
    if (r === "nao_logado") { setAnexos([]); setErro("Entre na sua conta para anexar arquivos."); }
  };

  // ── derivados
  const agenteRespondeuEm = useMemo(() => msgs.filter((m) => m.autorTipo === "agente").at(-1)?.createdAt ?? null, [msgs]);
  // #972: o agente digitando já leu o que eu mandei — ✓✓ desde já (antes o ✓✓ só vinha com a resposta)
  const agenteLeuEm = agenteDigitando ? new Date().toISOString() : agenteRespondeuEm;
  // #972: quem está digitando aparece com a foto ao lado dos três pontinhos, como nas mensagens (antes ficava o vazio)
  const ultimoAgente = useMemo(() => msgs.filter((m) => m.autorTipo === "agente").at(-1) ?? null, [msgs]);
  const visiveis = useMemo(() => filtrarMensagens(msgs, buscando ? termo : ""), [msgs, buscando, termo]);
  const grupos = useMemo(() => agruparPorDia(visiveis, new Date()), [visiveis]);
  const statusBase = textoDoStatus(item.tipo, agenteDigitando, pessoaDigitando?.nome ?? null, item.vistoEm);
  // #968 PR 2: no topo, o agente diz o que faz (no lugar do "online" de sempre) e o grupo diz quem está nele; o
  // "digitando…" continua valendo mais. Na janelinha da Sala de Estudos (semCabecalho) fica como era.
  const status = semCabecalho || agenteDigitando || pessoaDigitando ? statusBase
    : item.tipo === "agente" ? item.papel ?? statusBase
    : item.tipo === "grupo" ? textoDoGrupo(item.membros, item.pessoasNoGrupo, item.agentesNoGrupo)
    : statusBase;
  const online = item.tipo === "pessoa" && estaOnline(item.vistoEm);
  const inicioNovas = useMemo(() => (buscando || !euId ? null : primeiraNova(msgs, euId, novasAoAbrir)), [msgs, euId, novasAoAbrir, buscando]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {semCabecalho ? (status && <div className={`shrink-0 px-3 pt-1.5 text-[12px] ${agenteDigitando || pessoaDigitando ? "text-blue-600 dark:text-cyan-300" : TXT_MUDO}`}>{status}</div>) : (
      <header className="flex min-h-[60px] items-center gap-3 border-b border-white/40 px-3 py-2 dark:border-white/10">
        {onVoltar && (
          <button type="button" onClick={onVoltar} aria-label="Voltar" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10 ${TXT}`}><ChevronLeft className="h-6 w-6" aria-hidden /></button>
        )}
        {item.tipo === "agente"
          ? <AgentAvatar src={item.avatar} nome={item.titulo} size={40} agentId={item.chave} />
          : <span className="relative shrink-0">{item.tipo === "grupo" ? <AvatarGrupo membros={item.membros} agentes={item.agentesNoGrupo} tam={40} /> : <AvatarPessoa src={item.avatar} nome={item.titulo} chave={item.chave} tam={40} />}{online && <BolinhaOnline tam={11} />}</span>}
        <div className="min-w-0 flex-1">
          <div className={`truncate font-semibold ${TXT}`}>{item.titulo}</div>
          {status && <div data-status="" className={`truncate text-[12px] ${agenteDigitando || pessoaDigitando ? "text-blue-600 dark:text-cyan-300" : online ? "text-emerald-700 dark:text-emerald-300" : TXT_MUDO}`}>{status}</div>}
        </div>
        {/* #963 PR 2 (item 11): buscar, ver perfil e o menu */}
        <div className={`flex shrink-0 items-center gap-0.5 ${TXT_2}`}>
          <button type="button" onClick={() => (buscando ? fecharBusca() : setBuscando(true))} aria-label="Buscar na conversa" title="Buscar na conversa" aria-pressed={buscando} className={BOTAO_TOPO}>
            <Search className="h-[18px] w-[18px]" />
          </button>
          {item.tipo === "pessoa" && (
            <button type="button" onClick={() => { lembrarConversaAberta(item.id); abrirPerfil(item.chave); }} aria-label={`Ver o perfil de ${item.titulo}`} title="Ver perfil" className={BOTAO_TOPO}>
              <UserRound className="h-[18px] w-[18px]" />
            </button>
          )}
          {onSilenciar && (
            <div ref={menuRef} className="relative">
              <button type="button" onClick={() => setMenuAberto((v) => !v)} aria-label="Mais opções" title="Mais opções" aria-haspopup="menu" aria-expanded={menuAberto} className={BOTAO_TOPO}>
                <MoreVertical className="h-[18px] w-[18px]" />
              </button>
              {menuAberto && (
                <div role="menu" className={`absolute right-0 top-full z-30 mt-1 w-[220px] rounded-2xl p-1.5 ${VIDRO_POPOVER_SOLIDO}`}>
                  <button type="button" role="menuitem" autoFocus className={`flex min-h-[40px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[13px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 ${TXT}`}
                    onClick={async () => { setMenuAberto(false); await onSilenciar(!item.silenciada); }}>
                    {item.silenciada ? <><Bell className="h-4 w-4" /> Reativar notificações</> : <><BellOff className="h-4 w-4" /> Silenciar conversa</>}
                  </button>
                  {onFixar && (
                    <button type="button" role="menuitem" className={`flex min-h-[40px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-[13px] font-semibold hover:bg-black/5 dark:hover:bg-white/10 ${TXT}`}
                      onClick={async () => { setMenuAberto(false); await onFixar(!item.fixada); }}>
                      {item.fixada ? <><PinOff className="h-4 w-4" /> Desafixar</> : <><Pin className="h-4 w-4" /> Fixar conversa</>}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </header>
      )}

      {buscando && !semCabecalho && (
        <div data-busca-conversa="" className="flex shrink-0 items-center gap-2 border-b border-white/40 px-3 py-2 dark:border-white/10">
          <input autoFocus value={termo} onChange={(e) => setTermo(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") fecharBusca(); }}
            placeholder="Buscar nesta conversa" aria-label="Buscar nesta conversa" className={`h-9 min-w-0 flex-1 rounded-full px-3.5 text-[13px] outline-none ${VIDRO_INPUT}`} />
          {termo.trim() && <span role="status" className={`shrink-0 text-[12px] ${TXT_MUDO}`}>{visiveis.length ? `${visiveis.length} ${visiveis.length === 1 ? "mensagem" : "mensagens"}` : "Nada encontrado"}</span>}
          <button type="button" onClick={fecharBusca} aria-label="Fechar a busca" className={`${BOTAO_TOPO} h-9 w-9 ${TXT_2}`}><X className="h-4 w-4" /></button>
        </div>
      )}

      <div ref={listaRef} data-conversa-rolagem="" className="min-h-0 flex-1 overflow-y-auto px-3 py-2" style={ESMAECER_BORDAS}>
        {carregando && <p className={`py-6 text-center text-sm ${TXT_MUDO}`}>Abrindo a conversa…</p>}
        {!carregando && !msgs.length && !erro && (
          item.tipo === "agente" ? (
            // #968 PR 2 (item 9): o agente se apresenta e sugere por onde começar — tocar numa sugestão envia
            <div data-vazia-agente="" className={`flex flex-col items-center gap-2 text-center ${semCabecalho ? "py-4" : "py-8"}`}>
              <AgentAvatar src={item.avatar} nome={item.titulo} size={semCabecalho ? 56 : 88} agentId={item.chave} />
              <h3 className={`mt-1 ${semCabecalho ? "text-base" : "text-lg"} font-bold ${TXT}`}>{apresentacaoDoAgente(item.titulo)}</h3>
              {item.papel && <p className={`max-w-[360px] text-sm ${TXT_2}`}>{item.papel}. Por onde começamos?</p>}
              <div className="mt-2 flex w-full max-w-[360px] flex-col gap-2">
                {sugestoesDoAgente(item.titulo).map((s) => (
                  <button key={s} type="button" data-sugestao="" disabled={!euId} onClick={() => { void enviar(s); }}
                    className={`min-h-[44px] rounded-2xl border border-cyan-700/30 px-4 py-2 text-left text-sm font-medium transition-colors hover:bg-cyan-700/10 disabled:opacity-50 dark:border-cyan-300/30 dark:hover:bg-cyan-300/10 ${TXT}`}>{s}</button>
                ))}
              </div>
            </div>
          ) : item.tipo === "pessoa" ? (
            // #968 PR 2 (item 10): a pessoa e um botão para quebrar o gelo
            <div data-vazia-pessoa="" className={`flex flex-col items-center gap-2 text-center ${semCabecalho ? "py-4" : "py-8"}`}>
              {/* na janelinha da Sala de Estudos (semCabecalho) tudo menor */}
              <AvatarPessoa src={item.avatar} nome={item.titulo} chave={item.chave} tam={semCabecalho ? 56 : 88} />
              <h3 className={`mt-1 ${semCabecalho ? "text-base" : "text-lg"} font-bold ${TXT}`}>{textoPessoaSemConversa(item.titulo)}</h3>
              <button type="button" disabled={!euId} onClick={() => { void enviar(TEXTO_DIZER_OI); }}
                className="mt-2 flex min-h-[44px] items-center rounded-full bg-cyan-700 px-6 text-sm font-semibold text-white transition-colors hover:bg-cyan-800 disabled:opacity-50 dark:hover:bg-cyan-600">Dizer oi</button>
            </div>
          ) : (
            <p className={`py-6 text-center text-sm ${TXT_2}`}>Nenhuma mensagem ainda.</p>
          )
        )}
        {grupos.map((g) => (
          <section key={g.dia}>
            {/* #963: o dia gruda no topo enquanto a conversa rola (como no WhatsApp), em vez de sair cortado por baixo do cabeçalho */}
            {/* #972: fundo sólido com sombra — parado no alto ao rolar, o vidro deixava a letra da mensagem aparecer por baixo */}
            <div data-dia="" className="pointer-events-none sticky top-2 z-10 my-3 flex justify-center"><span data-selo-dia="" className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-slate-600 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.25)] ring-1 ring-slate-900/[0.06] dark:bg-[#1a2540] dark:text-slate-300 dark:shadow-[0_2px_10px_-2px_rgba(0,0,0,0.7)] dark:ring-white/10">{g.dia}</span></div>
            {g.msgs.map((m, i) => {
              if (m.autorTipo === "sistema") return <p key={m.id} className={`my-2 text-center text-[12px] ${TXT_MUDO}`}>{m.texto}</p>;
              const anterior = g.msgs[i - 1];
              const primeira = !anterior || anterior.autorId !== m.autorId || anterior.autorTipo === "sistema" || m.id === inicioNovas;
              const minha = m.autorId === euId;
              return (
                <Fragment key={m.id}>
                  {m.id === inicioNovas && (
                    // #968 PR 2 (item 11): onde começam as que eu ainda não tinha lido
                    <div data-novas="" role="separator" aria-label={textoNovas(novasAoAbrir)} className="my-3 flex items-center gap-3">
                      <span className="h-px flex-1 bg-cyan-700/30 dark:bg-cyan-300/30" />
                      <span className="rounded-full bg-cyan-700/10 px-3 py-1 text-[11px] font-bold text-cyan-800 dark:bg-cyan-300/10 dark:text-cyan-200">{textoNovas(novasAoAbrir)}</span>
                      <span className="h-px flex-1 bg-cyan-700/30 dark:bg-cyan-300/30" />
                    </div>
                  )}
                  <Bolha m={m} minha={minha} primeiraDaSequencia={primeira} mostrarNome={item.tipo === "grupo"} erro={falhou.has(m.id)}
                    tique={euId ? tique(m, euId, { tipo: item.tipo, lidoAte: outroLidoAte, agenteRespondeuEm: agenteLeuEm }) : null} />
                </Fragment>
              );
            })}
          </section>
        ))}
        {/* #963: os três pontinhos também quando é uma PESSOA digitando — no fim da conversa, onde a gente está olhando */}
        {(agenteDigitando || pessoaDigitando) && (
          <div data-digitando-bolha="" className="mt-3 flex items-end gap-2">
            <span data-foto-digitando="" className="flex w-8 shrink-0">
              {agenteDigitando
                ? item.tipo === "agente"
                  ? <AgentAvatar src={item.avatar} nome={item.titulo} size={32} agentId={item.chave} />
                  : ultimoAgente && <AgentAvatar src={ultimoAgente.autorAvatar} nome={ultimoAgente.autorNome ?? ultimoAgente.autorId} size={32} agentId={ultimoAgente.autorId} />
                : item.tipo === "pessoa"
                  ? <AvatarPessoa src={item.avatar} nome={item.titulo} chave={item.chave} tam={32} />
                  : pessoaDigitando && <AvatarPessoa src={null} nome={pessoaDigitando.nome} chave={pessoaDigitando.nome} tam={32} />}
            </span>
            <span className={`rounded-2xl rounded-bl-md px-3.5 py-2.5 ${VIDRO_BOLHA}`}><TresPontos /></span></div>
        )}
        <div ref={fimRef} />
      </div>

      {erro && <p role="alert" className="px-4 pb-1 text-[13px] text-red-600 dark:text-red-400">{erro}</p>}
      {anexos.length > 0 && (
        <div className={`flex flex-wrap gap-2 px-4 pb-1 text-[12px] ${TXT_2}`}>
          {anexos.map((a) => <span key={a.chave}>📎 {a.nome} · {a.estado === "guardado" ? "pronto" : a.estado === "erro" ? "não subiu" : "subindo…"}</span>)}
        </div>
      )}
      <form
        className="flex items-end gap-2 px-3 pt-2"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        onSubmit={(e) => { e.preventDefault(); void enviar(); }}
      >
        <input ref={arquivoRef} type="file" accept="application/pdf" multiple hidden onChange={(e) => { void anexar([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <button type="button" onClick={() => arquivoRef.current?.click()} aria-label="Anexar PDF" title="Anexar PDF"
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white/70 text-slate-700 hover:bg-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white/85 dark:hover:bg-white/[0.12]`}><Paperclip className="h-[18px] w-[18px]" aria-hidden /></button>
        <textarea
          value={texto}
          onChange={(e) => aoDigitar(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void enviar(); } }}
          rows={1}
          placeholder="Mensagem"
          aria-label="Mensagem"
          className={`max-h-40 min-h-[44px] flex-1 resize-none rounded-3xl px-4 py-2.5 text-[15px] outline-none ${VIDRO_INPUT} ${TXT}`}
        />
        <button type="submit" disabled={(!texto.trim() && !anexos.some((a) => a.estado === "guardado")) || subindo} aria-label="Enviar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white disabled:opacity-40 dark:bg-cyan-400 dark:text-slate-900">➤</button>
      </form>
    </div>
  );
}
