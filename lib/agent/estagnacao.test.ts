import { describe, expect, it } from "vitest";
import { chaveDoAchado, criarVigiaDeEstagnacao } from "./estagnacao";
import { chaveDaChamada } from "./acao";

const a = (url: string, claim = "x") => ({ claim, source: { url } });
describe("vigia de estagnação", () => {
  it("uma volta vazia não encerra; duas seguidas sem novidade encerram; novidade zera a conta", () => {
    const v = criarVigiaDeEstagnacao();
    expect(v.registrar([])).toBe(0); expect(v.estagnou).toBe(false);
    expect(v.registrar([a("https://a.org/1")])).toBe(1); expect(v.seguidasSemNovidade).toBe(0);
    expect(v.registrar([a("https://a.org/1")])).toBe(0); expect(v.estagnou).toBe(false);
    expect(v.registrar([])).toBe(0); expect(v.estagnou).toBe(true);
    expect(v.registrar([a("https://a.org/2")])).toBe(1); expect(v.estagnou).toBe(false);
  });
  it("a mesma fonte por outro caminho não é novidade: âncora, barra no fim e caixa não contam", () => {
    const v = criarVigiaDeEstagnacao();
    expect(v.registrar([a("https://A.org/p/"), a("https://a.org/p#secao"), a("https://a.org/p")])).toBe(1);
    expect(chaveDoAchado(a("https://a.org/p?x=1"))).not.toBe(chaveDoAchado(a("https://a.org/p?x=2")));
  });
  it("sem endereço, vale o começo do texto; achado sem texto nem fonte não conta como novidade", () => {
    const v = criarVigiaDeEstagnacao();
    expect(v.registrar([{ claim: "A  água ferve a 100 °C" }, { claim: "a água ferve a 100 °c" }, { claim: "   " }, {}])).toBe(1);
    expect(v.registrar([{ claim: "outra coisa" }])).toBe(1);
  });
  it("o que já estava reunido antes da coleta é semeado: não conta como volta, e revê-lo não é novidade", () => {
    const v = criarVigiaDeEstagnacao(); v.semear([a("https://a.org/1")]); expect(v.seguidasSemNovidade).toBe(0);
    expect(v.registrar([a("https://a.org/1")])).toBe(0); expect(v.estagnou).toBe(false);
    const vazio = criarVigiaDeEstagnacao(); vazio.semear([]); vazio.registrar([]); expect(vazio.estagnou).toBe(false);
  });
  it("limite 0 desliga o vigia; limite 1 encerra na primeira volta sem novidade", () => {
    const off = criarVigiaDeEstagnacao(0); off.registrar([]); off.registrar([]); off.registrar([]); expect(off.estagnou).toBe(false);
    const um = criarVigiaDeEstagnacao(1); um.registrar([]); expect(um.estagnou).toBe(true);
  });
});
describe("identidade da chamada", () => {
  it("a mesma busca com outra caixa ou espaço sobrando é a mesma chamada; endereço mantém a caixa", () => {
    expect(chaveDaChamada({ tool: "web_search", args: { query: "  pH  do Solo " } })).toBe(chaveDaChamada({ tool: "web_search", args: { query: "ph do solo" } }));
    expect(chaveDaChamada({ tool: "web_search", args: { query: "ph do solo" } })).not.toBe(chaveDaChamada({ tool: "literature_search", args: { query: "ph do solo" } }));
    expect(chaveDaChamada({ tool: "abrir_url", args: { url: "https://a.org/Pagina" } })).not.toBe(chaveDaChamada({ tool: "abrir_url", args: { url: "https://a.org/pagina" } }));
    expect(chaveDaChamada({ tool: "abrir_url", args: { url: " https://a.org/p " } })).toBe(chaveDaChamada({ tool: "abrir_url", args: { url: "https://a.org/p" } }));
  });
  it("argumentos que são objeto ou lista entram pelo conteúdo, não viram todos a mesma coisa", () => {
    const k = (args: Record<string, unknown>) => chaveDaChamada({ tool: "t", args });
    expect(k({ filtro: { ano: 2020 } })).not.toBe(k({ filtro: { ano: 2021 } }));
    expect(k({ ids: [1, 2] })).not.toBe(k({ ids: [1, 3] }));
    expect(k({ a: 1, b: 2 })).toBe(k({ b: 2, a: 1 }));
  });
});
