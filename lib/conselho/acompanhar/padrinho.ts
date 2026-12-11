/**
 * lib/conselho/acompanhar/padrinho.ts — quem do conselho adota cada pessoa do estudo (K8). A escolha é PURA e estável.
 *
 * Pela tarefa que a pessoa pegou (a parte da tarefa → o papel mais próximo) ou, sem tarefa, pela fase da lição em
 * que ela está. Empate: o especialista com MENOS afilhados naquele estudo. Quem já tem padrinho fica com ele.
 */
import { ESPECIALISTAS, type PapelEspecialista } from "../especialistas";
import type { MembroGuardado } from "../server";

/** Os papéis mais úteis em cada uma das 4 fases do estudo (Fundamento · Prova de conceito · Produto · Final). */
export const PAPEIS_DA_FASE: readonly PapelEspecialista[][] = [
  ["metodologo", "revisor_literatura", "estrategista_produto", "mentor_dominio", "conteudo"],
  ["engenheiro_principal", "entrega_enxuta", "estatistico", "back", "front"],
  ["front", "back", "design", "plataforma", "qa", "conteudo"],
  ["qa", "editor_abnt", "etica_pesquisa", "seguranca", "performance"],
];

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const palavras = (s: string) => new Set(semAcento(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 4));

/** Quanto o texto da tarefa "fala a língua" do papel: palavras em comum com o rótulo, o foco e as perguntas dele. */
export function afinidade(papel: PapelEspecialista, texto: string): number {
  const e = ESPECIALISTAS[papel];
  if (!e) return 0;
  const doPapel = palavras([e.rotulo, ...e.foco, ...e.perguntasChave, papel.replace(/_/g, " ")].join(" "));
  let n = 0;
  for (const w of palavras(texto)) if (doPapel.has(w)) n++;
  return n;
}

export function escolherPadrinho(a: {
  membros: MembroGuardado[];
  /** a tarefa que a pessoa pegou (grupo) */
  tarefa?: { parte?: string | null; titulo?: string | null; descricao?: string | null } | null;
  /** 0..3: a fase da lição em que ela está (sem tarefa) */
  fase?: number | null;
  /** quantos afilhados cada especialista já tem NESTE estudo */
  afilhados?: Record<string, number>;
  /** o padrinho que ela já tem (estável) */
  atual?: string | null;
}): string | null {
  const membros = a.membros.filter((m) => m?.agentKey);
  if (!membros.length) return null;
  if (a.atual && membros.some((m) => m.agentKey === a.atual)) return a.atual;
  const carga = (k: string) => a.afilhados?.[k] ?? 0;
  const ordem = new Map(membros.map((m, i) => [m.agentKey, i]));
  const menosCarregado = (c: MembroGuardado[]) => [...c].sort((x, y) => carga(x.agentKey) - carga(y.agentKey) || ordem.get(x.agentKey)! - ordem.get(y.agentKey)!)[0].agentKey;

  const texto = [a.tarefa?.parte, a.tarefa?.titulo, a.tarefa?.descricao].filter(Boolean).join(" ");
  if (texto.trim()) {
    const pontos = membros.map((m) => ({ m, n: afinidade(m.papel as PapelEspecialista, texto) }));
    const melhor = Math.max(...pontos.map((p) => p.n));
    if (melhor > 0) return menosCarregado(pontos.filter((p) => p.n === melhor).map((p) => p.m));
  }
  const fase = Math.min(3, Math.max(0, Math.trunc(a.fase ?? 0)));
  const daFase = membros.filter((m) => PAPEIS_DA_FASE[fase].includes(m.papel as PapelEspecialista));
  return menosCarregado(daFase.length ? daFase : membros);
}
