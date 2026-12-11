/**
 * Integração com um Mongo DE VERDADE (via Prisma $runCommandRaw), pra provar os comandos crus da contagem.
 * Só roda com MONGO_TESTE_URL apontando pra um banco DESCARTÁVEL (nunca o de produção), ex.:
 * (o Prisma quer replica set no Mongo pra gravar):
 *   docker run -d --rm -p 27999:27017 --name mongo-teste mongo:7 --replSet rs0
 *   docker exec mongo-teste mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
 *   MONGO_TESTE_URL="mongodb://localhost:27999/zaeon_teste?directConnection=true" npx vitest run lib/estudo/gerador/licao.mongo.test.ts
 */
import { afterAll, describe, expect, it } from "vitest";
import { contarFalha, gerarLicao, retomarSeParada, type GenTexto, type LicaoDb } from "./licao";
import type { GenJson } from "@/lib/map/gatekeeper";

const URL = process.env.MONGO_TESTE_URL;
const texto = ["Por que isso importa", "A ideia central", "Como funciona", "Exemplo resolvido"].map((t) => `## ${t}\n\n${"Uma lição de verdade. ".repeat(40)}`).join("\n\n");
const quiz = Array.from({ length: 5 }, (_, i) => ({ pergunta: `P${i}?`, opcoes: ["a", "b"], certa: 0 }));
const gen = (async () => ({ quiz })) as unknown as GenJson;
const escrever = (async () => texto) as unknown as GenTexto;

describe.skipIf(!URL)("licao × Mongo real", () => {
  let prisma: any;
  const id = "65f000000000000000000e01";
  afterAll(async () => { if (prisma) { await prisma.$runCommandRaw({ delete: "estudos", deletes: [{ q: { _id: { $oid: id } }, limit: 0 }] }); await prisma.$runCommandRaw({ delete: "estudo_arquivos", deletes: [{ q: { estudoId: { $oid: id } }, limit: 0 }] }); await prisma.$disconnect(); } });

  it("prontas/falharam fecham o estudo em pronto; retomada reserva uma vez", async () => {
    const { PrismaClient } = await import("@prisma/client");
    prisma = new PrismaClient({ datasources: { db: { url: URL! } } });
    await prisma.$runCommandRaw({ delete: "estudos", deletes: [{ q: { _id: { $oid: id } }, limit: 0 }] });
    const arvore = [{ id: "m1", tipo: "modulo", titulo: "Fundamento", filhos: [{ id: "l1", tipo: "licao", titulo: "L1", filhos: [] }, { id: "l2", tipo: "licao", titulo: "L2", filhos: [] }] }];
    await prisma.$runCommandRaw({ insert: "estudos", documents: [{ _id: { $oid: id }, ownerId: { $oid: "65f000000000000000000a01" }, titulo: "T", arvore, rev: 0, status: "rascunho", dominio: "geral", coletivo: true,
      geracao: { estado: "gerando", total: 2, feitas: 0, falhas: 0, ordem: ["l1", "l2"], objetivos: {}, prontas: [], falharam: [], tocadaEm: 1 }, createdAt: { $date: new Date().toISOString() }, updatedAt: { $date: new Date().toISOString() } }] });
    const db = prisma as unknown as LicaoDb;
    expect(await retomarSeParada(db, id, { estado: "gerando", tocadaEm: 1 }, { agora: 10 ** 9, enfileirar: async () => "inline" })).toBe(true);
    expect(await retomarSeParada(db, id, { estado: "gerando", tocadaEm: 1 }, { agora: 10 ** 9, enfileirar: async () => "inline" })).toBe(false);
    expect(await gerarLicao({ db, gen, escrever, avisar: async () => undefined }, id, "l1")).toBe("feita");
    expect(await gerarLicao({ db, gen, escrever, avisar: async () => undefined }, id, "l1")).toBe("ja_tinha");
    await contarFalha(db, id, "l2", async () => undefined);
    const e = await prisma.estudo.findUnique({ where: { id } });
    expect(e.geracao).toMatchObject({ estado: "pronto", feitas: 1, falhas: 1, prontas: ["l1"], falharam: ["l2"] });
  });
});
