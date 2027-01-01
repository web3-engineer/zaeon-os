/**
 * O QUE MUDA, PALAVRA A PALAVRA (PURO): compara o texto de antes com o de depois de uma sugestão de reescrita e
 * devolve os pedaços em ordem (igual, sai, entra), para a pessoa ver a troca no lugar em vez de ler dois blocos.
 * Textos muito longos não são comparados (devolve null e a tela segue mostrando antes e depois inteiros).
 */
export type Pedaco = { tipo: "igual" | "sai" | "entra"; texto: string };
export type Diff = { pedacos: Pedaco[]; entram: number; saem: number };
export const MAX_PALAVRAS_DO_DIFF = 1500, FOLGA_DE_CONTEXTO = 12;

const palavras = (t: string) => t.match(/\S+\s*/g) ?? [];
const chave = (p: string) => p.trimEnd();

export function diffDePalavras(antes: string, depois: string): Diff | null {
  const a = palavras(antes), b = palavras(depois);
  if (a.length > MAX_PALAVRAS_DO_DIFF || b.length > MAX_PALAVRAS_DO_DIFF) return null;
  const n = a.length, m = b.length, L = new Uint16Array((n + 1) * (m + 1)), i_ = (i: number, j: number) => i * (m + 1) + j;
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i_(i, j)] = chave(a[i]) === chave(b[j]) ? L[i_(i + 1, j + 1)] + 1 : Math.max(L[i_(i + 1, j)], L[i_(i, j + 1)]);
  const pedacos: Pedaco[] = [];
  const por = (tipo: Pedaco["tipo"], texto: string) => { const u = pedacos[pedacos.length - 1]; if (u?.tipo === tipo) u.texto += texto; else pedacos.push({ tipo, texto }); };
  let i = 0, j = 0, entram = 0, saem = 0;
  while (i < n || j < m) {
    if (i < n && j < m && chave(a[i]) === chave(b[j])) { por("igual", b[j]); i++; j++; }
    else if (i < n && (j >= m || L[i_(i + 1, j)] >= L[i_(i, j + 1)])) { por("sai", a[i]); saem++; i++; }
    else { por("entra", b[j]); entram++; j++; }
  }
  return { pedacos, entram, saem };
}

/** trechos iguais compridos viram começo … fim, para a troca não se perder no meio de um parágrafo que não mudou */
export function comContextoCurto(pedacos: readonly Pedaco[], folga = FOLGA_DE_CONTEXTO): Pedaco[] {
  return pedacos.map((p, k) => {
    if (p.tipo !== "igual") return p;
    const ps = palavras(p.texto), primeiro = k === 0, ultimo = k === pedacos.length - 1;
    if (ps.length <= folga * 2 + 4) return p;
    const ini = primeiro ? "" : ps.slice(0, folga).join(""), fim = ultimo ? "" : ps.slice(-folga).join("");
    return { tipo: "igual" as const, texto: `${ini}… ${fim}` };
  });
}
