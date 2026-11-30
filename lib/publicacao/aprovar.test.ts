/** P4 · a ponte exame aprovado → publicar com selo, com os efeitos de verdade (banco/credencial/AURA mockados). */
import { describe, it, expect, vi } from "vitest";

const m = vi.hoisted(() => ({ chamadas: [] as any[], falas: [] as any[] }));
vi.mock("@/src/lib/prisma", () => ({ prisma: { user: { findUnique: async () => ({ name: "Ana" }) } } }));
vi.mock("./publicar", () => ({
  publicarVerificado: async (_db: any, e: any, deps: any) => { m.chamadas.push({ e, deps }); await deps.avisarQuemPediu({ id: "p", autorId: "b".repeat(24), titulo: "Solana do zero" }, "contas"); return { slug: "contas" }; },
}));
vi.mock("@/lib/mensagens/abrirDmAgente", () => ({ abrirDmAgente: async () => ({ canalId: "k-quem-pediu", criado: false }) }));
vi.mock("@/lib/canal/falarComoAgente", () => ({ falarComoAgente: async (_db: any, _p: any, e: any) => { m.falas.push(e); } }));
vi.mock("@/lib/canal/realtime", () => ({ publicarPusher: async () => {} }));

import { aoAprovarExame } from "./aprovar";

describe("aoAprovarExame", () => {
  it("publica com o nome da pessoa e avisa quem pediu no chat do Examiner DELA", async () => {
    const r = await aoAprovarExame({ id: "e", userId: "a".repeat(24) } as any);
    expect(r).toEqual({ slug: "contas" });
    expect(m.chamadas[0].e).toMatchObject({ userId: "a".repeat(24), nomeAutor: "Ana" });
    expect(m.falas[0]).toMatchObject({ canalId: "k-quem-pediu", agentKey: "examiner" });
    expect(m.falas[0].texto).toBe("O estudo que você pediu, «Solana do zero», foi publicado com selo por Ana: /research-lab?tab=sala-de-estudos&aba=marketplace&pesquisa=contas");
  });
});
