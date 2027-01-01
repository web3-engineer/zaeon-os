/**
 * CRÍTICOS EM PARALELO E REVISÃO SÓ POR REMENDOS, para o portão de qualidade da pesquisa (lib/orquestra/verificador).
 *
 * Um revisor só olha tudo ao mesmo tempo e deixa passar. Aqui cada crítico lê o texto com UMA lente (lastro das
 * afirmações, coerência interna, pedido atendido) e as listas se juntam. E a correção deixa de reescrever o texto
 * inteiro: o editor devolve só trocas ("de" → "para"), cada uma aplicada apenas se o trecho "de" existir UMA vez no
 * texto. O que não foi apontado não pode mudar. PURO: quem chama o modelo é o verificador.
 */
export type Lente = { id: "lastro" | "coerencia" | "pedido"; nome: string; instrucao: string };

export const LENTES: readonly Lente[] = [
  { id: "lastro", nome: "lastro", instrucao: "Olhe SÓ o lastro: afirmação factual importante sem chave de evidência, e chave que não sustenta o que a frase diz. Ignore estilo, ordem e o que falta." },
  { id: "coerencia", nome: "coerência", instrucao: "Olhe SÓ a coerência interna: contradição entre trechos, número ou data que muda de um parágrafo para outro, conclusão que não segue do que foi dito. Ignore citações e estilo." },
  { id: "pedido", nome: "pedido", instrucao: "Olhe SÓ se o pedido do aluno foi atendido: parte do pedido sem resposta, resposta a outra pergunta, limite pedido e ignorado. Ignore citações e estilo." },
];

export const lentesPara = (n: number): readonly Lente[] => LENTES.slice(0, Math.max(1, Math.min(LENTES.length, Math.floor(n) || 1)));

const chave = (p: string) => p.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);

/** junta os problemas das lentes: um de cada lente por vez (nenhuma monopoliza), sem repetidos, com teto */
export function juntarProblemas(porLente: readonly { lente: Lente; problemas: readonly string[] }[], max = 8): string[] {
  const vistos = new Set<string>(), saida: string[] = [];
  const maior = Math.max(0, ...porLente.map((l) => l.problemas.length));
  for (let i = 0; i < maior && saida.length < max; i++) {
    for (const l of porLente) {
      const p = String(l.problemas[i] ?? "").trim();
      if (!p || saida.length >= max) continue;
      const k = chave(p);
      if (!k || vistos.has(k)) continue;
      vistos.add(k); saida.push(`[${l.lente.nome}] ${p}`.slice(0, 320));
    }
  }
  return saida;
}

export type Remendo = { de: string; para: string };
export const MAX_REMENDOS = 12;

/** lê `{"trocas":[{"de","para"}]}` do editor; descarta troca vazia, igual, ou com "de" curto demais para ser único */
export function lerRemendos(j: unknown): Remendo[] {
  const lista = (j as { trocas?: unknown })?.trocas;
  if (!Array.isArray(lista)) return [];
  return lista.map((t) => ({ de: String((t as Remendo)?.de ?? ""), para: String((t as Remendo)?.para ?? "") }))
    .filter((t) => t.de.trim().length >= 12 && t.de !== t.para).slice(0, MAX_REMENDOS);
}

export type ResultadoDosRemendos = { texto: string; aplicados: number; recusados: number };

/**
 * Aplica só o que é seguro: o trecho "de" tem de aparecer EXATAMENTE uma vez no texto atual. Não achou, ou achou
 * mais de uma vez, a troca é recusada (o editor não decide onde). Texto que encolheria para menos da metade não muda.
 */
export function aplicarRemendos(texto: string, remendos: readonly Remendo[]): ResultadoDosRemendos {
  let atual = texto, aplicados = 0, recusados = 0;
  for (const r of remendos) {
    const i = atual.indexOf(r.de);
    if (i < 0 || atual.indexOf(r.de, i + 1) >= 0) { recusados++; continue; }
    atual = atual.slice(0, i) + r.para + atual.slice(i + r.de.length); aplicados++;
  }
  if (atual.trim().length < texto.trim().length * 0.5) return { texto, aplicados: 0, recusados: remendos.length };
  return { texto: atual, aplicados, recusados };
}
