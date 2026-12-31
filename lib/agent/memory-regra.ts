/**
 * QUANDO GUARDAR POR CONTA PRÓPRIA (PURO): a regra que diz se uma fala da pessoa merece virar memória mesmo sendo
 * curta, e com que peso. O que conta: o que ela diz de si (quem é, o que faz), o que prefere, o que quer alcançar,
 * o que decidiu e quando corrige o agente. Pergunta, cumprimento e agradecimento não contam.
 * Também a LIÇÃO DE FALHA: o que deu errado e o que fazer da próxima vez, em texto que a memória guarda como nota.
 */
export type Tipo = "identidade" | "preferencia" | "objetivo" | "decisao" | "correcao";
export const NOME_TIPO: Record<Tipo, string> = { identidade: "Quem você é", preferencia: "Como você prefere", objetivo: "O que você quer alcançar", decisao: "O que você decidiu", correcao: "O que você corrigiu" };
/** importância que a memória recebe (a escala da gaveta vai de 0 a 10) */
export const PESO_TIPO: Record<Tipo, number> = { correcao: 8, preferencia: 7, identidade: 6, objetivo: 6, decisao: 5 };

const semAcento = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const REGRAS: [Tipo, RegExp][] = [
  ["correcao", /\b(nao e isso|nao foi isso|voce errou|ta errado|esta errado|na verdade|corrigindo|nao faca mais|para de|pare de|nunca mais)\b/],
  ["preferencia", /\b(prefiro|gosto de|nao gosto|odeio|adoro|detesto|quero que voce|sempre (use|responda|fale|escreva)|nunca (use|responda|fale|escreva)|me chame de|pode me chamar)\b/],
  ["identidade", /\b(eu sou|sou (um|uma|o|a|estudante|professor|professora|engenheir|medic|advogad|dev)|trabalho (com|como|na|no|em)|estudo (na|no|em)|moro (em|na|no)|meu nome e|tenho \d+ anos|faco (faculdade|mestrado|doutorado))\b/],
  ["objetivo", /\b(quero (aprender|passar|terminar|virar|ser|construir|criar|entregar)|meu objetivo|minha meta|preciso (passar|entregar|terminar)|estou me preparando|vou prestar|pretendo)\b/],
  ["decisao", /\b(decidi|vamos (usar|fazer|seguir|deixar)|ficou decidido|a partir de agora|de agora em diante|combinado)\b/],
];
const SO_CORTESIA = /^(oi|ola|ok|okay|obrigad[oa]|valeu|blz|beleza|sim|nao|certo|entendi|bom dia|boa tarde|boa noite|tchau|ate mais)[\s!.,]*$/;

/** a fala merece virar memória por conta própria? devolve o tipo e a importância, ou null */
export function deveGuardar(texto: string): { tipo: Tipo; importancia: number } | null {
  const t = semAcento(texto).replace(/\s+/g, " ").trim();
  if (t.length < 8 || SO_CORTESIA.test(t)) return null;
  // pergunta pura não é fato sobre a pessoa ("você prefere qual?")
  if (t.endsWith("?") && !/[.!;]/.test(t.slice(0, -1))) return null;
  for (const [tipo, re] of REGRAS) if (re.test(t)) return { tipo, importancia: PESO_TIPO[tipo] };
  return null;
}

/** a sala onde as lições de falha ficam */
export const SALA_LICOES = "licoes";
export const MAX_LICAO = 500;
/** o texto de uma lição: o que se tentou, o que deu errado e o que fazer da próxima vez; null quando falta o essencial */
export function licaoDaFalha(f: { tarefa: string; erro: string; proximaVez?: string }): string | null {
  const limpa = (s: string) => s.replace(/\s+/g, " ").trim();
  const tarefa = limpa(f.tarefa), erro = limpa(f.erro), prox = limpa(f.proximaVez ?? "");
  if (tarefa.length < 6 || erro.length < 6) return null;
  return `Lição de uma falha. Ao tentar: ${tarefa.slice(0, 160)}. Deu errado: ${erro.slice(0, 200)}.${prox ? ` Da próxima vez: ${prox.slice(0, 120)}.` : ""}`.slice(0, MAX_LICAO);
}
/**
 * Quanto uma lição pesa hoje (0..1): cai pela metade a cada `meiaVidaDias` sem ser usada e sobe a cada vez que
 * voltou a servir (cada uso vale 15% do que falta para 1). Usada há pouco e muitas vezes pesa perto de 1.
 */
export function pesoDaLicao(l: { criadaEm: string; ultimoUso?: string | null; usos?: number }, agora: number, meiaVidaDias = 30): number {
  const t = Date.parse(l.ultimoUso ?? l.criadaEm);
  if (Number.isNaN(t)) return 0;
  const dias = Math.max(0, (agora - t) / 86_400_000);
  const reforco = 1 - Math.pow(0.85, Math.max(0, l.usos ?? 0));
  const base = 0.5 + 0.5 * reforco;
  return Math.round(base * Math.pow(0.5, dias / meiaVidaDias) * 1000) / 1000;
}
