/**
 * lib/leitor/educado.ts — o Leitor com boas maneiras: espaça os pedidos ao MESMO site e, quando pedido, consulta o
 * robots.txt antes de ler (lib/leitor/robots).
 *
 * O robots.txt é buscado pelo próprio Leitor (mesma allowlist, mesmo proxy), guardado por 1 hora por site.
 *   site respondeu 4xx  → não há regra: pode ler (RFC 9309)
 *   site respondeu 5xx  → o site não conseguiu dizer: não lê por 10 minutos (RFC 9309)
 *   o NOSSO lado falhou → não guarda nada e deixa a leitura seguir: ela mesma vai dizer o que houve
 * O espaçamento é por processo (um mapa em memória): com vários servidores, cada um conta o seu.
 */
import type { ErroLeitor, Leitura } from "./cliente";
import { esperaDe, lerRobots, podeLer, type Grupo } from "./robots";

export const AGENTE = "ZaeonLeitor", INTERVALO_MS = 1000, ROBOTS_VALE_MS = 60 * 60_000, ROBOTS_FALHOU_MS = 10 * 60_000, MAX_SITES = 500, MAX_ROBOTS_BYTES = 512 * 1024;
type Opts = { maxBytes?: number; timeoutMs?: number; signal?: AbortSignal };
type Ler = (url: string, opts: Opts) => Promise<Leitura | ErroLeitor>;
type Guardado = { grupos: Grupo[]; fechado: boolean; ate: number };
const guarda = <V>(m: Map<string, V>, k: string, v: V) => { m.delete(k); m.set(k, v); if (m.size > MAX_SITES) m.delete(m.keys().next().value as string); };

export function criarLeitorEducado(d: { lerUrl: Ler; robots?: boolean; agora?: () => number; dormir?: (ms: number) => Promise<void>; agente?: string }): Ler {
  const agora = d.agora ?? Date.now, dormir = d.dormir ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms))), agente = d.agente ?? AGENTE;
  const fila = new Map<string, Promise<void>>(), ultimo = new Map<string, number>(), espera = new Map<string, number>(), cache = new Map<string, Guardado>(), buscando = new Map<string, Promise<Guardado | null>>();
  /** um pedido por vez por site, com o intervalo entre o fim de um e o começo do outro */
  const naVez = async <T>(site: string, f: () => Promise<T>): Promise<T> => {
    const antes = fila.get(site) ?? Promise.resolve(); let solta!: () => void; const minha = new Promise<void>((r) => { solta = r; });
    const cauda = antes.then(() => minha); guarda(fila, site, cauda);
    await antes;
    try { const falta = (ultimo.get(site) ?? -Infinity) + Math.max(INTERVALO_MS, espera.get(site) ?? 0) - agora(); if (falta > 0) await dormir(falta); return await f(); }
    finally { guarda(ultimo, site, agora()); solta(); if (fila.get(site) === cauda) fila.delete(site); }
  };
  const regrasDe = (origem: string, opts: Opts): Promise<Guardado | null> => {
    const tem = cache.get(origem); if (tem && tem.ate > agora()) return Promise.resolve(tem);
    const jaIndo = buscando.get(origem); if (jaIndo) return jaIndo;
    const p = (async () => {
      const r = await naVez(origem, () => d.lerUrl(`${origem}/robots.txt`, { maxBytes: MAX_ROBOTS_BYTES, timeoutMs: opts.timeoutMs, signal: opts.signal })).catch(() => null);
      if (!r || "code" in r) return null;   // o nosso lado falhou: sem veredito
      const g: Guardado = r.ok ? { grupos: lerRobots(r.texto), fechado: false, ate: agora() + ROBOTS_VALE_MS } : r.status >= 500 ? { grupos: [], fechado: true, ate: agora() + ROBOTS_FALHOU_MS } : { grupos: [], fechado: false, ate: agora() + ROBOTS_VALE_MS };
      guarda(cache, origem, g); const s = esperaDe(g.grupos, agente); if (s > 0) guarda(espera, origem, s * 1000);
      return g;
    })().finally(() => buscando.delete(origem));
    buscando.set(origem, p); return p;
  };
  return async (url, opts) => {
    let u: URL; try { u = new URL(url); } catch { return d.lerUrl(url, opts); }   // endereço torto: o Leitor recusa do jeito dele
    const origem = u.origin;
    if (d.robots) {
      const g = await regrasDe(origem, opts);
      if (g?.fechado) return { ok: false, code: "leitor_robots", erro: "o site não conseguiu informar as regras para robôs (robots.txt com erro); tento de novo mais tarde" };
      if (g && !podeLer(g.grupos, agente, u.pathname + u.search)) return { ok: false, code: "leitor_robots", erro: "o site pede, no robots.txt, que robôs não leiam este endereço" };
    }
    return naVez(origem, () => d.lerUrl(url, opts));
  };
}
