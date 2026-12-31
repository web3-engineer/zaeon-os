/**
 * lib/ilustracao/estado — o que o desenho mostra em cada card da lição (PURO). A regra, na ordem:
 *   1. o gerador marcou um momento para este card (as palavras do texto, ou a pergunta) → vale o momento;
 *   2. pergunta sem momento → o desenho aberto e SEM nomes: ele ajuda a pensar, não entrega a resposta;
 *   3. texto → aberto, no passo da peça que o card cita primeiro; o 1º card da lição mostra a coisa fechada, por fora.
 * A camada sobe com a lição: a 0 no começo, a mais rica no fim (um momento pode pedir outra). Pergunta nunca mostra nome.
 */
import { liso, temTrecho } from "@/lib/estudo/passos";
import type { DadosDaIlustracao, EstadoDoDesenho } from "./tipos";

export type CardDoPalco = { tipo: "texto" | "pergunta" | "arquivo"; texto: string };

const camadaPeloAvanco = (indice: number, total: number, camadas: number): number =>
  Math.max(0, Math.min(camadas - 1, Math.floor((Math.max(0, indice) / Math.max(1, total)) * camadas)));

/** a peça que o texto cita primeiro (pelo nome dela, sem acento) */
export function pecaCitada(texto: string, pecas: DadosDaIlustracao["pecas"]): string | undefined {
  const t = ` ${liso(texto)} `;
  let melhor: string | undefined, onde = Infinity;
  for (const p of pecas) {
    const n = liso(p.nome);
    if (n.length < 4) continue;
    const i = t.indexOf(` ${n}`);
    if (i >= 0 && i < onde) { onde = i; melhor = p.id; }
  }
  return melhor;
}

export function estadoDoCard(d: DadosDaIlustracao, card: CardDoPalco | undefined, indice: number, total: number): { camada: number; estado: EstadoDoDesenho } {
  const camada = camadaPeloAvanco(indice, total, d.camadas), ids = new Set(d.pecas.map((p) => p.id));
  const limpo = (s: EstadoDoDesenho): EstadoDoDesenho => ({
    ...(s.fechado ? { fechado: true } : { corte: typeof s.corte === "number" && Number.isFinite(s.corte) ? Math.max(0, Math.min(1, s.corte)) : 1 }),
    ...(s.foco && ids.has(s.foco) ? { foco: s.foco } : {}), ...(s.destaque && ids.has(s.destaque) ? { destaque: s.destaque } : {}),
    ...(s.rotulos === false ? { rotulos: false } : {}),
  });
  if (!card) return { camada: d.camadas - 1, estado: { corte: 1 } };
  const pergunta = card.tipo === "pergunta";
  const m = (d.momentos ?? []).find((x) => (pergunta ? !!x.pergunta && liso(x.pergunta).slice(0, 200) === liso(card.texto).slice(0, 200) : !!x.trecho && temTrecho(card.texto, x.trecho)));
  if (m) return { camada: Math.max(0, Math.min(d.camadas - 1, m.camada ?? camada)), estado: { ...limpo(m.estado), ...(pergunta ? { rotulos: false } : {}) } };
  if (pergunta) return { camada, estado: { corte: 1, rotulos: false } };
  if (indice === 0) return { camada: 0, estado: { fechado: true } };
  const foco = pecaCitada(card.texto, d.pecas);
  return { camada, estado: { corte: 1, ...(foco ? { foco } : {}) } };
}
