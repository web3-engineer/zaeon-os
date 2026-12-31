"use client";
/**
 * useChatDaSala — o CHAT DIRETO da Sala de Estudo: quem divide o estudo comigo (fotos no cabeçalho), quem está com ele
 * aberto agora (presença `presence-estudo-<id>`), e as janelinhas estilo Facebook com a conversa privada das Mensagens.
 *   - gente: GET /api/estudo/[id]/gente (relê a cada 60 s com a aba à vista)
 *   - Mensagens ligadas? GET /api/mensagens?resumo=2 ({ ligado: false } = desligadas: fotos sem clique)
 *   - não lidas: GET /api/mensagens (as conversas `pessoa` com quem está no estudo), a cada 60 s
 *   - ao vivo: assina `private-canal-<id>` de cada conversa com essas pessoas; mensagem de quem não tem janela aberta
 *     faz a barra dela aparecer MINIMIZADA, com o selo
 *   - abrir: POST /api/mensagens/pessoa { userId, estudoId } (acha ou cria a conversa, sem convite)
 * As janelas ficam no sessionStorage (sobrevivem a recarregar). Sem Pusher: sem bolinha verde; o selo anda pela releitura.
 */
import { comFundo } from "@/lib/mensagens/estouAqui";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { GenteEstudo } from "@/lib/estudo/gente";
import { canalDoEstudo } from "@/lib/estudo/gente";
import type { ItemLista } from "@/lib/mensagens/lista";
import { canalChannel, EV_MENSAGEM, type MensagemWire } from "@/lib/canal/wire";
import { abrirJanela, alternarJanela, avisarJanela, fecharJanela, lerJanelas, minimizarJanela, type Janela } from "@/lib/estudo/janelas";

export const RELER_MS = 60_000;
const TENTAR_DE_NOVO_MS = 5_000;
const CHAVE_JANELAS = "zaeon.sala.janelas";
const H = { "Content-Type": "application/json" };

export type ItemConversa = ItemLista & { id: string };
export type ChatDaSala = {
  /** quem divide o estudo comigo (sem mim), o dono primeiro */
  gente: GenteEstudo[];
  eu: string | null;
  online: ReadonlySet<string>;
  /** as Mensagens estão ligadas: clicar na foto abre a conversa */
  ligado: boolean;
  naoLidas: Readonly<Record<string, number>>;
  janelas: Janela[];
  itens: Readonly<Record<string, ItemConversa>>;
  erro: string | null;
  abrir(userId: string): Promise<void>;
  alternar(userId: string): void;
  minimizar(userId: string): void;
  fechar(userId: string): void;
  /** a conversa foi lida até o fim (a Conversa avisa): zera o selo */
  lida(userId: string): void;
  /** quais janelas ABERTAS estão de fato na tela (a tela estreita mostra só a mais nova): as outras recebem o aviso */
  naTela(userIds: readonly string[]): void;
  /** só a PRÉVIA (/zz-estudo): a conversa de mentira dela, no lugar da de verdade (que precisa de login) */
  conversaDaPrevia?: (userId: string) => ReactNode;
};

const visivel = () => typeof document === "undefined" || document.visibilityState === "visible";

