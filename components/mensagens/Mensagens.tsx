"use client";
/**
 * Mensagens (P1) — as conversas estilo WhatsApp: a lista (agentes + pessoas + grupos) e a conversa aberta, lado a lado
 * no computador; no celular, a lista em tela cheia e, ao tocar, a conversa em tela cheia com voltar (o ◀ do Android
 * também volta: useFecharNoVoltar). Tudo nos canais do Escritório (lib/mensagens/*, /api/mensagens).
 * `inicial` abre direto numa conversa (o P2 usa pra "Pedir um estudo" com a mensagem já escrita).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ListaConversas from "./ListaConversas";
import Conversa from "./Conversa";
import NovaConversa, { type ResultadoConvite } from "./NovaConversa";
import type { ItemLista } from "@/lib/mensagens/lista";
import { useIsMobile } from "@/lib/ui/useIsMobile";
import { useFecharNoVoltar } from "@/lib/ui/useFecharNoVoltar";
import { mensagemDeErro } from "@/lib/canal/conexao";
import { consumirAberturaPendente, type AberturaPendente } from "@/lib/mensagens/abrirConversa";
import { TXT_2, VIDRO_PAINEL } from "@/lib/canal/vidro";

const H = { "Content-Type": "application/json" };
const POLL_LISTA_MS = 20_000;
const ESPERA_RECARREGAR_MS = 1_500;
const PRAZO_CONVITE_MS = 15_000;
type Lista = { agentes: ItemLista[]; conversas: ItemLista[] };

export default function Mensagens({ inicial }: { inicial?: { agentKey?: string; canalId?: string; texto?: string } }) {
  const celular = useIsMobile();
  const [lista, setLista] = useState<Lista>({ agentes: [], conversas: [] });
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<(ItemLista & { id: string }) | null>(null);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  // de onde abrir: a prop OU o pedido de outra tela (P2: "Pedir um estudo" no Marketplace), consumido ao montar
  const [pedido, setPedido] = useState<{ agentKey?: string; canalId?: string; texto?: string } | undefined>(inicial);
  useEffect(() => {
    if (inicial) return;
    const p: AberturaPendente | null = consumirAberturaPendente();
    if (p) setPedido(p);
  }, [inicial]);
  const [textoInicial, setTextoInicial] = useState<string | undefined>(inicial?.texto);
  useEffect(() => { if (pedido?.texto) setTextoInicial(pedido.texto); }, [pedido]);
  const [convidando, setConvidando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // #963 PR 2: o silêncio que a pessoa acabou de mudar vale mais que uma lista que saiu ANTES de o servidor gravar
  // (confirmadoEm null = ainda gravando)
  const silencioLocal = useRef(new Map<string, { v: boolean; confirmadoEm: number | null }>());
  const carregar = useCallback(async () => {
    const saiu = Date.now();
    const r = await fetch("/api/mensagens").catch(() => null);
    if (!r?.ok) return null;
    const j = (await r.json()) as Lista;
    for (const [id, s] of [...silencioLocal.current]) if (s.confirmadoEm !== null && s.confirmadoEm < saiu) silencioLocal.current.delete(id);
    const comLocal = (xs: ItemLista[]) => xs.map((i) => { const s = i.id ? silencioLocal.current.get(i.id) : undefined; return s ? { ...i, silenciada: s.v } : i; });
    const final = silencioLocal.current.size ? { ...j, agentes: comLocal(j.agentes), conversas: comLocal(j.conversas) } : j;
    setLista(final);
    return final;
  }, []);

  useEffect(() => {
    void carregar();
    const t = setInterval(() => { if (document.visibilityState !== "hidden") void carregar(); }, POLL_LISTA_MS);
    return () => clearInterval(t);
  }, [carregar]);

  // a escolha MAIS NOVA vence: uma abertura que ainda espera a rede (a automática, por ex.) não passa por cima
  const escolha = useRef(0);
  const abrir = useCallback(async (item: ItemLista, manterTexto = false) => {
    const minha = ++escolha.current;
    setErro(null);
    if (!manterTexto) setTextoInicial(undefined);   // o texto pré-escrito é só da conversa pedida, não das próximas
    if (item.id) { setAberta({ ...item, id: item.id }); return; }
    setAbrindo(item.chave);
    try {
      const r = await fetch("/api/mensagens/agente", { method: "POST", headers: H, body: JSON.stringify({ agentKey: item.chave }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j?.canalId) throw new Error(j?.error || `status ${r.status}`);
      if (minha !== escolha.current) return;   // a pessoa já escolheu outra conversa
      setAberta({ ...item, id: j.canalId });
      void carregar();
    } catch (e) {
      setErro(mensagemDeErro(e, `não deu pra abrir a conversa com ${item.titulo}`));
    } finally {
      setAbrindo(null);
    }
  }, [carregar]);

  // `inicial`: abre a conversa pedida assim que a lista chegar (uma vez)
  const [inicialFeito, setInicialFeito] = useState(false);
  useEffect(() => {
    if (inicialFeito || !pedido || (!lista.agentes.length && !lista.conversas.length)) return;
    const alvo = pedido.canalId
      ? [...lista.agentes, ...lista.conversas].find((i) => i.id === pedido.canalId)
      : lista.agentes.find((a) => a.chave === pedido.agentKey);
    setInicialFeito(true);
    if (alvo) void abrir(alvo, true);
  }, [pedido, inicialFeito, lista, abrir]);

  const fecharNoCelular = useCallback(() => setAberta(null), []);
  useFecharNoVoltar(celular && !!aberta, fecharNoCelular);

  const aoLer = useCallback((canalId: string) => {
    const zera = (xs: ItemLista[]) => xs.map((i) => (i.id === canalId ? { ...i, naoLidas: 0 } : i));
    setLista((l) => ({ agentes: zera(l.agentes), conversas: zera(l.conversas) }));
  }, []);
  // chegou/saiu mensagem → recarrega a lista, mas UMA vez por rajada (não uma consulta por mensagem)
  const mudouRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aoMudar = useCallback(() => {
    if (mudouRef.current) clearTimeout(mudouRef.current);
    mudouRef.current = setTimeout(() => { mudouRef.current = null; void carregar(); }, ESPERA_RECARREGAR_MS);
  }, [carregar]);
  useEffect(() => () => { if (mudouRef.current) clearTimeout(mudouRef.current); }, []);

  // #963: com prazo (um pedido parado deixava o "Convidando…" para sempre) e, se já são contatos, devolve a conversa
  // para a janela abrir — ela pode estar fora da lista (a lista traz as mais recentes) ou ter sido buscada pelo e-mail
  const enviarConvite = useCallback(async (para: string): Promise<ResultadoConvite> => {
    const ctrl = new AbortController();
    const prazo = setTimeout(() => ctrl.abort(), PRAZO_CONVITE_MS);
    try {
      const r = await fetch("/api/canal/convites", { method: "POST", headers: H, body: JSON.stringify({ para }), signal: ctrl.signal });
      const j = await r.json().catch(() => ({}));
      if (r.status === 201) return { ok: true, msg: `Convite enviado para ${j?.convite?.pessoa?.nome || para}. A conversa aparece aqui quando aceitar.` };
      if (r.ok && j?.jaContatos) return { ok: true, msg: "Vocês já são contatos — abrindo a conversa.", canalId: typeof j.dmCanalId === "string" ? j.dmCanalId : undefined };
      return { ok: false, msg: j?.error || `Não deu pra convidar (${r.status}).` };
    } catch (e) {
      if (ctrl.signal.aborted) return { ok: false, msg: "O convite demorou demais para responder. Tente de novo." };
      return { ok: false, msg: mensagemDeErro(e, "o convite não foi enviado") };
    } finally {
      clearTimeout(prazo);
    }
  }, []);

  // #963: abrir uma conversa pelo id (a do "já são contatos"): a da lista, se estiver nela; senão, recarrega e procura
  const abrirPorId = useCallback(async (canalId: string, titulo: string) => {
    const achar = (l: Lista | null) => l && [...l.agentes, ...l.conversas].find((i) => i.id === canalId);
    const item = achar(lista) ?? achar(await carregar());
    void abrir(item ?? { id: canalId, tipo: "pessoa", chave: canalId, titulo, avatar: null, ultima: null, naoLidas: 0 });
  }, [lista, carregar, abrir]);

  // ao fechar, o foco volta ao botão que abriu a janela
  const fecharNova = useCallback(() => {
    setConvidando(false);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>("[data-nova-conversa]")?.focus());
  }, []);

  // #963: no celular, o ◀ do Android (e o voltar do navegador) fecha a janela antes de sair da tela
  useFecharNoVoltar(celular && convidando, fecharNova);

  // #963 PR 2: a conversa aberta com o que a lista sabe AGORA ("visto por último", silenciada) — a lista se atualiza a
  // cada 20 s; o item guardado ao abrir ficaria parado
  const abertaAtual = useMemo(() => {
    if (!aberta) return null;
    const fresca = [...lista.agentes, ...lista.conversas].find((i) => i.id === aberta.id);
    return fresca ? { ...aberta, vistoEm: fresca.vistoEm, silenciada: fresca.silenciada } : aberta;
  }, [aberta, lista]);

  // #963 PR 2: silenciar/reativar — a lista muda na hora; se o servidor recusar, volta e avisa. Se a REDE cair, não se
  // sabe se gravou: relê a lista e só avisa se não ficou como a pessoa pediu
  const silenciar = useCallback(async (canalId: string, silenciada: boolean): Promise<boolean> => {
    const marcar = (v: boolean) => {
      const m = (xs: ItemLista[]) => xs.map((i) => (i.id === canalId ? { ...i, silenciada: v } : i));
      setLista((l) => ({ agentes: m(l.agentes), conversas: m(l.conversas) }));
    };
    const falhou = (e: unknown) => setErro(mensagemDeErro(e, silenciada ? "não deu pra silenciar a conversa" : "não deu pra reativar as notificações"));
    silencioLocal.current.set(canalId, { v: silenciada, confirmadoEm: null });
    marcar(silenciada);
    let r: Response;
    try {
      r = await fetch("/api/mensagens/silenciar", { method: "POST", headers: H, body: JSON.stringify({ canalId, silenciada }) });
    } catch (e) {
      silencioLocal.current.delete(canalId);
      const l = await carregar();
      const agora = l && [...l.agentes, ...l.conversas].find((i) => i.id === canalId);
      if (agora && !!agora.silenciada === silenciada) return true;
      if (!l) marcar(!silenciada);
      falhou(e);
      return false;
    }
    if (!r.ok) {
      silencioLocal.current.delete(canalId);
      marcar(!silenciada);
      falhou(new Error(`status ${r.status}`));
      return false;
    }
    silencioLocal.current.set(canalId, { v: silenciada, confirmadoEm: Date.now() });
    return true;
  }, [carregar]);

  const mostrarLista = !celular || !aberta;
  const mostrarConversa = !celular || !!aberta;

  return (
    <div className={`relative flex h-full min-h-0 w-full overflow-hidden rounded-3xl ${VIDRO_PAINEL}`}>
      {mostrarLista && (
        <aside className={`${celular ? "w-full" : "w-[320px] shrink-0 border-r border-white/40 dark:border-white/10"} h-full min-h-0`}>
          <ListaConversas
            agentes={lista.agentes}
            conversas={lista.conversas}
            busca={busca}
            onBusca={setBusca}
            ativoId={aberta?.id ?? null}
            ativoChave={abrindo}
            onAbrir={(i) => { void abrir(i); }}
            onNova={() => setConvidando(true)}
          />
        </aside>
      )}
      {mostrarConversa && (
        <main className="h-full min-h-0 min-w-0 flex-1">
          {abertaAtual ? (
            <Conversa
              key={abertaAtual.id}
              item={abertaAtual}
              onSilenciar={(v) => silenciar(abertaAtual.id, v)}
              textoInicial={textoInicial}
              onVoltar={celular ? () => { setAberta(null); setTextoInicial(undefined); } : undefined}
              onLida={aoLer}
              onMudou={aoMudar}
            />
          ) : (
            <div className="flex h-full items-center justify-center p-8 text-center">
              <p className={`text-sm ${TXT_2}`}>{abrindo ? "Abrindo a conversa…" : "Escolha uma conversa — com um agente ou com alguém."}</p>
            </div>
          )}
        </main>
      )}
      {erro && <p role="alert" className="absolute bottom-3 left-3 right-3 text-center text-[13px] text-red-600 dark:text-red-400">{erro}</p>}
      {/* #963: a "Nova conversa" própria das Mensagens (antes: a caixa de convite do Escritório) */}
      {convidando && (
        <NovaConversa agentes={lista.agentes} conversas={lista.conversas} onAbrir={(i) => { void abrir(i); }} onConvidar={enviarConvite} onAbrirCanal={(id, t) => { void abrirPorId(id, t); }} onFechar={fecharNova} />
      )}
    </div>
  );
}
