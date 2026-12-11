"use client";
/**
 * useConselho — o Conselho do estudo AO VIVO (C7): 1 GET (/api/estudo/[id]/conselho) + os 5 eventos K5 no canal de
 * presença do estudo (lib/conselho/wire). `reduzir` é PURO (os testes e a prévia /zz-conselho usam direto).
 * Fala cortada no fio (10 KB do Pusher) → 1 GET do nó para o texto inteiro. Só liga com `recursos.conselho`.
 */
import { useCallback, useEffect, useReducer, useRef } from "react";
import type { EstadoAgente } from "@/lib/canal/estadoAgente";
import { normalizarEstado } from "@/lib/canal/estadoAgente";
import { canalDoEstudo } from "@/lib/estudo/gente";
import type { ValorVoto } from "@/lib/reuniao/voto";
import type { NoVisto } from "@/lib/conselho/server";
import { EV_CONSELHO_ESTADO, EV_CONSELHO_FALA, EV_CONSELHO_NO, EV_CONSELHO_RECADO, EV_CONSELHO_VOTO, type WireEstado, type WireFala, type WireNo, type WireRecado, type WireVoto } from "@/lib/conselho/wire";

export type Rosto = { agentKey: string; nome: string; avatar: string | null; papel?: string; rotulo?: string };
export type PadrinhoVisto = Rosto & { silenciado: boolean; ultimoRecado: string | null };
export type EstadoConselho = {
  carregado: boolean; eu: string | null; papel: string | null;
  conselho: { estado: string; ciclo: number; nivelAtual: number; pi: Rosto; membros: Rosto[] } | null;
  nos: NoVisto[];
  agentes: Record<string, { estado: EstadoAgente; frase: string }>;
  fala: WireFala | null;
  votos: Record<string, Record<string, ValorVoto>>;
  padrinho: PadrinhoVisto | null;
};
export const VAZIO: EstadoConselho = { carregado: false, eu: null, papel: null, conselho: null, nos: [], agentes: {}, fala: null, votos: {}, padrinho: null };

export type Acao =
  | { t: "leitura"; d: unknown } | { t: "estado"; p: WireEstado } | { t: "fala"; p: WireFala }
  | { t: "fala-inteira"; noId: string; quem: string; rodada: number; texto: string }
  | { t: "voto"; p: WireVoto } | { t: "no"; p: WireNo } | { t: "recado"; p: WireRecado } | { t: "recado-meu"; texto: string };

const rosto = (x: any): Rosto => ({
  agentKey: String(x?.agentKey ?? ""), nome: String(x?.nome ?? x?.agentKey ?? ""), avatar: typeof x?.avatar === "string" ? x.avatar : null,
  ...(typeof x?.papel === "string" ? { papel: x.papel } : {}), ...(typeof x?.rotulo === "string" ? { rotulo: x.rotulo } : {}),
});
const VALORES = new Set(["aprova", "ressalva", "bloqueia"]);

export function reduzir(s: EstadoConselho, a: Acao): EstadoConselho {
  switch (a.t) {
    case "leitura": {
      const d = a.d as any, c = d?.conselho;
      const nos: NoVisto[] = Array.isArray(d?.nos) ? d.nos : [];
      // os votos já gravados nos registros entram no placar (quem abre depois vê o mesmo que quem assistiu)
      const votos = { ...s.votos };
      for (const n of nos) if (n.registro?.votos?.length) votos[n.id] = Object.fromEntries(n.registro.votos.map((v) => [v.agentKey, v.valor]));
      return {
        ...s, carregado: true, eu: typeof d?.eu === "string" ? d.eu : s.eu, papel: typeof d?.papel === "string" ? d.papel : null,
        conselho: c ? { estado: String(c.estado ?? ""), ciclo: Number(c.ciclo) || 1, nivelAtual: Number(c.nivelAtual) || 0, pi: rosto(c.pi), membros: Array.isArray(c.membros) ? c.membros.map(rosto) : [] } : null,
        nos, votos,
        padrinho: d?.padrinho?.agentKey ? { ...rosto(d.padrinho), silenciado: d.padrinho.silenciado === true, ultimoRecado: typeof d.padrinho.ultimoRecado === "string" ? d.padrinho.ultimoRecado : null } : null,
      };
    }
    case "estado":
      if (!a.p?.agentKey) return s;
      return { ...s, agentes: { ...s.agentes, [a.p.agentKey]: { estado: normalizarEstado(a.p.estado), frase: String(a.p.frase ?? "") } } };
    case "fala":
      return a.p?.noId && typeof a.p.texto === "string" ? { ...s, fala: a.p } : s;
    case "fala-inteira":
      return s.fala && s.fala.noId === a.noId && s.fala.quem === a.quem && s.fala.rodada === a.rodada ? { ...s, fala: { ...s.fala, texto: a.texto, cortada: undefined } } : s;
    case "voto":
      if (!a.p?.noId || !a.p.agentKey || !VALORES.has(a.p.valor)) return s;
      return { ...s, votos: { ...s.votos, [a.p.noId]: { ...s.votos[a.p.noId], [a.p.agentKey]: a.p.valor } } };
    case "no": {
      const p = a.p; if (!p?.noId) return s;
      const tem = s.nos.some((n) => n.id === p.noId);
      const nos = tem ? s.nos.map((n) => (n.id === p.noId ? { ...n, estado: p.estado } : n))
        : [...s.nos, { id: p.noId, ciclo: p.ciclo, nivel: p.nivel, estado: p.estado, titulo: "", perguntas: [], opcoes: [], registro: null, encerradaPor: null, ataArquivoId: null, atualizadoEm: 0 }];
      // decidiu: ninguém mais está falando naquele nó
      const fim = p.estado !== "debatendo" && p.estado !== "aberto";
      return {
        ...s, nos, fala: fim && s.fala?.noId === p.noId ? null : s.fala,
        agentes: fim ? Object.fromEntries(Object.entries(s.agentes).map(([k, v]) => [k, { ...v, estado: "ocioso" as const }])) : s.agentes,
        conselho: s.conselho && p.estado === "debatendo" ? { ...s.conselho, nivelAtual: p.nivel, ciclo: p.ciclo } : s.conselho,
      };
    }
    case "recado":
      // A3/A6: o evento não leva o texto (o canal é de todos); quem recebe relê o próprio GET (ver o hook)
      return s;
    case "recado-meu": // só a prévia usa: na tela de verdade o texto vem do GET de quem recebe
      return s.padrinho ? { ...s, padrinho: { ...s.padrinho, ultimoRecado: a.texto } } : s;
  }
}