export function useChatDaSala(estudoId: string | null, o: { aoGerar?: () => void } = {}): ChatDaSala {
  // fatia 2: a fila do gerador avisa no canal de presença ("licao-pronta", "geracao"); a sala relê
  const aoGerarRef = useRef(o.aoGerar); aoGerarRef.current = o.aoGerar;
  const [todos, setTodos] = useState<GenteEstudo[]>([]);
  const [eu, setEu] = useState<string | null>(null);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [ligado, setLigado] = useState(false);
  const [naoLidas, setNaoLidas] = useState<Record<string, number>>({});
  const [itens, setItens] = useState<Record<string, ItemConversa>>({});
  // safeGet engole até o SecurityError de ler `sessionStorage` com o armazenamento bloqueado (e o SSR)
  const [janelas, setJanelas] = useState<Janela[]>(() => lerJanelas(safeGet(CHAVE_JANELAS)));
  const [erro, setErro] = useState<string | null>(null);
  const janelasRef = useRef(janelas); janelasRef.current = janelas;
  const itensRef = useRef(itens); itensRef.current = itens;
  const euRef = useRef(eu); euRef.current = eu;
  /** quando o selo de cada pessoa mudou aqui (lida, fechada, mensagem ao vivo): a releitura que saiu ANTES não o desfaz */
  const tocadoEm = useRef<Record<string, number>>({});
  const tocar = useCallback((u: string) => { tocadoEm.current[u] = Date.now(); }, []);
  /** fechou a janela com N não lidas: a releitura só a traz de volta se chegar MAIS do que isso */
  const fechadaCom = useRef<Record<string, number>>({});
  const naoLidasRef = useRef(naoLidas); naoLidasRef.current = naoLidas;
  /** as janelas abertas que estão na tela (null = ainda não sabemos: todas as abertas) */
  const naTelaRef = useRef<Set<string> | null>(null);

  const gente = useMemo(() => todos.filter((p) => p.userId !== eu), [todos, eu]);
  // a releitura de 60 s devolve a mesma gente: o conjunto só muda quando muda QUEM está (senão os efeitos reiniciam)
  const chaveIds = gente.map((p) => p.userId).sort().join(",");
  const ids = useMemo(() => new Set(chaveIds ? chaveIds.split(",") : []), [chaveIds]);

  // guarda as janelas (só as de quem está no estudo, quando já sabemos quem é)
  useEffect(() => { try { sessionStorage.setItem(CHAVE_JANELAS, JSON.stringify(janelas)); } catch { /* modo privado */ } }, [janelas]);
  useEffect(() => { if (todos.length) setJanelas((js) => js.filter((j) => ids.has(j.userId))); }, [ids, todos.length]);

  // o aviso de erro some sozinho
  useEffect(() => { if (!erro) return; const t = setTimeout(() => setErro(null), 6_000); return () => clearTimeout(t); }, [erro]);

  // quem está no estudo
  useEffect(() => {
    if (!estudoId) return;
    let vivo = true, carregou = false, de_novo: ReturnType<typeof setTimeout> | null = null;
    const ler = () => {
      if (!visivel()) return;
      fetch(`/api/estudo/${encodeURIComponent(estudoId)}/gente`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!vivo) return;
          if (Array.isArray(d?.gente)) { carregou = true; setTodos(d.gente); setEu(typeof d.eu === "string" ? d.eu : null); return; }
          throw new Error("gente");
        })
        // a 1ª leitura falhou: tenta de novo logo (não espera os 60 s com as fotos vazias)
        .catch(() => { if (vivo && !carregou && !de_novo) de_novo = setTimeout(() => { de_novo = null; ler(); }, TENTAR_DE_NOVO_MS); });
    };
    ler();
    const t = setInterval(ler, RELER_MS);
    return () => { vivo = false; clearInterval(t); if (de_novo) clearTimeout(de_novo); };
  }, [estudoId]);

  // as Mensagens estão ligadas?
  useEffect(() => {
    if (!estudoId) return;
    let vivo = true, de_novo: ReturnType<typeof setTimeout> | null = null;
    // falhou (rede, servidor reiniciando): tenta de novo. Antes era uma tentativa só, e as fotos ficavam sem abrir a
    // conversa até recarregar a página
    const ver = () => {
      fetch(comFundo("/api/mensagens?resumo=2"), { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok && r.status !== 401 && r.status !== 404) throw new Error(String(r.status));
          const d = r.ok ? await r.json() : null;
          if (vivo) setLigado(!!d && d.ligado !== false);
        })
        .catch(() => { if (vivo) de_novo = setTimeout(ver, TENTAR_DE_NOVO_MS); });
    };
    ver();
    return () => { vivo = false; if (de_novo) clearTimeout(de_novo); };
  }, [estudoId]);

  // as conversas com quem está no estudo (o selo e o canal ao vivo)
  useEffect(() => {
    if (!estudoId || !ligado || !ids.size) return;
    let vivo = true;
    const ler = () => {
      if (!visivel()) return;
      const saiu = Date.now();
      fetch(comFundo("/api/mensagens"), { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!vivo || !Array.isArray(d?.conversas)) return;
          const minhas = (d.conversas as ItemLista[]).filter((c): c is ItemConversa => c.tipo === "pessoa" && !!c.id && ids.has(c.chave));
          setItens((x) => ({ ...x, ...Object.fromEntries(minhas.map((c) => [c.chave, c])) }));
          // o selo que mudou aqui depois que a leitura saiu (lida, mensagem ao vivo) vale mais que o retrato velho
          const velho = (u: string) => (tocadoEm.current[u] ?? 0) > saiu;
          setNaoLidas((atual) => Object.fromEntries(minhas.map((c) => [c.chave, velho(c.chave) ? (atual[c.chave] ?? 0) : c.naoLidas])));
          // tem mensagem não lida de alguém sem janela: a barra dela aparece minimizada (no 1º load também)
          // #963 PR 2: conversa silenciada não abre barra sozinha (o selo continua, como na lista das Mensagens)
          const com = minhas.filter((c) => !c.silenciada && c.naoLidas > (fechadaCom.current[c.chave] ?? 0) && !velho(c.chave)).map((c) => c.chave);
          if (com.length) setJanelas((js) => com.reduce(avisarJanela, js));
        })
        .catch(() => undefined);
    };
    ler();
    const t = setInterval(ler, RELER_MS);
    return () => { vivo = false; clearInterval(t); };
  }, [estudoId, ligado, ids]);

  // presença do estudo (a bolinha verde)
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
    if (!key || !cluster || !estudoId) return;
    let vivo = true, p: { subscribe(n: string): any; disconnect(): void } | null = null;
    void import("pusher-js").then(({ default: Pusher }) => {
      if (!vivo) return;
      p = new Pusher(key, { cluster, channelAuthorization: { endpoint: `/api/estudo/${estudoId}/pusher-auth`, transport: "ajax" } });
      const ch = p.subscribe(canalDoEstudo(estudoId));
      const lista = () => { const s = new Set<string>(); ch.members?.each((m: { id: string }) => s.add(String(m.id))); if (vivo) setOnline(s); };
      ch.bind("pusher:subscription_succeeded", lista);
      ch.bind("pusher:member_added", lista);
      ch.bind("pusher:member_removed", lista);
      const gerou = () => { if (vivo) aoGerarRef.current?.(); };
      ch.bind("licao-pronta", gerou);
      ch.bind("geracao", gerou);
    }).catch(() => undefined);
    return () => { vivo = false; p?.disconnect(); setOnline(new Set()); };
  }, [estudoId]);

  // ao vivo nas conversas com essas pessoas: chegou de quem não tem janela aberta → barra minimizada + selo
  const canais = useMemo(() => Object.values(itens).map((i) => `${i.id}:${i.chave}`).sort().join(","), [itens]);
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
    if (!key || !cluster || !ligado || !canais) return;
    let vivo = true, p: { subscribe(n: string): any; disconnect(): void } | null = null;
    void import("pusher-js").then(({ default: Pusher }) => {
      if (!vivo) return;
      p = new Pusher(key, { cluster, channelAuthorization: { endpoint: "/api/canal/pusher-auth", transport: "ajax" } });
      for (const par of canais.split(",")) {
        const [canalId, userId] = par.split(":");
        p.subscribe(canalChannel(canalId!)).bind(EV_MENSAGEM, (m: MensagemWire) => {
          if (!vivo || m?.autorTipo !== "humano" || m.autorId === euRef.current) return;
          // aberta E na tela: a Conversa mostra e marca lida
          const naTela = naTelaRef.current;
          if (janelasRef.current.some((j) => j.userId === userId && j.aberta) && (!naTela || naTela.has(userId!))) return;
          tocar(userId!);
          delete fechadaCom.current[userId!];
          setNaoLidas((n) => ({ ...n, [userId!]: (n[userId!] ?? 0) + 1 }));
          if (!itensRef.current[userId!]?.silenciada) setJanelas((js) => avisarJanela(js, userId!));
        });
      }
    }).catch(() => undefined);
    return () => { vivo = false; p?.disconnect(); };
  }, [ligado, canais]);

  // janela guardada (recarregou a página) sem a conversa: busca (a rota é idempotente)
  const pedindo = useRef(new Set<string>());
  const buscarItem = useCallback(async (userId: string): Promise<ItemConversa | null> => {
    if (!estudoId) return null;
    const r = await fetch("/api/mensagens/pessoa", { method: "POST", headers: H, body: JSON.stringify({ userId, estudoId }) }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    const item = d?.item?.id ? (d.item as ItemConversa) : null;
    if (item) setItens((x) => ({ ...x, [userId]: item }));
    return item;
  }, [estudoId]);
  useEffect(() => {
    if (!ligado || !ids.size) return;
    for (const j of janelas) {
      if (itens[j.userId] || pedindo.current.has(j.userId) || !ids.has(j.userId)) continue;
      pedindo.current.add(j.userId);
      void buscarItem(j.userId)
        .then((item) => { if (!item) { setErro("Não consegui reabrir a conversa. Clique na foto para tentar de novo."); setJanelas((js) => fecharJanela(js, j.userId)); } })
        .finally(() => pedindo.current.delete(j.userId));
    }
  }, [janelas, itens, ligado, ids, buscarItem]);

  const abrir = useCallback(async (userId: string) => {
    if (!ligado) return;
    setErro(null);
    setJanelas((js) => abrirJanela(js, userId));
    if (itens[userId]) return;
    const item = await buscarItem(userId);
    if (!item) { setErro("Não consegui abrir a conversa agora. Tente de novo."); setJanelas((js) => fecharJanela(js, userId)); }
  }, [ligado, itens, buscarItem]);

  return {
    gente, eu, online, ligado, naoLidas, janelas, itens, erro, abrir,
    alternar: useCallback((u: string) => setJanelas((js) => alternarJanela(js, u)), []),
    minimizar: useCallback((u: string) => setJanelas((js) => minimizarJanela(js, u)), []),
    fechar: useCallback((u: string) => { tocar(u); fechadaCom.current[u] = naoLidasRef.current[u] ?? 0; setJanelas((js) => fecharJanela(js, u)); }, [tocar]),
    lida: useCallback((u: string) => { tocar(u); setNaoLidas((n) => (n[u] ? { ...n, [u]: 0 } : n)); }, [tocar]),
    naTela: useCallback((us: readonly string[]) => { naTelaRef.current = new Set(us); }, []),
  };
}

function safeGet(k: string): string | null {
  try { return sessionStorage.getItem(k); } catch { return null; }
}
