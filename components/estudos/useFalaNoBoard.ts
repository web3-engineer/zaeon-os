"use client";
/**
 * useFalaNoBoard — FALAR no board compartilhado de estudos: a conversa (o que cada um escreve vira BALÃO no cursor e no
 * rosto de quem falou, e fica no histórico) e a VOZ ao vivo (a malha WebRTC do cyberespaço, components/cyber/Voz, com o
 * signaling repassado pelo servidor — sem eventos de cliente do Pusher).
 * Assina, com o auth do board (/api/estudos/board/:id/pusher-auth):
 *   presence-estudos-<board>          → eventos "fala" e "voz" (o mesmo canal da presença e dos cursores)
 *   private-estudos-<board>-<eu>      → a minha caixa de voz (evento "rtc")
 * Sem Pusher (ou com ele caído): a conversa RELÊ o histórico a cada 5 s com a aba à vista, e o que é novo dos outros
 * vira balão; com o Pusher no ar, relê a cada 30 s (reserva contra aviso ao vivo que não chegou). Sem voz sem Pusher.
 * Regras da voz (revisão do #924): só quem está no áudio negocia; quem não tem microfone entra pra OUVIR; até 5 pessoas
 * no áudio (a malha é de ≤ 4 conexões por pessoa); sair do board no meio da entrada cancela a entrada.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { EV_FALA, EV_RTC_BOARD, EV_VOZ_BOARD, caixaDoBoard, type FalaWire } from "@/lib/estudos/falaBoard";
import { comEventoVoz, comMensagem, criarLote, semPessoa, vivos, type Baloes, type EstadoVoz, type EventoVoz } from "@/lib/coletivo/baloes";
import type { VozHandle } from "@/components/cyber/Voz";

const H = { "Content-Type": "application/json" };
const MAX_HISTORICO = 80;
/** a malha de voz: cada um conecta com os outros — até 4 conexões, ou seja, 5 pessoas no áudio */
export const MAX_NO_AUDIO = 5;
/** sinal de quem ainda não apareceu como "no áudio" (o aviso pode chegar depois da oferta): espera um pouco */
const ESPERA_SINAL_MS = 5_000;
const VOZ_VAZIA: EstadoVoz = { naVoz: [], mic: [] };
/** releitura da conversa: sem tempo real (igual ao board, useBoardEstudos) e, com ele, a reserva */
export const RELER_SEM_TEMPO_REAL_MS = 5_000;
export const RELER_COM_TEMPO_REAL_MS = 30_000;
/** a releitura desiste depois disso (a próxima volta tenta de novo) */
export const RELER_PRAZO_MS = 10_000;
const comPrazo = (ms: number): AbortSignal | undefined => (typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(ms) : undefined);
/** fala relida que vira balão: só a recente (a antiga entra só no histórico) */
const BALAO_RELIDO_MS = 60_000;

export type FalaNoBoard = {
  aoVivo: boolean;
  falas: FalaWire[];
  /** o histórico não carregou (a conversa pode ter mensagens que não estão aparecendo) */
  erroHistorico: boolean;
  recarregarHistorico(): void;
  baloes: Baloes;
  voz: EstadoVoz;
  euNaVoz: boolean;
  meuMic: boolean;
  /** entrou no áudio sem microfone: só ouve */
  soOuvindo: boolean;
  entrandoNoAudio: boolean;
  erroVoz: string | null;
  audios: Record<string, MediaStream>;
  falar(texto: string): Promise<boolean>;
  entrarAudio(): Promise<void>;
  sairAudio(): void;
  alternarMic(): Promise<void>;
};

/** junta o histórico (do servidor) com o que já chegou ao vivo enquanto ele vinha — sem repetir, em ordem */
export function juntarFalas(historico: FalaWire[], aoVivo: FalaWire[]): FalaWire[] {
  const vistos = new Set(historico.map((f) => f.id));
  return [...historico, ...aoVivo.filter((f) => !vistos.has(f.id))].sort((a, b) => a.em.localeCompare(b.em)).slice(-MAX_HISTORICO);
}

