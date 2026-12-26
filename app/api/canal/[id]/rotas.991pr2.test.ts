/**
 * #991 PR 2 — as rotas novas das Mensagens:
 *   apagar-varias (16) · salvar (7) · GET /api/mensagens/salvas (7) · voto (9) · enquete (9) · anexo subir/abrir (13)
 * Quem pode: só quem está na conversa (e, para escrever, quem pode escrever). Prisma/sessão/Pusher/GridFS mockados.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), CANAL = "d".repeat(24), DM = "e".repeat(24);
const M1 = "1".repeat(24), M2 = "2".repeat(24), M3 = "3".repeat(24), ENQ = "4".repeat(24), ANX = "5".repeat(24);
const st: any = {};

vi.mock("@/lib/estudo/rota", () => ({ mesmaOrigem: () => st.origemOk }));
vi.mock("@/lib/mensagens/flags", () => ({ exigirMensagens: () => null }));
vi.mock("@/lib/canal/server", () => ({
  isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
  sessaoUsuario: async () => st.user,
  exigirFlag: () => null,
  agentesDoCanal: async () => [],
  pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: id === A ? "Giulia" : "Martinez", avatar: null }])),
  paraWire: (m: any) => ({
    id: m.id, canalId: m.canalId, autorTipo: m.autorTipo, autorId: m.autorId, texto: m.apagadaEm ? "" : m.texto, mencoes: [],
    createdAt: m.createdAt.toISOString(), autorNome: "x", autorAvatar: null, ...(m.apagadaEm ? { apagada: true } : {}),
    ...(m.enquete ? { enquete: { pergunta: m.enquete.pergunta, opcoes: m.enquete.opcoes.map((texto: string, i: number) => ({ texto, quem: Object.keys(m.enquete.votos ?? {}).filter((q) => m.enquete.votos[q] === i) })) } } : {}),
  }),
  comRespostas: async (_r: unknown, wires: unknown[]) => wires,
  prisma: {
    canal: {
      findUnique: async ({ where }: any) => st.canais.find((c: any) => c.id === where.id) ?? null,
      findMany: async () => st.canais,
      updateMany: async () => ({ count: 1 }),
    },
    canalMensagem: {
      findFirst: async ({ where }: any) => st.msgs.find((m: any) => m.id === where.id && m.canalId === where.canalId) ?? null,
      findUnique: async ({ where }: any) => st.msgs.find((m: any) => m.id === where.id) ?? null,
      findMany: async ({ where }: any) => st.msgs.filter((m: any) =>
        (where.id?.in ? where.id.in.includes(m.id) : true) && (where.canalId?.in ? where.canalId.in.includes(m.canalId) : !where.canalId || m.canalId === where.canalId)
        && (!where.salvaPor?.has || (m.salvaPor ?? []).includes(where.salvaPor.has))),
      update: async ({ where, data }: any) => {
        st.updates.push({ id: where.id, data });
        const m = st.msgs.find((x: any) => x.id === where.id);
        if (data.apagadaPara?.push) m.apagadaPara = [...(m.apagadaPara ?? []), data.apagadaPara.push];
        return m;
      },
      updateMany: async ({ where, data }: any) => {
        st.updateManys.push({ where, data });
        for (const m of st.msgs) if (where.id.in.includes(m.id) && m.canalId === where.canalId) Object.assign(m, data);
        return { count: where.id.in.length };
      },
      create: async ({ data }: any) => { const r = { id: "9".repeat(24), createdAt: new Date(), ...data }; st.msgs.push(r); return r; },
    },
    // o comando cru do Mongo ($addToSet/$pull/$set/$unset) — aplicado aqui como o banco faria
    $runCommandRaw: async (cmd: any) => {
      st.comandos.push(cmd);
      for (const { q, u } of cmd.updates) {
        const m = st.msgs.find((x: any) => x.id === q._id.$oid);
        if (u.$addToSet) m.salvaPor = [...new Set([...(m.salvaPor ?? []), u.$addToSet.salvaPor])];
        if (u.$pull) m.salvaPor = (m.salvaPor ?? []).filter((x: string) => x !== u.$pull.salvaPor);
        for (const [k, v] of Object.entries(u.$set ?? {})) m.enquete.votos[k.split(".")[2]] = v;
        for (const k of Object.keys(u.$unset ?? {})) delete m.enquete.votos[k.split(".")[2]];
      }
      return { ok: 1 };
    },
  },
}));
vi.mock("@/lib/canal/realtime", async () => {
  const real = await vi.importActual<typeof import("@/lib/canal/realtime")>("@/lib/canal/realtime");
  return { ...real, publicarPusher: async (c: string, ev: string, p: unknown) => { st.publicados.push([c, ev, p]); } };
});
vi.mock("@/lib/mensagens/aoVivo.server", () => ({ avisarQueChegou: async () => undefined }));
vi.mock("@/lib/mensagens/anexosServidor", async () => {
  const real = await vi.importActual<typeof import("@/lib/mensagens/anexosServidor")>("@/lib/mensagens/anexosServidor");
  return {
    ...real,
    guardarAnexo: async (bytes: Uint8Array, meta: any) => { st.guardados.push(meta); return { id: ANX, nome: meta.nome, bytes: bytes.byteLength, paginas: meta.paginas }; },
    abrirAnexo: async (id: string, canalId: string) => (id === ANX && canalId === CANAL
      ? { info: { id: ANX, nome: "Resumo ção.pdf", bytes: 4, paginas: 1 }, tipo: "application/pdf", corpo: new Blob(["%PDF"]).stream() } : null),
  };
});

import { POST as APAGAR_VARIAS } from "./apagar-varias/route";
import { POST as SALVAR } from "./mensagem/[mid]/salvar/route";
import { POST as VOTAR } from "./mensagem/[mid]/voto/route";
import { POST as ENQUETE } from "./enquete/route";
import { POST as SUBIR } from "./anexo/route";
import { GET as ABRIR } from "./anexo/[aid]/route";
import { GET as SALVAS } from "../../mensagens/salvas/route";

const user = (id: string) => ({ id, name: "Giulia", image: null, email: "e@x", role: null });
const ha = (ms: number) => new Date(Date.now() - ms);
const post = (body: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const msg = (id: string, autorId: string, extra: any = {}) => ({ id, canalId: CANAL, autorTipo: "humano", autorId, texto: `t${id[0]}`, createdAt: ha(60_000), apagadaPara: [], salvaPor: [], mencoes: [], ...extra });

beforeEach(() => {
  Object.assign(st, {
    origemOk: true, user: user(A), updates: [], updateManys: [], publicados: [], comandos: [], guardados: [],
    canais: [
      { id: CANAL, ownerId: A, titulo: "Turma", acesso: "turma", membros: [B], agentes: [] },
      { id: DM, ownerId: A, titulo: "dm", acesso: "privado", membros: [], agentes: [], dmCom: B },
    ],
    msgs: [msg(M1, A), msg(M2, A), msg(M3, B), msg(ENQ, B, { texto: "📊 Que dia?", enquete: { pergunta: "Que dia?", opcoes: ["sáb", "dom"], votos: {} } })],
  });
});

describe("#991 PR 2 · item 16: apagar várias num pedido só", () => {
  const apagar = (ids: unknown, para: unknown) => APAGAR_VARIAS(post({ ids, para }), { params: { id: CANAL } });
  it("para todos: as minhas, de uma vez (um updateMany) e cada uma vai ao vivo", async () => {
    const r = await apagar([M1, M2], "todos");
    expect(r.status).toBe(200);
    expect(st.updateManys).toHaveLength(1);
    expect(st.updateManys[0].data.apagadaEm).toBeInstanceOf(Date);
    expect(st.publicados.map((p: any) => p[1])).toEqual(["mensagem-mudou", "mensagem-mudou"]);
    expect((await r.json()).mensagens.map((m: any) => m.apagada)).toEqual([true, true]);
  });
  it("para todos com uma de outra pessoa no meio: 403 e nenhuma é apagada", async () => {
    expect((await apagar([M1, M3], "todos")).status).toBe(403);
    expect(st.updateManys).toEqual([]);
  });
  it("para mim: qualquer uma desta conversa some só para mim; não vai ao vivo", async () => {
    const r = await apagar([M1, M3], "mim");
    expect(r.status).toBe(200);
    expect(st.msgs.find((m: any) => m.id === M3).apagadaPara).toEqual([A]);
    expect(st.publicados).toEqual([]);
  });
  it("sem para, sem ids, fora da conversa, de outra origem: recusa", async () => {
    expect((await apagar([M1], "x")).status).toBe(400);
    expect((await apagar([], "mim")).status).toBe(400);
    st.user = user(C);
    expect((await apagar([M1], "mim")).status).toBe(404);
    st.user = user(A); st.origemOk = false;
    expect((await apagar([M1], "mim")).status).toBe(403);
  });
});

describe("#991 PR 2 · item 7: salvar", () => {
  const salvar = (salva: unknown, mid = M3) => SALVAR(post({ salva }), { params: { id: CANAL, mid } });
  it("salva e tira só o MEU id, sem mandar nada ao vivo; a lista das salvas traz só as minhas", async () => {
    expect((await salvar(true)).status).toBe(200);
    expect(st.msgs.find((m: any) => m.id === M3).salvaPor).toEqual([A]);
    expect(st.publicados).toEqual([]);
    st.msgs.find((m: any) => m.id === M1).salvaPor = [B]; // B salvou outra: não aparece para A
    const j = await (await SALVAS()).json();
    expect(j.salvas.map((m: any) => [m.id, m.salva])).toEqual([[M3, true]]);
    expect(j.eu).toBe(A);
    expect((await salvar(false)).status).toBe(200);
    expect(st.msgs.find((m: any) => m.id === M3).salvaPor).toEqual([]);
  });
  it("quem não está na conversa: 404; sem dizer salva/tira: 400; apagada para todos não se salva", async () => {
    st.user = user(C);
    expect((await salvar(true)).status).toBe(404);
    st.user = user(A);
    expect((await salvar("sim")).status).toBe(400);
    st.msgs.find((m: any) => m.id === M3).apagadaEm = new Date();
    expect((await salvar(true)).status).toBe(400);
  });
  it("a salva que depois foi apagada (para todos ou só para mim) sai da lista", async () => {
    for (const m of st.msgs) m.salvaPor = [A];
    st.msgs[0].apagadaEm = new Date(); st.msgs[1].apagadaPara = [A];
    const j = await (await SALVAS()).json();
    expect(j.salvas.map((m: any) => m.id).sort()).toEqual([M3, ENQ].sort());
  });
});

describe("#991 PR 2 · item 9: enquete", () => {
  it("cria no grupo: \"📊 pergunta\", sem turno de agente, ao vivo", async () => {
    const r = await ENQUETE(post({ pergunta: " Que dia estudamos? ", opcoes: ["sábado", " domingo ", ""] }), { params: { id: CANAL } });
    expect(r.status).toBe(201);
    const j = await r.json();
    expect(j.mensagem).toMatchObject({ texto: "📊 Que dia estudamos?", enquete: { pergunta: "Que dia estudamos?", opcoes: [{ texto: "sábado", quem: [] }, { texto: "domingo", quem: [] }] } });
    expect(st.publicados.map((p: any) => p[1])).toEqual(["mensagem"]);
  });
  it("conversa a dois não tem enquete; 1 opção, 11 opções ou opções iguais: 400", async () => {
    expect((await ENQUETE(post({ pergunta: "x", opcoes: ["a", "b"] }), { params: { id: DM } })).status).toBe(400);
    expect((await ENQUETE(post({ pergunta: "x", opcoes: ["a"] }), { params: { id: CANAL } })).status).toBe(400);
    expect((await ENQUETE(post({ pergunta: "x", opcoes: Array.from({ length: 11 }, (_, i) => `o${i}`) }), { params: { id: CANAL } })).status).toBe(400);
    expect((await ENQUETE(post({ pergunta: "x", opcoes: ["Sim", "sim"] }), { params: { id: CANAL } })).status).toBe(400);
  });
  it("votar grava só o meu voto ($set no meu campo), trocar troca, null tira — e vai ao vivo", async () => {
    const votar = (opcao: unknown) => VOTAR(post({ opcao }), { params: { id: CANAL, mid: ENQ } });
    let j = await (await votar(0)).json();
    expect(st.comandos[0].updates[0].u).toEqual({ $set: { [`enquete.votos.${A}`]: 0 } });
    expect(j.mensagem.enquete.opcoes.map((o: any) => o.quem)).toEqual([[A], []]);
    st.user = user(B);
    j = await (await votar(1)).json();
    expect(j.mensagem.enquete.opcoes.map((o: any) => o.quem)).toEqual([[A], [B]]);
    st.user = user(A);
    j = await (await votar(1)).json();
    expect(j.mensagem.enquete.opcoes.map((o: any) => o.quem)).toEqual([[], [A, B]]);
    j = await (await votar(null)).json();
    expect(j.mensagem.enquete.opcoes.map((o: any) => o.quem)).toEqual([[], [B]]);
    expect(st.publicados.every((p: any) => p[1] === "mensagem-mudou")).toBe(true);
  });
  it("opção que não existe ou mensagem que não é enquete: 400", async () => {
    expect((await VOTAR(post({ opcao: 5 }), { params: { id: CANAL, mid: ENQ } })).status).toBe(400);
    expect((await VOTAR(post({ opcao: 0 }), { params: { id: CANAL, mid: M1 } })).status).toBe(400);
  });
});

describe("#991 PR 2 · item 13: o PDF da conversa", () => {
  const subir = (arquivo: Blob | string, nome = "Resumo.pdf") => {
    const f = new FormData();
    if (typeof arquivo === "string") f.append("arquivo", arquivo); else f.append("arquivo", arquivo, nome);
    return SUBIR(new Request("http://x", { method: "POST", body: f }), { params: { id: CANAL } });
  };
  const pdf = (paginas = 2) => new Blob([`%PDF-1.4\n${Array.from({ length: paginas }, () => "<< /Type /Page >>").join("\n")}\n<< /Type /Pages >>`], { type: "application/pdf" });
  it("guarda o PDF preso a esta conversa e a quem mandou, com o número de páginas", async () => {
    const r = await subir(pdf(3), "Aula 1/2.pdf");
    expect(r.status).toBe(201);
    expect(st.guardados[0]).toEqual({ canalId: CANAL, autorId: A, nome: "Aula 1 2.pdf", paginas: 3 });
    expect((await r.json()).anexo).toMatchObject({ id: ANX, paginas: 3 });
  });
  it("não é PDF (mesmo com nome .pdf): 415; sem arquivo: 400; fora da conversa: 403", async () => {
    expect((await subir(new Blob(["<html>"]), "x.pdf")).status).toBe(415);
    expect((await subir("texto")).status).toBe(400);
    st.user = user(C);
    expect((await subir(pdf())).status).toBe(403);
  });
  it("abrir: só quem lê a conversa; vem como PDF, inline ou para baixar, com o nome com acento", async () => {
    let r = await ABRIR(new Request("http://x"), { params: { id: CANAL, aid: ANX } });
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(r.headers.get("Content-Disposition")).toBe(`inline; filename="Resumo cao.pdf"; filename*=UTF-8''${encodeURIComponent("Resumo ção.pdf")}`);
    r = await ABRIR(new Request("http://x?baixar=1"), { params: { id: CANAL, aid: ANX } });
    expect(r.headers.get("Content-Disposition")).toMatch(/^attachment;/);
    st.user = user(C);
    expect((await ABRIR(new Request("http://x"), { params: { id: CANAL, aid: ANX } })).status).toBe(404);
    st.user = user(A);
    expect((await ABRIR(new Request("http://x"), { params: { id: DM, aid: ANX } })).status).toBe(404);
  });
});
