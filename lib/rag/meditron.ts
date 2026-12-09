/**
 * lib/rag/meditron.ts — a decisão de cada vinheta do MeditronFO (pura, com testes); o I/O mora em
 * scripts/meditron-para-jsonl.ts.
 *
 * A ORIGEM: EPFLiGHT/fully-open-meditron (laboratório LiGHT da EPFL), componente `guidelines_qa`:
 * 129.767 vinhetas clínicas de múltipla escolha geradas pelo gpt-oss-120b a partir de 14.192 diretrizes
 * clínicas de 16 instituições, cada uma respondível só pela diretriz, com resposta comentada e gabarito.
 * Licença Apache-2.0 (comercial ok). Só este componente: o `curated_qa` mistura fontes de licença de
 * pesquisa (LiveQA) e CC BY-SA (AfriMed-QA), e o cartão do dataset manda conferir antes de redistribuir.
 */
export const MEDITRON_DATASET = "EPFLiGHT/fully-open-meditron";
/** REVISÃO FIXADA (2026-12-03): dado derivado de fonte que muda não se reproduz. */
export const MEDITRON_REVISAO = "647f7630078ef5cf4a1a6409f9c7f02a51f45008";
export const MEDITRON_ARQUIVOS = ["train-00000.parquet", "train-00001.parquet", "train-00002.parquet"] as const;
export const urlMeditron = (nome: string) =>
  `https://huggingface.co/datasets/${MEDITRON_DATASET}/resolve/${MEDITRON_REVISAO}/data/guidelines_qa/${nome}`;

export const RODAPE_MEDITRON = `Fonte: ${MEDITRON_DATASET}, componente guidelines_qa (MeditronFO, laboratório LiGHT/EPFL), `
  + `revisão ${MEDITRON_REVISAO.slice(0, 7)} — licença Apache-2.0. Vinheta e resposta escritas pelo modelo gpt-oss-120b `
  + "a partir de diretrizes clínicas; material de estudo, não substitui avaliação de um profissional de saúde.";

export type DocumentoMeditron = { chave: string; titulo: string; area: string; texto: string };

/** A primeira frase do caso, sem as alternativas: é o que diz do que o caso trata. */
export function tituloDoCaso(pergunta: string): string {
  const corpo = String(pergunta).split(/\n\s*A\)/)[0].replace(/\s+/g, " ").trim();
  const frase = (corpo.match(/^.*?[.?!](?=\s|$)/)?.[0] ?? corpo).trim();
  const curta = frase.length > 110 ? `${frase.slice(0, 107).replace(/\s+\S*$/, "")}…` : frase;
  return `Caso clínico de diretriz: ${curta}`;
}

/** A letra em que a resposta comentada fecha ("The answer is D."), ou null. Vale a ÚLTIMA, que é a conclusão. */
export function letraDaResposta(resposta: string): string | null {
  const todas = [...String(resposta).matchAll(/the answer is\W{0,4}([A-J])\b/gi)];
  return todas.length ? todas[todas.length - 1][1].toUpperCase() : null;
}

/** Linha do parquet → documento no contrato de lib/rag/ingerir, ou null se a vinheta não serve. */
export function documentoDaVinheta(linha: Record<string, unknown> | null | undefined, area = "medicina"): DocumentoMeditron | null {
  const msgs = Array.isArray(linha?.messages) ? (linha!.messages as Array<{ role?: unknown; content?: unknown }>) : [];
  const pergunta = String(msgs.find((m) => m?.role === "user")?.content ?? "").trim();
  const resposta = String(msgs.find((m) => m?.role === "assistant")?.content ?? "").trim();
  const gabarito = String(linha?.gold_label ?? "").trim();
  // sem gabarito ou sem a resposta fechada, a vinheta não ensina nada verificável
  if (!linha?.id || pergunta.length < 80 || resposta.length < 80 || !/^[A-J]$/.test(gabarito)) return null;
  // a resposta comentada tem de fechar no MESMO gabarito: discordando, o documento ensinaria as duas coisas
  if (letraDaResposta(resposta) !== gabarito) return null;
  return {
    chave: `meditronfo-${String(linha.id)}`,
    titulo: tituloDoCaso(pergunta),
    area,
    texto: "Caso clínico gerado a partir de diretriz clínica (em inglês, corpus MeditronFO).\n\n"
      + `**Caso e pergunta:**\n${pergunta}\n\n**Resposta comentada:**\n${resposta}\n\nGabarito: ${gabarito}.\n\n${RODAPE_MEDITRON}`,
  };
}

/**
 * AMOSTRA ESPAÇADA, não as primeiras N: o arquivo vem ordenado por diretriz, então as primeiras 10 mil
 * cobririam poucas diretrizes. Passo fixo sobre o total = as mesmas linhas toda vez, espalhadas por todas.
 */
export function indicesEspacados(total: number, quantos: number): Set<number> {
  if (!Number.isFinite(quantos) || quantos < 1) throw new Error(`quantidade inválida: ${quantos} (use um número inteiro ≥ 1)`);
  const n = Math.max(0, Math.min(Math.floor(quantos), total));
  const passo = n ? total / n : 0;
  return new Set(Array.from({ length: n }, (_, i) => Math.floor(i * passo)));
}
