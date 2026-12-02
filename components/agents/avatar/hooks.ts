"use client";

/**
 * Hooks do avatar vivo: manifestos (1 fetch por página), ambiente (reduced-motion / celular),
 * vaga no orçamento de vida, visibilidade (lazy-load) e o "sorriso rápido ao concluir".
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { normalizarManifest, type AvatarManifest, type SinalAvatar } from "@/lib/avatars/estados";
import { criarOrcamento } from "@/lib/avatars/vida";
import { assinarPresenca, definirPresenca, lerPresenca, type Presenca } from "@/lib/avatars/presenca";
import { getNivel, getTTSState, subscribe as assinarTTS, subscribeNivel } from "@/lib/voice/ttsController";
import { useModoLeve } from "@/lib/ui/useModoLeve";

// ─── manifestos ─────────────────────────────────────────────────────────────

type Mapa = Record<string, AvatarManifest>;
let promessa: Promise<Mapa> | null = null;
let cache: Mapa | null = null;

function parseMapa(j: unknown): Mapa {
  const out: Mapa = {};
  const agentes = (j as { agentes?: Record<string, unknown> } | null)?.agentes;
  if (!agentes || typeof agentes !== "object") return out;
  for (const raw of Object.values(agentes)) {
    const m = normalizarManifest(raw);
    if (m) out[m.agentId] = m;
  }
  return out;
}

/** API (estáticos + gerados no admin) → se cair, o index estático. Nunca rejeita. */
export function carregarManifestos(): Promise<Mapa> {
  if (!promessa) {
    const pegar = (u: string) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
    promessa = pegar("/api/agents/avatars")
      .catch(() => pegar("/avatars/index.json"))
      .then(parseMapa)
      .catch(() => ({}))
      .then((m) => (cache = m));
  }
  return promessa;
}

/** Depois de salvar um avatar no admin: a próxima leitura busca de novo. */
export function invalidarManifestos(): void { promessa = null; cache = null; }

export function useManifesto(agentId: string | undefined | null): AvatarManifest | null {
  const id = agentId?.toLowerCase() ?? "";
  const [m, setM] = useState<AvatarManifest | null>(() => (id && cache?.[id]) || null);
  useEffect(() => {
    if (!id) { setM(null); return; }
    let vivo = true;
    void carregarManifestos().then((mapa) => { if (vivo) setM(mapa[id] ?? null); });
    return () => { vivo = false; };
  }, [id]);
  return m;
}

// ─── ambiente ───────────────────────────────────────────────────────────────

const Q_REDUZIDO = "(prefers-reduced-motion: reduce)";
const Q_LITE = "(max-width: 767px), (pointer: coarse)";

/** `reduzido` = prefers-reduced-motion; `lite` = celular/toque/economia de dados. SSR → ambos false. */
export function useAmbienteAvatar(): { reduzido: boolean; lite: boolean } {
  const modoLeve = useModoLeve();
  const [amb, setAmb] = useState({ reduzido: false, lite: false });
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const r = window.matchMedia(Q_REDUZIDO);
    const l = window.matchMedia(Q_LITE);
    const saveData = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const sync = () => setAmb({ reduzido: r.matches, lite: l.matches || saveData });
    sync();
    r.addEventListener("change", sync);
    l.addEventListener("change", sync);
    return () => { r.removeEventListener("change", sync); l.removeEventListener("change", sync); };
  }, []);
  return modoLeve ? { reduzido: true, lite: true } : amb;
}

// ─── orçamento de vida (singleton da página) ────────────────────────────────

const orcamento = criarOrcamento(2);
let seqId = 0;

/** Pede vaga com `prioridade` (0 = não pede). Devolve se ESTE avatar está vivo agora. */
export function useVaga(prioridade: number, lite: boolean): boolean {
  const idRef = useRef<string>("");
  if (!idRef.current) idRef.current = `av${++seqId}`;
  const [vivo, setVivo] = useState(false);
  useEffect(() => { orcamento.setMax(lite ? 1 : 2); }, [lite]);
  useEffect(() => {
    const id = idRef.current;
    if (prioridade <= 0) { orcamento.soltar(id); setVivo(false); return; }
    orcamento.pedir(id, prioridade, setVivo);
  }, [prioridade]);
  useEffect(() => () => orcamento.soltar(idRef.current), []);
  return vivo;
}

// ─── visibilidade ───────────────────────────────────────────────────────────

