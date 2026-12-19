import { describe, expect, it } from "vitest";
import { curarYoutube, duracaoIso, notaDoVideo, sinaisDosComentarios } from "./curadoria";

describe("sinaisDosComentarios", () => {
  it("conta elogio à explicação, correção e dúvida", () => {
    const s = sinaisDosComentarios([
      "Finalmente entendi backpropagation, obrigado!",
      "Melhor explicação que já vi",
      "Na verdade no minuto 4 a derivada está errada",
      "não entendi a parte do gradiente?",
      "primeiro",
    ]);
    expect(s).toMatchObject({ total: 5, didatica: 2, correcao: 1, duvida: 1 });
  });
});

describe("notaDoVideo", () => {
  it("comentários que elogiam a didática pesam mais que alcance", () => {
    const popularVazio = notaDoVideo({ views: 5_000_000, likes: 50_000, duracaoS: 900, comentarios: Array(20).fill("kkkk") });
    const didatico = notaDoVideo({ views: 80_000, likes: 4_000, duracaoS: 900, comentarios: [...Array(8).fill("finalmente entendi"), ...Array(12).fill("show")] });
    expect(didatico.nota).toBeGreaterThan(popularVazio.nota);
  });
  it("curto demais ou longo demais perde ponto", () => {
    const base = { views: 10_000, likes: 300, comentarios: [] };
    expect(notaDoVideo({ ...base, duracaoS: 120 }).nota).toBeLessThan(notaDoVideo({ ...base, duracaoS: 900 }).nota);
    expect(notaDoVideo({ ...base, duracaoS: 4 * 3600 }).nota).toBeLessThan(notaDoVideo({ ...base, duracaoS: 900 }).nota);
  });
});

describe("duracaoIso", () => {
  it("lê PT1H2M3S", () => {
    expect(duracaoIso("PT1H2M3S")).toBe(3723);
    expect(duracaoIso("PT15M")).toBe(900);
    expect(duracaoIso("lixo")).toBe(0);
  });
});

const resp = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
function fetchFalso(rotas: Record<string, (u: URL) => Response>) {
  const chamadas: string[] = [];
  const f = (async (input: string | URL) => {
    const u = new URL(String(input));
    chamadas.push(u.pathname.split("/").pop()!);
    return rotas[u.pathname.split("/").pop()!]!(u);
  }) as typeof fetch;
  return { f, chamadas };
}

const busca = () => resp(200, { items: [
  { id: { videoId: "aaaaaaaaaaa" }, snippet: { title: "Backprop &amp; gradiente", channelTitle: "Canal A" } },
  { id: { videoId: "bbbbbbbbbbb" }, snippet: { title: "Backprop rápido", channelTitle: "Canal B" } },
] });
const videos = () => resp(200, { items: [
  { id: "aaaaaaaaaaa", statistics: { viewCount: "100000", likeCount: "5000" }, contentDetails: { duration: "PT20M" } },
  { id: "bbbbbbbbbbb", statistics: { viewCount: "900000", likeCount: "9000" }, contentDetails: { duration: "PT12M" } },
] });
const comentario = (t: string) => ({ snippet: { topLevelComment: { snippet: { textDisplay: t, textOriginal: t, authorDisplayName: "Fulano de Tal" } } } });

describe("curarYoutube", () => {
  it("sem chave: vazio com motivo, sem chamar a rede", async () => {
    const { f, chamadas } = fetchFalso({});
    expect(await curarYoutube("backprop", { fetchImpl: f, env: {} })).toEqual({ videos: [], motivo: "sem_chave" });
    expect(chamadas).toEqual([]);
  });

  it("cota estourada na busca: motivo cota", async () => {
    const { f } = fetchFalso({ search: () => resp(403, { error: { errors: [{ reason: "quotaExceeded" }] } }) });
    expect(await curarYoutube("backprop", { fetchImpl: f, env: { YOUTUBE_API_KEY: "k" } })).toEqual({ videos: [], motivo: "cota" });
  });

  it("chave recusada (API desligada no projeto): motivo chave_recusada", async () => {
    const { f } = fetchFalso({ search: () => resp(403, { error: { errors: [{ reason: "forbidden" }] } }) });
    expect(await curarYoutube("backprop", { fetchImpl: f, env: { YOUTUBE_API_KEY: "k" } })).toEqual({ videos: [], motivo: "chave_recusada" });
  });

  it("ordena pela nota, guarda o porquê e trechos curtos SEM o nome de quem comentou; comentários desligados não quebram", async () => {
    const longo = "Finalmente entendi! " + "x".repeat(400);
    const { f } = fetchFalso({
      search: busca, videos,
      commentThreads: (u) => u.searchParams.get("videoId") === "aaaaaaaaaaa"
        ? resp(200, { items: [comentario(longo), comentario("Melhor explicação de backprop"), comentario("valeu")] })
        : resp(403, { error: { errors: [{ reason: "commentsDisabled" }] } }),
    });
    const r = await curarYoutube("backprop", { fetchImpl: f, env: { YOUTUBE_API_KEY: "k" } });
    expect(r.motivo).toBeUndefined();
    expect(r.videos.map((v) => v.id)).toEqual(["aaaaaaaaaaa", "bbbbbbbbbbb"]);
    const a = r.videos[0]!;
    expect(a.titulo).toBe("Backprop & gradiente");
    expect(a.porque).toMatch(/2 de 3 comentários elogiam a explicação/);
    expect(a.trechos.length).toBeGreaterThan(0);
    for (const t of a.trechos) { expect(t.length).toBeLessThanOrEqual(200); expect(t).not.toMatch(/Fulano/); }
    expect(r.videos[1]!.porque).toMatch(/comentários fechados/);
  });
});
