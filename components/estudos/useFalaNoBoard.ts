"use client";
/**
 * useFalaNoBoard — FALAR no board compartilhado de estudos: a conversa (o que cada um escreve vira BALÃO no cursor e no
 * rosto de quem falou, e fica no histórico) e a VOZ ao vivo (a malha WebRTC do cyberespaço, components/cyber/Voz, com o
 * signaling repassado pelo servidor — sem eventos de cliente do Pusher).
 * Assina, com o auth do board (/api/estudos/board/:id/pusher-auth):
 *   presence-estudos-<board>          → eventos "fala" e "voz" (o mesmo canal da presença e dos cursores)
 *   private-estudos-<board>-<eu>      → a minha caixa de voz (evento "rtc")
 * Sem Pusher: a conversa ainda manda e lê o histórico (sem balões dos outros ao vivo nem voz).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { EV_FALA, EV_RTC_BOARD, EV_VOZ_BOARD, caixaDoBoard, type FalaWire } from "@/lib/estudos/falaBoard";
import { comEventoVoz, comMensagem, criarLote, semPessoa, vivos, type Baloes, type EstadoVoz, type EventoVoz } from "@/lib/coletivo/baloes";
import type { VozHandle } from "@/components/cyber/Voz";

const H = { "Content-Type": "application/json" };
const MAX_HISTORICO = 80;

export type FalaNoBoard = {
  aoVivo: boolean;
  falas: FalaWire[];
  baloes: Baloes;
  voz: EstadoVoz;
  euNaVoz: boolean;
  meuMic: boolean;
  entrandoNoAudio: boolean;
  erroVoz: string | null;
  audios: Record<string, MediaStream>;
  falar(texto: string): Promise<boolean>;
  entrarAudio(): Promise<void>;
  sairAudio(): void;
  alternarMic(): Promise<void>;
};

export function useFalaNoBoard(o: { boardId: string | null; euId: string | null; euNome: string }): FalaNoBoard {
  const [aoVivo, setAoVivo] = useState(false);
  const [falas, setFalas] = useState<FalaWire[]>([]);
  const [baloes, setBaloes] = useState<Baloes>({});
  const [voz, setVoz] = useState<EstadoVoz>({ naVoz: [], mic: [] });
  const [euNaVoz, setEuNaVoz] = useState(false);
  const [meuMic, setMeuMic] = useState(false);
  const [entrandoNoAudio, setEntrando] = useState(false);
  const [erroVoz, setErroVoz] = useState<string | null>(null);
  const [audios, setAudios] = useState<Record<string, MediaStream>>({});
  const [online, setOnline] = useState<Set<string>>(new Set());

  const vozRef = useRef<VozHandle | null>(null);
  const ouvintesRtc = useRef(new Set<(from: string, data: unknown) => void>());
  const euNaVozRef = useRef(false), meuMicRef = useRef(false), vozEstado = useRef(voz), onlineRef = useRef(online);
  euNaVozRef.current = euNaVoz; meuMicRef.current = meuMic; vozEstado.current = voz; onlineRef.current = online;

  const chegou = useCallback((f: FalaWire) => {
    setFalas((fs) => (fs.some((x) => x.id === f.id) ? fs : [...fs, f].slice(-MAX_HISTORICO)));
    setBaloes((b) => comMensagem(b, { autorTipo: "humano", autorId: f.userId, autorNome: f.nome, texto: f.texto }, Date.now()));
  }, []);

  const avisarVoz = useCallback((on: boolean, mic: boolean, eco = false) => {
    if (!o.boardId) return Promise.resolve(undefined);
    return fetch(`/api/estudos/board/${o.boardId}/voz`, { method: "POST", headers: H, body: JSON.stringify({ on, mic, eco }) }).catch(() => undefined);
  }, [o.boardId]);

  const atualizarPares = useCallback(() => {
    vozRef.current?.pares(vozEstado.current.naVoz.filter((id) => onlineRef.current.has(id)));
  }, []);
  useEffect(() => { atualizarPares(); }, [voz, online, atualizarPares]);

  // os balões somem sozinhos
  useEffect(() => {
    const t = setInterval(() => setBaloes((b) => { const v = vivos(b, Date.now()); return Object.keys(v).length === Object.keys(b).length ? b : v; }), 1_000);
    return () => clearInterval(t);
  }, []);

  // o histórico (quem chega vê o que já foi dito) — sem balão: balão é do que acontece agora
  useEffect(() => {
    if (!o.boardId) return;
    let vivo = true;
    setFalas([]); setBaloes({});
    fetch(`/api/estudos/board/${o.boardId}/fala`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && Array.isArray(d?.falas)) setFalas(d.falas); })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, [o.boardId]);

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
      pres.bind("pusher:subscription_succeeded", () => { setAoVivo(true); lerMembros(); });
      pres.bind("pusher:subscription_error", () => setAoVivo(false));
      pres.bind("pusher:member_added", lerMembros);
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
        for (const item of d.data) for (const cb of ouvintesRtc.current) cb(d.from, item);
      });
    }).catch(() => setAoVivo(false));
    return () => { vivo = false; pusher?.disconnect(); setAoVivo(false); setOnline(new Set()); };
  }, [o.boardId, o.euId, chegou, avisarVoz]);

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
    setEntrando(true); setErroVoz(null);
    try {
      const r = await fetch(`/api/estudos/board/${o.boardId}/voz`, { cache: "no-store" }).catch(() => null);
      const ice = r?.ok ? ((await r.json().catch(() => null))?.ice ?? []) : [];
      const { criarVoz } = await import("@/components/cyber/Voz");
      const lote = criarLote((to, itens) => {
        void fetch(`/api/estudos/board/${o.boardId}/sinal`, { method: "POST", headers: H, body: JSON.stringify({ to, data: itens }) }).catch(() => undefined);
      });
      const v = criarVoz({
        euId: o.euId,
        canal: {
          ice,
          enviar: (to, data) => lote.por(to, data),
          assinar: (cb) => { ouvintesRtc.current.add(cb); return () => { ouvintesRtc.current.delete(cb); lote.parar(); }; },
          fala: (on) => { void avisarVoz(true, on); },
        },
        aoAudio: (userId, stream) => setAudios((a) => { const n = { ...a }; if (stream) n[userId] = stream; else delete n[userId]; return n; }),
        aoErro: setErroVoz,
      });
      if (!(await v.preparar())) { v.dispose(); return; }
      vozRef.current = v;
      setEuNaVoz(true); euNaVozRef.current = true;
      await avisarVoz(true, false);
      atualizarPares();
    } finally {
      setEntrando(false);
    }
  }, [o.boardId, o.euId, entrandoNoAudio, avisarVoz, atualizarPares]);

  const sairAudio = useCallback(() => {
    vozRef.current?.dispose();
    vozRef.current = null;
    setEuNaVoz(false); setMeuMic(false); setAudios({});
    void avisarVoz(false, false);
  }, [avisarVoz]);

  const alternarMic = useCallback(async () => {
    const v = vozRef.current;
    if (!v) return;
    const abrir = !meuMicRef.current;
    setMeuMic(abrir);
    await v.segurar(abrir);
  }, []);

  // trocou de board ou saiu da tela: desliga a voz e avisa
  useEffect(() => () => {
    if (!vozRef.current) return;
    vozRef.current.dispose(); vozRef.current = null;
    setEuNaVoz(false); setMeuMic(false); setAudios({});
    if (o.boardId) void fetch(`/api/estudos/board/${o.boardId}/voz`, { method: "POST", headers: H, body: JSON.stringify({ on: false, mic: false }), keepalive: true }).catch(() => undefined);
  }, [o.boardId]);

  return { aoVivo, falas, baloes, voz, euNaVoz, meuMic, entrandoNoAudio, erroVoz, audios, falar, entrarAudio, sairAudio, alternarMic };
}
