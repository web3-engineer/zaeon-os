/** #914: a leitura das 4 tabelas (banco simulado) — flags, board que sumiu, e uma origem falhando sozinha. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const EU = "e".repeat(24), SUSAN = "5".repeat(24), JOAO = "j".repeat(24).replace(/j/g, "1");
const st: { amizades: any[]; canal: any[]; boards: any[]; quadros: any[]; salas: any[]; estudos: any[]; falhaCanal: boolean; escritorio: boolean; sala: boolean } =
  { amizades: [], canal: [], boards: [], quadros: [], salas: [], estudos: [], falhaCanal: false, escritorio: false, sala: false };

vi.mock("@/src/lib/prisma", () => ({
  prisma: {
    connectionRequest: { findMany: async () => st.amizades },
    canalConvite: { findMany: async () => { if (st.falhaCanal) throw new Error("caiu"); return st.canal; } },
    canal: { findMany: async () => [] },
    conviteBoard: { findMany: async () => st.boards },
    cartolina: { findMany: async () => st.quadros },
    conviteEstudo: { findMany: async () => st.salas },
    estudo: { findMany: async () => st.estudos },
    canalSino: { findUnique: async () => ({ vistoEm: new Date("2026-12-03T10:00:00Z"), limpoAte: null }) },
    user: { findMany: async () => [{ id: SUSAN, name: "Susan", image: null }, { id: JOAO, name: "João", image: "f.png" }] },
  },
}));
vi.mock("@/lib/canal/flags", () => ({ escritorioCowork: () => st.escritorio }));
vi.mock("@/lib/mensagens/flags", () => ({ mensagensOn: () => false }));
vi.mock("@/lib/estudo/flag", () => ({ estudoArtefatoOn: () => st.sala }));

import { carregarNotificacoes, dataDoConvite } from "./server";

const d = new Date("2026-12-03T09:00:00Z");
beforeEach(() => {
  Object.assign(st, { amizades: [], canal: [], boards: [], quadros: [], salas: [], estudos: [], falhaCanal: false, escritorio: false, sala: false });
});

describe("carregarNotificacoes", () => {
  it("junta amizade e board com nome e foto de quem mandou", async () => {
    st.amizades = [{ id: "a1", senderId: SUSAN, receiverId: EU, status: "PENDING", createdAt: d }];
    st.boards = [{ id: "b1", cartolinaId: "q1", deId: JOAO, paraId: EU, papel: "editor", status: "pendente", createdAt: d, updatedAt: d }];
    st.quadros = [{ id: "q1", titulo: "Cálculo I", ownerId: JOAO }];
    const { brutos, sino } = await carregarNotificacoes(EU);
    expect(brutos.map((b) => `${b.origem}:${b.id}:${b.pessoa.nome}`)).toEqual(["amizade:a1:Susan", "board:b1:João"]);
    expect(brutos[1]).toMatchObject({ titulo: "Cálculo I", papel: "editor", alvoId: "q1", direcao: "recebido", respondidoEm: null });
    expect(sino.vistoEm).toBe(+new Date("2026-12-03T10:00:00Z"));
  });

  it("convite de board cujo dono mudou ou que sumiu não aparece", async () => {
    st.boards = [
      { id: "b1", cartolinaId: "q1", deId: JOAO, paraId: EU, papel: "leitor", status: "pendente", createdAt: d, updatedAt: d },
      { id: "b2", cartolinaId: "sumiu", deId: JOAO, paraId: EU, papel: "leitor", status: "pendente", createdAt: d, updatedAt: d },
    ];
    st.quadros = [{ id: "q1", titulo: "T", ownerId: SUSAN }];
    expect((await carregarNotificacoes(EU)).brutos).toEqual([]);
  });

  it("Escritório e sala nova só entram com a flag deles ligada", async () => {
    st.canal = [{ id: "c1", deId: SUSAN, paraId: EU, status: "pendente", createdAt: d, respondidoEm: null, dmCanalId: null, canalId: null }];
    st.salas = [{ id: "s1", estudoId: "es1", deId: SUSAN, paraId: EU, papel: "editor", status: "pendente", createdAt: d, updatedAt: d }];
    st.estudos = [{ id: "es1", titulo: "Bio", ownerId: SUSAN }];
    expect((await carregarNotificacoes(EU)).brutos).toEqual([]);
    st.escritorio = true; st.sala = true;
    expect((await carregarNotificacoes(EU)).brutos.map((b) => b.origem).sort()).toEqual(["escritorio", "sala"]);
  });

  it("uma origem que falha não apaga as outras", async () => {
    st.escritorio = true; st.falhaCanal = true;
    st.amizades = [{ id: "a1", senderId: SUSAN, receiverId: EU, status: "PENDING", createdAt: d }];
    expect((await carregarNotificacoes(EU)).brutos.map((b) => b.id)).toEqual(["a1"]);
  });

  it("resposta a um convite que EU mandei vem como enviado, com a hora da resposta", async () => {
    const resp = new Date("2026-12-03T11:00:00Z");
    st.boards = [{ id: "b9", cartolinaId: "q1", deId: EU, paraId: SUSAN, papel: "editor", status: "aceito", createdAt: d, updatedAt: resp }];
    st.quadros = [{ id: "q1", titulo: "Meu board", ownerId: EU }];
    const [b] = (await carregarNotificacoes(EU)).brutos;
    expect(b).toMatchObject({ direcao: "enviado", status: "aceito", respondidoEm: resp });
    expect(b.pessoa.nome).toBe("Susan");
  });

  it("convite mandado de novo mostra a data do reenvio, não a do primeiro (o upsert guarda o createdAt antigo)", async () => {
    const ontem = new Date("2026-12-03T10:00:00Z"), agora = new Date("2026-12-04T11:18:00Z");
    st.sala = true;
    st.salas = [{ id: "s1", estudoId: "es1", deId: SUSAN, paraId: EU, papel: "editor", status: "pendente", createdAt: ontem, updatedAt: agora }];
    st.estudos = [{ id: "es1", titulo: "Bio", ownerId: SUSAN }];
    st.boards = [{ id: "b1", cartolinaId: "q1", deId: JOAO, paraId: EU, papel: "leitor", status: "pendente", createdAt: ontem, updatedAt: agora }];
    st.quadros = [{ id: "q1", titulo: "Sono", ownerId: JOAO }];
    const brutos = (await carregarNotificacoes(EU)).brutos;
    expect(brutos.find((b) => b.origem === "sala")!.criadoEm).toEqual(agora);
    expect(brutos.find((b) => b.origem === "board")!.criadoEm).toEqual(agora);
  });
});

describe("dataDoConvite", () => {
  it("pendente usa o updatedAt (reenvio); respondido mantém o createdAt", () => {
    const c = new Date("2026-12-03T10:00:00Z"), u = new Date("2026-12-04T11:18:00Z");
    expect(dataDoConvite({ status: "pendente", createdAt: c, updatedAt: u })).toBe(u);
    expect(dataDoConvite({ status: "aceito", createdAt: c, updatedAt: u })).toBe(c);
  });
});
