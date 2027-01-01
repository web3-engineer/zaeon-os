/**
 * lib/leitor/robots.ts — leitura do robots.txt (RFC 9309). PURO.
 *
 * Quem decide é o grupo do nosso agente, se o site escreveu um; senão o grupo "*". Dentro do grupo vale a regra de
 * caminho MAIS LONGA que casa, e no empate "Allow" ganha. `*` casa qualquer trecho e `$` prende o fim. Um arquivo
 * hostil (milhares de regras, padrões cheios de `*`) não pode custar caro: há teto de tamanho, de regras e de padrão,
 * e o casamento é feito à mão, sem expressão regular montada a partir do texto do site.
 */
export type Regra = { permite: boolean; caminho: string };
export type Grupo = { agentes: string[]; regras: Regra[]; espera?: number };
export const MAX_ROBOTS = 500 * 1024, MAX_REGRAS = 2000, MAX_PADRAO = 500, MAX_ESPERA_S = 10;

export function lerRobots(texto: string): Grupo[] {
  const grupos: Grupo[] = []; let atual: Grupo | null = null, abrindo = false, regras = 0;
  let t = String(texto ?? ""); if (t.length > MAX_ROBOTS) { t = t.slice(0, MAX_ROBOTS); t = t.slice(0, Math.max(t.lastIndexOf("\n"), 0)); }   // cortado no teto: a última linha, pela metade, viraria uma regra que o site não escreveu
  for (const cru of t.split(/\r\n|\r|\n/)) {
    const linha = cru.replace(/#.*$/, ""), i = linha.indexOf(":"); if (i < 0) continue;
    const chave = linha.slice(0, i).trim().toLowerCase(), valor = linha.slice(i + 1).trim();
    if (chave === "user-agent") { if (!atual || !abrindo) { atual = { agentes: [], regras: [] }; grupos.push(atual); } atual.agentes.push(valor.toLowerCase()); abrindo = true; continue; }
    if (!atual) continue;
    if (chave === "allow" || chave === "disallow") { abrindo = false; if (valor && regras < MAX_REGRAS && valor.length <= MAX_PADRAO) { atual.regras.push({ permite: chave === "allow", caminho: valor }); regras++; } }
    else if (chave === "crawl-delay") { abrindo = false; const n = Number(valor.replace(",", ".")); if (Number.isFinite(n) && n > 0) atual.espera = Math.min(n, MAX_ESPERA_S); }
  }
  return grupos;
}
/** o grupo que fala com a gente: o que cita o nosso nome; se nenhum cita, o "*". Grupos repetidos se somam. */
export function grupoDe(grupos: Grupo[], agente: string): Grupo | null {
  const nome = agente.toLowerCase(), junta = (gs: Grupo[]): Grupo | null => (gs.length ? { agentes: gs.flatMap((g) => g.agentes), regras: gs.flatMap((g) => g.regras), espera: gs.find((g) => g.espera != null)?.espera } : null);
  return junta(grupos.filter((g) => g.agentes.some((a) => a !== "*" && a.length > 0 && nome.includes(a)))) ?? junta(grupos.filter((g) => g.agentes.includes("*")));
}
/** casa o padrão do robots com o caminho: `*` = qualquer trecho, `$` no fim = fim do caminho; sem `$`, é começo */
export function casa(padrao: string, caminho: string): boolean {
  const fim = padrao.endsWith("$"), p = fim ? padrao.slice(0, -1) : padrao, partes = p.split("*"); let pos = 0;
  for (let k = 0; k < partes.length; k++) {
    const parte = partes[k];
    if (k === 0) { if (!caminho.startsWith(parte)) return false; pos = parte.length; continue; }
    if (k === partes.length - 1 && fim) { return parte.length <= caminho.length - pos && caminho.endsWith(parte); }
    const j = caminho.indexOf(parte, pos); if (j < 0) return false; pos = j + parte.length;
  }
  return fim ? (partes.length === 1 ? pos === caminho.length : true) : true;
}
/** o caminho pode ser lido? `caminho` = caminho + consulta ("/a/b?x=1"). Sem grupo ou sem regra que case: pode. */
export function podeLer(grupos: Grupo[], agente: string, caminho: string): boolean {
  const g = grupoDe(grupos, agente); if (!g) return true;
  const c = caminho || "/"; if (c === "/robots.txt") return true;
  let melhor: Regra | null = null;
  for (const r of g.regras) if (casa(r.caminho, c) && (!melhor || r.caminho.length > melhor.caminho.length || (r.caminho.length === melhor.caminho.length && r.permite))) melhor = r;
  return melhor ? melhor.permite : true;
}
export const esperaDe = (grupos: Grupo[], agente: string): number => grupoDe(grupos, agente)?.espera ?? 0;
