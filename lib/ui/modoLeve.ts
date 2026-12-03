/**
 * Modo Leve global da interface — escolha explícita do usuário ("leve") ou ativação automática
 * apenas diante de sinais fortes (GPU por software, economia de dados, rede 2g/slow-2g ou
 * prefers-reduced-motion). Placa integrada, pouca RAM e poucos núcleos NÃO ativam no automático.
 */
import { classificarGpu, lerGpu } from "@/lib/cyber/dispositivo";

export const PREF_MODO_LEVE = "zaeon.ui.modoLeve";
export const EVT_MODO_LEVE = "zaeon:modo-leve";

export type PreferenciaModoLeve = "auto" | "leve" | "cheio";

export type SinaisModoLeve = {
  preferencia?: PreferenciaModoLeve | string | null;
  gpu?: string;
  saveData?: boolean;
  effectiveType?: string;
  reducedMotion?: boolean;
  /** mantidos opcionais no tipo para testes confirmarem que não disparam o automático */
  memoriaGB?: number;
  nucleos?: number;
};

export const lerPreferenciaModoLeve = (v: string | null | undefined): PreferenciaModoLeve =>
  v === "leve" || v === "cheio" ? v : "auto";

/** Função pura: decide se o Modo Leve está ativo para o conjunto de sinais informado. */
export function detectarModoLeve(s: SinaisModoLeve): boolean {
  const pref = lerPreferenciaModoLeve(s.preferencia);
  if (pref === "leve") return true;
  if (pref === "cheio") return false;
  if (classificarGpu(s.gpu) === "software") return true;
  if (s.saveData === true) return true;
  if (s.effectiveType === "slow-2g" || s.effectiveType === "2g") return true;
  if (s.reducedMotion === true) return true;
  return false;
}

let gpuLida = false;
let gpuCache: string | undefined;

/** Lê o nome da placa de vídeo (WebGL) no máximo uma vez por aba. */
export function lerGpuUmaVez(): string | undefined {
  if (gpuLida) return gpuCache;
  gpuLida = true;
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) {
    gpuCache = undefined;
    return gpuCache;
  }
  gpuCache = lerGpu();
  return gpuCache;
}

/** Apenas para testes unitários. */
export function _resetarCacheGpuModoLeve(): void {
  gpuLida = false;
  gpuCache = undefined;
}

export function lerPreferenciaModoLeveSalva(): PreferenciaModoLeve {
  if (typeof window === "undefined") return "auto";
  try {
    return lerPreferenciaModoLeve(window.localStorage.getItem(PREF_MODO_LEVE));
  } catch {
    return "auto";
  }
}

export function salvarPreferenciaModoLeve(pref: PreferenciaModoLeve): void {
  if (typeof window === "undefined") return;
  try {
    if (pref === "auto") window.localStorage.removeItem(PREF_MODO_LEVE);
    else window.localStorage.setItem(PREF_MODO_LEVE, pref);
  } catch {
    /* sem storage */
  }
  window.dispatchEvent(new Event(EVT_MODO_LEVE));
}

type NetInfo = {
  saveData?: boolean;
  effectiveType?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
};

export function lerConexaoNavegador(): NetInfo | undefined {
  if (typeof navigator === "undefined") return undefined;
  return (navigator as Navigator & { connection?: NetInfo }).connection;
}

export function lerSinaisModoLeve(): SinaisModoLeve {
  const conn = lerConexaoNavegador();
  const reducedMotion =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
  return {
    preferencia: lerPreferenciaModoLeveSalva(),
    gpu: lerGpuUmaVez(),
    saveData: conn?.saveData,
    effectiveType: conn?.effectiveType,
    reducedMotion,
  };
}

export function modoLeveAtivo(): boolean {
  if (typeof window === "undefined") return false;
  return detectarModoLeve(lerSinaisModoLeve());
}
