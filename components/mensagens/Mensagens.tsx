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
import Encaminhar, { textoFeito, type Destino } from "./Encaminhar";
import Atalhos, { ordemDaLista, proximaConversa } from "./Atalhos";
import Aviso from "./Aviso";
import AvisoCurto from "./AvisoCurto";
import type { ItemLista } from "@/lib/mensagens/lista";
import { useIsMobile, QUERY_CELULAR } from "@/lib/ui/useIsMobile";
import { useFecharNoVoltar } from "@/lib/ui/useFecharNoVoltar";
import { comFundo } from "@/lib/mensagens/estouAqui";
import { mensagemDeErro } from "@/lib/canal/conexao";
import { avisarQueLeu } from "@/lib/mensagens/useMensagensResumo";
import { EV_CHEGOU_JANELA } from "@/lib/mensagens/aoVivo";
import { avisarConversaNoCelular, consumirAberturaPendente, type AberturaPendente } from "@/lib/mensagens/abrirConversa";
import { guardarRascunho } from "@/lib/mensagens/rascunho";
import { TXT, TXT_2, VIDRO_PAINEL } from "@/lib/canal/vidro";
import { MessagesSquare, SquarePen, UserMinus, X } from "lucide-react";

const H = { "Content-Type": "application/json" };
const POLL_LISTA_MS = 20_000;
const ESPERA_RECARREGAR_MS = 1_500;
/** #978 PR 2 (item 13): mensagem chegou numa conversa fechada → a lista recarrega quase na hora */
const ESPERA_CHEGOU_MS = 300;
const PRAZO_CONVITE_MS = 15_000;
/** #978 PR 2: `arquivadas` — as conversas que eu arquivei (a lista as mostra embaixo, fechadas) */
type Lista = { agentes: ItemLista[]; conversas: ItemLista[]; arquivadas?: ItemLista[]; /** #1026 PR 2: me tiraram destes grupos e ainda não fechei o aviso */ removidos?: { canalId: string; titulo: string; por: string }[] };

