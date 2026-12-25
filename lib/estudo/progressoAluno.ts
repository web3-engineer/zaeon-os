/**
 * lib/estudo/progressoAluno — #926: o PROGRESSO de cada pessoa num estudo (as lições que ela marcou como feitas).
 * Não confundir com a REVISÃO da lição (lib/estudo/tipos: agentes/professor aprovaram o conteúdo): aquilo é a
 * qualidade do material; isto é o quanto a pessoa já estudou. Fica NA CONTA (User.progressoEstudos), como o
 * toursVistos do #917: vale em qualquer aparelho. Funções puras; o banco fica em progressoAlunoServer.
 *
 *   { [estudoId]: { feitas: [licaoId…], em: <quando mexeu por último, ms>, licoes?: { [licaoId]: ResultadoLicao } } }
 *
 * `licoes` = o resultado em cada lição (./resultado): até onde foi, o tempo e as respostas.
 */
import type { NoEstudo } from "./tipos";
import { juntar, limparResultado, type ResultadoLicao } from "./resultado";

export type ProgressoDeUm = { feitas: string[]; em: number; licoes?: Record<string, ResultadoLicao> };
export type MapaProgresso = Record<string, ProgressoDeUm>;
/** o que a lista e a sala mostram de um estudo */
export type ResumoProgresso = { licoes: number; feitas: number; em?: number; passo?: number;
  /** #930: o nome da lição do `passo` ("Fase escura"), para o "Continuar" e o "Pronto para começar" da lista */
  passoNome?: string };
export type LicaoNumerada = { no: NoEstudo; numero: string };

/** tetos: a conta não cresce sem fim (os estudos mexidos há mais tempo saem primeiro) */
export const MAX_ESTUDOS = 200;
export const MAX_LICOES = 500;
/** o detalhe das lições pesa mais: só dos estudos mexidos por último, e até tantas lições em cada */
export const MAX_COM_DETALHE = 40, MAX_DETALHES = 120;
const ID = /^[\w-]{1,64}$/;
/** id de lição: o mesmo que a árvore aceita (validarArvore guarda qualquer texto), só com um teto e sem caractere de controle */
// eslint-disable-next-line no-control-regex
export const licaoIdValido = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 200 && !/[\u0000-\u001f]/.test(x);

/** o que veio do banco (ou de qualquer lugar) → um mapa limpo; lixo vira nada */
export function limparMapa(x: unknown): MapaProgresso {
  if (!x || typeof x !== "object" || Array.isArray(x)) return {};
  const out: MapaProgresso = {};
  for (const [id, v] of Object.entries(x as Record<string, unknown>)) {
    if (!ID.test(id) || !v || typeof v !== "object") continue;
    const p = v as { feitas?: unknown; em?: unknown; licoes?: unknown };
    const feitas = Array.isArray(p.feitas) ? [...new Set(p.feitas.filter(licaoIdValido))].slice(0, MAX_LICOES) : [];
    const em = typeof p.em === "number" && Number.isFinite(p.em) && p.em > 0 ? p.em : 0;
    const licoes = p.licoes && typeof p.licoes === "object" && !Array.isArray(p.licoes)
      ? Object.fromEntries(Object.entries(p.licoes).filter(([l]) => licaoIdValido(l)).slice(-MAX_DETALHES).flatMap(([l, r]) => { const ok = limparResultado(r); return ok ? [[l, ok]] : []; })) : {};
    out[id] = { feitas, em, ...(Object.keys(licoes).length ? { licoes } : {}) };
  }
  return aparar(out);
}

/** passou do teto: ficam os mexidos por último */
function aparar(m: MapaProgresso): MapaProgresso {
  const ids = Object.keys(m), comDetalhe = ids.filter((id) => m[id].licoes);
  if (comDetalhe.length > MAX_COM_DETALHE) {
    const sai = new Set(comDetalhe.sort((a, b) => m[b].em - m[a].em).slice(MAX_COM_DETALHE));
    m = Object.fromEntries(Object.entries(m).map(([id, p]) => [id, sai.has(id) ? { feitas: p.feitas, em: p.em } : p]));
  }
  if (ids.length <= MAX_ESTUDOS) return m;
  const fica = new Set(ids.sort((a, b) => m[b].em - m[a].em).slice(0, MAX_ESTUDOS));
  return Object.fromEntries(Object.entries(m).filter(([id]) => fica.has(id)));
}

/** marca (ou desmarca) uma lição como feita; `em` vira agora */
export function marcar(m: MapaProgresso, estudoId: string, licaoId: string, feito: boolean, agora = Date.now()): MapaProgresso {
  const antes = m[estudoId]?.feitas ?? [];
  const feitas = feito ? [...new Set([...antes, licaoId])].slice(-MAX_LICOES) : antes.filter((f) => f !== licaoId);
  return aparar({ ...m, [estudoId]: { ...m[estudoId], feitas, em: agora } });
}

/** junta o resultado de uma lição ao que já estava guardado; `em` vira agora */
export function guardarResultado(m: MapaProgresso, estudoId: string, licaoId: string, r: ResultadoLicao, agora = Date.now()): MapaProgresso {
  const p = m[estudoId] ?? { feitas: [], em: 0 }, { [licaoId]: antes, ...outras } = p.licoes ?? {};
  // a mexida por último fica no fim: é a que sai por último quando passa do teto
  return aparar({ ...m, [estudoId]: { ...p, em: agora, licoes: Object.fromEntries([...Object.entries(outras), [licaoId, juntar(antes, r)] as const].slice(-MAX_DETALHES)) } });
}