/** da releitura: o que é NOVO (não estava na tela), dos OUTROS e recente — isso vira balão como se tivesse chegado ao vivo */
export function novasDosOutros(relidas: FalaWire[], naTela: FalaWire[], euId: string | null, agora: number): FalaWire[] {
  const vistos = new Set(naTela.map((f) => f.id));
  return relidas.filter((f) => !vistos.has(f.id) && f.userId !== euId && agora - Date.parse(f.em) < BALAO_RELIDO_MS);
}

export function useFalaNoBoard(o: { boardId: string | null; euId: string | null; euNome: string }): FalaNoBoard {
  const [aoVivo, setAoVivo] = useState(false);
  const [falas, setFalas] = useState<FalaWire[]>([]);
  const [erroHistorico, setErroHistorico] = useState(false);
  const [tentativaHistorico, setTentativaHistorico] = useState(0);
  const [baloes, setBaloes] = useState<Baloes>({});
  const [voz, setVoz] = useState<EstadoVoz>(VOZ_VAZIA);
  const [euNaVoz, setEuNaVoz] = useState(false);
  const [meuMic, setMeuMic] = useState(false);
  const [soOuvindo, setSoOuvindo] = useState(false);
  const [entrandoNoAudio, setEntrando] = useState(false);
  const [erroVoz, setErroVoz] = useState<string | null>(null);
  const [audios, setAudios] = useState<Record<string, MediaStream>>({});
  const [online, setOnline] = useState<Set<string>>(new Set());
  /** o Pusher não está entregando (sem chave, assinatura negada, conexão caída): a conversa relê mais amiúde */
  const [semTempoReal, setSemTempoReal] = useState(true);
  /** o histórico já chegou uma vez: antes disso, a releitura não roda (senão o histórico inteiro viraria balão) */
  const historicoPronto = useRef(false);
  const falasRef = useRef<FalaWire[]>([]);

  const vozRef = useRef<VozHandle | null>(null);
  /** sobe a cada troca de board/saída: uma entrada no áudio que ainda estava em curso vê que mudou e se desfaz */
  const geracao = useRef(0);
  /** saindo do áudio: o "microfone fechado" do dispose não pode publicar "estou no áudio" depois do "saí" */
  const saindo = useRef(false);
  const ouvintesRtc = useRef(new Set<(from: string, data: unknown) => void>());
  const esperando = useRef(new Map<string, { itens: unknown[]; ate: number }>());
  const euNaVozRef = useRef(false), meuMicRef = useRef(false), vozEstado = useRef(voz), onlineRef = useRef(online);
  euNaVozRef.current = euNaVoz; meuMicRef.current = meuMic; vozEstado.current = voz; onlineRef.current = online; falasRef.current = falas;

  const chegou = useCallback((f: FalaWire) => {
    setFalas((fs) => juntarFalas(fs, [f]));
    setBaloes((b) => comMensagem(b, { autorTipo: "humano", autorId: f.userId, autorNome: f.nome, texto: f.texto }, Date.now()));
  }, []);

  const avisarVoz = useCallback((on: boolean, mic: boolean, eco = false) => {
    if (!o.boardId) return Promise.resolve(undefined);
    return fetch(`/api/estudos/board/${o.boardId}/voz`, { method: "POST", headers: H, body: JSON.stringify({ on, mic, eco }) }).catch(() => undefined);
  }, [o.boardId]);

  /** entrega o sinal à malha (só quem está no áudio negocia comigo) */
  const entregar = useCallback((from: string, itens: unknown[]) => {
    for (const item of itens) for (const cb of ouvintesRtc.current) cb(from, item);
  }, []);

  const atualizarPares = useCallback(() => {
    const ids = vozEstado.current.naVoz.filter((id) => onlineRef.current.has(id)).slice(0, MAX_NO_AUDIO - 1);
    vozRef.current?.pares(ids);
    // quem acabou de aparecer como "no áudio" e já tinha mandado sinal: entrega o que estava esperando
    const agora = Date.now();
    for (const [from, e] of esperando.current) {
      if (e.ate < agora) esperando.current.delete(from);
      else if (vozEstado.current.naVoz.includes(from)) { esperando.current.delete(from); entregar(from, e.itens); }
    }
  }, [entregar]);
  useEffect(() => { atualizarPares(); }, [voz, online, atualizarPares]);

  // os balões somem sozinhos
  useEffect(() => {
    const t = setInterval(() => setBaloes((b) => { const v = vivos(b, Date.now()); return Object.keys(v).length === Object.keys(b).length ? b : v; }), 1_000);
    return () => clearInterval(t);
  }, []);

  // trocou de board: tudo do board anterior sai (conversa, balões, quem estava no áudio)
  useEffect(() => { setFalas([]); falasRef.current = []; historicoPronto.current = false; setBaloes({}); setVoz(VOZ_VAZIA); vozEstado.current = VOZ_VAZIA; setErroHistorico(false); }, [o.boardId]);

  // o histórico (quem chega vê o que já foi dito) — sem balão: balão é do que acontece agora. Falhou: tenta mais 1×
  useEffect(() => {
    if (!o.boardId) return;
    let vivo = true;
    let retentar: ReturnType<typeof setTimeout> | null = null;
    const ler = (ultima: boolean) => fetch(`/api/estudos/board/${o.boardId}/fala`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (!vivo) return;
        if (!Array.isArray(d?.falas)) throw new Error("formato");
        setFalas((fs) => juntarFalas(d.falas as FalaWire[], fs));
        historicoPronto.current = true;
        setErroHistorico(false);
      })
      .catch(() => {
        if (!vivo) return;
        if (ultima) setErroHistorico(true); else retentar = setTimeout(() => void ler(true), 3_000);
      });
    void ler(false);
    return () => { vivo = false; if (retentar) clearTimeout(retentar); };
  }, [o.boardId, tentativaHistorico]);
  const recarregarHistorico = useCallback(() => setTentativaHistorico((n) => n + 1), []);

  // a RELEITURA: sem tempo real, a cada 5 s (é assim que a conversa chega); com ele, a cada 30 s (reserva). Só com a
  // aba à vista; o que é novo dos outros vira balão, como se tivesse chegado ao vivo. Se o histórico falhou, ela o refaz.
  useEffect(() => {
    const boardId = o.boardId;
    if (!boardId) return;
    let vivo = true, lendo = false;
    const reler = async () => {
      if (lendo || (typeof document !== "undefined" && document.visibilityState !== "visible")) return;
      lendo = true;
      try {
        // com prazo: uma leitura que nunca volta não pode travar o `lendo` (e com ele toda releitura seguinte)
        const r = await fetch(`/api/estudos/board/${boardId}/fala`, { cache: "no-store", signal: comPrazo(RELER_PRAZO_MS) });
        const d = r.ok ? await r.json().catch(() => null) : null;
        if (!vivo || !Array.isArray(d?.falas)) return;
        const relidas = d.falas as FalaWire[];
        // o histórico ainda não tinha chegado (a 1ª leitura falhou): esta leitura É o histórico — entra sem balão
        const novas = historicoPronto.current ? novasDosOutros(relidas, falasRef.current, o.euId, Date.now()) : [];
        historicoPronto.current = true;
        setErroHistorico(false);
        setFalas((fs) => juntarFalas(relidas, fs));
        if (novas.length) setBaloes((b) => novas.reduce((acc, f) => comMensagem(acc, { autorTipo: "humano", autorId: f.userId, autorNome: f.nome, texto: f.texto }, Date.now()), b));
      } catch { /* a próxima volta tenta de novo */ } finally { lendo = false; }
    };
    const t = setInterval(() => void reler(), semTempoReal ? RELER_SEM_TEMPO_REAL_MS : RELER_COM_TEMPO_REAL_MS);
    return () => { vivo = false; clearInterval(t); };
  }, [o.boardId, o.euId, semTempoReal]);

  // ao vivo
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
    if (!key || !cluster || !o.boardId || !o.euId) return;
    let vivo = true;
    let pusher: { subscribe(n: string): any; disconnect(): void } | null = null;
    void import("pusher-js").then(({ default: Pusher }) => {
      if (!vivo) return;
      const p = new Pusher(key, { cluster, channelAuthorization: { endpoint: `/api/estudos/board/${o.boardId}/pusher-auth`, transport: "ajax" } });
      pusher = p;
      const pres = p.subscribe(`presence-estudos-${o.boardId}`) as ReturnType<typeof p.subscribe> & { members?: { each(f: (m: { id: string }) => void): void } };
      const lerMembros = () => { const ids = new Set<string>(); pres.members?.each((m) => ids.add(String(m.id))); setOnline(ids); };
      pres.bind("pusher:subscription_succeeded", () => { setAoVivo(true); setSemTempoReal(false); lerMembros(); });
      pres.bind("pusher:subscription_error", () => { setAoVivo(false); setSemTempoReal(true); });
      // a conexão caiu (rede, cota): a conversa volta a reler de 5 em 5 s até reconectar
      (p as unknown as { connection?: { bind(ev: string, f: (s: { current: string }) => void): void } }).connection?.bind("state_change", (s) => {
        if (!vivo) return;
        if (s.current === "connected") { if ((pres as { subscribed?: boolean }).subscribed) setSemTempoReal(false); }
        else setSemTempoReal(true);
      });
      // alguém chegou: quem está no áudio se anuncia de novo (o aviso "voz" não é reenviado pra quem chega depois)
      pres.bind("pusher:member_added", () => { lerMembros(); if (euNaVozRef.current) void avisarVoz(true, meuMicRef.current, true); });
      pres.bind("pusher:member_removed", (m: { id: string }) => { lerMembros(); setVoz((s) => semPessoa(s, String(m.id))); });
      pres.bind(EV_FALA, (f: FalaWire) => chegou(f));
      pres.bind(EV_VOZ_BOARD, (ev: EventoVoz) => {
        const r = comEventoVoz(vozEstado.current, ev, o.euId!, euNaVozRef.current);
        vozEstado.current = r.estado;
        setVoz(r.estado);
        if (r.responder) void avisarVoz(true, meuMicRef.current, true);
      });
      const caixa = p.subscribe(caixaDoBoard(o.boardId!, o.euId!));
      caixa.bind(EV_RTC_BOARD, (d: { from?: string; data?: unknown[] }) => {
        if (!d?.from || !Array.isArray(d.data)) return;
        if (!euNaVozRef.current) return;   // não estou no áudio: ninguém negocia comigo
        if (vozEstado.current.naVoz.includes(d.from)) { entregar(d.from, d.data); return; }
        // ainda não vi o "entrou no áudio" dele (chega por outro canal): guarda um pouco
        const e = esperando.current.get(d.from) ?? { itens: [], ate: Date.now() + ESPERA_SINAL_MS };
        e.itens.push(...d.data);
        esperando.current.set(d.from, e);
      });
    }).catch(() => { setAoVivo(false); setSemTempoReal(true); });
    return () => { vivo = false; pusher?.disconnect(); setAoVivo(false); setSemTempoReal(true); setOnline(new Set()); };
  }, [o.boardId, o.euId, chegou, avisarVoz, entregar]);

  const falar = useCallback(async (texto: string) => {
    const t = texto.trim();
    if (!t || !o.boardId) return false;
    const r = await fetch(`/api/estudos/board/${o.boardId}/fala`, { method: "POST", headers: H, body: JSON.stringify({ texto: t }) }).catch(() => null);
    if (!r?.ok) return false;
    const d = await r.json().catch(() => null);
    if (d?.fala) chegou(d.fala as FalaWire);
    return true;
  }, [o.boardId, chegou]);

  const entrarAudio = useCallback(async () => {
    if (vozRef.current || entrandoNoAudio || !o.boardId || !o.euId) return;
    const noAudio = vozEstado.current.naVoz.filter((id) => onlineRef.current.has(id)).length;
    if (noAudio >= MAX_NO_AUDIO) { setErroVoz(`O áudio do board já tem ${MAX_NO_AUDIO} pessoas (o máximo). Use a conversa por mensagem.`); return; }
    const minha = geracao.current;
    const cancelou = () => geracao.current !== minha;
    setEntrando(true); setErroVoz(null);
    try {
      const r = await fetch(`/api/estudos/board/${o.boardId}/voz`, { cache: "no-store" }).catch(() => null);
      if (cancelou()) return;
      const dados = r?.ok ? await r.json().catch(() => null) : null;
      if (!Array.isArray(dados?.ice)) { setErroVoz("Não consegui preparar o áudio agora. Tente de novo."); return; }
      const { criarVoz } = await import("@/components/cyber/Voz");
      if (cancelou()) return;
      const lote = criarLote((to, itens) => {
        void fetch(`/api/estudos/board/${o.boardId}/sinal`, { method: "POST", headers: H, body: JSON.stringify({ to, data: itens }) }).catch(() => undefined);
      });
      const v = criarVoz({
        euId: o.euId,
        canal: {
          ice: dados.ice,
          enviar: (to, data) => lote.por(to, data),
          assinar: (cb) => { ouvintesRtc.current.add(cb); return () => { ouvintesRtc.current.delete(cb); lote.parar(); }; },
          fala: (on) => { if (!saindo.current) void avisarVoz(true, on); },
        },
        aoAudio: (userId, stream) => setAudios((a) => { const n = { ...a }; if (stream) n[userId] = stream; else delete n[userId]; return n; }),
        aoErro: setErroVoz,
      });
      // sem microfone (negado/sem aparelho): entra pra OUVIR — quem tem microfone abre a conexão comigo
      const comMicrofone = await v.preparar();
      if (cancelou()) { saindo.current = true; v.dispose(); saindo.current = false; return; }
      vozRef.current = v;
      saindo.current = false;
      setSoOuvindo(!comMicrofone);
      if (!comMicrofone) setErroVoz("Sem microfone: você está só ouvindo.");
      setEuNaVoz(true); euNaVozRef.current = true;
      await avisarVoz(true, false);
      atualizarPares();
    } finally {
      if (!cancelou()) setEntrando(false);
    }
  }, [o.boardId, o.euId, entrandoNoAudio, avisarVoz, atualizarPares]);

  const desligar = useCallback((boardId: string | null) => {
    const v = vozRef.current;
    vozRef.current = null;
    saindo.current = true;
    v?.dispose();
    esperando.current.clear();
    setEuNaVoz(false); euNaVozRef.current = false; setMeuMic(false); setSoOuvindo(false); setAudios({}); setEntrando(false);
    if (v && boardId) void fetch(`/api/estudos/board/${boardId}/voz`, { method: "POST", headers: H, body: JSON.stringify({ on: false, mic: false }), keepalive: true }).catch(() => undefined);
  }, []);

  const sairAudio = useCallback(() => { geracao.current++; desligar(o.boardId); }, [desligar, o.boardId]);

  const alternarMic = useCallback(async () => {
    const v = vozRef.current;
    if (!v) return;
    const abrir = !meuMicRef.current;
    const ok = await v.segurar(abrir);
    if (vozRef.current !== v) return;
    if (ok) { setMeuMic(abrir); setSoOuvindo(false); if (abrir) setErroVoz(null); }
    else if (abrir) { setMeuMic(false); setErroVoz("Microfone bloqueado ou indisponível — libere nas permissões do navegador."); }
  }, []);

  // trocou de board ou saiu da tela: cancela uma entrada em curso, desliga a voz e avisa
  useEffect(() => {
    const boardId = o.boardId;
    return () => { geracao.current++; desligar(boardId); };
  }, [o.boardId, desligar]);

  return {
    aoVivo, falas, erroHistorico, recarregarHistorico, baloes, voz, euNaVoz, meuMic, soOuvindo, entrandoNoAudio, erroVoz, audios,
    falar, entrarAudio, sairAudio, alternarMic,
  };
}
