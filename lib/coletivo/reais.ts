/**
 * lib/coletivo/reais.ts — as dependências DE VERDADE do estudo coletivo (Prisma, modelo, canal, AURA). As rotas usam
 * isto; os testes injetam fakes direto em server.ts / coletivo.ts.
 */
import { prisma } from "@/src/lib/prisma";
import { genReal } from "@/lib/publicacao/exame";
import { publicarPusher } from "@/lib/canal/realtime";
import { falarComoAgente, type DbFala } from "@/lib/canal/falarComoAgente";
import type { DbColetivo, Deps, Efeitos } from "./server";
import type { DepsColetivo } from "./coletivo";

export const dbColetivo = (): DbColetivo => prisma as unknown as DbColetivo;
export { genReal };

export const depsReais = (): Deps => ({
  arvore: async (topico) => (await import("@/lib/skilltree/generate")).getOrCreateSkillTree(topico),
  progresso: async (userId, topicSlug) => (await import("@/lib/skilltree/progress")).getProgress(userId, topicSlug),
  pessoas: async (ids) => (await import("@/lib/canal/server")).pessoas(ids),
});

/** o Examiner fala no canal da turma (grava, sobe o canal, publica ao vivo) */
export const falarNoCanal = (canalId: string, texto: string) =>
  falarComoAgente(prisma as unknown as DbFala, publicarPusher, { canalId, agentKey: "examiner", nome: "Examiner", avatar: null, texto }).then(() => undefined);

export const efeitosReais = (): Efeitos => ({ falar: falarNoCanal });

export const depsColetivoReais = (canalId: string): DepsColetivo => ({
  gen: genReal,
  falar: (texto) => falarNoCanal(canalId, texto),
  conceder: async (userId, salaId, nodeId, motivo) => {
    const { auraEnabled } = await import("@/lib/aura/rules");
    if (!auraEnabled()) return;
    const { grantNodeValidated } = await import("@/lib/aura/ledger");
    await grantNodeValidated(prisma as never, userId, `coletivo:${salaId}`, nodeId, motivo);
  },
  progresso: async (userId, topicSlug) => (await import("@/lib/skilltree/progress")).getProgress(userId, topicSlug),
  pessoas: async (ids) => (await import("@/lib/canal/server")).pessoas(ids),
});
