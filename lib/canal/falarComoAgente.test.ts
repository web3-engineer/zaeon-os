import { describe, it, expect } from "vitest";
import { falarComoAgente } from "./falarComoAgente";

describe("falarComoAgente", () => {
  it("grava a mensagem do agente, publica ao vivo e devolve o fio", async () => {
    const criadas: any[] = [], publicados: any[] = [];
    const db = {
      canalMensagem: { create: async ({ data }: any) => { const r = { id: "m1", createdAt: new Date("2026-11-28T12:00:00Z"), ...data }; criadas.push(r); return r; } },
      canal: { updateMany: async () => ({ count: 1 }) },
    } as any;
    const w = await falarComoAgente(db, async (c, ev, p) => { publicados.push([c, ev, p]); }, { canalId: "k1", agentKey: "examiner", nome: "Examiner", avatar: null, texto: "Pergunta 1 de 4: …" });
    expect(criadas[0]).toMatchObject({ canalId: "k1", autorTipo: "agente", autorId: "examiner", texto: "Pergunta 1 de 4: …", mencoes: [] });
    expect(publicados[0][1]).toBe("mensagem");
    expect(w).toMatchObject({ id: "m1", autorTipo: "agente", autorNome: "Examiner", createdAt: "2026-11-28T12:00:00.000Z" });
  });
});
