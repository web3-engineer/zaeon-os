/**
 * GANCHOS DO AGENTE: pontos onde outro código pode olhar o que o agente faz, sem mexer no motor.
 *   • depois de cada ferramenta (nome, se deu certo, quanto levou);
 *   • antes de parar (a resposta que vai sair), onde um gancho pode apontar um problema.
 * Um gancho NUNCA derruba o turno: erro de gancho é engolido. Ficam no processo (globalThis), pelo mesmo motivo do
 * registro de ferramentas em runtime.ts: o Next dá ao boot e à rota cópias diferentes do módulo.
 * Dois ganchos de fábrica: o diário das ferramentas (as últimas chamadas) e a conferência antes de parar.
 */
export type UsoDeFerramenta = { ferramenta: string; ok: boolean; codigo?: string; ms: number; em: number; userId?: string };
export type Saida = { texto: string; fontes: number; pediuFonte?: boolean };
export type Aviso = { gancho: string; problema: string };
type DepoisDaFerramenta = (u: UsoDeFerramenta) => void | Promise<void>;
type AntesDeParar = (s: Saida) => string | null | undefined | Promise<string | null | undefined>;

type Estado = { depois: Map<string, DepoisDaFerramenta>; parar: Map<string, AntesDeParar>; diario: UsoDeFerramenta[] };
const g = globalThis as unknown as { __zaeonGanchos?: Estado };
const E: Estado = (g.__zaeonGanchos ??= { depois: new Map(), parar: new Map(), diario: [] });

export const registrarDepoisDaFerramenta = (nome: string, f: DepoisDaFerramenta): void => { E.depois.set(nome, f); };
export const registrarAntesDeParar = (nome: string, f: AntesDeParar): void => { E.parar.set(nome, f); };
export const tirarGancho = (nome: string): void => { E.depois.delete(nome); E.parar.delete(nome); };
export const ganchosRegistrados = (): { depois: string[]; parar: string[] } => ({ depois: [...E.depois.keys()], parar: [...E.parar.keys()] });

/** chamado pelo runtime depois de cada ferramenta; não espera os ganchos e não lança */
export function avisarFerramenta(u: UsoDeFerramenta): void {
  for (const f of E.depois.values()) { try { void Promise.resolve(f(u)).catch(() => {}); } catch { /* gancho com defeito não derruba a ferramenta */ } }
}
/** chamado antes de entregar a resposta; devolve os problemas que os ganchos apontaram */
export async function conferirAntesDeParar(s: Saida): Promise<Aviso[]> {
  const avisos: Aviso[] = [];
  for (const [gancho, f] of E.parar) { try { const p = await f(s); if (p) avisos.push({ gancho, problema: p }); } catch { /* idem */ } }
  return avisos;
}

// ───────── os dois de fábrica ─────────
export const MAX_DIARIO = 200;
/** as últimas chamadas de ferramenta do processo (as do `userId`, quando dado), da mais nova para a mais velha */
export const diarioDasFerramentas = (userId?: string): UsoDeFerramenta[] => E.diario.filter((u) => !userId || u.userId === userId).slice().reverse();
export function resumoDoDiario(us: readonly UsoDeFerramenta[]): { ferramenta: string; vezes: number; falhas: number; msMedio: number }[] {
  const por = new Map<string, UsoDeFerramenta[]>();
  for (const u of us) por.set(u.ferramenta, [...(por.get(u.ferramenta) ?? []), u]);
  return [...por.entries()].map(([ferramenta, l]) => ({ ferramenta, vezes: l.length, falhas: l.filter((u) => !u.ok).length, msMedio: Math.round(l.reduce((s, u) => s + u.ms, 0) / l.length) })).sort((a, b) => b.vezes - a.vezes);
}
/** a conferência de fábrica: resposta vazia, cortada no meio, ou sem fonte quando a pessoa pediu fonte */
export function conferenciaDeFabrica(s: Saida): string | null {
  const t = s.texto.trim();
  if (!t) return "A resposta saiu vazia.";
  if (s.pediuFonte && !s.fontes) return "A pessoa pediu fonte e a resposta não traz nenhuma.";
  if (t.length > 200 && /[,:;(\-–]$/.test(t)) return "A resposta parece cortada no meio.";
  return null;
}
export function ligarGanchosDeFabrica(): void {
  registrarDepoisDaFerramenta("diario", (u) => { E.diario.push(u); if (E.diario.length > MAX_DIARIO) E.diario.splice(0, E.diario.length - MAX_DIARIO); });
  registrarAntesDeParar("conferencia", conferenciaDeFabrica);
}
ligarGanchosDeFabrica();