/** Entrou (ou está a 120px de entrar) na viewport. Sem IntersectionObserver → true. */
export function useNaTela(ref: RefObject<Element | null>): boolean {
  const [na, setNa] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setNa(true); return; }
    const io = new IntersectionObserver(([e]) => setNa(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return na;
}

// ─── sorriso ao concluir ────────────────────────────────────────────────────

export const SORRISO_MS = 1600;

/**
 * O consumidor só diz pensando/falando/idle; quando sai de pensando/falando direto pra idle
 * (= terminou bem), o avatar sorri por SORRISO_MS. Erro não sorri.
 */
export function useSinalComSorriso(sinal: SinalAvatar): SinalAvatar {
  const anterior = useRef<SinalAvatar>(sinal);
  const [sorrindo, setSorrindo] = useState(false);
  useEffect(() => {
    const antes = anterior.current;
    anterior.current = sinal;
    if (sinal === "idle" && (antes === "falando" || antes === "pensando")) {
      setSorrindo(true);
      const t = setTimeout(() => setSorrindo(false), SORRISO_MS);
      return () => clearTimeout(t);
    }
    setSorrindo(false);
  }, [sinal]);
  return sorrindo ? "feliz" : sinal;
}

// ─── presença (o rosto espelha o chat) ──────────────────────────────────────

const SEM_PRESENCA: Presenca = { sinal: "idle", boca: null };

/** Estado compartilhado do agente (lib/avatars/presenca.ts). Sem id → idle. */
export function usePresenca(agentId: string | null | undefined): Presenca {
  const id = agentId ?? "";
  const assinar = useCallback((f: () => void) => (id ? assinarPresenca(id, f) : () => {}), [id]);
  const ler = useCallback(() => (id ? lerPresenca(id) : SEM_PRESENCA), [id]);
  return useSyncExternalStore(assinar, ler, () => SEM_PRESENCA);
}

/**
 * MODO VOZ: a voz do app (ttsController — ler resposta, pesquisa, PDF, bloco do Studio) está
 * tocando? `falando` = áudio saindo (não conta a síntese carregando); `boca` = volume medido
 * (null = sem medida → boca sorteada).
 */
export function useVozDoApp(): { falando: boolean; boca: number | null } {
  const tts = useSyncExternalStore(
    useCallback((f: () => void) => assinarTTS(() => f()), []),
    getTTSState,
    () => ({ speaking: false, loading: false, text: null }),
  );
  const boca = useSyncExternalStore(subscribeNivel, getNivel, () => null);
  return { falando: tts.speaking && !tts.loading, boca };
}

/**
 * O chat publica o que está fazendo; todos os rostos do agente seguem. Se a VOZ do app estiver
 * tocando, o agente está falando com essa voz (a boca segue o volume). Devolve o estado EFETIVO
 * do rosto ({ sinal, boca }) pra quem desenha a conversa. Ao desmontar (saiu da sala) volta pro
 * idle — rosto nenhum fica "falando" sozinho.
 */
export function usePublicarPresenca(agentId: string, sinal: SinalAvatar): { sinal: SinalAvatar; boca: number | null } {
  const voz = useVozDoApp();
  const efetivo = voz.falando ? { sinal: "falando" as SinalAvatar, boca: voz.boca } : { sinal, boca: null };
  useEffect(() => { definirPresenca(agentId, efetivo); }, [agentId, efetivo.sinal, efetivo.boca]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => definirPresenca(agentId, { sinal: "idle", boca: null }), [agentId]);
  return efetivo;
}

// ─── fala ao chegar a resposta ──────────────────────────────────────────────

/** Quanto ela "fala" uma resposta que chegou inteira: ~110 ms por palavra, entre 1,4 s e 6 s. */
export const duracaoFala = (texto: string) => Math.min(6000, Math.max(1400, (texto.trim().split(/\s+/).filter(Boolean).length || 1) * 110));

/**
 * A resposta tem que vir COM ela falando. Se o turno pulou direto de "pensando" pro fim (resposta
 * estruturada que chega inteira, sem stream), devolve "falando" por `duracaoFala(texto)` — e só
 * depois o idle (que dispara o sorriso). Erro ou nova pergunta interrompem.
 */
export function useFalaAoChegar(sinal: SinalAvatar, textoResposta: string): SinalAvatar {
  const anterior = useRef<SinalAvatar>(sinal);
  const texto = useRef(textoResposta);
  texto.current = textoResposta;
  const [falandoAte, setFalandoAte] = useState(0);
  useEffect(() => {
    const antes = anterior.current;
    anterior.current = sinal;
    if (antes === "pensando" && (sinal === "idle" || sinal === "ouvindo")) {
      const ms = duracaoFala(texto.current);
      setFalandoAte(Date.now() + ms);
      const t = setTimeout(() => setFalandoAte(0), ms);
      return () => clearTimeout(t);
    }
    if (sinal === "pensando" || sinal === "erro" || sinal === "falando") setFalandoAte(0);
  }, [sinal]);
  return falandoAte > 0 && (sinal === "idle" || sinal === "ouvindo") ? "falando" : sinal;
}