/** o placar do nó: quantos aprovam, têm ressalva e bloqueiam */
export function placar(votos: Record<string, ValorVoto> | undefined): Record<ValorVoto, number> {
  const p = { aprova: 0, ressalva: 0, bloqueia: 0 };
  for (const v of Object.values(votos ?? {})) if (v in p) p[v]++;
  return p;
}
/** o nó em debate agora (ou o último do ciclo atual) */
export function noAtual(s: Pick<EstadoConselho, "conselho" | "nos">): NoVisto | null {
  const ciclo = s.conselho?.ciclo ?? 1, doCiclo = s.nos.filter((n) => n.ciclo === ciclo);
  return doCiclo.find((n) => n.estado === "debatendo") ?? doCiclo.find((n) => n.estado === "aberto") ?? doCiclo[doCiclo.length - 1] ?? null;
}

export type Assinar = (estudoId: string, ao: (evento: string, payload: unknown) => void) => () => void;
const assinarPusher: Assinar = (estudoId, ao) => {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return () => undefined;
  let vivo = true, p: { subscribe(n: string): any; disconnect(): void } | null = null;
  void import("pusher-js").then(({ default: Pusher }) => {
    if (!vivo) return;
    p = new Pusher(key, { cluster, channelAuthorization: { endpoint: `/api/estudo/${estudoId}/pusher-auth`, transport: "ajax" } });
    const ch = p.subscribe(canalDoEstudo(estudoId));
    for (const ev of [EV_CONSELHO_ESTADO, EV_CONSELHO_FALA, EV_CONSELHO_VOTO, EV_CONSELHO_NO, EV_CONSELHO_RECADO]) ch.bind(ev, (x: unknown) => { if (vivo) ao(ev, x); });
  }).catch(() => undefined);
  return () => { vivo = false; p?.disconnect(); };
};

export function useConselho(estudoId: string | null, o: { ligado: boolean; assinar?: Assinar } = { ligado: false }) {
  const [estado, dispatch] = useReducer(reduzir, VAZIO);
  const assinar = o.assinar ?? assinarPusher;
  const pedidos = useRef(new Set<string>());
  const ativo = !!estudoId && o.ligado;
  const eu = useRef<string | null>(null);
  eu.current = estado.eu;

  const recarregar = useCallback(async () => {
    if (!estudoId) return;
    const r = await fetch(`/api/estudo/${estudoId}/conselho`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return;
    dispatch({ t: "leitura", d: await r.json().catch(() => null) });
  }, [estudoId]);

  useEffect(() => { if (ativo) void recarregar(); }, [ativo, recarregar]);
  useEffect(() => {
    if (!ativo || !estudoId) return;
    return assinar(estudoId, (ev, x) => {
      if (ev === EV_CONSELHO_ESTADO) dispatch({ t: "estado", p: x as WireEstado });
      else if (ev === EV_CONSELHO_VOTO) dispatch({ t: "voto", p: x as WireVoto });
      else if (ev === EV_CONSELHO_RECADO) { if ((x as WireRecado)?.paraUserId && (x as WireRecado).paraUserId === eu.current) void recarregar(); }
      else if (ev === EV_CONSELHO_NO) { dispatch({ t: "no", p: x as WireNo }); void recarregar(); }
      else if (ev === EV_CONSELHO_FALA) {
        const f = x as WireFala; dispatch({ t: "fala", p: f });
        const chave = `${f?.noId}:${f?.quem}:${f?.rodada}`;
        if (!f?.cortada || pedidos.current.has(chave)) return;
        pedidos.current.add(chave); // 1 GET por fala cortada
        void fetch(`/api/estudo/${estudoId}/conselho/no/${f.noId}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
          const falas: { quem: string; rodada: number; texto: string }[] = Array.isArray(d?.falas) ? d.falas : [];
          const inteira = [...falas].reverse().find((y) => y.quem === f.quem && y.rodada === f.rodada);
          if (inteira) dispatch({ t: "fala-inteira", noId: f.noId, quem: f.quem, rodada: f.rodada, texto: inteira.texto });
        }).catch(() => undefined);
      }
    });
  }, [ativo, estudoId, assinar, recarregar]);

  return { estado, recarregar, dispatch };
}
