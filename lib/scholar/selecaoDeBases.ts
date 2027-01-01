/**
 * ESCOLHA ADAPTATIVA DAS BASES ACADÊMICAS. Duas coisas que antes eram fixas:
 *  1. a ÁREA: quando quem chama não diz a área, ela é lida da própria consulta (palavras de saúde, de computação, de
 *     física/matemática), e é a área que decide quais bases entram primeiro (`basesForDomain`);
 *  2. o HISTÓRICO RECENTE: base que nas últimas buscas só devolveu erro, limite ou nada sai da primeira leva e fica
 *     para o reforço (que só roda se faltar resultado). O histórico vale por meia hora: depois disso a base volta a
 *     ser tentada, então ninguém fica de castigo para sempre. Nunca sobra menos de duas bases na primeira leva.
 * O histórico fica na memória do processo; guarda só nome da base, se trouxe algo e quando. Nada da consulta.
 */
export type NomeDaBase = string;
type Registro = { em: number; trouxe: boolean };
const g = globalThis as unknown as { __zaeonDesempenhoDasBases?: Map<NomeDaBase, Registro[]> };
const historico = (): Map<NomeDaBase, Registro[]> => (g.__zaeonDesempenhoDasBases ??= new Map());

export const JANELA_MS = 30 * 60_000;
export const MAX_REGISTROS = 12;
export const MIN_TENTATIVAS = 6;
export const MIN_BASES = 2;

const SAUDE = /\b(clinical|patients?|disease|therapy|treatment|drug|cancer|tumou?r|vaccin\w*|diabet\w*|cardi\w+|neuro\w+|gene|genes|genom\w*|protein\w*|cell|cells|infection|epidemi\w*|surgery|pacientes?|doen[çc]as?|tratamento|terapia|f[áa]rmaco|medicamentos?|c[âa]ncer|vacinas?|sa[úu]de|c[ée]lulas?|prote[íi]nas?|infec[çc][ãa]o|cirurgia|enfermagem|fisioterapia)\b/i;
const COMPUTACAO = /\b(neural networks?|deep learning|machine learning|transformers?|language models?|llm|algorithm\w*|software|compiler|database|cryptograph\w*|reinforcement learning|computer vision|redes? neurais?|aprendizado de m[áa]quina|algoritmos?|banco de dados|criptografia|programa[çc][ãa]o|intelig[êe]ncia artificial)\b/i;
const EXATAS = /\b(quantum|qu[âa]ntic\w*|relativity|relatividade|cosmolog\w*|astrophys\w*|astrof[íi]sica|black holes?|buracos? negros?|particle physics|f[íi]sica de part[íi]culas|theorem|teorema|topolog\w*|manifolds?|superconduct\w*|supercondutor\w*|thermodynamic\w*|termodin[âa]mica)\b/i;

/** a área que a consulta sugere, nas palavras que `basesForDomain` entende; indefinido quando não dá para dizer */
export function inferirDominio(consulta: string): "med" | "cs" | "phys" | undefined {
  const q = String(consulta ?? "");
  const pontos: Array<["med" | "cs" | "phys", number]> = [["med", (q.match(new RegExp(SAUDE, "gi")) ?? []).length], ["cs", (q.match(new RegExp(COMPUTACAO, "gi")) ?? []).length], ["phys", (q.match(new RegExp(EXATAS, "gi")) ?? []).length]];
  const [melhor, segundo] = [...pontos].sort((a, b) => b[1] - a[1]);
  // empate entre áreas não decide nada: fica o conjunto geral
  return melhor[1] > 0 && melhor[1] > segundo[1] ? melhor[0] : undefined;
}

export function registrarDesempenho(base: NomeDaBase, trouxe: boolean, agora = Date.now()): void {
  const h = historico(), lista = [...(h.get(base) ?? []), { em: agora, trouxe }].slice(-MAX_REGISTROS);
  h.set(base, lista);
}
/** base com tentativas bastantes na janela e nenhuma que tenha trazido algo */
export function emMaFase(base: NomeDaBase, agora = Date.now()): boolean {
  const recentes = (historico().get(base) ?? []).filter((r) => agora - r.em < JANELA_MS);
  return recentes.length >= MIN_TENTATIVAS && recentes.every((r) => !r.trouxe);
}
/** a primeira leva sem as bases em má fase, na mesma ordem; nunca com menos de duas (volta as tiradas por último) */
export function basesDaPrimeiraLeva<T extends NomeDaBase>(bases: readonly T[], agora = Date.now()): { primeira: T[]; adiadas: T[] } {
  const boas = bases.filter((b) => !emMaFase(b, agora)), ruins = bases.filter((b) => emMaFase(b, agora));
  const falta = Math.max(0, Math.min(MIN_BASES, bases.length) - boas.length);
  return { primeira: [...boas, ...ruins.slice(0, falta)], adiadas: ruins.slice(falta) };
}
export function resumoDoDesempenho(agora = Date.now()): Record<NomeDaBase, { tentativas: number; trouxeram: number; emMaFase: boolean }> {
  const saida: Record<NomeDaBase, { tentativas: number; trouxeram: number; emMaFase: boolean }> = {};
  for (const [base, lista] of historico()) { const r = lista.filter((x) => agora - x.em < JANELA_MS); if (r.length) saida[base] = { tentativas: r.length, trouxeram: r.filter((x) => x.trouxe).length, emMaFase: emMaFase(base, agora) }; }
  return saida;
}
/** SÓ PARA TESTES */
export function _zerarDesempenho(): void { g.__zaeonDesempenhoDasBases = new Map(); }
