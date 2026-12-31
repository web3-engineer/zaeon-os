import { describe, expect, it, vi } from "vitest";
import type { ErroLeitor, Leitura } from "./cliente";
import { criarLeitorEducado } from "./educado";

const pagina = (texto: string, status = 200): Leitura => ({ ok: status < 400, status, finalUrl: "", contentType: "text/plain", texto, truncado: false, bytes: texto.length, lidoEm: "" });
/** relógio de mentira: dormir só adianta o relógio */
function banco(robots: Record<string, Leitura | ErroLeitor | (() => Leitura | ErroLeitor)>, opcoes: { robots?: boolean } = { robots: true }) {
  let t = 1_000_000; const pedidos: Array<{ url: string; em: number }> = [], sonos: number[] = [];
  const lerUrl = vi.fn(async (url: string) => { pedidos.push({ url, em: t }); t += 5; const r = url.endsWith("/robots.txt") ? robots[new URL(url).origin] ?? pagina("", 404) : pagina(`corpo de ${url}`); return typeof r === "function" ? r() : r; });
  const ler = criarLeitorEducado({ lerUrl, robots: opcoes.robots, agora: () => t, dormir: async (ms) => { sonos.push(ms); t += ms; } });
  return { ler, pedidos, sonos, lerUrl, avanca: (ms: number) => { t += ms; } };
}
describe("leitor educado", () => {
  it("espaça os pedidos ao mesmo site em 1 s e não segura sites diferentes", async () => {
    const b = banco({}, { robots: false });
    await b.ler("https://a.org/1", {}); await b.ler("https://a.org/2", {}); await b.ler("https://b.org/1", {});
    expect(b.pedidos.map((p) => p.url)).toEqual(["https://a.org/1", "https://a.org/2", "https://b.org/1"]); expect(b.sonos).toEqual([1000]); expect(b.pedidos[1].em - b.pedidos[0].em).toBe(1005);
    b.avanca(5000); await b.ler("https://a.org/3", {}); expect(b.sonos).toEqual([1000]); // já passou o intervalo: não espera
    const c = banco({}, { robots: false }); await Promise.all([c.ler("https://a.org/1", {}), c.ler("https://a.org/2", {}), c.ler("https://a.org/3", {})]);
    expect(c.pedidos.map((p) => p.url)).toEqual(["https://a.org/1", "https://a.org/2", "https://a.org/3"]); expect(c.sonos).toEqual([1000, 1000]); // três de uma vez entram em fila
  });
  it("com robots ligado: lê o robots.txt uma vez por site, respeita a regra e a espera pedida", async () => {
    const b = banco({ "https://a.org": pagina("User-agent: *\nDisallow: /privado\nCrawl-delay: 3\n") });
    expect(await b.ler("https://a.org/privado/x?y=1", {})).toEqual({ ok: false, code: "leitor_robots", erro: "o site pede, no robots.txt, que robôs não leiam este endereço" });
    const ok = await b.ler("https://a.org/livre", {}); expect("texto" in ok && ok.texto).toBe("corpo de https://a.org/livre");
    await b.ler("https://a.org/livre2", {});
    expect(b.pedidos.map((p) => p.url)).toEqual(["https://a.org/robots.txt", "https://a.org/livre", "https://a.org/livre2"]); expect(b.sonos).toEqual([3000, 3000]);
    b.avanca(61 * 60_000); await b.ler("https://a.org/livre3", {}); expect(b.pedidos.filter((p) => p.url.endsWith("robots.txt"))).toHaveLength(2); // depois de 1 h, pergunta de novo
  });
  it("robots 404 = pode; 5xx = não lê por 10 minutos; falha do nosso lado = segue e não guarda", async () => {
    const a = banco({}); expect("texto" in (await a.ler("https://a.org/x", {}))).toBe(true);
    const b = banco({ "https://a.org": pagina("", 503) });
    expect(await b.ler("https://a.org/x", {})).toMatchObject({ code: "leitor_robots" }); expect(await b.ler("https://a.org/y", {})).toMatchObject({ code: "leitor_robots" }); expect(b.pedidos).toHaveLength(1);
    let n = 0; const c = banco({ "https://a.org": () => (++n === 1 ? { ok: false, code: "leitor_ocupado", erro: "x" } : pagina("User-agent: *\nDisallow: /\n")) });
    expect("texto" in (await c.ler("https://a.org/x", {}))).toBe(true); expect(await c.ler("https://a.org/y", {})).toMatchObject({ code: "leitor_robots" });
  });
  it("dois pedidos juntos ao mesmo site buscam o robots.txt uma vez só; endereço torto vai direto ao Leitor", async () => {
    const b = banco({ "https://a.org": pagina("User-agent: zaeonleitor\nDisallow: /nao\n") });
    const [x, y] = await Promise.all([b.ler("https://a.org/nao", {}), b.ler("https://a.org/sim", {})]);
    expect(x).toMatchObject({ code: "leitor_robots" }); expect("texto" in y).toBe(true); expect(b.pedidos.map((p) => p.url)).toEqual(["https://a.org/robots.txt", "https://a.org/sim"]);
    await b.ler("não é endereço", {}); expect(b.lerUrl).toHaveBeenLastCalledWith("não é endereço", {});
  });
  it("uma leitura que estoura não trava a fila do site", async () => {
    let t = 0; const lerUrl = vi.fn(async (url: string) => { if (url.endsWith("/1")) throw new Error("caiu"); return pagina("ok"); });
    const ler = criarLeitorEducado({ lerUrl, agora: () => t, dormir: async (ms) => { t += ms; } });
    await expect(ler("https://a.org/1", {})).rejects.toThrow("caiu"); expect("texto" in (await ler("https://a.org/2", {}))).toBe(true);
  });
});
