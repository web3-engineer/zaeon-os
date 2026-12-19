/**
 * lib/estudo/gerador/chave — as LIÇÕES-CHAVE do estudo: onde vale um vídeo próprio e a curadoria do YouTube. Não em toda
 * lição (o vídeo é caro e vira ruído): a INTRODUÇÃO e os conceitos mais difíceis do ESTUDO INTEIRO — os que o esqueleto
 * marcou com `chave: true` (laboratório dez/2026: "um por fase" punha vídeo em "Testes" e "Integração Contínua" e deixava
 * "Redes Neurais" sem). Lição de ferramenta, processo ou entrega nunca entra. Teto: MAX_CHAVE. PURA.
 */
import { ehIntroducao } from "./didatica";

type L = { titulo: string; objetivo?: string; chave?: boolean };

/** a introdução + 4 conceitos */
export const MAX_CHAVE = 5;
/** sem marca, quantos conceitos a heurística escolhe (nas duas primeiras fases) */
const SEM_MARCA = 2;

/** lição que ensina a fazer/entregar, não um conceito: vídeo explicando não ajuda */
const PROCESSO = /\b(testes?\b|deploy|implanta[çc][ãa]o|integra[çc][ãa]o cont[íi]nua|ci\s*\/\s*cd|documenta[çc][ãa]o|readme|relat[óo]rio (final|t[ée]cnico)|apresenta[çc][ãa]o (d[oa]s?|final)\b|demo\b|empacotamento|monitoramento|logging)/i;

/** os TÍTULOS das lições-chave, na ordem da trilha */
export function licoesChave(fases: { titulo: string; licoes: L[] }[]): Set<string> {
  const r = new Set<string>();
  const intro = fases[0]?.licoes[0];
  if (intro && ehIntroducao(intro.titulo)) r.add(intro.titulo);
  const conceitos = fases.flatMap((f, i) => f.licoes.map((l) => ({ ...l, fase: i }))).filter((l) => !r.has(l.titulo) && !PROCESSO.test(l.titulo));
  const marcadas = conceitos.filter((l) => l.chave);
  const escolhidas = marcadas.length ? marcadas
    : [...conceitos.filter((l) => l.fase <= 1)].sort((a, b) => (b.objetivo?.length ?? 0) - (a.objetivo?.length ?? 0)).slice(0, SEM_MARCA);
  const vez = new Set(escolhidas.map((l) => l.titulo));
  for (const l of conceitos) if (vez.has(l.titulo) && r.size < MAX_CHAVE) r.add(l.titulo);
  return r;
}
