/**
 * lib/agent/desligadas.ts — A CHAVE DE EMERGÊNCIA de ferramentas e skills (PURO, lê só o ambiente do servidor).
 * Tudo entra ligado; estas duas variáveis existem para TIRAR uma peça do ar sem mexer no código:
 *   FERRAMENTAS_DESLIGADAS  nomes separados por vírgula (ex.: web_search,mcp:solidcraft:execute). Vale no turno seguinte.
 *   SKILLS_DESLIGADAS       nomes das skills da casa. Vale quando o servidor reinicia (o cardápio é lido uma vez).
 * `mcp:conector:*` desliga todas as ferramentas de um conector. Nome que não existe é ignorado (e o painel mostra).
 * `activate_skill` desligada tira TODAS as skills: o painel as mostra como desligadas, não como defeito.
 */
const ler = (v: string | undefined): string[] => [...new Set(String(v ?? "").split(",").map((s) => s.trim()).filter((s) => /^[\w:.*-]{1,120}$/.test(s)))];
export const ferramentasDesligadas = (env: Record<string, string | undefined> = process.env): string[] => ler(env.FERRAMENTAS_DESLIGADAS);
export const skillsDesligadas = (env: Record<string, string | undefined> = process.env): string[] => ler(env.SKILLS_DESLIGADAS);

/** a ferramenta está na lista, pelo nome exato ou pelo curinga do conector (`mcp:conector:*`) */
export function estaDesligada(nome: string, lista: readonly string[]): boolean {
  return lista.some((d) => d === nome || (d.endsWith(":*") && nome.startsWith(d.slice(0, -1))));
}
export function semAsDesligadas(nomes: Iterable<string>, lista: readonly string[]): Set<string> {
  const saida = new Set<string>();
  for (const n of nomes) if (!estaDesligada(n, lista)) saida.add(n);
  return saida;
}
