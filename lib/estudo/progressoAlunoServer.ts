/**
 * lib/estudo/progressoAlunoServer — #926: ler e gravar o progresso da pessoa (User.progressoEstudos). Qualquer papel
 * no estudo marca o SEU progresso (o leitor também estuda); só lição que existe na árvore conta. db injetado (testes).
 */
import { validarArvore } from "./arvore";
import { papelNoEstudo, type EstudoDb } from "./server";
import { limparMapa, marcar, idsDasLicoes, type MapaProgresso } from "./progressoAluno";
import type { NoEstudo } from "./tipos";

export type ProgressoDb = {
  user: {
    findUnique(a: { where: { id: string }; select: { progressoEstudos: true } }): Promise<{ progressoEstudos: unknown } | null>;
    update(a: { where: { id: string }; data: { progressoEstudos: never } }): Promise<unknown>;
  };
};

export async function lerMapa(db: ProgressoDb, userId: string): Promise<MapaProgresso> {
  if (!userId) return {};
  // falhou a leitura: a sala abre do mesmo jeito, só sem as marcas
  try {
    const u = await db.user.findUnique({ where: { id: userId }, select: { progressoEstudos: true } });
    return limparMapa(u?.progressoEstudos);
  } catch { return {}; }
}

/** as lições que a pessoa já fez NESTE estudo (só as que ainda existem) */
export function feitasNoEstudo(mapa: MapaProgresso, estudoId: string, arvore: unknown): string[] {
  let a: NoEstudo[] = [];
  try { a = validarArvore(arvore); } catch { a = []; }
  const ids = new Set(idsDasLicoes(a));
  return (mapa[estudoId]?.feitas ?? []).filter((f) => ids.has(f));
}

export type ResultadoMarcar = { ok: true; feitas: string[] } | { ok: false; motivo: "nao_existe" | "invalida" };

export async function marcarLicao(db: EstudoDb & ProgressoDb, estudoId: string, userId: string, licaoId: string, feito: boolean, agora = Date.now()): Promise<ResultadoMarcar> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  let arvore: NoEstudo[];
  try { arvore = validarArvore(r.estudo.arvore); } catch { return { ok: false, motivo: "invalida" }; }
  if (!idsDasLicoes(arvore).includes(licaoId)) return { ok: false, motivo: "invalida" };
  const novo = marcar(await lerMapa(db, userId), estudoId, licaoId, feito, agora);
  await db.user.update({ where: { id: userId }, data: { progressoEstudos: novo as never } });
  return { ok: true, feitas: feitasNoEstudo(novo, estudoId, arvore) };
}
