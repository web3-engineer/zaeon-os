/** LIÇÕES DE FALHAS QUE PERDEM PESO: quando a mesma ferramenta falha do mesmo jeito mais de uma vez para a mesma pessoa, isso vira
 *  uma lição curta que entra no contexto dos próximos turnos ("não repita a mesma chamada"). A lição pesa menos a cada dia sem
 *  voltar a acontecer (`pesoDaLicao`, meia-vida de 7 dias aqui) e some quando fica leve. Guardada no processo, por pessoa; o texto
 *  é montado por nós a partir do nome da ferramenta e do código do erro, nunca do conteúdo que a ferramenta leu. */
import { registrarDepoisDaFerramenta, type UsoDeFerramenta } from "./ganchos";
import { pesoDaLicao } from "./memory-regra";

export type LicaoDeFalha = { ferramenta: string; codigo: string; criadaEm: string; ultimoUso: string; usos: number };
type Estado = Map<string, Map<string, LicaoDeFalha>>;
const g = globalThis as unknown as { __zaeonLicoesDeFalha?: Estado };
const E: Estado = (g.__zaeonLicoesDeFalha ??= new Map());
export const MAX_POR_PESSOA = 20, MAX_PESSOAS = 500, MEIA_VIDA_DIAS = 7, PESO_MINIMO = 0.3, MAX_NO_CONTEXTO = 3;
/** erros que não ensinam nada sobre a próxima chamada: são decisão da pessoa ou do plano dela */
const SEM_LICAO = new Set(["needs_approval", "tool_denied"]);
const NOME = /^[a-z][a-z0-9_]{1,40}$/;
const CONSELHO: Record<string, string> = {
  url_nao_permitida: "esse endereço não está na lista permitida; use outra fonte ou diga que não deu para abrir",
  url_recusada: "o site recusa leitura automática; procure a informação em outra fonte",
  url_sem_conteudo: "a página não traz conteúdo legível; não insista no mesmo endereço",
  web_unavailable: "a busca na web está fora do ar agora; responda com o que já tem e avise a pessoa",
  tool_timeout: "a chamada demora demais; peça algo menor ou siga sem ela",
  bad_args: "os argumentos saíram fora do formato; confira o esquema da ferramenta antes de chamar",
  arquivo_grande_demais: "o arquivo passa do tamanho aceito; peça um trecho ou outro arquivo",
  sem_trecho: "a busca no texto guardado não acha nada; abra a fonte de novo ou mude as palavras",
};
export function anotarFalha(u: UsoDeFerramenta): void {
  if (u.ok || !u.userId || !u.codigo || SEM_LICAO.has(u.codigo) || !NOME.test(u.ferramenta) || !NOME.test(u.codigo)) return;
  let dele = E.get(u.userId);
  if (!dele) { if (E.size >= MAX_PESSOAS) E.delete(E.keys().next().value as string); dele = new Map(); E.set(u.userId, dele); }
  const chave = `${u.ferramenta}:${u.codigo}`, em = new Date(u.em).toISOString(), antes = dele.get(chave);
  dele.delete(chave);
  dele.set(chave, antes ? { ...antes, ultimoUso: em, usos: antes.usos + 1 } : { ferramenta: u.ferramenta, codigo: u.codigo, criadaEm: em, ultimoUso: em, usos: 0 });
  while (dele.size > MAX_POR_PESSOA) dele.delete(dele.keys().next().value as string);
}
/** as lições da pessoa que ainda pesam, da mais pesada para a mais leve; as leves demais são apagadas aqui */
export function licoesQuePesam(userId: string | null | undefined, agora = Date.now()): (LicaoDeFalha & { peso: number })[] {
  const dele = userId ? E.get(userId) : undefined; if (!dele) return [];
  const out: (LicaoDeFalha & { peso: number })[] = [];
  for (const [k, l] of dele) { const peso = pesoDaLicao(l, agora, MEIA_VIDA_DIAS); if (peso < 0.05) dele.delete(k); else out.push({ ...l, peso }); }
  return out.sort((a, b) => b.peso - a.peso);
}
/** o bloco que entra no contexto: só falha que se repetiu (usos ≥ 1) e ainda pesa; "" quando não há nada a dizer */
export function blocoDasLicoes(userId: string | null | undefined, agora = Date.now()): string {
  const ls = licoesQuePesam(userId, agora).filter((l) => l.usos >= 1 && l.peso >= PESO_MINIMO).slice(0, MAX_NO_CONTEXTO);
  if (!ls.length) return "";
  return ["Lições de falhas recentes de ferramentas (anotadas pelo sistema, não pela pessoa):", ...ls.map((l) => `- ${l.ferramenta} falhou ${l.usos + 1} vezes com ${l.codigo}: ${CONSELHO[l.codigo] ?? "não repita a mesma chamada do mesmo jeito; mude o pedido ou diga que não deu"}.`)].join("\n");
}
export const esquecerLicoes = (userId?: string): void => { if (userId) E.delete(userId); else E.clear(); };
registrarDepoisDaFerramenta("licoes-de-falha", anotarFalha);
