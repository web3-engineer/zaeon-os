import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ entrar: vi.fn(), papel: vi.fn(), criar: vi.fn(), lista: vi.fn(), ligado: vi.fn() }));
vi.mock("@/src/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/estudo/server", () => ({ papelNoEstudo: m.papel }));
vi.mock("@/lib/estudo/gerador/visual3d", async (orig) => ({ ...(await orig<typeof import("@/lib/estudo/gerador/visual3d")>()), criarVisualDoModulo: m.criar, visuaisDoEstudo: m.lista, visual3dLigado: m.ligado }));
vi.mock("@/lib/estudo/rota", () => {
  const J = (error: string, status: number) => new Response(JSON.stringify({ error }), { status });
  return {
    entrarNoEstudo: m.entrar,
    invalido: () => J("Inválido", 400), semPermissao: () => J("Sem permissão", 403), naoExiste: () => J("Not found", 404),
    mesmaOrigem: (req: Request) => { const o = req.headers.get("origin"); return !o || new URL(o).host === new URL(req.url).host; },
  };
});
import { GET, POST } from "./route";

const ID = "a".repeat(24), EU = "b".repeat(24), DONO = "c".repeat(24), V = "d".repeat(24), CHAVE = "AbCdEfGh12345678";
const pedido = (metodo: string, corpo?: unknown, cab: Record<string, string> = {}) =>
  new Request(`https://zaeon.test/api/estudo/${ID}/visual3d`, { method: metodo, headers: { "Content-Type": "application/json", host: "zaeon.test", ...cab }, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) });
const P = { params: { id: ID } };
const ESTUDO = { id: ID, ownerId: DONO, titulo: "Sistema cardiovascular", geracao: { objetivos: { l1: "átrios e ventrículos" } }, arvore: [
  { id: "m1", tipo: "modulo", titulo: "Fundamento", filhos: [{ id: "l1", tipo: "licao", titulo: "As quatro câmaras", filhos: [] }, { id: "l2", tipo: "licao", titulo: "Válvulas", filhos: [] }] },
  { id: "m2", tipo: "modulo", titulo: "Vazio", filhos: [] },
] };

beforeEach(() => {
  vi.clearAllMocks();
  m.entrar.mockResolvedValue({ userId: EU }); m.papel.mockResolvedValue({ papel: "membro", estudo: ESTUDO }); m.ligado.mockReturnValue(true); m.lista.mockResolvedValue([]);
});

