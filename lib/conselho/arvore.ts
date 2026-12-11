/**
 * lib/conselho/arvore.ts — a Árvore Septacentesimal de UM estudo (PURO; K4).
 *
 * 7 níveis por ciclo. O ciclo 1 percorre 1..7; os ciclos seguintes percorrem 4..7 (o `lancar` abre o
 * próximo). A árvore é expandida sob demanda: só existe o caminho escolhido e as opções debatidas.
 * Regras duras: NUNCA reabre nó decidido (só o veto reabre o mesmo nível) e NUNCA pula nível.
 */
import { acharNo, idsDosNos, primeiraLicao, validarArvore } from "@/lib/estudo/arvore";
import type { NoEstudo } from "@/lib/estudo/tipos";
import type { Opcao, Pauta } from "@/lib/reuniao/tipos";
import { extrairJson, obj, str } from "@/lib/reuniao/json";
import type { Ficha } from "./ficha";
import { NIVEIS, ROTULO_NIVEL, type Nivel, type Referencia } from "./referencias";
import { brainstorm, type DepsBrainstorm } from "./brainstorm";

export { NIVEIS, ROTULO_NIVEL, type Nivel };
export const nivelDe = (n: number): Nivel => NIVEIS[Math.min(7, Math.max(1, Math.floor(n))) - 1];

export type GatilhoArvore = "criado" | "fase2" | "produto_provada" | "quase_final" | "concluido" | "veto" | "manual";
export type EstadoArvore = { ciclo: number; nivelAtual: number; nosDecididos: number[] };

/** O primeiro nível de um ciclo: 1 no primeiro, 4 nos seguintes. */
export const primeiroNivel = (ciclo: number): number => (ciclo <= 1 ? 1 : 4);

/**
 * criado → [1,2,3] · fase2 → [4] · produto_provada → [5] · quase_final → [6] · concluido → [7] e, com o 7
 * decidido, ciclo+1 com [4] · veto → o mesmo nível (`nivelAtual`) · manual → o próximo nível livre.
 * Pular nível devolve [] (espera).
 */
export function niveisParaAbrir(g: GatilhoArvore, s: EstadoArvore): { ciclo: number; niveis: number[] } {
  const feitos = new Set(s.nosDecididos);
  const nada = { ciclo: s.ciclo, niveis: [] as number[] };
  if (g === "veto") return s.nivelAtual >= 1 && s.nivelAtual <= 7 ? { ciclo: s.ciclo, niveis: [s.nivelAtual] } : nada;
  if (g === "concluido" && feitos.has(7)) return { ciclo: s.ciclo + 1, niveis: [4] };

  const inicio = primeiroNivel(s.ciclo);
  const pode = (n: number) => n >= inicio && !feitos.has(n) && (n === inicio || feitos.has(n - 1));
  if (g === "manual") {
    for (let n = inicio; n <= 7; n++) if (pode(n)) return { ciclo: s.ciclo, niveis: [n] };
    return nada;
  }
  const alvo: Record<Exclude<GatilhoArvore, "veto" | "manual">, number[]> = {
    criado: [1, 2, 3], fase2: [4], produto_provada: [5], quase_final: [6], concluido: [7],
  };
  const pendentes = alvo[g].filter((n) => n >= inicio && !feitos.has(n));
  if (!pendentes.length || !pode(pendentes[0])) return nada;
  // o lote é uma cadeia: cada nível seguinte só roda depois do anterior decidido (o orquestrador garante a ordem)
  return { ciclo: s.ciclo, niveis: pendentes };
}

/** Estudo individual (sem tarefas): a fração de lições feitas vira gatilho. */
export function gatilhoDoProgresso(fracao: number): Exclude<GatilhoArvore, "criado" | "veto" | "manual"> | null {
  if (!(fracao > 0)) return null;
  if (fracao >= 1) return "concluido";
  if (fracao >= 0.8) return "quase_final";
  if (fracao >= 0.5) return "produto_provada";
  if (fracao >= 0.25) return "fase2";
  return null;
}
/** A ordem dos gatilhos de avanço (um estudo que já passou do 3º também passou do 1º e do 2º). */
export const GATILHOS_EM_ORDEM = ["fase2", "produto_provada", "quase_final", "concluido"] as const;

export function fichaEmTexto(f: Ficha): string {
  const a = f.academico, p = f.pratico;
  return [
    `FICHA DO ESTUDO`,
    `Acadêmico — área: ${[a.area, a.subarea].filter(Boolean).join(" / ")}; conceitos: ${a.conceitos.join(", ") || "—"}; pergunta: ${a.pergunta}; lacuna: ${a.lacuna || "—"}.`,
    a.estadoDaArte.length
      ? `Fontes conferidas (as únicas que podem ser citadas como fato):\n${a.estadoDaArte.map((x, i) => `${i + 1}. ${x.titulo}${x.ano ? ` (${x.ano})` : ""}${x.doi ? ` doi:${x.doi}` : ""}`).join("\n")}`
      : `Fontes conferidas: nenhuma.`,
    `Prático — problema: ${p.problema}; para quem: ${p.publico || "—"}; pode virar: ${p.podeVirar || "—"}; inovação: ${p.inovacao || "—"}; menor passo: ${p.menorPasso}.`,
    f.hipoteses.length ? `Hipóteses (sem fonte): ${f.hipoteses.join("; ")}.` : "",
  ].filter(Boolean).join("\n");
}

