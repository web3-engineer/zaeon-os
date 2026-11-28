"use client";
/**
 * Mensagens (P1) — as conversas estilo WhatsApp: a lista (agentes + pessoas + grupos) e a conversa aberta, lado a lado
 * no computador; no celular, a lista em tela cheia e, ao tocar, a conversa em tela cheia com voltar (o ◀ do Android
 * também volta: useFecharNoVoltar). Tudo nos canais do Escritório (lib/mensagens/*, /api/mensagens).
 * `inicial` abre direto numa conversa (o P2 usa pra "Pedir um estudo" com a mensagem já escrita).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import ListaConversas from "./ListaConversas";
import Conversa from "./Conversa";
import { ConvidarForm } from "@/components/office/ConvitesEscritorio";
import type { ItemLista } from "@/lib/mensagens/lista";
import { useIsMobile } from "@/lib/ui/useIsMobile";
import { useFecharNoVoltar } from "@/lib/ui/useFecharNoVoltar";
import { mensagemDeErro } from "@/lib/canal/conexao";
import { consumirAberturaPendente, type AberturaPendente } from "@/lib/mensagens/abrirConversa";
import { TXT_2, TXT_MUDO, VIDRO_PAINEL, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";

const H = { "Content-Type": "application/json" };
const POLL_LISTA_MS = 20_000;
const ESPERA_RECARREGAR_MS = 1_500;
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

  const carregar = useCallback(async () => {
    const r = await fetch("/api/mensagens").catch(() => null);
    if (!r?.ok) return null;
    const j = (await r.json()) as Lista;
    setLista(j);
    return j;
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

  const enviarConvite = useCallback(async (para: string): Promise<{ ok: boolean; msg: string }> => {
    try {
      const r = await fetch("/api/canal/convites", { method: "POST", headers: H, body: JSON.stringify({ para }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 201) return { ok: true, msg: `Convite enviado para ${j?.convite?.pessoa?.nome || para}. A conversa aparece aqui quando aceitar.` };
      if (r.ok && j?.jaContatos) return { ok: true, msg: "Vocês já são contatos — a conversa está na lista." };
      return { ok: false, msg: j?.error || `Não deu pra convidar (${r.status}).` };
    } catch (e) {
      return { ok: false, msg: mensagemDeErro(e, "o convite não foi enviado") };
    }
  }, []);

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
          {aberta ? (
            <Conversa
              key={aberta.id}
              item={aberta}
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
      {convidando && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/30 p-4" onClick={() => setConvidando(false)}>
          <div className={`w-full max-w-md rounded-3xl p-5 ${VIDRO_POPOVER_SOLIDO}`} onClick={(e) => e.stopPropagation()}>
            <p className={`mb-3 text-sm ${TXT_MUDO}`}>Convide pelo e-mail. Quando a pessoa aceitar, vocês conversam por aqui.</p>
            <ConvidarForm onEnviar={enviarConvite} />
            <div className="mt-3 flex justify-end">
              <button type="button" onClick={() => setConvidando(false)} className={`min-h-[44px] px-4 text-sm font-semibold ${TXT_2}`}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
