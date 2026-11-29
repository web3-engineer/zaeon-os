/**
 * lib/quest/prova.ts — a prova de um módulo de curso-TRILHA, corrigida no SERVIDOR (P3). PURO.
 *   provaPublica: a lição como vai pro navegador — perguntas SEM gabarito (nada de correta/explicacao/aceitas) e sem
 *                 desafio/sandbox (a trilha prova só com perguntas).
 *   corrigirProva: compara as respostas com o gabarito do JSON do curso. Aprovado = ≥ 80% dos pontos. REPROVOU → só a
 *                 nota (nenhuma questão diz se acertou: senão, a cada tentativa a pessoa eliminaria opções até achar o
 *                 gabarito). APROVOU → por questão, certa/errada e a explicação da opção ESCOLHIDA — nunca o gabarito.
 */
import type { LicaoCurada } from "@/lib/forja/licaoCurada";
import { normalize } from "@/lib/aulas/normalize";

export const APROVACAO = 0.8;

export type QuestaoPublica =
  | { tipo: "escolha"; enunciado: string; opcoes: string[]; pontos?: number }
  | { tipo: "escrita"; enunciado: string; pontos?: number };

export type LicaoPublica = { estudo: string; prova: QuestaoPublica[] };

export function provaPublica(l: LicaoCurada): LicaoPublica {
  return {
    estudo: l.estudo,
    prova: l.prova.map((q): QuestaoPublica => (q.tipo === "escolha"
      ? { tipo: "escolha", enunciado: q.enunciado, opcoes: q.opcoes.map((o) => o.texto), ...(q.pontos !== undefined ? { pontos: q.pontos } : {}) }
      : { tipo: "escrita", enunciado: q.enunciado, ...(q.pontos !== undefined ? { pontos: q.pontos } : {}) })),
  };
}

export type Resposta = { i: number; opcao?: number; texto?: string };
export type Correcao = { acertos: number; total: number; aprovado: boolean; porQuestao: { i: number; certa: boolean; explicacao?: string }[] };

/** respostas cruas do corpo → por índice de questão (a primeira de cada i vale; lixo é ignorado) */
function porIndice(respostas: unknown): Map<number, Resposta> {
  const m = new Map<number, Resposta>();
  if (!Array.isArray(respostas)) return m;
  for (const r of respostas) {
    if (!r || typeof r !== "object") continue;
    const { i, opcao, texto } = r as Record<string, unknown>;
    if (!Number.isInteger(i) || m.has(i as number)) continue;
    m.set(i as number, { i: i as number, ...(Number.isInteger(opcao) ? { opcao: opcao as number } : {}), ...(typeof texto === "string" ? { texto: texto.slice(0, 300) } : {}) });
  }
  return m;
}

/** escrita com mais palavras que isto não vale: ninguém "enfia" todas as respostas da trilha numa string só */
export const MAX_PALAVRAS_ESCRITA = 6;

/**
 * escrita: a resposta contém uma aceita como PALAVRAS INTEIRAS ("em rust" ✓, "trust" ✗), normalizado (caixa, acento,
 * pontuação, espaços), com no máximo 6 palavras. Vazia nunca vale.
 */
function escritaCerta(texto: string | undefined, aceitas: string[]): boolean {
  const t = normalize(texto);
  if (!t || t.split(" ").length > MAX_PALAVRAS_ESCRITA) return false;
  const emVolta = ` ${t} `;
  return aceitas.map(normalize).some((a) => a && emVolta.includes(` ${a} `));
}

export function corrigirProva(l: LicaoCurada, respostas: unknown): Correcao {
  const r = porIndice(respostas);
  let acertos = 0, total = 0;
  const porQuestao = l.prova.map((q, i) => {
    const pts = q.pontos ?? 1;
    total += pts;
    const resp = r.get(i);
    if (q.tipo === "escolha") {
      const op = resp?.opcao !== undefined ? q.opcoes[resp.opcao] : undefined;
      const certa = !!op?.correta;
      if (certa) acertos += pts;
      return { i, certa, ...(op?.explicacao ? { explicacao: op.explicacao } : {}) };
    }
    const certa = escritaCerta(resp?.texto, q.aceitas);
    if (certa) acertos += pts;
    return { i, certa };
  });
  const aprovado = total > 0 && acertos / total >= APROVACAO;
  return { acertos, total, aprovado, porQuestao: aprovado ? porQuestao : [] };
}
