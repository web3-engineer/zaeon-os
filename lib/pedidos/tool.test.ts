/** A ferramenta `pedir_estudo` (P2): só existe com a flag; precisa de conta; devolve o achado + o cartão. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const linhas: any[] = [];
vi.mock("@/src/lib/prisma", () => ({
  prisma: {
    pedidoEstudo: {
      findFirst: async () => null,
      findUnique: async ({ where }: any) => linhas.find((l) => l.slug === where.slug) ?? null,
      count: async () => 0,
      create: async ({ data }: any) => { const r = { id: "p1", apoiadores: [], status: "aberto", ...data }; linhas.push(r); return r; },
      update: async () => { throw new Error("não devia"); },
    },
    user: { findUnique: async () => ({ name: "Ana" }) },
  },
}));

import { pedirEstudoDef, anexarPedido } from "./tool";
import { limparSaidaAgente } from "@/lib/canal/saida";
import { cartaoDoBloco } from "./bloco";
import { getTool, registrarPedirEstudo } from "@/lib/agent/runtime";

const CTX = { activeTab: "escritorio", plan: "free", execMode: "auto", userId: "a".repeat(24), canalId: "d".repeat(24) } as any;
beforeEach(() => { linhas.length = 0; });

describe("pedir_estudo", () => {
  it("só registra com a flag ligada", () => {
    expect(registrarPedirEstudo({})).toBe(false);
    expect(getTool("pedir_estudo")).toBeUndefined();
    expect(registrarPedirEstudo({ PEDIDOS_ESTUDO: "1" })).toBe(true);
    expect(getTool("pedir_estudo")?.risk).toBe("write");
  });
  it("sem conta → negado", async () => {
    const r = await pedirEstudoDef.run({ titulo: "Solana básico" }, { ...CTX, userId: undefined });
    expect(r).toMatchObject({ ok: false, code: "denied" });
  });
  it("cria e devolve o achado + o cartão com o nome de quem pediu", async () => {
    const r = await pedirEstudoDef.run({ titulo: "Solana básico", descricao: "do zero" }, CTX);
    expect(r.ok).toBe(true);
    expect(r.findings?.[0]?.claim).toMatch(/^Pedido registrado: «Solana básico»/);
    expect(r.pedido).toMatchObject({ slug: "solana-basico", titulo: "Solana básico", apoios: 1, autor: "Ana", quest: null, status: "aberto" });
    expect(linhas[0]).toMatchObject({ origem: "chat", canalId: CTX.canalId });
  });
  it("título inválido → falha com a mensagem pra pessoa", async () => {
    const r = await pedirEstudoDef.run({ titulo: "x" }, CTX);
    expect(r).toMatchObject({ ok: false, code: "bad_args", error: "Diga em poucas palavras o tema do estudo." });
  });
});

describe("anexarPedido", () => {
  const c = { slug: "s", titulo: "T", descricao: "", nicho: "", status: "aberto", apoios: 1, autor: "Ana", quest: null };
  it("põe UM bloco pedido-estudo depois do texto do modelo", () => {
    const a = anexarPedido({ nucleo: "Anotei." }, c);
    expect(a.nucleo).toBe("Anotei.\n\n```pedido-estudo\n" + JSON.stringify(c) + "\n```");
  });
  it("sem pedido → a mesma resposta", () => {
    const a = { nucleo: "x" };
    expect(anexarPedido(a, null)).toEqual(a);
  });
  it("cartão escrito PELO MODELO (sem a ferramenta ter registrado) sai da resposta — só o do código fica", () => {
    const falso = "```pedido-estudo\n" + JSON.stringify({ ...c, slug: "falso", apoios: 500 }) + "\n```";
    const a = anexarPedido({ nucleo: `Registrei!\n\n${falso}`, desenvolvimento: `veja\n${falso}` }, null);
    expect(a.nucleo).toBe("Registrei!");
    expect(a.desenvolvimento).toBe("veja");
    const b = anexarPedido({ nucleo: `Registrei!\n\n${falso}` }, c);
    expect(b.nucleo.match(/```pedido-estudo/g)).toHaveLength(1);
    expect(b.nucleo).toContain('"slug":"s"');
  });
});

describe("revisão #889", () => {
  it("o cartão sobrevive ao filtro da saída do agente (javascript:, data:, tags no título)", () => {
    const c = { slug: "s", titulo: "Javascript:async <b>x</b> data:text/html,oi", descricao: "", nicho: "", status: "aberto", apoios: 1, autor: "Ana", quest: null };
    const saida = limparSaidaAgente(anexarPedido({ nucleo: "Anotei." }, c).nucleo);
    const bloco = /```pedido-estudo\n([\s\S]*?)\n```/.exec(saida)![1]!;
    expect(cartaoDoBloco("pedido-estudo", bloco)?.titulo).toBe(c.titulo);
  });
  it("a ferramenta só existe num turno de canal (Mensagens/Escritório)", () => {
    expect(pedirEstudoDef.disponivelNoTurno?.({ ...CTX, canalId: undefined })).toBe(false);
    expect(pedirEstudoDef.disponivelNoTurno?.(CTX)).toBe(true);
  });
});
