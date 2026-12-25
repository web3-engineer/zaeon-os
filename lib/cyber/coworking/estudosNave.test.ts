import { describe, expect, it } from "vitest";
import { erroDaRota, estudoDaLista, estudosDaResposta, podeEditar, servicoHttp, temaValido, tituloValido } from "./estudosNave";

const ID = "0123456789abcdef01234567", EU = "a".repeat(24);
const item = (x: object = {}) => ({ id: ID, titulo: "  Redes   neurais ", ownerId: EU, papel: "dono", updatedAt: "2026-12-20T10:00:00.000Z", progresso: { licoes: 8, feitas: 2, passoNome: "Perceptron" }, ...x });

describe("o que a tela mostra de cada estudo", () => {
  it("lê título, progresso e onde a pessoa está", () => {
    expect(estudoDaLista(item(), EU)).toEqual({ id: ID, titulo: "Redes neurais", papel: "dono", dono: null, licoes: 8, feitas: 2, pct: 25, onde: "Perceptron", atualizadoEm: "2026-12-20T10:00:00.000Z" });
  });
  it("estudo de outra pessoa mostra o nome dela", () => {
    expect(estudoDaLista(item({ ownerId: "b".repeat(24), donoNome: "Giulia", papel: "leitor" }), EU)?.dono).toBe("Giulia");
  });
  it("sem lições: 0%; feitas nunca passa do total; números quebrados viram 0", () => {
    expect(estudoDaLista(item({ progresso: { licoes: 0, feitas: 0 } }))?.pct).toBe(0);
    expect(estudoDaLista(item({ progresso: { licoes: 4, feitas: 9 } }))).toMatchObject({ feitas: 4, pct: 100 });
    expect(estudoDaLista(item({ progresso: { licoes: "x", feitas: -3 } }))).toMatchObject({ licoes: 0, feitas: 0, pct: 0 });
    expect(estudoDaLista(item({ progresso: null }))).toMatchObject({ licoes: 0, onde: null });
  });
  it("descarta item sem id válido ou sem título; resposta torta vira lista vazia", () => {
    expect(estudoDaLista(item({ id: "../x" }))).toBeNull();
    expect(estudoDaLista(item({ titulo: "   " }))).toBeNull();
    expect(estudoDaLista(null)).toBeNull();
    expect(estudosDaResposta({ estudos: [item(), { id: "x" }, 3] }, EU)).toHaveLength(1);
    expect(estudosDaResposta({ estudos: "não" })).toEqual([]);
    expect(estudosDaResposta(null)).toEqual([]);
  });
  it("só dono e editor mudam o título", () => {
    expect(podeEditar({ papel: "dono" })).toBe(true); expect(podeEditar({ papel: "editor" })).toBe(true); expect(podeEditar({ papel: "leitor" })).toBe(false);
  });
});

describe("o que a pessoa digita", () => {
  it("título: apara, junta espaços, recusa vazio e longo", () => {
    expect(tituloValido("  Meu   estudo ")).toBe("Meu estudo");
    expect(tituloValido("")).toBeNull(); expect(tituloValido("   ")).toBeNull(); expect(tituloValido(42)).toBeNull();
    expect(tituloValido("x".repeat(121))).toBeNull(); expect(tituloValido("x".repeat(120))).toHaveLength(120);
  });
  it("tema: 3 a 200 letras", () => {
    expect(temaValido("IA")).toBeNull(); expect(temaValido("IA generativa")).toBe("IA generativa"); expect(temaValido("x".repeat(201))).toBeNull();
  });
});

describe("recusas da rota em frase simples", () => {
  it("cada status tem a sua; o texto do servidor só passa no teto diário", () => {
    expect(erroDaRota(401, null)).toMatch(/Entre na sua conta/);
    expect(erroDaRota(429, { error: "Você já gerou 3 estudos hoje." })).toBe("Você já gerou 3 estudos hoje.");
    expect(erroDaRota(429, null)).toMatch(/limite de hoje/);
    expect(erroDaRota(500, { error: "stack trace secreto" })).not.toMatch(/secreto/);
    expect(erroDaRota(404, null)).toMatch(/não estão ligados/);
  });
});

