"use client";
/**
 * useSalaAoVivo — a sala AO VIVO no board: quem está aqui (presença), os BALÕES DE FALA (a conversa da turma) e o
 * ÁUDIO (a malha WebRTC do cyberespaço, components/cyber/Voz, com o signaling repassado pelo servidor).
 * Um cliente Pusher só, autorizado em /api/coletivo/[id]/pusher-auth:
 *   presence-coletivo-<sala>  → online + evento "voz"
 *   private-coletivo-<sala>-<eu> → a minha caixa de voz (evento "rtc")
 *   private-canal-<canalId>   → as mensagens da turma (viram balões)
 * Sem Pusher configurado: `aoVivo` = false (sem presença/áudio); falar ainda manda a mensagem, e o meu balão aparece.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { canalChannel, EV_MENSAGEM } from "@/lib/canal/wire";
import { EV_RTC, EV_VOZ, caixaDeVoz, presencaDaSala } from "@/lib/coletivo/aoVivo";
import { comEventoVoz, comMensagem, criarLote, semPessoa, vivos, type Baloes, type EstadoVoz, type EventoVoz, type MsgTurma } from "@/lib/coletivo/baloes";
import type { VozHandle } from "@/components/cyber/Voz";

const H = { "Content-Type": "application/json" };

export type SalaAoVivo = {
  aoVivo: boolean;
  online: Set<string>;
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

export function useSalaAoVivo(o: { salaId: string; canalId: string; euId: string; euNome: string }): SalaAoVivo {
  const [aoVivo, setAoVivo] = useState(false);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [baloes, setBaloes] = useState<Baloes>({});
  const [voz, setVoz] = useState<EstadoVoz>({ naVoz: [], mic: [] });
  const [euNaVoz, setEuNaVoz] = useState(false);
  const [meuMic, setMeuMic] = useState(false);
  const [entrandoNoAudio, setEntrando] = useState(false);
  const [erroVoz, setErroVoz] = useState<string | null>(null);
  const [audios, setAudios] = useState<Record<string, MediaStream>>({});

  const vozRef = useRef<VozHandle | null>(null);
  const ouvintesRtc = useRef(new Set<(from: string, data: unknown) => void>());
  const euNaVozRef = useRef(false), meuMicRef = useRef(false), onlineRef = useRef(online), vozEstado = useRef(voz);
  euNaVozRef.current = euNaVoz; meuMicRef.current = meuMic; onlineRef.current = online; vozEstado.current = voz;

  const avisarVoz = useCallback((on: boolean, mic: boolean, eco = false) =>
    fetch(`/api/coletivo/${o.salaId}/voz`, { method: "POST", headers: H, body: JSON.stringify({ on, mic, eco }) }).catch(() => undefined), [o.salaId]);

  /** a malha de voz conecta com quem está no áudio E na sala agora */
  const atualizarPares = useCallback(() => {
    const v = vozRef.current;
    if (!v) return;
    v.pares(vozEstado.current.naVoz.filter((id) => onlineRef.current.has(id)));
  }, []);
  useEffect(() => { atualizarPares(); }, [voz, online, atualizarPares]);

  // os balões somem sozinhos
  useEffect(() => {
    const t = setInterval(() => setBaloes((b) => { const v = vivos(b, Date.now()); return Object.keys(v).length === Object.keys(b).length ? b : v; }), 1_000);
    return () => clearInterval(t);
  }, []);

  // ── Pusher: presença, caixa de voz, conversa da turma
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
    if (!key || !cluster || !o.euId || !o.canalId) return;
    let vivo = true;
    let pusher: { subscribe(n: string): any; disconnect(): void } | null = null;
    void import("pusher-js").then(({ default: Pusher }) => {
      if (!vivo) return;
      const p = new Pusher(key, { cluster, channelAuthorization: { endpoint: `/api/coletivo/${o.salaId}/pusher-auth`, transport: "ajax" } });
      pusher = p;
      // canal de presença: o pusher-js devolve um PresenceChannel (com .members), tipado como Channel
      const pres = p.subscribe(presencaDaSala(o.salaId)) as ReturnType<typeof p.subscribe> & { members?: { each(f: (m: { id: string }) => void): void } };
      const lerMembros = () => {
        const ids = new Set<string>();
        pres.members?.each?.((m: { id: string }) => ids.add(String(m.id)));
        setOnline(ids);
      };
      pres.bind("pusher:subscription_succeeded", () => { setAoVivo(true); lerMembros(); });
      pres.bind("pusher:subscription_error", () => setAoVivo(false));
      pres.bind("pusher:member_added", lerMembros);
      pres.bind("pusher:member_removed", (m: { id: string }) => { lerMembros(); setVoz((s) => semPessoa(s, String(m.id))); });
      pres.bind(EV_VOZ, (ev: EventoVoz) => {
        const r = comEventoVoz(vozEstado.current, ev, o.euId, euNaVozRef.current);
        vozEstado.current = r.estado;
        setVoz(r.estado);
        if (r.responder) void avisarVoz(true, meuMicRef.current, true);
      });
      const caixa = p.subscribe(caixaDeVoz(o.salaId, o.euId));
      caixa.bind(EV_RTC, (d: { from?: string; data?: unknown[] }) => {
        if (!d?.from || !Array.isArray(d.data)) return;
        for (const item of d.data) for (const cb of ouvintesRtc.current) cb(d.from, item);
      });
      const turma = p.subscribe(canalChannel(o.canalId));
      turma.bind(EV_MENSAGEM, (m: MsgTurma) => setBaloes((b) => comMensagem(b, m, Date.now())));
    }).catch(() => setAoVivo(false));
    return () => { vivo = false; pusher?.disconnect(); };
  }, [o.salaId, o.canalId, o.euId, avisarVoz]);

  const falar = useCallback(async (texto: string) => {
    const t = texto.trim();
    if (!t) return false;
    const r = await fetch(`/api/canal/${o.canalId}/mensagem`, { method: "POST", headers: H, body: JSON.stringify({ texto: t }) }).catch(() => null);
    if (!r?.ok) return false;
    setBaloes((b) => comMensagem(b, { autorTipo: "humano", autorId: o.euId, autorNome: o.euNome, texto: t }, Date.now()));
    return true;
  }, [o.canalId, o.euId, o.euNome]);

  const entrarAudio = useCallback(async () => {
    if (vozRef.current || entrandoNoAudio) return;
    setEntrando(true); setErroVoz(null);
    try {
      const r = await fetch(`/api/coletivo/${o.salaId}/voz`, { cache: "no-store" }).catch(() => null);
      const ice = r?.ok ? ((await r.json().catch(() => null))?.ice ?? []) : [];
      const { criarVoz } = await import("@/components/cyber/Voz");
      const lote = criarLote((to, itens) => {
        void fetch(`/api/coletivo/${o.salaId}/sinal`, { method: "POST", headers: H, body: JSON.stringify({ to, data: itens }) }).catch(() => undefined);
      });
      const v = criarVoz({
        euId: o.euId,
        canal: {
          ice,
          enviar: (to, data) => lote.por(to, data),
          assinar: (cb) => { ouvintesRtc.current.add(cb); return () => { ouvintesRtc.current.delete(cb); lote.parar(); }; },
          fala: (on) => { void avisarVoz(true, on); },
        },
        aoAudio: (userId, stream) => setAudios((a) => {
          const n = { ...a };
          if (stream) n[userId] = stream; else delete n[userId];
          return n;
        }),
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
  }, [o.salaId, o.euId, entrandoNoAudio, avisarVoz, atualizarPares]);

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

  // saiu da página: desliga a voz e avisa
  useEffect(() => () => { if (vozRef.current) { vozRef.current.dispose(); vozRef.current = null; void fetch(`/api/coletivo/${o.salaId}/voz`, { method: "POST", headers: H, body: JSON.stringify({ on: false, mic: false }), keepalive: true }).catch(() => undefined); } }, [o.salaId]);

  return { aoVivo, online, baloes, voz, euNaVoz, meuMic, entrandoNoAudio, erroVoz, audios, falar, entrarAudio, sairAudio, alternarMic };
}
