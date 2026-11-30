import { describe, it, expect } from "vitest";
import { abrirDmAgente } from "./abrirDmAgente";

const U = "a".repeat(24);
const fake = (inicial: any[] = []) => {
  const canais = [...inicial];
  return {
    canais,
    db: {
      canal: {
        findMany: async ({ where }: any) => canais.filter((c) => c.ownerId === where.ownerId && c.dmAgente === where.dmAgente).sort((a, b) => a.createdAt - b.createdAt),
        create: async ({ data }: any) => { const r = { id: `c${canais.length}`, createdAt: new Date(), ...data }; canais.push(r); return r; },
        delete: async ({ where }: any) => { canais.splice(canais.findIndex((c) => c.id === where.id), 1); return {}; },
      },
    } as any,
  };
};

describe("abrirDmAgente", () => {
  it("cria na 1ª vez e devolve a mesma depois", async () => {
    const f = fake();
    const a = await abrirDmAgente(f.db, U, "examiner", "Examiner");
    const b = await abrirDmAgente(f.db, U, "examiner", "Examiner");
    expect(a).toEqual({ canalId: "c0", criado: true });
    expect(b).toEqual({ canalId: "c0", criado: false });
    expect(f.canais[0]).toMatchObject({ ownerId: U, titulo: "Examiner", acesso: "privado", membros: [], agentes: ["examiner"], dmAgente: "examiner" });
  });
});
