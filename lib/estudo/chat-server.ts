/**
 * lib/estudo/chat-server — criar um estudo / mover o que se salva de lição, PELO CHAT (runChatTurn: bloco aguardado,
 * .catch(() => null)). Db e geração injetáveis. Mover só com conversa ligada a estudo + papel que escreve.
 */
import { podeEscrever } from "@/lib/cartolina/access";
import type { StructuredAnswer } from "@/lib/agent/contracts";
import type { GenJson } from "@/lib/map/gatekeeper";
import { acharNo, primeiraLicao, validarArvore } from "./arvore";
import { pedeCriarEstudo, pedeMoverPara } from "./intencao";
import { proporArvore } from "./propor";
import { criarEstudo, papelNoEstudo, type EstudoDb } from "./server";
import type { NoEstudo } from "./tipos";

type ConvRow = { id: string; estudoId: string | null; noId: string | null };
export type ChatDb = EstudoDb & {
  conversation: EstudoDb["conversation"] & {
    findFirst(a: { where: { userId: string; scopeId: string }; orderBy: { updatedAt: "desc" } }): Promise<ConvRow | null>;
    update(a: { where: { id: string }; data: { estudoId?: string; noId?: string } }): Promise<unknown>;
  };
};
export type ChatDeps = { db: ChatDb; ensure: (userId: string, surface: "estudos", scopeId: string, opts: object) => Promise<string>; gen?: GenJson };
type Estudo = NonNullable<StructuredAnswer["estudo"]>;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const licoes = (a: NoEstudo[]): NoEstudo[] => a.flatMap((n) => (n.tipo === "licao" ? [n] : []).concat(licoes(n.filhos)));

/** exato primeiro; depois um único "começa com"; ambíguo = null */
export function acharLicaoPorTitulo(arvore: NoEstudo[], titulo: string): NoEstudo | null {
  const t = norm(titulo);
  if (!t) return null;
  const todas = licoes(arvore);
  const exatas = todas.filter((l) => norm(l.titulo) === t);
  if (exatas.length === 1) return exatas[0];
  if (exatas.length > 1) return null;
  if (t.length < 4) return null;
  const ini = todas.filter((l) => norm(l.titulo).startsWith(t));
  return ini.length === 1 ? ini[0] : null;
}

export async function estudoDoChat(a: { userId: string; scopeId: string | null; prompt: string }, deps: ChatDeps): Promise<Estudo | null> {
  if (!a.scopeId) return null;
  const tema = pedeCriarEstudo(a.prompt);
  if (tema) {
    const conv = await deps.db.conversation.findFirst({ where: { userId: a.userId, scopeId: a.scopeId }, orderBy: { updatedAt: "desc" } });
    if (conv?.estudoId) {
      const r = await papelNoEstudo(deps.db, conv.estudoId, a.userId);
      return { estudoId: conv.estudoId, titulo: r?.estudo.titulo ?? "", acao: "criado", motivo: "ja_tem_estudo" };
    }
    const convId = conv?.id ?? await deps.ensure(a.userId, "estudos", a.scopeId, {});
    const arvore = await proporArvore(tema, deps.gen);
    const e = await criarEstudo(deps.db, { ownerId: a.userId, titulo: tema, arvore });
    const lic = primeiraLicao(arvore);
    await deps.db.conversation.update({ where: { id: convId }, data: { estudoId: e.id, ...(lic ? { noId: lic } : {}) } });
    return { estudoId: e.id, titulo: e.titulo, acao: "criado", ...(lic ? { licao: acharNo(arvore, lic)?.titulo } : {}) };
  }
  const alvo = pedeMoverPara(a.prompt);
  if (!alvo) return null;
  // "lição" dita = pedido explícito; sem ela, só move se o alvo for uma lição que existe (senão "salva isso pra mim" viraria cartão)
  const disseLicao = /li[çc][ãa]o/i.test(a.prompt);
  const conv = await deps.db.conversation.findFirst({ where: { userId: a.userId, scopeId: a.scopeId }, orderBy: { updatedAt: "desc" } });
  const r = conv?.estudoId ? await papelNoEstudo(deps.db, conv.estudoId, a.userId) : null;
  if (!conv || !conv.estudoId || !r || !podeEscrever(r.papel)) {
    return disseLicao ? { estudoId: conv?.estudoId ?? "", titulo: r?.estudo.titulo ?? "", acao: "movido", motivo: "sem_estudo" } : null;
  }
  let arvore: NoEstudo[] = [];
  try { arvore = validarArvore(r.estudo.arvore); } catch { /* árvore ruim = lição não achada */ }
  const lic = acharLicaoPorTitulo(arvore, alvo);
  if (!lic) return disseLicao ? { estudoId: conv.estudoId, titulo: r.estudo.titulo, acao: "movido", motivo: "licao_nao_encontrada" } : null;
  await deps.db.conversation.update({ where: { id: conv.id }, data: { noId: lic.id } });
  return { estudoId: conv.estudoId, titulo: r.estudo.titulo, acao: "movido", licao: lic.titulo };
}

/** deps de produção */
export async function depsDeProducao(userId: string): Promise<ChatDeps> {
  const [{ prismaDb }, { ensureConversation }] = await Promise.all([import("./server"), import("@/lib/agent/transcript")]);
  void userId;
  return { db: (await prismaDb()) as ChatDb, ensure: (u, s, sc, o) => ensureConversation(u, s, sc, o) };
}