/** A pauta de um nível = o molde da referência + a Ficha + o que o conselho já decidiu (`livro`). */
export function pautaDoNo(ref: Referencia, nivel: number, ficha: Ficha, livro: string[], veto?: string): Pauta {
  const molde = ref.pautas[nivelDe(nivel)];
  return {
    titulo: `Nível ${nivel} — ${molde.titulo}`,
    contexto: [fichaEmTexto(ficha), `O que conta como "virou realidade" nesta referência (${ref.nome}): ${ref.provaDeMundo}`],
    perguntas: [...molde.perguntas, ...(veto ? [`O dono do estudo vetou a decisão anterior deste nível. Motivo dele: "${veto}". O que muda?`] : [])],
    regras: [...molde.regras, ...(veto ? ["A decisão vetada não pode ser repetida sem responder ao motivo do veto."] : [])],
    ...(livro.length ? { resumosAnteriores: livro } : {}),
  };
}

export const OPCOES_MIN = 2, OPCOES_MAX = 4;
export function normalizarOpcoes(raw: unknown): Opcao[] {
  const o = extrairJson(raw);
  const arr = Array.isArray(o) ? o : Array.isArray(obj(o).opcoes) ? (obj(o).opcoes as unknown[]) : [];
  const out = arr.map(obj).map((x) => ({ titulo: str(x.titulo, 140), racional: str(x.racional, 600) }))
    .filter((x) => x.titulo && x.racional).slice(0, OPCOES_MAX).map((x, i) => ({ id: `o${i + 1}`, ...x }));
  return out.length >= OPCOES_MIN ? out : [];
}

export const PROMPT_OPCOES =
  `Antes do debate, proponha de ${OPCOES_MIN} a ${OPCOES_MAX} OPÇÕES de desenvolvimento para esta pauta, realmente diferentes entre si ` +
  `(não variações da mesma). Responda SÓ com JSON {"opcoes":[{"titulo":"","racional":"por que esta opção, o que ela custa"}]}.`;

export type DepsOpcoes = DepsBrainstorm & { propostaDoPI(prompt: string): Promise<unknown> };
/** Níveis 1–2 não têm opções; o 3 é o brainstorm (revisão cega); do 4 em diante o PI propõe 2..4. */
export async function gerarOpcoes(
  a: { nivel: number; membros: string[]; seed: string }, d: DepsOpcoes,
): Promise<{ opcoes: Opcao[]; chamadas: number }> {
  if (a.nivel < 3) return { opcoes: [], chamadas: 0 };
  if (a.nivel === 3) { const b = await brainstorm(a.membros, a.seed, d); return { opcoes: b.opcoes, chamadas: b.chamadas }; }
  try { return { opcoes: normalizarOpcoes(await d.propostaDoPI(PROMPT_OPCOES)), chamadas: 1 }; }
  catch { return { opcoes: [], chamadas: 1 }; }
}

/* ── onde a ata mora na árvore do ESTUDO ───────────────────────────────────────────────────── */
export const NO_ATAS = "conselho-atas";
export const NO_MODULO_CONSELHO = "conselho";

/**
 * Garante o nó das atas, UMA vez: uma pasta "Conselho · Atas" dentro da 1ª lição (pasta não conta como
 * lição no progresso da pessoa). Estudo sem lição nenhuma ganha o módulo "Conselho" com a lição "Atas".
 * Idempotente, não mexe nos outros nós; se a árvore não aceitar (tetos), devolve `noId: null`.
 */
export function garantirNoDoConselho(arvore: unknown): { arvore: NoEstudo[]; mudou: boolean; noId: string | null } {
  let atual: NoEstudo[];
  try { atual = validarArvore(arvore); } catch { atual = []; }
  if (idsDosNos(atual).has(NO_ATAS)) return { arvore: atual, mudou: false, noId: NO_ATAS };
  const copia = validarArvore(atual);
  const licaoId = primeiraLicao(copia);
  if (licaoId) acharNo(copia, licaoId)!.filhos.push({ id: NO_ATAS, tipo: "pasta", titulo: "Conselho · Atas", filhos: [] });
  else copia.push({ id: NO_MODULO_CONSELHO, tipo: "modulo", titulo: "Conselho", filhos: [{ id: NO_ATAS, tipo: "licao", titulo: "Atas", filhos: [] }] });
  const valida = validarArvore(copia);
  return idsDosNos(valida).has(NO_ATAS) ? { arvore: valida, mudou: true, noId: NO_ATAS } : { arvore: atual, mudou: false, noId: null };
}