/** as lições do estudo na ordem da árvore, com o número de cada uma ("1.2", igual à árvore da sala) — lição só mora em módulo */
export function licoesEmOrdem(arvore: NoEstudo[]): LicaoNumerada[] {
  const out: LicaoNumerada[] = [];
  arvore.forEach((m, i) => {
    if (m.tipo !== "modulo") return;
    m.filhos.forEach((l, j) => { if (l.tipo === "licao") out.push({ no: l, numero: `${i + 1}.${j + 1}` }); });
  });
  return out;
}

/** os ids das lições (para a lista: a árvore não sai do servidor) */
export const idsDasLicoes = (arvore: NoEstudo[]): string[] => licoesEmOrdem(arvore).map((l) => l.no.id);

/** quantas lições, quantas feitas (só as que ainda existem) e a ATUAL: a 1ª, na ordem, que ainda não foi feita */
export function progressoNaArvore(arvore: NoEstudo[], feitas: readonly string[]): { licoes: number; feitas: number; atual: LicaoNumerada | null } {
  const todas = licoesEmOrdem(arvore), f = new Set(feitas);
  return { licoes: todas.length, feitas: todas.filter((l) => f.has(l.no.id)).length, atual: todas.find((l) => !f.has(l.no.id)) ?? null };
}

/** o resumo de um estudo da lista, a partir das lições dele (na ordem da árvore) e do mapa da pessoa.
 *  `passo` = o número da 1ª lição que falta (é onde a sala abre), não "feitas + 1": dá para fazer fora de ordem */
export function resumoDoEstudo(licaoIds: readonly string[], p?: ProgressoDeUm, titulos?: readonly string[]): ResumoProgresso {
  const ids = new Set(licaoIds), f = new Set(p?.feitas ?? []);
  const feitas = [...f].filter((x) => ids.has(x)).length;
  const i = licaoIds.findIndex((x) => !f.has(x));
  const nome = i >= 0 ? titulos?.[i]?.trim().slice(0, 80) : undefined;
  return { licoes: ids.size, feitas, ...(p?.em ? { em: p.em } : {}), ...(i >= 0 ? { passo: i + 1 } : {}), ...(nome ? { passoNome: nome } : {}) };
}

/** a frase da lista: "sem lições ainda" · "não começou" · "2 de 4" · "concluído" */
export function rotuloProgresso(r: ResumoProgresso): string {
  if (!r.licoes) return "sem lições ainda";
  if (!r.feitas) return "não começou";
  if (r.feitas >= r.licoes) return "concluído";
  return `${r.feitas} de ${r.licoes}`;
}

/** "Continuar de onde parou": o estudo começado e não terminado que a pessoa mexeu por último */
export function escolherContinuar<T extends { id: string; progresso?: ResumoProgresso }>(estudos: readonly T[]): T | null {
  let melhor: T | null = null;
  for (const e of estudos) {
    const p = e.progresso;
    if (!p || !p.em || !p.licoes || !p.feitas || p.feitas >= p.licoes) continue; // desmarcou tudo = "não começou"
    if (!melhor || (melhor.progresso!.em ?? 0) < p.em) melhor = e;
  }
  return melhor;
}

/** #930: "Pronto para começar" — sem nada começado, o estudo mais recente que já tem lições e nenhuma feita
 *  (a lista chega do mais novo para o mais velho). Só vale quando não há "Continuar". */
export function escolherComecar<T extends { id: string; progresso?: ResumoProgresso }>(estudos: readonly T[]): T | null {
  return estudos.find((e) => !!e.progresso && e.progresso.licoes > 0 && e.progresso.feitas === 0) ?? null;
}

/** #930: a linha do topo da lista — "Biologia vegetal · Passo 2 de 4: Fase escura" */
export function linhaDoPasso(p: ResumoProgresso): string {
  const n = p.passo ?? Math.min(p.feitas + 1, p.licoes);
  return `Passo ${n} de ${p.licoes}${p.passoNome ? `: ${p.passoNome}` : ""}`;
}

/** o nome do arquivo como a pessoa lê: "resumo.md" → "Resumo", "resumo-2.md" → "Resumo 2" (os outros, iguais) */
export function nomeDeExibicao(nome: string): string {
  const m = /^(.+?)(?:-(\d+))?\.md$/i.exec(nome.trim());
  if (!m) return nome;
  const base = m[1].replace(/[-_]+/g, " ").trim();
  const bonito = base.charAt(0).toLocaleUpperCase("pt-BR") + base.slice(1);
  return m[2] ? `${bonito} ${m[2]}` : bonito;
}

/** o exemplo da caixa da conversa, com o assunto da lição (antes era sempre "suturas") */
export function exemploDaConversa(licao?: string | null): string {
  const t = (licao ?? "").trim();
  return t ? `Ex.: faz um resumo de ${t.length > 40 ? `${t.slice(0, 40)}…` : t}` : "Ex.: faz um resumo desta lição";
}
