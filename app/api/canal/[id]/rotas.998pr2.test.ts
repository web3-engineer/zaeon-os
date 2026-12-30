/**
 * #998 PR 2 — as rotas novas: foto (9), arquivos (10), fixada (11), grupo: ver, renomear, adicionar e sair (12), quem leu (13).
 * Quem pode: só quem está na conversa; renomear e adicionar, só quem criou. Prisma/sessão/Pusher/GridFS de mentira.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), D = "9".repeat(24), GRUPO = "d".repeat(24), DM = "e".repeat(24), TURMA = "f".repeat(24);
const M1 = "1".repeat(24), M2 = "2".repeat(24), M3 = "3".repeat(24), ANX = "5".repeat(24);
const NOMES: Record<string, string> = { [A]: "Giulia", [B]: "Duda", [C]: "Ana", [D]: "Zé" };
const st: any = {};
const canal = (id: string) => st.canais.find((c: any) => c.id === id) ?? null;

vi.mock("@/lib/estudo/rota", () => ({ mesmaOrigem: () => st.origemOk }));
vi.mock("@/lib/mensagens/flags", () => ({ exigirMensagens: () => null }));
vi.mock("@/lib/canal/server", () => {
  const prisma = {
    canal: {
      findUnique: async ({ where }: any) => { const c = canal(where.id); return c ? structuredClone(c) : null; },
      findMany: async ({ where }: any) => st.canais.filter((c: any) => where.OR.some((o: any) =>
        typeof o.ownerId === "string" ? c.ownerId === o.ownerId && o.dmCom.in.includes(c.dmCom) : o.ownerId.in.includes(c.ownerId) && c.dmCom === o.dmCom)),
      updateMany: async ({ where, data }: any) => {
        const c = canal(where.id);
        if (!c || (where.ownerId && c.ownerId !== where.ownerId) || (where.membros && JSON.stringify(c.membros) !== JSON.stringify(where.membros.equals))) return { count: 0 };
        Object.assign(c, data); return { count: 1 };
      },
    },
    canalLeitura: {
      updateMany: async () => ({ count: 0 }),
      findUnique: async () => null,
      findMany: async ({ where }: any) => st.leituras.filter((l: any) => where.userId.in.includes(l.userId)),
    },
    canalMensagem: {
      findFirst: async ({ where }: any) => st.msgs.find((m: any) => m.id === where.id && m.canalId === where.canalId) ?? null,
      findMany: async ({ where }: any) => st.msgs.filter((m: any) => m.canalId === where.canalId && (!where.autorTipo || m.autorTipo === where.autorTipo)).reverse(),
      create: async ({ data }: any) => { const r = { id: "8".repeat(24), createdAt: new Date(), ...data }; st.msgs.push(r); return r; },
    },
  };
  return {
    prisma,
    isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
    sessaoUsuario: async () => st.user,
    exigirFlag: () => null,
    agentesDoCanal: async () => [{ agentKey: "aura", nome: "Aura" }],
    pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: NOMES[id], avatar: null }])),
  };
});
vi.mock("@/lib/canal/atomico", async () => ({
  ...(await vi.importActual<any>("@/lib/canal/atomico")),
  entrarComoMembro: async (_db: unknown, id: string, u: string) => { const c = canal(id); if (c.membros.includes(u)) return "ja-estava"; c.membros.push(u); return "entrou"; },
  sairComoMembro: async (_db: unknown, id: string, u: string) => { const c = canal(id); if (!c.membros.includes(u)) return "nao-estava"; c.membros = c.membros.filter((x: string) => x !== u); return "saiu"; },
}));
vi.mock("@/lib/canal/realtime", async () => ({ ...(await vi.importActual<any>("@/lib/canal/realtime")), publicarPusher: async (c: string, ev: string, p: unknown) => { st.publicados.push([c, ev, p]); } }));
vi.mock("@/lib/mensagens/aoVivo.server", () => ({ avisarQueChegou: async () => { st.avisos++; } }));
vi.mock("@/lib/mensagens/anexosServidor", async () => ({
  ...(await vi.importActual<any>("@/lib/mensagens/anexosServidor")),
  guardarAnexo: async (bytes: Uint8Array, meta: any) => { st.guardados.push(meta); return { id: ANX, nome: meta.nome, bytes: bytes.byteLength }; },
  abrirAnexo: async () => ({ info: { id: ANX, nome: "lousa.png", bytes: 8 }, tipo: "image/png", corpo: new Blob(["x"]).stream() }),
}));

import { POST as SUBIR } from "./anexo/route";
import { GET as ABRIR } from "./anexo/[aid]/route";
import { GET as ARQUIVOS } from "./arquivos/route";
import { POST as FIXAR } from "./fixada/route";
import { GET as LEITURAS } from "./mensagem/[mid]/leituras/route";
import { GET as GRUPO_GET, PATCH as GRUPO_PATCH } from "../../mensagens/grupo/[id]/route";
import { POST as SAIR } from "../../mensagens/grupo/[id]/sair/route";

const user = (id: string) => ({ id, name: NOMES[id], image: null, email: "e@x", role: null });
const pedido = (corpo: unknown, method = "POST") => new Request("http://x", { method, body: JSON.stringify(corpo) });
const ctx = (id = GRUPO) => ({ params: { id } });
const msg = (id: string, autorId: string, extra: any = {}) => ({ id, canalId: GRUPO, autorTipo: "humano", autorId, texto: "oi", mencoes: [], createdAt: new Date("2026-12-20T12:00:00Z"), apagadaPara: [], apagadaEm: null, ...extra });

beforeEach(() => {
  Object.assign(st, {
    origemOk: true, user: user(A), publicados: [], guardados: [], avisos: 0,
    canais: [
      { id: GRUPO, ownerId: A, titulo: "Bio", acesso: "turma", membros: [B, C], agentes: ["aura"], fixadaId: null, fixadaPor: null },
      { id: DM, ownerId: D, titulo: "dm", acesso: "privado", membros: [], agentes: [], dmCom: A },
      { id: TURMA, ownerId: A, titulo: "Turma", acesso: "turma", membros: [B], agentes: [], salaColetivaId: M1 },
    ],
    msgs: [msg(M1, A), msg(M2, B, { texto: "prova dia 10" }), msg(M3, B, { apagadaEm: new Date() })],
    leituras: [{ userId: B, lidoAte: new Date("2026-12-20T12:00:00Z") }, { userId: C, lidoAte: new Date("2026-12-20T11:59:59Z") }],
  });
});

describe("#998 PR 2 · item 9: a foto", () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const subir = (b: BlobPart, nome: string, extra: Record<string, string> = {}) => { const f = new FormData(); f.append("arquivo", new File([b], nome)); for (const [k, v] of Object.entries(extra)) f.append(k, v); return SUBIR(new Request("http://x", { method: "POST", body: f }), ctx()); };
  it("guarda com o tipo dos bytes, as medidas e a extensão certa; SVG e página não entram", async () => {
    expect((await subir(PNG, "lousa.html", { largura: "800", altura: "600" })).status).toBe(201);
    expect(st.guardados[0]).toMatchObject({ canalId: GRUPO, autorId: A, nome: "lousa.png", tipo: "image/png", largura: 800, altura: 600 });
    expect((await subir("<svg onload=alert(1)>", "a.png")).status).toBe(415);
    st.user = user(D);
    expect((await subir(PNG, "a.png")).status).toBe(403);
  });
  it("abre como imagem, sem o navegador adivinhar outro tipo", async () => {
    const r = await ABRIR(new Request("http://x"), { params: { id: GRUPO, aid: ANX } });
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("#998 PR 2 · item 10: os arquivos", () => {
  it("só o que ainda aparece para mim; quem não está na conversa não vê", async () => {
    const a = (nome: string) => [{ id: ANX, nome, bytes: 1 }];
    st.msgs = [msg(M1, A, { anexos: a("meu.pdf") }), msg(M2, B, { anexos: a("sumiu.pdf"), apagadaPara: [A] }), msg(M3, B, { anexos: a("apagado.pdf"), apagadaEm: new Date() })];
    const j = await (await ARQUIVOS(new Request("http://x"), ctx())).json();
    expect(j.pdfs.map((x: any) => [x.anexo.nome, x.autorNome])).toEqual([["meu.pdf", "Você"]]);
    st.user = user(D);
    expect((await ARQUIVOS(new Request("http://x"), ctx())).status).toBeGreaterThanOrEqual(403);
  });
});

describe("#998 PR 2 · item 11: fixar no topo", () => {
  it("qualquer pessoa da conversa fixa e desafixa; vai ao vivo; outra troca", async () => {
    st.user = user(B);
    const j = await (await FIXAR(pedido({ mensagemId: M1 }), ctx())).json();
    expect(j.fixada).toEqual({ id: M1, texto: "oi", autorNome: "Giulia", porId: B, porNome: "Duda" });
    expect(st.publicados).toEqual([[GRUPO, "fixada", { fixada: j.fixada }]]);
    await FIXAR(pedido({ mensagemId: M2 }), ctx());
    expect(canal(GRUPO).fixadaId).toBe(M2);
    expect((await (await FIXAR(pedido({ mensagemId: null }), ctx())).json()).fixada).toBeNull();
    expect(canal(GRUPO)).toMatchObject({ fixadaId: null, fixadaPor: null });
  });
  it("apagada: 400; de outra conversa ou de fora: 404; id estranho: 400; outro site: 403", async () => {
    expect((await FIXAR(pedido({ mensagemId: M3 }), ctx())).status).toBe(400);
    expect((await FIXAR(pedido({ mensagemId: M1 }), ctx(DM))).status).toBe(404);
    expect((await FIXAR(pedido({}), ctx())).status).toBe(400);
    st.user = user(D);
    expect((await FIXAR(pedido({ mensagemId: M1 }), ctx())).status).toBe(404);
    st.origemOk = false;
    expect((await FIXAR(pedido({ mensagemId: M1 }), ctx())).status).toBe(403);
    expect(canal(GRUPO).fixadaId).toBeNull();
  });
});

describe("#998 PR 2 · item 12: o grupo", () => {
  const ver = async (id = GRUPO) => GRUPO_GET(new Request("http://x"), ctx(id));
  const mudar = (corpo: unknown, id = GRUPO) => GRUPO_PATCH(pedido(corpo, "PATCH"), ctx(id));
  it("mostra quem está nele e quem criou; conversa a dois não é grupo; de fora: 404", async () => {
    const j = await (await ver()).json();
    expect(j).toMatchObject({ titulo: "Bio", souAdmin: true, daTurma: false, agentes: [{ chave: "aura", nome: "Aura" }] });
    expect(j.pessoas.map((p: any) => [p.nome, p.admin])).toEqual([["Giulia", true], ["Duda", false], ["Ana", false]]);
    expect((await ver(DM)).status).toBe(404);
    st.user = user(D);
    expect((await ver()).status).toBe(404);
  });
  it("renomear e adicionar: só quem criou, e só contatos dela", async () => {
    expect((await (await mudar({ titulo: "  Bio   2 " })).json()).titulo).toBe("Bio 2");
    expect((await mudar({ titulo: " " })).status).toBe(400);
    const j = await (await mudar({ adicionar: [D] })).json();
    expect(j.pessoas.map((p: any) => p.nome)).toContain("Zé");
    expect(st.msgs.at(-1)).toMatchObject({ autorTipo: "sistema", texto: "Zé entrou no grupo" });
    expect((await mudar({ adicionar: ["7".repeat(24)] })).status).toBe(400);
    expect((await mudar({ adicionar: [B] })).status).toBe(400);
    st.user = user(B);
    expect((await mudar({ titulo: "meu" })).status).toBe(403);
    expect((await mudar({ adicionar: [D] })).status).toBe(403);
    expect(canal(GRUPO).titulo).toBe("Bio 2");
  });
  it("sair: o grupo continua para os outros, com o aviso; quem criou passa para quem entrou primeiro", async () => {
    st.user = user(C);
    expect((await SAIR(pedido({}), ctx())).status).toBe(200);
    expect(canal(GRUPO)).toMatchObject({ ownerId: A, membros: [B] });
    expect(st.msgs.at(-1).texto).toBe("Ana saiu do grupo");
    expect(st.publicados).toContainEqual([GRUPO, "membro-removido", { userId: C }]);
    st.user = user(A);
    expect((await SAIR(pedido({}), ctx())).status).toBe(200);
    expect(canal(GRUPO)).toMatchObject({ ownerId: B, membros: [] });
    st.user = user(B);
    expect((await SAIR(pedido({}), ctx())).status).toBe(409);
  });
  it("o grupo da turma de um estudo segue o estudo: não adiciona nem sai por aqui", async () => {
    expect((await mudar({ adicionar: [D] }, TURMA)).status).toBe(400);
    expect((await SAIR(pedido({}), ctx(TURMA))).status).toBe(400);
  });
});

describe("#998 PR 2 · item 13: quem leu", () => {
  const ler = (mid: string, id = GRUPO) => LEITURAS(new Request("http://x"), { params: { id, mid } });
  it("quem leu até a minha mensagem (ou depois) e quem ainda não; sem hora", async () => {
    const j = await (await ler(M1)).json();
    expect(j.leram).toEqual([{ id: B, nome: "Duda", avatar: null }]);
    expect(j.faltam.map((p: any) => p.nome)).toEqual(["Ana"]);
  });
  it("mensagem dos outros, apagada, conversa a dois e gente de fora: 404", async () => {
    expect((await ler(M2)).status).toBe(404);
    expect((await ler(M1, DM)).status).toBe(404);
    st.user = user(B);
    expect((await ler(M3)).status).toBe(404);
    st.user = user(D);
    expect((await ler(M1)).status).toBe(404);
  });
});