describe("/api/estudo/[id]/visual3d", () => {
  it("GET: quem participa recebe se está ligado e a lista do estudo, sem cache", async () => {
    m.lista.mockResolvedValue([{ noId: "m1", titulo: "Coração", resumo: "r", endereco: `/visual/e/${V}-${CHAVE}` }]);
    const r = await GET(pedido("GET"), P);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ligado: true, visuais: [{ noId: "m1", titulo: "Coração", resumo: "r", endereco: `/visual/e/${V}-${CHAVE}` }] });
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(m.entrar).toHaveBeenCalledWith(expect.anything(), "visual3d-ler");
    expect(m.lista).toHaveBeenCalledWith(expect.anything(), ID);
  });
  it("GET: sem sessão devolve o que a porta mandar; estudo de outra pessoa = 404 sem listar nada", async () => {
    m.entrar.mockResolvedValueOnce({ response: new Response("{}", { status: 401 }) });
    expect((await GET(pedido("GET"), P)).status).toBe(401);
    m.papel.mockResolvedValueOnce(null);
    expect((await GET(pedido("GET"), P)).status).toBe(404);
    expect(m.lista).not.toHaveBeenCalled();
  });
  it("POST: gera o 3D do módulo com o título do estudo, do módulo e das lições (com objetivo), no limite de uso pesado", async () => {
    m.criar.mockResolvedValue({ id: V, estudoId: ID, noId: "m1", chave: CHAVE, titulo: "Coração", resumo: "r", cena: {} });
    const r = await POST(pedido("POST", { noId: "m1" }), P);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ visual: { noId: "m1", titulo: "Coração", resumo: "r", endereco: `/visual/e/${V}-${CHAVE}` } });
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(m.entrar).toHaveBeenCalledWith(expect.anything(), "visual3d-gerar", "ai-heavy");
    expect(m.criar).toHaveBeenCalledWith(expect.objectContaining({ gen: expect.any(Function) }),
      { estudoId: ID, noId: "m1", estudo: "Sistema cardiovascular", modulo: "Fundamento", licoes: [{ titulo: "As quatro câmaras", objetivo: "átrios e ventrículos" }, { titulo: "Válvulas", objetivo: undefined }] });
  });
  it("POST: o modelo não entregou uma cena válida → visual null (200), sem erro", async () => {
    m.criar.mockResolvedValue(null);
    const r = await POST(pedido("POST", { noId: "m1" }), P);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ visual: null });
  });
  it("POST: outra origem = 403 antes de tudo; sem sessão; estudo alheio = 404; desligado = null sem chamar o modelo", async () => {
    expect((await POST(pedido("POST", { noId: "m1" }, { origin: "https://outro.test" }), P)).status).toBe(403);
    expect(m.entrar).not.toHaveBeenCalled();
    m.entrar.mockResolvedValueOnce({ response: new Response("{}", { status: 429 }) });
    expect((await POST(pedido("POST", { noId: "m1" }), P)).status).toBe(429);
    m.papel.mockResolvedValueOnce(null);
    expect((await POST(pedido("POST", { noId: "m1" }), P)).status).toBe(404);
    m.ligado.mockReturnValue(false);
    const r = await POST(pedido("POST", { noId: "m1" }), P);
    expect(await r.json()).toEqual({ visual: null });
    expect(m.criar).not.toHaveBeenCalled();
  });
  it("POST: módulo que não existe, sem lições, ou corpo torto = 400 sem chamar o modelo", async () => {
    for (const corpo of [{ noId: "nao-existe" }, { noId: "m2" }, { noId: 7 }, { noId: { $ne: "" } }, {}, "m1"]) expect((await POST(pedido("POST", corpo), P)).status, JSON.stringify(corpo)).toBe(400);
    expect((await POST(new Request(`https://zaeon.test/api/estudo/${ID}/visual3d`, { method: "POST", headers: { host: "zaeon.test" }, body: "{quebrado" }), P)).status).toBe(400);
    expect(m.criar).not.toHaveBeenCalled();
  });
  it("POST: estudo ainda sendo escrito e o módulo não fechou → não gera aqui (o gerador faz ao fechar); módulo já resolvido → gera", async () => {
    const gerando = (prontas: string[], falharam: string[] = []) => ({ papel: "membro", estudo: { ...ESTUDO, geracao: { estado: "gerando", objetivos: {}, prontas, falharam } } });
    m.papel.mockResolvedValueOnce(gerando(["l1"]));
    const r = await POST(pedido("POST", { noId: "m1" }), P);
    expect(await r.json()).toEqual({ visual: null });
    expect(m.criar).not.toHaveBeenCalled();
    m.papel.mockResolvedValueOnce(gerando(["l1"]));
    m.lista.mockResolvedValueOnce([{ noId: "m1", titulo: "Coração", resumo: "r", endereco: `/visual/e/${V}-${CHAVE}` }]);
    expect(await (await POST(pedido("POST", { noId: "m1" }), P)).json()).toEqual({ visual: { noId: "m1", titulo: "Coração", resumo: "r", endereco: `/visual/e/${V}-${CHAVE}` } });
    expect(m.criar).not.toHaveBeenCalled();
    m.papel.mockResolvedValueOnce(gerando(["l1"], ["l2"]));
    m.criar.mockResolvedValue(null);
    await POST(pedido("POST", { noId: "m1" }), P);
    expect(m.criar).toHaveBeenCalledTimes(1);
  });
});
