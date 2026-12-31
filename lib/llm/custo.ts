/** CUSTO ANTES DE RODAR e TETO COM AVISOS. Puro.
 *  A estimativa é uma faixa, não uma promessa: o tamanho do texto dá as letras de entrada, o tipo de trabalho dá quantas chamadas e quanto de saída.
 *  Modelo local (os do servidor da Zaeon) custa zero em dinheiro; o preço só vale para os modelos pagos por uso. */
export type Preco = { entrada: number; saida: number }; // dólares por milhão de tokens
export const PRECOS: Record<string, Preco> = {
  "claude-fable-5-2": { entrada: 8, saida: 40 },
  "claude-opus-5-6": { entrada: 4, saida: 20 },
  "claude-sonnet-5-6": { entrada: 2, saida: 10 },
  "claude-haiku-5-5": { entrada: 0.1, saida: 0.5 },
};
export const precoDe = (modelo: string): Preco | null => PRECOS[modelo] ?? (Object.entries(PRECOS).find(([k]) => modelo.includes(k.replace(/^claude-/, "").replace(/-\d.*$/, "")))?.[1] ?? null);

/** tokens de um texto, por alto: português gasta perto de 1 token a cada 3,2 letras */
export const tokensDe = (texto: string | number): number => Math.ceil((typeof texto === "number" ? texto : texto.length) / 3.2);

export type Trabalho = "resposta" | "pesquisa" | "estudo" | "documento" | "podcast" | "video";
/** quantas chamadas ao modelo cada trabalho costuma fazer e quanto escreve em cada uma (tokens) */
export const FORMA: Record<Trabalho, { chamadas: [number, number]; saida: number; nome: string }> = {
  resposta: { chamadas: [1, 3], saida: 700, nome: "uma resposta" },
  pesquisa: { chamadas: [4, 9], saida: 900, nome: "uma pesquisa com fontes" },
  estudo: { chamadas: [10, 24], saida: 1800, nome: "um estudo completo" },
  documento: { chamadas: [8, 20], saida: 2200, nome: "um documento" },
  podcast: { chamadas: [3, 8], saida: 2500, nome: "um podcast" },
  video: { chamadas: [4, 10], saida: 2000, nome: "um vídeo" },
};

export type Estimativa = { tokens: [number, number]; dolares: [number, number] | null; grande: boolean; frase: string };
const mil = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(".", ",")} milhão` : n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n);
const usd = (v: number) => v < 0.01 ? "menos de US$ 0,01" : `US$ ${v.toFixed(2).replace(".", ",")}`;

/** `contexto`: letras que vão junto em cada chamada (o pedido, anexos, a conversa). `grande` = vale pedir um sim antes. */
export function estimar(trabalho: Trabalho, contexto: number, modelo?: string, o: { limiteGrande?: number } = {}): Estimativa {
  const f = FORMA[trabalho], ent = tokensDe(Math.max(0, contexto)) + 1200;
  const faixa = f.chamadas.map((c) => c * (ent + f.saida)) as [number, number];
  const p = modelo ? precoDe(modelo) : null;
  const dolares = p ? f.chamadas.map((c) => (c * ent * p.entrada + c * f.saida * p.saida) / 1_000_000) as [number, number] : null;
  const grande = faixa[1] >= (o.limiteGrande ?? 150_000);
  const frase = `${f.nome[0].toUpperCase()}${f.nome.slice(1)} deve gastar entre ${mil(faixa[0])} e ${mil(faixa[1])} tokens${dolares ? ` (${usd(dolares[0])} a ${usd(dolares[1])})` : modelo ? ", sem custo em dinheiro neste modelo" : ""}.`;
  return { tokens: faixa, dolares, grande, frase };
}

export type Nivel = "ok" | "metade" | "perto" | "estourou";
export const AVISOS = [0.5, 0.8, 1] as const;
export type EstadoDoOrcamento = { fracao: number; nivel: Nivel; bloqueia: boolean; resta: number; recado: string | null };
/** `teto` nulo ou zero = sem teto */
export function estadoDoOrcamento(usado: number, teto: number | null | undefined): EstadoDoOrcamento {
  if (!teto || teto <= 0) return { fracao: 0, nivel: "ok", bloqueia: false, resta: Infinity, recado: null };
  const fracao = Math.max(0, usado) / teto, resta = Math.max(0, teto - usado);
  const nivel: Nivel = fracao >= 1 ? "estourou" : fracao >= 0.8 ? "perto" : fracao >= 0.5 ? "metade" : "ok";
  const pct = Math.min(999, Math.round(fracao * 100));
  const recado = nivel === "estourou" ? `O teto de ${mil(teto)} tokens foi atingido. O trabalho para aqui até você aumentar o teto.`
    : nivel === "perto" ? `Já foram ${pct}% do teto. Restam ${mil(resta)} tokens.`
    : nivel === "metade" ? `Metade do teto usada (${pct}%).` : null;
  return { fracao, nivel, bloqueia: nivel === "estourou", resta, recado };
}
/** os avisos que este gasto fez cruzar (cada um toca uma vez só) */
export const avisosCruzados = (antes: number, depois: number, teto: number): number[] => teto > 0 ? AVISOS.filter((a) => antes / teto < a && depois / teto >= a) : [];
/** cabe rodar isto agora? compara o pior caso da estimativa com o que resta */
export const cabeNoTeto = (e: Estimativa, usado: number, teto: number | null | undefined): boolean => !teto || teto <= 0 || usado + e.tokens[1] <= teto;
