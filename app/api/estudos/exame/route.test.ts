/** /api/estudos/exame (P4): flag, sessão e o mapa de erros do iniciarExame. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({ user: { id: "a".repeat(24) } as any, inicio: null as any, estado: null as any, chamadas: [] as any[] }));
vi.mock("@/lib/canal/server", () => ({ sessaoUsuario: async () => m.user, prisma: {} }));
vi.mock("@/lib/canal/realtime", () => ({ publicarPusher: async () => {} }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/publicacao/server", async () => {
  const real = await vi.importActual<any>("@/lib/publicacao/server");
  return { ...real, iniciarExame: async (_db: any, e: any) => { m.chamadas.push(e); return m.inicio; }, estadoDaPublicacao: async () => m.estado };
});

import { GET, POST } from "./route";

const post = (b: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify(b), headers: { "content-type": "application/json" } }));
const W = "c".repeat(24);
beforeEach(() => { vi.stubEnv("PUBLICAR_VERIFICADO", "1"); vi.stubEnv("MENSAGENS", "1"); vi.stubEnv("QUEST_PROVA", "1"); m.user = { id: "a".repeat(24) }; m.chamadas = []; });
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/estudos/exame", () => {
  it("flag desligada → 404; anônimo → 401; workId inválido → 400", async () => {
    vi.stubEnv("PUBLICAR_VERIFICADO", "0");
    expect((await post({ workId: W })).status).toBe(404);
    vi.stubEnv("PUBLICAR_VERIFICADO", "1"); m.user = null;
    expect((await post({ workId: W })).status).toBe(401);
    m.user = { id: "a".repeat(24) };
    expect((await post({ workId: "x" })).status).toBe(400);
  });
  it("ok → 201 com canalId; o userId é o da sessão", async () => {
    m.inicio = { ok: true, canalId: "k", exameId: "e" };
    const r = await post({ workId: W, userId: "b".repeat(24) });
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ canalId: "k", exameId: "e" });
    expect(m.chamadas[0].userId).toBe("a".repeat(24));
  });
  it("leva o resumo e o nicho do modal até o exame", async () => {
    m.inicio = { ok: true, canalId: "k", exameId: "e" };
    await post({ workId: W, resumo: "Do que trata", nicho: "blockchain" });
    expect(m.chamadas[0]).toMatchObject({ resumo: "Do que trata", nicho: "blockchain" });
  });
  it.each([
    [{ ok: false, code: "nao_existe" }, 404, undefined],
    [{ ok: false, code: "sem_trilha" }, 422, "Ainda não há trilha que habilite este tema."],
    [{ ok: false, code: "limite" }, 429, "Você chegou ao limite de exames de hoje (3 por trabalho, 6 no total). Volte amanhã."],
    [{ ok: false, code: "pedido_invalido" }, 409, "Este pedido não pode receber este estudo: ele já foi fechado, foi assumido por outra pessoa ou é de outro tema."],
    [{ ok: false, code: "llm" }, 503, "O Examiner não conseguiu preparar as perguntas agora. Tente de novo em instantes."],
    [{ ok: false, code: "texto_curto" }, 422, "O trabalho precisa ter pelo menos um rascunho de verdade (umas 600 letras) para o exame."],
  ])("%j → %i", async (inicio, status, erro) => {
    m.inicio = inicio;
    const r = await post({ workId: W });
    expect(r.status).toBe(status);
    if (erro) expect((await r.json()).error).toBe(erro);
  });
  it("nao_elegivel → 403 com o que falta e o curso", async () => {
    m.inicio = { ok: false, code: "nao_elegivel", faltam: [{ id: "mod:9", titulo: "Segurança" }], cursoId: "solana-basico" };
    const r = await post({ workId: W });
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ faltam: [{ id: "mod:9", titulo: "Segurança" }], cursoId: "solana-basico" });
  });
});

describe("GET /api/estudos/exame", () => {
  it("devolve o estado; trabalho alheio → 404", async () => {
    m.estado = { trilha: { cursoId: "solana-basico", titulo: "Solana Blockchain Basics" }, elegivel: true, faltam: [] };
    const r = await GET(new Request(`http://x/api/estudos/exame?workId=${W}`));
    expect(await r.json()).toEqual(m.estado);
    m.estado = null;
    expect((await GET(new Request(`http://x/api/estudos/exame?workId=${W}`))).status).toBe(404);
  });
});
