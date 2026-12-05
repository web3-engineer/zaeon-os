/** #919 PR 2 (itens 9 e 14): a rota `gerar` responde em partes quando o navegador pede, e do jeito de antes quando não. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  respostaCerteira: vi.fn(),
  gerarPassos: vi.fn(),
  patch: vi.fn(),
}));

vi.mock("@/lib/estudos/rota", async () => {
  const { NextResponse } = await import("next/server");
  return {
    entrarNoBoard: async () => ({ userId: "u1" }),
    falhaBoard: (motivo: string) => NextResponse.json({ error: motivo }, { status: motivo === "not_found" ? 404 : 400 }),
  };
});
vi.mock("@/lib/estudos/board-server", () => ({
  boardDoUsuario: async () => ({ id: "b1", papel: "dono", cards: [{ id: "e1", tipo: "estudo", x: 0, y: 0, w: 260, titulo: "A fotossíntese produz oxigênio?" }] }),
  patchBoardEstudos: m.patch,
}));
vi.mock("@/lib/estudos/harness-server", async (orig) => {
  const real = await orig<typeof import("@/lib/estudos/harness-server")>();
  return { ...real, respostaCerteira: m.respostaCerteira, gerarPassos: m.gerarPassos };
});

import { POST } from "./route";
import { ErroEtapa } from "@/lib/estudos/harness-server";
import type { Progresso } from "@/lib/estudos/progresso";

const RESPOSTA = { confirmadas: [{ claim: "O oxigênio vem da água", quote: "q", paperId: "a" }], derrubadas: [], lacunas: [], artigos: [{ id: "a", title: "Artigo A" }] };
const pedir = (accept?: string) => POST(new Request("http://x/api/estudos/board/b1/gerar", {
  method: "POST", headers: { "Content-Type": "application/json", ...(accept ? { Accept: accept } : {}) }, body: JSON.stringify({ cardId: "e1", acao: "resposta" }),
}), { params: { id: "b1" } });
const linhas = async (r: Response) => (await r.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  m.respostaCerteira.mockReset().mockImplementation(async (_t: string, avisar: (p: Progresso) => void = () => {}) => {
    avisar({ etapa: "planejar" }); avisar({ etapa: "buscar" }); avisar({ etapa: "ler", artigos: 1 }); avisar({ etapa: "escrever" });
    return RESPOSTA;
  });
  m.patch.mockReset().mockImplementation(async (_id: string, _u: string, p: { upsert: unknown[] }) => ({ ok: true, board: { id: "b1", cards: p.upsert } }));
});

describe("rota gerar em partes (#919 PR 2)", () => {
  it("com Accept ndjson: uma linha por etapa e, no fim, o board com os cards novos", async () => {
    const r = await pedir("application/x-ndjson, application/json");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("application/x-ndjson");
    expect(r.headers.get("x-accel-buffering")).toBe("no");
    const l = await linhas(r);
    expect(l.slice(0, 4)).toEqual([
      { tipo: "etapa", etapa: "planejar" }, { tipo: "etapa", etapa: "buscar" }, { tipo: "etapa", etapa: "ler", artigos: 1 }, { tipo: "etapa", etapa: "escrever" },
    ]);
    expect(l[4]).toMatchObject({ tipo: "fim", criados: 1, board: { id: "b1" } });
    expect(l).toHaveLength(5);
  });

  it("a 1ª etapa chega ANTES de a Resposta certeira terminar (não fica tudo guardado para o fim)", async () => {
    let terminar!: () => void;
    m.respostaCerteira.mockImplementation(async (_t: string, avisar: (p: Progresso) => void) => {
      avisar({ etapa: "planejar" });
      await new Promise<void>((ok) => { terminar = ok; });
      return RESPOSTA;
    });
    const r = await pedir("application/x-ndjson");
    const leitor = r.body!.getReader();
    const { value } = await leitor.read();
    expect(JSON.parse(new TextDecoder().decode(value).trim())).toEqual({ tipo: "etapa", etapa: "planejar" });
    terminar();
    let resto = "";
    for (;;) { const x = await leitor.read(); if (x.done) break; resto += new TextDecoder().decode(x.value); }
    expect(resto).toContain('"tipo":"fim"');
  });

  it("erro numa etapa: a última linha é o erro com o NOME da etapa (nunca o detalhe interno)", async () => {
    m.respostaCerteira.mockImplementation(async (_t: string, avisar: (p: Progresso) => void) => {
      avisar({ etapa: "planejar" });
      throw new ErroEtapa("escrever", new Error("chave XYZ inválida no provedor"));
    });
    const l = await linhas(await pedir("application/x-ndjson"));
    expect(l.at(-1)).toEqual({ tipo: "erro", error: "A Resposta certeira não respondeu agora (etapa: escrever a resposta) — tente de novo.", etapa: "escrever" });
    expect(JSON.stringify(l)).not.toContain("XYZ");
  });

  it("salvar que não dá certo vira linha de erro com a etapa 'salvar'", async () => {
    m.patch.mockResolvedValue({ ok: false, motivo: "conflict" });
    const l = await linhas(await pedir("application/x-ndjson"));
    expect(l.at(-1)).toMatchObject({ tipo: "erro", etapa: "salvar" });
  });

  it("sem o Accept: a resposta de antes, num JSON só (quem ainda não atualizou a página não quebra)", async () => {
    const r = await pedir();
    expect(r.headers.get("content-type")).toContain("application/json");
    expect(await r.json()).toMatchObject({ criados: 1, board: { id: "b1" } });
  });
});