export default function Mensagens({ inicial }: { inicial?: { agentKey?: string; canalId?: string; texto?: string } }) {
  // #991 (achado 1): o celular DEITADO também é celular (antes, com mais de 767px de largura, virava "tablet": duas
  // colunas e o ◀ do Android saía das Mensagens em vez de fechar a conversa)
  const celular = useIsMobile(QUERY_CELULAR);
  const [lista, setLista] = useState<Lista>({ agentes: [], conversas: [] });
  // #972: até a primeira resposta a lista mostra o esqueleto (antes dizia "Ninguém ainda" por até 7s no celular)
  const [carregou, setCarregou] = useState(false);
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<(ItemLista & { id: string }) | null>(null);
  // #972: a conversa aberta não mostra número de não lidas. A lista recarrega 1,5s depois de chegar mensagem e o
  // "li" (POST /lida) sai também em 1,5s: se a lista perguntava antes, o servidor ainda contava 1 e o selo voltava.
  const abertaIdRef = useRef<string | null>(null);
  useEffect(() => { abertaIdRef.current = aberta?.id ?? null; }, [aberta?.id]);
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
  const fecharErro = useCallback(() => setErro(null), []);

  // #963 PR 2: o silêncio (e, #968, o fixar) que a pessoa acabou de mudar vale mais que uma lista que saiu ANTES de o
  // servidor gravar (confirmadoEm null = ainda gravando). Chave: "campo:canalId".
  const marcasLocais = useRef(new Map<string, { v: boolean; confirmadoEm: number | null }>());
  const carregar = useCallback(async () => {
    const saiu = Date.now();
    // #1026 (item 9): a mensagem que chega com a aba escondida recarrega a lista, mas não é "estou aqui"
    const r = await fetch(comFundo("/api/mensagens")).catch(() => null);
    if (!r?.ok) return null;
    const j = (await r.json()) as Lista;
    for (const [k, s] of [...marcasLocais.current]) if (s.confirmadoEm !== null && s.confirmadoEm < saiu) marcasLocais.current.delete(k);
    const comLocal = (xs: ItemLista[]) => xs.map((i) => {
      if (!i.id) return i;
      const s = marcasLocais.current.get(`silenciada:${i.id}`), f = marcasLocais.current.get(`fixada:${i.id}`);
      return s || f ? { ...i, ...(s ? { silenciada: s.v } : {}), ...(f ? { fixada: f.v } : {}) } : i;
    });
    const comMarcas = marcasLocais.current.size ? { ...j, agentes: comLocal(j.agentes), conversas: comLocal(j.conversas) } : j;
    // só monta uma lista nova se a aberta tiver número para zerar (a mesma lista de volta não faz a tela redesenhar)
    const abertaId = abertaIdRef.current;
    const temNaAberta = (xs: ItemLista[]) => !!abertaId && xs.some((i) => i.id === abertaId && i.naoLidas > 0);
    const semAberta = (xs: ItemLista[]) => xs.map((i) => (i.id === abertaId && i.naoLidas ? { ...i, naoLidas: 0 } : i));
    const final = temNaAberta(comMarcas.agentes) || temNaAberta(comMarcas.conversas)
      ? { ...comMarcas, agentes: semAberta(comMarcas.agentes), conversas: semAberta(comMarcas.conversas) }
      : comMarcas;
    setLista(final);
    return final;
  }, []);

  useEffect(() => {
    void carregar().finally(() => setCarregou(true));
    const t = setInterval(() => { if (document.visibilityState !== "hidden") void carregar(); }, POLL_LISTA_MS);
    // #1026: voltou para a aba → a lista (e quem está online) atualiza já, sem esperar os 20 s
    const voltou = () => { if (document.visibilityState !== "hidden") void carregar(); };
    document.addEventListener("visibilitychange", voltou);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", voltou); };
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
  // #988: no celular, com a conversa aberta a barra de baixo da página sai (como no WhatsApp); volta na lista
  // #988 PR 2 (item 15): o aviso vai sempre que há conversa aberta; a página só usa isso quando mostra a barra (celular,
  // em pé ou deitado)
  const conversaNoCelular = !!aberta;
  useEffect(() => { avisarConversaNoCelular(conversaNoCelular); }, [conversaNoCelular]);
  useEffect(() => () => avisarConversaNoCelular(false), []);

  // #978 PR 2 (item 12): a lista de agora, para saber quantas não lidas a conversa tinha ao ler (sem efeito dentro do setState)
  const listaAgora = useRef(lista);
  listaAgora.current = lista;
  const aoLer = useCallback((canalId: string) => {
    const it = [...listaAgora.current.agentes, ...listaAgora.current.conversas].find((i) => i.id === canalId);
    // o selo da barra lateral e o título da aba caem junto com a lista (a silenciada já não conta no selo)
    if (it && it.naoLidas > 0 && !it.silenciada) avisarQueLeu(it.naoLidas);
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
  // #978 PR 2 (item 13): o selo ouviu "chegou mensagem" no canal ao vivo da pessoa → a lista recarrega na hora
  //    (espera curta: várias mensagens seguidas viram uma consulta só)
  useEffect(() => {
    const chegou = () => {
      if (mudouRef.current) clearTimeout(mudouRef.current);
      mudouRef.current = setTimeout(() => { mudouRef.current = null; void carregar(); }, ESPERA_CHEGOU_MS);
    };
    window.addEventListener(EV_CHEGOU_JANELA, chegou);
    return () => window.removeEventListener(EV_CHEGOU_JANELA, chegou);
  }, [carregar]);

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
    const fresca = [...lista.agentes, ...lista.conversas, ...(lista.arquivadas ?? [])].find((i) => i.id === aberta.id);
    return fresca ? { ...aberta, vistoEm: fresca.vistoEm, saiuEm: fresca.saiuEm, silenciada: fresca.silenciada, fixada: fresca.fixada, arquivada: fresca.arquivada,
      // #998 PR 2 (item 12): trocaram o nome do grupo ou entrou gente
      ...(aberta.tipo === "grupo" ? { titulo: fresca.titulo, membros: fresca.membros, agentesNoGrupo: fresca.agentesNoGrupo, pessoasNoGrupo: fresca.pessoasNoGrupo } : {}) } : aberta;
  }, [aberta, lista]);

  // #963 PR 2: silenciar/reativar e (#968) fixar/desafixar — a lista muda na hora; se o servidor recusar, volta e avisa
  // (o limite de 5 fixadas vem com o texto do servidor). Se a REDE cair, não se sabe se gravou: relê a lista e só avisa
  // se não ficou como a pessoa pediu
  const marcar = useCallback(async (campo: "silenciada" | "fixada", canalId: string, v: boolean): Promise<boolean> => {
    const chave = `${campo}:${canalId}`;
    const aplicar = (x: boolean) => {
      const m = (xs: ItemLista[]) => xs.map((i) => (i.id === canalId ? { ...i, [campo]: x } : i));
      setLista((l) => ({ agentes: m(l.agentes), conversas: m(l.conversas) }));
    };
    const padrao = campo === "silenciada"
      ? (v ? "não deu pra silenciar a conversa" : "não deu pra reativar as notificações")
      : (v ? "não deu pra fixar a conversa" : "não deu pra desafixar a conversa");
    const falhou = (e: unknown) => setErro(mensagemDeErro(e, padrao));
    marcasLocais.current.set(chave, { v, confirmadoEm: null });
    aplicar(v);
    let r: Response;
    try {
      r = await fetch(campo === "silenciada" ? "/api/mensagens/silenciar" : "/api/mensagens/fixar", { method: "POST", headers: H, body: JSON.stringify({ canalId, [campo]: v }) });
    } catch (e) {
      marcasLocais.current.delete(chave);
      const l = await carregar();
      const agora = l && [...l.agentes, ...l.conversas].find((i) => i.id === canalId);
      if (agora && !!agora[campo] === v) return true;
      if (!l) aplicar(!v);
      falhou(e);
      return false;
    }
    if (!r.ok) {
      marcasLocais.current.delete(chave);
      aplicar(!v);
      const j = r.status === 409 ? await r.json().catch(() => null) : null;
      if (typeof j?.error === "string") setErro(j.error);
      else falhou(new Error(`status ${r.status}`));
      return false;
    }
    marcasLocais.current.set(chave, { v, confirmadoEm: Date.now() });
    return true;
  }, [carregar]);

  // #978 PR 2 (item 10): arquivar/desarquivar — a conversa muda de lugar na hora; se o servidor recusar, volta e avisa
  const arquivar = useCallback(async (canalId: string, v: boolean): Promise<boolean> => {
    const antes = listaAgora.current;
    setLista((l) => {
      const todas = [...l.agentes, ...l.conversas, ...(l.arquivadas ?? [])];
      const it = todas.find((i) => i.id === canalId);
      if (!it) return l;
      const mudada = { ...it, arquivada: v, ...(v ? { fixada: false } : {}) };
      const agentes = l.agentes.map((i) => (i.id === canalId ? mudada : i));
      const conversas = v ? l.conversas.filter((i) => i.id !== canalId) : it.tipo === "agente" ? l.conversas : [mudada, ...l.conversas.filter((i) => i.id !== canalId)];
      const arquivadas = v ? [mudada, ...(l.arquivadas ?? []).filter((i) => i.id !== canalId)] : (l.arquivadas ?? []).filter((i) => i.id !== canalId);
      return { agentes, conversas, arquivadas };
    });
    try {
      const r = await fetch("/api/mensagens/arquivar", { method: "POST", headers: H, body: JSON.stringify({ canalId, arquivada: v }) });
      if (!r.ok) throw new Error(`status ${r.status}`);
      void carregar();
      return true;
    } catch (e) {
      setLista(antes);
      setErro(mensagemDeErro(e, v ? "não deu pra arquivar a conversa" : "não deu pra desarquivar a conversa"));
      return false;
    }
  }, [carregar]);

  // #978 PR 2 (item 10): apagar a conversa SÓ PARA MIM — fecha, some da lista e o selo cai junto
  const apagarConversa = useCallback(async (canalId: string): Promise<boolean> => {
    try {
      const r = await fetch("/api/mensagens/apagar", { method: "POST", headers: H, body: JSON.stringify({ canalId }) });
      if (!r.ok) throw new Error(`status ${r.status}`);
    } catch (e) {
      setErro(mensagemDeErro(e, "não deu pra apagar a conversa"));
      return false;
    }
    const l = listaAgora.current;
    const it = [...l.agentes, ...l.conversas, ...(l.arquivadas ?? [])].find((i) => i.id === canalId);
    if (it && it.naoLidas > 0 && !it.silenciada) avisarQueLeu(it.naoLidas);
    guardarRascunho(canalId, "");
    setAberta((a) => (a?.id === canalId ? null : a));
    const limpa = (i: ItemLista) => (i.id === canalId ? { ...i, ultima: null, naoLidas: 0, fixada: false, arquivada: false } : i);
    setLista((x) => ({ agentes: x.agentes.map(limpa), conversas: x.conversas.filter((i) => i.id !== canalId), arquivadas: (x.arquivadas ?? []).filter((i) => i.id !== canalId) }));
    void carregar();
    return true;
  }, [carregar]);

  // #998 PR 2 (item 12): saí do grupo — a conversa fecha e some da lista (o servidor já não a mostra para mim)
  const saiuDoGrupo = useCallback((canalId: string, titulo: string, removido = false) => {
    const it = [...listaAgora.current.conversas, ...(listaAgora.current.arquivadas ?? [])].find((i) => i.id === canalId);
    if (it && it.naoLidas > 0 && !it.silenciada) avisarQueLeu(it.naoLidas);
    guardarRascunho(canalId, "");
    setAberta((a) => (a?.id === canalId ? null : a));
    setLista((x) => ({ agentes: x.agentes, conversas: x.conversas.filter((i) => i.id !== canalId), arquivadas: (x.arquivadas ?? []).filter((i) => i.id !== canalId) }));
    if (!removido) setFeito(`Você não está mais em ${titulo}`);
    void carregar();
  }, [carregar]);

  // #1026 PR 2 (item 18): me tiraram de um grupo — o aviso vem com a lista e fica até eu fechar, mesmo se foi com a Zaeon fechada
  const [avisosFechados, setAvisosFechados] = useState<string[]>([]);
  const removidos = (lista.removidos ?? []).filter((r) => !avisosFechados.includes(r.canalId));
  const fecharRemovido = (canalId: string) => {
    setAvisosFechados((xs) => [...xs, canalId]);
    void fetch("/api/mensagens/removido", { method: "POST", headers: H, body: JSON.stringify({ canalId }) }).catch(() => undefined);
  };
  // sem o aviso ao vivo, a conversa do grupo ficaria aberta sem poder escrever
  const removidoDaAberta = !!aberta && !!lista.removidos?.some((r) => r.canalId === aberta.id);
  useEffect(() => { if (removidoDaAberta) setAberta(null); }, [removidoDaAberta]);
  // voltou para o grupo → se tirarem de novo, o aviso aparece de novo
  useEffect(() => { setAvisosFechados((xs) => (xs.some((id) => lista.conversas.some((c) => c.id === id)) ? xs.filter((id) => !lista.conversas.some((c) => c.id === id)) : xs)); }, [lista.conversas]);

  // #991 (item 5): "Enviar para várias" — a mesma mensagem, separada, para até 5 conversas (o mesmo POST de sempre)
  const [enviandoVarias, setEnviandoVarias] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);
  const fecharFeito = useCallback(() => setFeito(null), []);

  // #991 PR 2 (item 7): "Ir até ela" numa salva — abre a conversa e a Conversa rola até a mensagem
  const [irPara, setIrPara] = useState<{ canalId: string; mid: string } | null>(null);
  const irParaSalva = useCallback((canalId: string, mid: string) => {
    const item = [...lista.conversas, ...lista.agentes, ...(lista.arquivadas ?? [])].find((c) => c.id === canalId);
    if (!item) { setErro("Essa conversa não está mais na sua lista."); return; }
    setIrPara({ canalId, mid });
    void abrir(item);
  }, [lista, abrir]);
  const enviarParaVarias = useCallback(async (destinos: Destino[], { texto }: { texto: string }): Promise<Destino[]> => {
    const falharam: Destino[] = [];
    await Promise.all(destinos.map(async (d) => {
      try {
        const r = await fetch(`/api/canal/${d.id}/mensagem`, { method: "POST", headers: H, body: JSON.stringify({ texto }) });
        if (!r.ok) falharam.push(d);
      } catch { falharam.push(d); }
    }));
    const foram = destinos.filter((d) => !falharam.includes(d));
    if (foram.length) { setFeito(textoFeito("Enviada", foram)); aoMudar(); }
    return falharam;
  }, [aoMudar]);
  const fecharVarias = useCallback(() => {
    setEnviandoVarias(false);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>("[data-nova-conversa]")?.focus());
  }, []);
  useFecharNoVoltar(celular && enviandoVarias, fecharVarias);

  // #991 (item 11): atalhos de teclado — Ctrl+K busca conversa, Alt+↑/↓ anda entre as conversas, Ctrl+/ mostra a lista
  const [vendoAtalhos, setVendoAtalhos] = useState(false);
  // #991 PR 2 (achado 12): o Alt+↑/↓ lê a lista, a busca e a conversa de agora (sem refazer o ouvinte a cada mudança)
  const ondeEstou = useRef({ lista, busca, abertaId: aberta?.id ?? null, abrir });
  ondeEstou.current = { lista, busca, abertaId: aberta?.id ?? null, abrir };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && !e.altKey && e.key === "/") { e.preventDefault(); setVendoAtalhos((v) => !v); return; }
      // com uma janela aberta (encaminhar, nova conversa, os atalhos) os atalhos ficam com ela
      if (document.querySelector('[aria-modal="true"]')) return;
      if (ctrl && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (celular) setAberta(null);
        requestAnimationFrame(() => { const c = document.getElementById("mensagens-buscar-conversa") as HTMLInputElement | null; c?.focus(); c?.select(); });
        return;
      }
      if (e.altKey && !ctrl && !e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        const { lista: l, busca: b, abertaId, abrir: abrirItem } = ondeEstou.current;
        const alvo = proximaConversa(ordemDaLista(l, b), abertaId, e.key === "ArrowUp" ? -1 : 1);
        if (!alvo) return;
        e.preventDefault();
        void abrirItem(alvo);
        requestAnimationFrame(() => document.getElementById("mensagens-campo")?.focus());
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [celular]);

  // #968 PR 2 (item 8): "Falar com a Aura" nas boas-vindas
  const aura = lista.agentes.find((a) => a.chave === "aura");

  const mostrarLista = !celular || !aberta;
  const mostrarConversa = !celular || !!aberta;

  return (
    <div className={`relative flex h-full min-h-0 w-full overflow-hidden rounded-3xl ${VIDRO_PAINEL}`}>
      {mostrarLista && (
        <aside className={`${celular ? "w-full" : "w-[320px] shrink-0 border-r border-white/40 dark:border-white/10"} h-full min-h-0`}>
          <ListaConversas
            agentes={lista.agentes}
            conversas={lista.conversas}
            arquivadas={lista.arquivadas}
            busca={busca}
            onBusca={setBusca}
            ativoId={aberta?.id ?? null}
            ativoChave={abrindo}
            onAbrir={(i) => { void abrir(i); }}
            onNova={() => setConvidando(true)}
            carregando={!carregou}
            onIrParaSalva={irParaSalva}
          />
        </aside>
      )}
      {mostrarConversa && (
        // #988: a página já tem o seu <main> — aqui é uma região (dois <main> confundem o leitor de tela)
        <section aria-label="Conversa" className="h-full min-h-0 min-w-0 flex-1">
          {abertaAtual ? (
            <Conversa
              key={abertaAtual.id}
              item={abertaAtual}
              onSilenciar={(v) => marcar("silenciada", abertaAtual.id, v)}
              onFixar={(v) => marcar("fixada", abertaAtual.id, v)}
              onArquivar={(v) => arquivar(abertaAtual.id, v)}
              onApagarConversa={() => apagarConversa(abertaAtual.id)}
              onSaiuDoGrupo={(removido) => saiuDoGrupo(abertaAtual.id, abertaAtual.titulo, removido)}
              irParaMensagem={irPara?.canalId === abertaAtual.id ? irPara.mid : null}
              onIrParaFeito={() => setIrPara(null)}
              textoInicial={textoInicial}
              onVoltar={celular ? () => { setAberta(null); setTextoInicial(undefined); } : undefined}
              onLida={aoLer}
              onMudou={aoMudar}
            />
          ) : (
            <div data-boas-vindas="" className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              {abrindo ? <p className={`text-sm ${TXT_2}`}>Abrindo a conversa…</p> : (
                <>
                  {/* #968 PR 2 (item 8): explica onde a pessoa está e oferece o próximo passo */}
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-cyan-700/10 text-cyan-700 dark:bg-cyan-300/10 dark:text-cyan-300"><MessagesSquare className="h-8 w-8" aria-hidden /></span>
                  <h2 className={`text-lg font-bold ${TXT}`}>Suas conversas moram aqui</h2>
                  <p className={`max-w-[340px] text-sm ${TXT_2}`}>Fale com os seus agentes ou com colegas. Escolha alguém na lista ou comece uma conversa nova.</p>
                  <div className="mt-1 flex flex-wrap justify-center gap-2">
                    <button type="button" onClick={() => setConvidando(true)}
                      className="flex min-h-[44px] items-center gap-2 rounded-full bg-cyan-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-cyan-800 dark:hover:bg-cyan-600">
                      <SquarePen className="h-4 w-4" aria-hidden /> Nova conversa
                    </button>
                    {/* #972: enquanto carrega, o lugar do botão fica guardado (ele não "pula" para dentro depois) */}
                    {!aura && !carregou && <span aria-hidden data-lugar-aura="" className="invisible flex min-h-[44px] items-center rounded-full border px-5 text-sm font-semibold">Falar com a Aura</span>}
                    {aura && (
                      <button type="button" onClick={() => { void abrir(aura); }}
                        className={`flex min-h-[44px] items-center rounded-full border border-cyan-700/40 px-5 text-sm font-semibold transition-colors hover:bg-cyan-700/10 dark:border-cyan-300/40 dark:hover:bg-cyan-300/10 ${TXT}`}>
                        Falar com a Aura
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}
      {removidos.length > 0 && (
        <div className="pointer-events-none absolute inset-x-3 top-[72px] z-40 flex flex-col items-center gap-2">
          {removidos.map((r) => (
            <div key={r.canalId} role="status" data-removido="" className={`pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-2xl bg-white py-2 pl-4 pr-1.5 text-[14px] shadow-[0_10px_30px_-10px_rgba(15,23,42,0.45)] ring-1 ring-inset ring-slate-900/10 dark:bg-[#141b2f] dark:ring-white/15 ${TXT}`}>
              <UserMinus className="h-[18px] w-[18px] shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden />
              <span className="min-w-0 flex-1 break-words">{r.por} removeu você do grupo <strong className="font-semibold">{r.titulo}</strong></span>
              <button type="button" onClick={() => fecharRemovido(r.canalId)} aria-label={`Fechar o aviso do grupo ${r.titulo}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:hover:bg-white/10 dark:focus-visible:outline-cyan-300"><X className="h-4 w-4" aria-hidden /></button>
            </div>
          ))}
        </div>
      )}
      {/* #978 (item 5): com fundo, acima da caixa de mensagem (antes ficava por cima dela, só o texto vermelho) e some sozinho */}
      {erro && (
        <div className="pointer-events-none absolute inset-x-3 bottom-[84px] z-40 flex justify-center">
          <Aviso texto={erro} onFechar={fecharErro} className="pointer-events-auto w-full max-w-[440px]" />
        </div>
      )}
      {/* #963: a "Nova conversa" própria das Mensagens (antes: a caixa de convite do Escritório) */}
      {convidando && (
        <NovaConversa agentes={lista.agentes} conversas={lista.conversas} onAbrir={(i) => { void abrir(i); }} onConvidar={enviarConvite} onAbrirCanal={(id, t) => { void abrirPorId(id, t); }}
          onEnviarVarias={() => { setConvidando(false); setEnviandoVarias(true); }} onFechar={fecharNova} />
      )}
      {enviandoVarias && (
        <Encaminhar titulo="Enviar para várias" comTexto rotuloBusca="Buscar conversa para enviar" onFechar={fecharVarias} onEnviar={enviarParaVarias} />
      )}
      {feito && <AvisoCurto data-feito="" texto={feito} onSumir={fecharFeito} className="absolute bottom-[84px] left-1/2 z-40 -translate-x-1/2" />}
      {vendoAtalhos && <Atalhos onFechar={() => setVendoAtalhos(false)} />}
    </div>
  );
}
