import { describe, expect, it, vi } from "vitest";
import { abrirDmComPessoa, type CanalDm, type DmDb } from "./dmPessoa";

const canal = (id: string, ownerId: string, dmCom: string | null, t: number, extra: Partial<CanalDm> = {}): CanalDm =>
  ({ id, ownerId, dmCom, membros: [], createdAt: new Date(t), ...extra });

function banco(iniciais: CanalDm[], aoCriar?: (c: CanalDm[]) => void) {
  const cs = [...iniciais];
  const db: DmDb = {
    canal: {
      findMany: vi.fn(async ({ where }) => cs.filter((c) => where.OR.some((o: { ownerId: string; dmCom: string }) => c.ownerId === o.ownerId && c.dmCom === o.dmCom))),
      create: vi.fn(async ({ data }) => { const c = canal(`novo${cs.length}`, data.ownerId, data.dmCom, 1000); cs.push(c); aoCriar?.(cs); return c; }),
      deleteMany: vi.fn(async ({ where }) => { const i = cs.findIndex((c) => c.id === where.id); if (i >= 0) cs.splice(i, 1); }),
    },
  };
  return { db, cs };
}

describe("abrirDmComPessoa", () => {
  it("reaproveita a conversa que já existe, em qualquer sentido", async () => {
    const { db } = banco([canal("c1", "g", "eu", 10)]);
    expect(await abrirDmComPessoa(db, "eu", "g", "t")).toBe("c1");
    expect(db.canal.create).not.toHaveBeenCalled();
  });
  it("com duas, fica a mais antiga", async () => {
    const { db } = banco([canal("nova", "eu", "g", 50), canal("velha", "g", "eu", 5)]);
    expect(await abrirDmComPessoa(db, "eu", "g", "t")).toBe("velha");
  });
  it("conversa que virou grupo, abriu o acesso ou é com agente não conta", async () => {
    const { db } = banco([canal("grupo", "eu", "g", 1, { membros: ["x"] }), canal("ag", "eu", "g", 2, { dmAgente: "aura" }), canal("aberta", "g", "eu", 3, { acesso: "aberto" })]);
    expect(await abrirDmComPessoa(db, "eu", "g", "Don e Giulia")).toBe("novo3");
    expect(db.canal.create).toHaveBeenCalledWith({ data: { ownerId: "eu", dmCom: "g", acesso: "privado", membros: [], agentes: [], titulo: "Don e Giulia" } });
  });
  it("corrida: a outra aba criou antes no mesmo instante → devolve a mais antiga e apaga a nossa", async () => {
    const { db, cs } = banco([], (cs) => { if (cs.length === 1) cs.push(canal("da-outra-aba", "g", "eu", 1)); });
    expect(await abrirDmComPessoa(db, "eu", "g", "t")).toBe("da-outra-aba");
    expect(cs.map((c) => c.id)).toEqual(["da-outra-aba"]);
  });
  it("sem corrida: a nova fica", async () => {
    const { db, cs } = banco([]);
    expect(await abrirDmComPessoa(db, "eu", "g", "t")).toBe("novo0");
    expect(db.canal.deleteMany).not.toHaveBeenCalled();
    expect(cs).toHaveLength(1);
  });
});
