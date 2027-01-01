/**
 * O NAVEGADOR QUE AGE (clicar e digitar). Ler continua o padrão e nada do que era recusado passou a ser aceito
 * sem o pedido explícito: cada caso abaixo prova a versão "sem pedir" junto com a versão "pedindo".
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { runAgentic } from "@/lib/agent/agentic";
import { lerPlanoDoAgente, sistemaDoPlano } from "@/lib/agent/navegadorPlano";
import { decidirPedidoDoAgente, escritaDoAgenteLigada } from "@/lib/agent/navegadorPolitica";
import { abrirNavegadorRemoto } from "@/lib/agent/navegadorRemoto";

const BASE = "http://agente-navegador:8788";
const ENV = { AGENTE_URL: BASE, LEITOR_ALLOW: "arxiv.org" } as Record<string, string | undefined>;
type Chamada = { url: string; corpo?: unknown };
function falso(status: Record<string, number> = {}) {
  const vistas: Chamada[] = [];
  const buscar = (async (u: string | URL | Request, init?: RequestInit) => {
    const url = String(u);
    vistas.push({ url, corpo: init?.body ? JSON.parse(String(init.body)) : undefined });
    const st = Object.entries(status).find(([k]) => url.endsWith(k))?.[1] ?? 200;
    return { ok: st < 300, status: st, json: async () => (st < 300 ? { id: "a".repeat(32), ok: true, texto: "lido" } : { erro: "campo_sensivel" }) } as Response;
  }) as typeof fetch;
  return { buscar, vistas };
}

describe("plano", () => {
  const bruto = { acoes: [{ kind: "navigate", url: "https://arxiv.org" }, { kind: "type", selector: "#q", text: "grafos\n" }, { kind: "click", selector: "button.buscar" }, { kind: "click" }, { kind: "type", selector: "#q" }, { kind: "handoff" }, { kind: "read" }] };
  it("sem o pedido, clicar e digitar seguem recusados pelo nome", () => {
    const p = lerPlanoDoAgente(bruto);
    expect(p.acoes.map((a) => a.kind)).toEqual(["navigate", "read"]); expect(p.recusadas).toEqual(["type", "click", "click", "type", "handoff"]);
  });
  it("com o pedido entram, mas só com alvo (e texto, ao digitar); pedir ajuda humana segue fora", () => {
    const p = lerPlanoDoAgente(bruto, 12, true);
    expect(p.acoes.map((a) => a.kind)).toEqual(["navigate", "type", "click", "read"]); expect(p.acoes[1]).toMatchObject({ selector: "#q", text: "grafos\n" });
    expect(p.recusadas).toEqual(["click_sem_seletor", "type_sem_texto", "handoff"]);
    expect(lerPlanoDoAgente([{ kind: "type", selector: "#q", text: "x".repeat(900) }], 12, true).acoes[0].text).toHaveLength(500);
  });
  it("o prompt de quem age proíbe senha, conta, compra e mensagem; o de leitura não mudou", () => {
    expect(sistemaDoPlano(12)).toContain("SOMENTE LEITURA"); expect(sistemaDoPlano(12)).not.toContain('"click"');
    const age = sistemaDoPlano(9, true);
    for (const t of ['"click"', '"type"', "Nunca digite senha", "não faz login", "não compra", "No máximo 9 ações"]) expect(age, t).toContain(t);
  });
});

describe("política de rede", () => {
  const p = (metodo: string) => ({ url: "https://arxiv.org/busca", metodo, tipo: "document" });
  it("POST só na sessão que age; PUT, PATCH e DELETE em nenhuma; a lista de domínios vale igual", () => {
    expect(decidirPedidoDoAgente(p("POST"), ["arxiv.org"])).toMatchObject({ ok: false, erro: "metodo_proibido" });
    expect(decidirPedidoDoAgente(p("POST"), ["arxiv.org"], true)).toEqual({ ok: true });
    for (const m of ["PUT", "PATCH", "DELETE"]) expect(decidirPedidoDoAgente(p(m), ["arxiv.org"], true), m).toMatchObject({ ok: false, erro: "metodo_proibido" });
    expect(decidirPedidoDoAgente({ ...p("POST"), url: "https://fora.exemplo.org/x" }, ["arxiv.org"], true).ok).toBe(false);
    expect(decidirPedidoDoAgente({ ...p("POST"), url: "http://169.254.169.254/latest" }, ["*"], true).ok).toBe(false);
  });
  it("entra ligado; AGENTE_ESCRITA=0 desliga", () => {
    expect(escritaDoAgenteLigada({})).toBe(true); expect(escritaDoAgenteLigada({ AGENTE_ESCRITA: "1" })).toBe(true);
    for (const v of ["0", "false", "off"]) expect(escritaDoAgenteLigada({ AGENTE_ESCRITA: v }), v).toBe(false);
  });
});

describe("driver do container", () => {
  it("sem o pedido a sessão abre sem corpo e clicar/digitar nem chegam ao container", async () => {
    const f = falso(); const d = await abrirNavegadorRemoto({ env: ENV, buscar: f.buscar });
    await expect(d.click("#b")).rejects.toThrow(/somente_leitura:click/); await expect(d.type("#i", "x")).rejects.toThrow(/somente_leitura:type/);
    expect(f.vistas).toEqual([{ url: `${BASE}/sessao`, corpo: undefined }]);
  });
  it("com o pedido a sessão abre para agir e cada ação vai para a sua rota", async () => {
    const g = falso(); const d = await abrirNavegadorRemoto({ env: ENV, buscar: g.buscar, escrita: true });
    await d.type("#q", "grafos\n"); await d.click("button.buscar");
    const id = "a".repeat(32);
    expect(g.vistas).toEqual([{ url: `${BASE}/sessao`, corpo: { escrita: true } }, { url: `${BASE}/sessao/${id}/digitar`, corpo: { selector: "#q", texto: "grafos\n" } }, { url: `${BASE}/sessao/${id}/clicar`, corpo: { selector: "button.buscar" } }]);
  });
  it("no laço: sem `approve` a escrita morre em denied; campo de senha vira 'sua vez' e para; recusa do container aparece", async () => {
    const g = falso(); const d = await abrirNavegadorRemoto({ env: ENV, buscar: g.buscar, escrita: true });
    const plano = [{ kind: "click" as const, selector: "#b" }];
    expect((await runAgentic("x", { driver: d, plan: async () => plano }, { execMode: "guiado" })).stop).toBe("denied");
    expect((await runAgentic("x", { driver: d, plan: async () => plano, approve: async () => true }, { execMode: "guiado" })).ok).toBe(true);
    const senha = await runAgentic("x", { driver: d, plan: async () => [{ kind: "type" as const, selector: "#senha", text: "abc" }], approve: async () => true }, { execMode: "guiado" });
    expect(senha.ok).toBe(false); expect(g.vistas.some((v) => v.url.endsWith("/digitar"))).toBe(false);
    const r = falso({ "/digitar": 403 }); const d2 = await abrirNavegadorRemoto({ env: ENV, buscar: r.buscar, escrita: true });
    await expect(d2.type("#campo", "abc")).rejects.toThrow(/campo_sensivel/);
  });
});

describe("o serviço (services/agente-navegador/server.mjs) e o compose", () => {
  const srv = readFileSync("services/agente-navegador/server.mjs", "utf8");
  const compose = readFileSync("docker-compose.beta.yml", "utf8");
  it("as rotas de agir só valem na sessão aberta com `escrita`, e a sessão de leitura segue só com GET", () => {
    expect(srv).toMatch(/\(ir\|ler\|foto\|clicar\|digitar\)/);
    expect(srv).toContain('if (!escrita) throw new Recusa(403, "somente_leitura");');
    expect(srv).toContain('if (escrita && !ESCRITA_OK) throw new Recusa(403, "escrita_desligada");');
    expect(srv).toContain('if (metodo !== "GET" && !(escrita && metodo === "POST")) return { ok: false, erro: "metodo_proibido" };');
    expect(srv).toContain("registro.abrir({ ctx, page, escrita })");
  });
  it("nunca digita em campo sensível nem mexe em campo de arquivo; o texto digitado tem teto", () => {
    for (const t of ['if (tipo.sensivel) throw new Recusa(403, "campo_sensivel");', 'if (tipo.arquivo) throw new Recusa(403, "campo_de_arquivo");', 'tipo === "password"', "one-time-code", 'form?.querySelector?.(\'input[type="password"]\')', ".slice(0, MAX_DIGITADO)", "const MAX_DIGITADO = 500;"]) expect(srv, t).toContain(t);
  });
  it("toda navegação (inclusive a que um clique causa) tem o IP conferido antes de sair; diálogo da página é dispensado", () => {
    const trecho = srv.slice(srv.indexOf("async function tratarPedido"), srv.indexOf("async function abrirSessao"));
    expect(trecho).toContain("req.isNavigationRequest()"); expect(trecho).toContain("ipsAceitos("); expect(trecho.indexOf("ipsAceitos(")).toBeLessThan(trecho.indexOf("req.continue()"));
    expect(srv).toContain("d.dismiss()"); expect(srv).not.toContain(".accept(");
  });
  it("o arquivo do serviço continua inteiro: cria o servidor e escuta (um corte no fim já derrubou isto uma vez)", () => {
    expect(srv).toContain("export const servidor = http.createServer("); expect(srv.trimEnd().endsWith("}")).toBe(true); expect(srv).toContain("servidor.listen(PORT");
    expect(srv.indexOf("async function assentar")).toBeLessThan(srv.indexOf("export const servidor"));
  });
  it("ler logo depois de um clique não quebra se a página ainda está trocando (visto em produção em 01/01/2027)", () => {
    expect(srv).toContain("await avaliarComCalma(page, (q) =>"); expect(srv).toContain("else if (!cedo && !(await paginaResponde(page))) await chegou;");
    const f = srv.slice(srv.indexOf("async function avaliarComCalma"), srv.indexOf("export const servidor"));
    expect(f).toContain("for (let i = 0; i < 4; i++)"); expect(f).toContain("throw ultimo;");
  });
  it("o compose liga por padrão e deixa desligar", () => { expect(compose).toContain("AGENTE_ESCRITA: ${AGENTE_ESCRITA:-1}"); });
  it("a rota só libera a escrita pelo `agir` da requisição, com o container, e devolve o que fez", () => {
    const rota = readFileSync("app/api/agentic/run/route.ts", "utf8");
    for (const t of ["const agir = corpo.agir === true;", '"agir_exige_container"', "...(agir ? { approve: async () => true } : {}),", 'execMode: "guiado"', "assertAdmin()", "agiu: agir"]) expect(rota, t).toContain(t);
    expect(rota).not.toContain('execMode: "auto"');
  });
});