describe("o cliente HTTP", () => {
  type Chamada = { url: string; init?: RequestInit };
  const falso = (respostas: Record<string, { status?: number; corpo?: unknown } | Error>) => {
    const chamadas: Chamada[] = [];
    const buscar = async (url: string, init?: RequestInit) => {
      chamadas.push({ url, init });
      const r = respostas[`${init?.method ?? "GET"} ${url}`];
      if (!r) throw new Error(`sem resposta para ${init?.method ?? "GET"} ${url}`);
      if (r instanceof Error) throw r;
      return new Response(JSON.stringify(r.corpo ?? {}), { status: r.status ?? 200 });
    };
    return { buscar, chamadas };
  };
  it("lista pela rota do laboratório e converte", async () => {
    const f = falso({ "GET /api/estudo": { corpo: { estudos: [item()] } } });
    const r = await servicoHttp(f.buscar, EU).listar();
    expect(r).toMatchObject({ ok: true, valor: [{ id: ID, titulo: "Redes neurais", pct: 25 }] });
  });
  it("cria com o título limpo no CORPO (nada da pessoa no endereço)", async () => {
    const f = falso({ "POST /api/estudo": { corpo: { ok: true, id: ID, rev: 1 } } });
    expect(await servicoHttp(f.buscar).criar("  Física   quântica ")).toEqual({ ok: true, valor: { id: ID } });
    expect(f.chamadas[0]!.url).toBe("/api/estudo");
    expect(JSON.parse(String(f.chamadas[0]!.init?.body))).toEqual({ titulo: "Física quântica" });
  });
  it("título/tema inválido nem chama a rota", async () => {
    const f = falso({});
    expect((await servicoHttp(f.buscar).criar("  ")).ok).toBe(false);
    expect((await servicoHttp(f.buscar).gerar("ab")).ok).toBe(false);
    expect((await servicoHttp(f.buscar).renomear(ID, "")).ok).toBe(false);
    expect((await servicoHttp(f.buscar).renomear("../../admin", "Novo")).ok).toBe(false);
    expect(f.chamadas).toHaveLength(0);
  });
  it("gera pelo tema e devolve id e título", async () => {
    const f = falso({ "POST /api/estudo/gerar": { corpo: { ok: true, id: ID, dominio: "tecnologia", titulo: "Redes neurais do zero" } } });
    expect(await servicoHttp(f.buscar).gerar("redes neurais")).toEqual({ ok: true, valor: { id: ID, titulo: "Redes neurais do zero" } });
  });
  it("renomeia com PUT no estudo", async () => {
    const f = falso({ [`PUT /api/estudo/${ID}`]: { corpo: { ok: true, titulo: "Novo nome" } } });
    expect(await servicoHttp(f.buscar).renomear(ID, " Novo  nome ")).toEqual({ ok: true, valor: { titulo: "Novo nome" } });
  });
  it("recusa e queda de rede viram frase, nunca exceção", async () => {
    const f = falso({ "GET /api/estudo": { status: 401, corpo: { error: "Unauthorized" } }, "POST /api/estudo/gerar": { status: 429, corpo: { error: "Você já gerou 3 estudos hoje." } }, "POST /api/estudo": new Error("offline") });
    expect(await servicoHttp(f.buscar).listar()).toEqual({ ok: false, erro: "Entre na sua conta para ver os seus estudos." });
    expect(await servicoHttp(f.buscar).gerar("um tema bom")).toEqual({ ok: false, erro: "Você já gerou 3 estudos hoje." });
    expect(await servicoHttp(f.buscar).criar("Algo")).toEqual({ ok: false, erro: "Sem conexão. Tente de novo." });
  });
  it("resposta 200 sem id não é sucesso", async () => {
    const f = falso({ "POST /api/estudo": { corpo: { ok: true } } });
    expect((await servicoHttp(f.buscar).criar("Algo")).ok).toBe(false);
  });
  it("podeGerar lê a flag do gerador; rota fora do ar = não", async () => {
    expect(await servicoHttp(falso({ "GET /api/estudo/flag": { corpo: { ligado: true, gerador: true } } }).buscar).podeGerar()).toBe(true);
    expect(await servicoHttp(falso({ "GET /api/estudo/flag": { corpo: { ligado: true, gerador: false } } }).buscar).podeGerar()).toBe(false);
    expect(await servicoHttp(falso({ "GET /api/estudo/flag": { status: 404 } }).buscar).podeGerar()).toBe(false);
  });
});
