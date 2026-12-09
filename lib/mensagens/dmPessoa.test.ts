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
  it("conversa que virou grupo ou é com agente não conta", async () => {
    const { db } = banco([canal("grupo", "eu", "g", 1, { membros: ["x"] }), canal("ag", "eu", "g", 2, { dmAgente: "aura" })]);
    expect(await abrirDmComPessoa(db, "eu", "g", "Don e Giulia")).toBe("novo2");
    expect(db.canal.create).toHaveBeenCalledWith({ data: { ownerId: "eu", dmCom: "g", acesso: "privado", membros: [], agentes: [], titulo: "Don e Giulia" } });
  });
  it("corrida: a outra aba criou antes no mesmo instante → devolve a mais antiga", async () => {
    const { db } = banco([], (cs) => { if (cs.length === 1) cs.push(canal("da-outra-aba", "g", "eu", 1)); });
    expect(await abrirDmComPessoa(db, "eu", "g", "t")).toBe("da-outra-aba");
  });
});
