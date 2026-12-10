/**
 * lib/estudo/fiscal/julgar — o FISCAL: confere a prova de uma tarefa entregue (fatia 3; desenho §7).
 *   1. cada link tem que abrir de fora (servidor, anti-SSRF com DNS: lib/estudos/linkVivo);
 *   2. prova de código (`commit`) tem que ser um commit/PR do GitHub;
 *   3. o modelo lê título, critério, links e o texto da pessoa e decide provada | recusada | incerto.
 * Falha NOSSA (modelo fora, JSON ruim, erro inesperado) nunca recusa: vira "aguardando" (o dono do estudo decide).
 * Link que não abre recusa com o motivo — a pessoa corrige e entrega de novo na hora (a 3a não tem consequência).
 */
import type { GenJson } from "@/lib/map/gatekeeper";
import { gerarForte } from "@/lib/estudo/gerador/modelo";
import { aplicarVeredito, type Grant, type TarefaRow, type TarefasDb } from "@/lib/estudo/tarefas/server";
import { type Prova, type Veredito } from "@/lib/estudo/tarefas/regras";

export type DepsFiscal = { vivo: (url: string) => Promise<boolean>; gen: GenJson; agora?: () => number };

const GITHUB_COMMIT = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(commit\/[0-9a-f]{7,40}|pull\/\d+)(\/|$|[?#])/i;
export const MOTIVO_AGUARDANDO = "O Fiscal não conseguiu decidir sozinho; o dono do estudo confere a entrega.";

const NOME_PROVA: Record<string, string> = {
  commit: "commit ou PR no GitHub", link: "link público funcionando", foto_video: "foto ou vídeo", log: "log do teste",
  quiz: "resultado do quiz", caso: "caso resolvido", fonte: "fonte conferível", post_forum: "post no fórum", texto: "texto",
};

const SYSTEM =
  "Você é o FISCAL de um estudo em grupo: confere se a entrega de uma tarefa prova o que o critério pede. " +
  "Seja justo e concreto. Aprove (provada) só quando a descrição e os links mostram o critério cumprido. " +
  "Recuse (recusada) quando falta o que o critério pede, explicando em 1–2 frases o que falta. " +
  "Se você não tem como saber (precisaria ver a foto, o vídeo ou o arquivo e a descrição não basta), responda incerto. " +
  'Responda SOMENTE JSON: {"decisao":"provada|recusada|incerto","motivo":"1–2 frases em português, falando com a pessoa"}';

export async function julgarEntrega(t: Pick<TarefaRow, "titulo" | "descricao" | "criterio" | "tipoProva" | "prova"> & { estudoTitulo: string }, deps: DepsFiscal): Promise<Veredito> {
  const em = (deps.agora ?? Date.now)();
  const v = (decisao: Veredito["decisao"], motivo: string, links?: Veredito["links"]): Veredito => ({ decisao, motivo, por: "fiscal", em, ...(links ? { links } : {}) });
  const prova = (t.prova ?? { links: [], texto: "" }) as Prova;
  const links = Array.isArray(prova.links) ? prova.links : [];

  let checados: { url: string; vivo: boolean }[];
  try { checados = await Promise.all(links.map(async (url) => ({ url, vivo: await deps.vivo(url) }))); }
  catch { return v("aguardando", MOTIVO_AGUARDANDO); }
  const morto = checados.find((c) => !c.vivo);
  if (morto) return v("recusada", `O link ${morto.url} não abriu pra gente. Confira se ele é público e entregue de novo.`, checados);

  if (t.tipoProva === "commit" && !links.some((l) => GITHUB_COMMIT.test(l))) {
    return v("recusada", "Esta tarefa pede o link de um commit ou PR no GitHub (github.com/…/commit/… ou …/pull/…).", checados);
  }

  const user = [
    `Estudo: ${t.estudoTitulo}`, `Tarefa: ${t.titulo}`, t.descricao ? `O que é: ${t.descricao}` : "",
    `Critério de prova: ${t.criterio || "(sem critério: julgue se a tarefa foi feita)"}`,
    `Tipo de prova pedido: ${NOME_PROVA[t.tipoProva] ?? t.tipoProva}`,
    `Links entregues (todos abriram): ${links.length ? links.join(" · ") : "nenhum"}`,
    `O que a pessoa escreveu: ${prova.texto?.trim() || "(nada)"}`,
  ].filter(Boolean).join("\n");
  try {
    const r = await deps.gen<{ decisao?: unknown; motivo?: unknown }>(SYSTEM, user, { temperature: 0.1, timeoutMs: 30_000 });
    const motivo = typeof r?.motivo === "string" ? r.motivo.trim().slice(0, 400) : "";
    if (r?.decisao === "provada") return v("provada", motivo || "A entrega cumpre o critério.", checados);
    if (r?.decisao === "recusada" && motivo) return v("recusada", motivo, checados);
    return v("aguardando", MOTIVO_AGUARDANDO, checados);
  } catch {
    return v("aguardando", MOTIVO_AGUARDANDO, checados);
  }
}

type Avisar = (estudoId: string, dados: object) => Promise<void>;
const avisarPadrao: Avisar = async (estudoId, dados) => {
  const [{ triggerSafe }, { canalDoEstudo }] = await Promise.all([import("@/lib/collab/realtime"), import("@/lib/estudo/gente")]);
  await triggerSafe(canalDoEstudo(estudoId), "tarefas", dados);
};

const depsPadrao = async (ownerId: string): Promise<DepsFiscal> => ({
  vivo: (await import("@/lib/estudos/linkVivo")).vivo,
  gen: <T,>(s: string, u: string, o?: { timeoutMs?: number }) => gerarForte<T>(s, u, { timeoutMs: o?.timeoutMs ?? 30_000, userId: ownerId, fase: "fiscal" }),
});

/**
 * o job da fila: a tarefa ainda ENTREGUE é julgada e o veredito aplicado; já julgada (retry, job repetido) = nada.
 * `entregaEm` = a entrega que gerou o job (prova.em): se a pessoa largou e entregou de novo, o job velho não julga a nova.
 */
export async function processarEntrega(
  db: TarefasDb, tarefaId: string, entregaEm: number | null,
  deps: { fiscal?: DepsFiscal; grant?: Grant; avisar?: Avisar } = {},
): Promise<"julgada" | "ja_julgada"> {
  const t = await db.estudoTarefa.findFirst({ where: { id: tarefaId } });
  if (!t || t.estado !== "entregue") return "ja_julgada";
  if (entregaEm !== null && (t.prova as Prova | null)?.em !== entregaEm) return "ja_julgada";
  const estudo = await db.estudo.findUnique({ where: { id: t.estudoId } });
  if (!estudo) return "ja_julgada";
  const fiscal = deps.fiscal ?? (await depsPadrao(estudo.ownerId));
  const v = await julgarEntrega({ ...t, estudoTitulo: estudo.titulo }, fiscal);
  const mudou = await aplicarVeredito(db, t, v, { grant: deps.grant });
  if (mudou) await (deps.avisar ?? avisarPadrao)(t.estudoId, { tarefaId, estado: v.decisao }).catch(() => undefined);
  return mudou ? "julgada" : "ja_julgada";
}

/** o job esgotou as tentativas: a entrega não fica parada — vai pro dono do estudo */
export async function desistirDaEntrega(db: TarefasDb, tarefaId: string, deps: { avisar?: Avisar; agora?: number } = {}): Promise<void> {
  const t = await db.estudoTarefa.findFirst({ where: { id: tarefaId } });
  if (!t || t.estado !== "entregue") return;
  const ok = await aplicarVeredito(db, t, { decisao: "aguardando", motivo: MOTIVO_AGUARDANDO, por: "fiscal", em: deps.agora ?? Date.now() });
  if (ok) await (deps.avisar ?? avisarPadrao)(t.estudoId, { tarefaId, estado: "aguardando" }).catch(() => undefined);
}
