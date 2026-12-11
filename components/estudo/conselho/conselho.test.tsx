// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import AvatarConselho, { CSS_CONSELHO } from "./AvatarConselho";
import PainelConselho, { GalhoConselhoAberto, PainelConselhoAberto } from "./PainelConselho";
import SeuPadrinho from "./SeuPadrinho";
import GalhoConselho from "./GalhoConselho";
import { noAtual, placar, reduzir, VAZIO, type Assinar, type EstadoConselho } from "./useConselho";
import { arquivoDoServidor } from "../useEstudo";
import { EV_CONSELHO_ESTADO, EV_CONSELHO_FALA, EV_CONSELHO_NO, EV_CONSELHO_RECADO, EV_CONSELHO_VOTO } from "@/lib/conselho/wire";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const EU = "u".repeat(24), E1 = "e".repeat(24);
const OPCOES = [{ id: "o1", titulo: "Só e-mail da universidade", racional: "Confiança na entrada." }, { id: "o2", titulo: "Mural aberto", racional: "Mais gente, menos garantia." }];
const NO = (nivel: number, estado: string, x: Record<string, unknown> = {}) => ({ id: `n${nivel}`, ciclo: 1, nivel, estado, titulo: `Pauta ${nivel}`, perguntas: [], opcoes: OPCOES, registro: null, encerradaPor: null, ataArquivoId: null, atualizadoEm: 0, ...x });
const REG = { pauta: "p", opcoes: OPCOES, votos: [{ agentKey: "nina", valor: "aprova", justificativa: "" }, { agentKey: "eiffel", valor: "ressalva", justificativa: "" }], escolhida: "o1", motivo: "Menor passo.", consenso: "c", passos: [{ userId: EU, passo: "Escrever o resumo em 5 linhas", onde: "Lição 1", prazoDias: 3 }, { userId: "outro", passo: "Desenhar a tela", onde: "Lição 2", prazoDias: 3 }], hipoteses: [], encerradaPor: "fim" };
const LEITURA = {
  eu: EU, papel: "editor",
  conselho: { estado: "ativo", ciclo: 1, nivelAtual: 2, pi: { agentKey: "zaeon", nome: "Zaeon", avatar: null }, membros: [{ agentKey: "nina", nome: "Nina", avatar: "/a/nina.webp", papel: "estrategista_produto", rotulo: "Estrategista de Produto" }, { agentKey: "eiffel", nome: "Eiffel", avatar: null, papel: "design", rotulo: "Design" }] },
  nos: [NO(1, "decidido", { registro: REG, ataArquivoId: "ata1" }), NO(2, "debatendo")],
  padrinho: { agentKey: "nina", nome: "Nina", avatar: null, rotulo: "Estrategista de Produto", silenciado: false, ultimoRecado: null },
};
const lido = (d: unknown = LEITURA): EstadoConselho => reduzir(VAZIO, { t: "leitura", d });
/** um fio de mentira: o teste dispara os eventos K5 */
function fio() {
  let ao: ((ev: string, x: unknown) => void) | null = null; let n = 0;
  const assinar: Assinar = (_id, f) => { ao = f; n++; return () => { ao = null; }; };
  return { assinar, emitir: (ev: string, x: unknown) => act(() => { ao?.(ev, x); }), assinou: () => n };
}
const rede = (rotas: Record<string, unknown>) => {
  const f = vi.fn(async (url: string) => {
    const k = Object.keys(rotas).find((r) => String(url).endsWith(r));
    return k ? { ok: true, status: 200, json: async () => rotas[k] } : { ok: false, status: 404, json: async () => ({}) };
  });
  vi.stubGlobal("fetch", f); return f;
};

describe("T-VIS · o redutor (puro)", () => {
  it("leitura: monta o conselho e já traz no placar os votos gravados nos registros", () => {
    const s = lido();
    expect(s.conselho?.membros.map((m) => m.nome)).toEqual(["Nina", "Eiffel"]);
    expect(placar(s.votos.n1)).toEqual({ aprova: 1, ressalva: 1, bloqueia: 0 });
    expect(noAtual(s)?.id).toBe("n2");
    expect(reduzir(VAZIO, { t: "leitura", d: { papel: "leitor", conselho: null, nos: [] } })).toMatchObject({ carregado: true, conselho: null, padrinho: null });
  });
  it("voto soma ao vivo, o mesmo agente não conta duas vezes e valor torto é ignorado", () => {
    let s = lido();
    s = reduzir(s, { t: "voto", p: { noId: "n2", agentKey: "nina", valor: "aprova" } });
    s = reduzir(s, { t: "voto", p: { noId: "n2", agentKey: "eiffel", valor: "bloqueia" } });
    s = reduzir(s, { t: "voto", p: { noId: "n2", agentKey: "nina", valor: "ressalva" } });
    s = reduzir(s, { t: "voto", p: { noId: "n2", agentKey: "x", valor: "talvez" as never } });
    expect(placar(s.votos.n2)).toEqual({ aprova: 0, ressalva: 1, bloqueia: 1 });
  });
  it("nó decidido: some a fala daquele nó e todo mundo volta a ocioso; nó novo entra na lista", () => {
    let s = lido();
    s = reduzir(s, { t: "estado", p: { agentKey: "nina", estado: "redigindo", frase: "" } });
    s = reduzir(s, { t: "fala", p: { noId: "n2", nivel: 2, quem: "nina", papel: "p", rodada: 1, texto: "Oi" } });
    s = reduzir(s, { t: "no", p: { noId: "n2", nivel: 2, ciclo: 1, estado: "decidido" } });
    expect(s.fala).toBeNull(); expect(s.agentes.nina.estado).toBe("ocioso");
    s = reduzir(s, { t: "no", p: { noId: "n3", nivel: 3, ciclo: 1, estado: "debatendo" } });
    expect(s.nos.map((n) => [n.id, n.estado])).toEqual([["n1", "decidido"], ["n2", "decidido"], ["n3", "debatendo"]]);
    expect(s.conselho?.nivelAtual).toBe(3);
  });
  it("A6: o recado só entra para a pessoa a quem ele foi mandado", () => {
    const s = lido();
    // o evento do canal (que todos da sala recebem) NÃO leva texto e nunca muda a tela sozinho
    expect(reduzir(s, { t: "recado", p: { paraUserId: "outra-pessoa", agentKey: "nina", texto: "Segredo dela?" } as never }).padrinho?.ultimoRecado).toBeNull();
    expect(reduzir(s, { t: "recado", p: { paraUserId: EU, agentKey: "nina" } })).toBe(s);
  });
  it("estado desconhecido vindo do fio não quebra (vira 'digitando')", () => {
    expect(reduzir(lido(), { t: "estado", p: { agentKey: "nina", estado: "voando" as never, frase: "" } }).agentes.nina.estado).toBe("digitando");
  });
});

describe("T-VIS · AvatarConselho", () => {
  it("ganha a classe de 'falando' com redigindo e perde com ocioso", () => {
    const { rerender, container } = render(<AvatarConselho nome="Nina" avatar={null} estado="redigindo" />);
    const el = () => container.querySelector("[data-avatar-conselho]")!;
    expect(el().className).toContain("z-cons-falando");
    rerender(<AvatarConselho nome="Nina" avatar={null} estado="ocioso" />);
    expect(el().className).not.toContain("z-cons-falando");
    rerender(<AvatarConselho nome="Nina" avatar={null} estado="pesquisando" />);
    expect(el().className).not.toContain("z-cons-falando"); // pesquisar não é falar
    expect(el().getAttribute("data-estado")).toBe("pesquisando");
  });
  it("prefers-reduced-motion: a animação só existe dentro de `no-preference`; a aba escondida pausa", () => {
    const fora = CSS_CONSELHO.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, "");
    expect(fora).not.toMatch(/animation:/);
    expect(CSS_CONSELHO).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s+\.z-cons-falando \{ animation:/);
    expect(CSS_CONSELHO).toContain(".z-pausado .z-cons-falando, .z-pausado .z-cons-debatendo { animation-play-state: paused; }");
  });
});

describe("T-VIS · o painel ligado (GET + eventos K5)", () => {
  it("sem `recursos.conselho` não renderiza nada, não busca e não assina", () => {
    const f = rede({}), w = fio();
    const { container } = render(<PainelConselhoAberto estudoId={E1} ligado={false} assinar={w.assinar} />);
    expect(container.innerHTML).toBe(""); expect(f).not.toHaveBeenCalled(); expect(w.assinou()).toBe(0);
    const g = render(<GalhoConselhoAberto estudoId={E1} ligado={false} assinar={w.assinar} />);
    expect(g.container.innerHTML).toBe("");
  });
  it("avatar pisca no conselho:estado e o placar soma os conselho:voto ao vivo", async () => {
    rede({ "/conselho": LEITURA }); const w = fio();
    const { container } = render(<PainelConselhoAberto estudoId={E1} ligado assinar={w.assinar} />);
    await screen.findByText("Debatendo: nível 2 — Fundamentar");
    const avatar = (nome: string) => within(screen.getByRole("list", { name: "Quem senta no conselho" })).getByTitle(new RegExp(`^${nome}`));
    expect(avatar("Nina").className).not.toContain("z-cons-falando");
    w.emitir(EV_CONSELHO_ESTADO, { agentKey: "nina", estado: "redigindo", noId: "n2", frase: "" });
    expect(avatar("Nina").className).toContain("z-cons-falando");
    expect(avatar("Eiffel").className).not.toContain("z-cons-falando");
    w.emitir(EV_CONSELHO_ESTADO, { agentKey: "nina", estado: "ocioso", frase: "" });
    expect(avatar("Nina").className).not.toContain("z-cons-falando");
    const placarEl = () => container.querySelector("[data-placar]")!.textContent;
    expect(placarEl()).toContain("0 aprovam");
    w.emitir(EV_CONSELHO_VOTO, { noId: "n2", agentKey: "nina", valor: "aprova" });
    expect(placarEl()).toContain("1 aprova ·"); expect(placarEl()).toContain("1 de 2 votaram");
    w.emitir(EV_CONSELHO_VOTO, { noId: "n2", agentKey: "eiffel", valor: "bloqueia" });
    expect(placarEl()).toContain("1 bloqueia"); expect(placarEl()).not.toContain("votaram");
  });
  it("fala cortada (…) dispara UM GET do nó e troca pelo texto inteiro; fala inteira não busca", async () => {
    const f = rede({ "/conselho": LEITURA, "/conselho/no/n2": { falas: [{ quem: "nina", rodada: 1, texto: "TEXTO INTEIRO da fala" }] } }); const w = fio();
    const { container } = render(<PainelConselhoAberto estudoId={E1} ligado assinar={w.assinar} />);
    await screen.findByText("Debatendo: nível 2 — Fundamentar");
    const doNo = () => f.mock.calls.filter(([u]) => String(u).endsWith("/conselho/no/n2")).length;
    w.emitir(EV_CONSELHO_FALA, { noId: "n2", nivel: 2, quem: "eiffel", papel: "design", rodada: 1, texto: "Fala curta" });
    expect(container.querySelector("[data-fala]")!.textContent).toContain("Fala curta"); expect(doNo()).toBe(0);
    const cortada = { noId: "n2", nivel: 2, quem: "nina", papel: "p", rodada: 1, texto: "TEXTO INT…", cortada: true };
    w.emitir(EV_CONSELHO_FALA, cortada);
    await waitFor(() => expect(container.querySelector("[data-fala]")!.textContent).toContain("TEXTO INTEIRO da fala"));
    w.emitir(EV_CONSELHO_FALA, cortada); // o mesmo evento de novo (reconexão) não busca outra vez
    await act(async () => { await Promise.resolve(); });
    expect(doNo()).toBe(1);
  });
  it("conselho:no relê o conselho; conselho:recado aparece só para o destinatário", async () => {
    const f = rede({ "/conselho": LEITURA }); const w = fio();
    const { container } = render(<PainelConselhoAberto estudoId={E1} ligado assinar={w.assinar} />);
    await screen.findByText("Debatendo: nível 2 — Fundamentar");
    const leituras = () => f.mock.calls.filter(([u]) => String(u).endsWith("/conselho")).length;
    expect(leituras()).toBe(1);
    w.emitir(EV_CONSELHO_NO, { noId: "n2", nivel: 2, ciclo: 1, estado: "decidido" });
    await waitFor(() => expect(leituras()).toBe(2));
    // recado de OUTRA pessoa: nem relê; recado para mim: relê o MEU GET (o texto nunca passa pelo canal)
    w.emitir(EV_CONSELHO_RECADO, { paraUserId: "outra", agentKey: "nina", texto: "Recado de outra pessoa?" });
    expect(container.querySelector("[data-recado]")).toBeNull(); expect(leituras()).toBe(2);
    f.mockImplementation(async () => new Response(JSON.stringify({ ...LEITURA, padrinho: { ...LEITURA.padrinho, ultimoRecado: "O que travou: o conteúdo ou o tempo?" } }), { status: 200 }));
    w.emitir(EV_CONSELHO_RECADO, { paraUserId: EU, agentKey: "nina" });
    await waitFor(() => expect(container.querySelector("[data-recado]")?.textContent).toBe("O que travou: o conteúdo ou o tempo?"));
    expect(leituras()).toBe(3);
  });
  it("mostra o que ficou decidido, SÓ o passo da pessoa logada (nunca o dos outros) e onde está a ata", () => {
    const ver = vi.fn();
    const { container } = render(<PainelConselho estado={lido({ ...LEITURA, nos: [NO(1, "decidido", { registro: REG, ataArquivoId: "ata1" })] })} onVerArquivos={ver} />);
    expect(screen.getByText("Só e-mail da universidade")).toBeTruthy();
    expect(container.querySelector("[data-meu-passo]")!.textContent).toBe("Seu próximo passo: Escrever o resumo em 5 linhas");
    expect(container.textContent).not.toContain("Desenhar a tela");
    fireEvent.click(screen.getByRole("button", { name: "Ver os arquivos" })); expect(ver).toHaveBeenCalled();
  });
  it("sem conselho ainda: diz que está sendo montado; nível com o dono: avisa de quem é a decisão", () => {
    render(<PainelConselho estado={lido({ papel: "dono", conselho: null, nos: [] })} />);
    expect(screen.getByText(/está sendo montado/)).toBeTruthy();
    cleanup();
    render(<PainelConselho estado={lido({ ...LEITURA, papel: "dono", nos: [NO(1, "humano")] })} />);
    expect(screen.getByRole("status").textContent).toContain("A decisão é sua.");
  });
});

describe("T-VIS · SeuPadrinho", () => {
  it("sem padrinho não aparece", () => {
    const { container } = render(<SeuPadrinho padrinho={null} />);
    expect(container.innerHTML).toBe("");
    const p = render(<PainelConselho estado={lido({ ...LEITURA, padrinho: null })} />);
    expect(p.container.querySelector("[data-seu-padrinho]")).toBeNull();
  });
  it("'Falar com' chama a rota da DM com o agentKey e leva às Mensagens", async () => {
    const f = rede({ "/api/mensagens/agente": { canalId: "c1" } });
    const aba = vi.fn(); window.addEventListener("zaeon:set-tab", (e) => aba((e as CustomEvent).detail));
    render(<SeuPadrinho padrinho={{ agentKey: "nina", nome: "Nina", avatar: null, rotulo: "Estrategista de Produto", silenciado: false, ultimoRecado: "Oi! Travou em quê?" }} />);
    expect(screen.getByText("Oi! Travou em quê?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Falar com Nina" }));
    await waitFor(() => expect(aba).toHaveBeenCalledWith("mensagens"));
    expect(f).toHaveBeenCalledWith("/api/mensagens/agente", expect.objectContaining({ method: "POST", body: JSON.stringify({ agentKey: "nina" }) }));
  });
  it("a rota recusou: mostra o recado e não troca de aba", async () => {
    rede({});
    const aba = vi.fn(); window.addEventListener("zaeon:set-tab", aba);
    render(<SeuPadrinho padrinho={{ agentKey: "nina", nome: "Nina", avatar: null, silenciado: true, ultimoRecado: null }} />);
    expect(screen.getByText("Os recados deste estudo estão em silêncio.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Falar com Nina" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Não deu para abrir a conversa");
    expect(aba).not.toHaveBeenCalled();
  });
});

describe("T-VIS · GalhoConselho", () => {
  it("7 níveis: decidido aceso, debatendo pulsando, o resto apagado; opção não escolhida é clicável e explica", () => {
    const { container } = render(<GalhoConselho ciclo={1} nos={[NO(1, "decidido", { registro: REG }), NO(2, "debatendo")] as never} />);
    const itens = [...container.querySelectorAll("li[data-nivel]")];
    expect(itens.map((li) => li.getAttribute("data-estado"))).toEqual(["decidido", "debatendo", "futuro", "futuro", "futuro", "futuro", "futuro"]);
    expect(itens[1].querySelector(".z-cons-debatendo")).not.toBeNull();
    expect(itens[0].querySelector(".z-cons-debatendo")).toBeNull();
    expect(itens[0].textContent).toContain("Escolhido: Só e-mail da universidade");
    const outra = screen.getByRole("button", { name: "Mural aberto" });
    expect(screen.queryByText(/Mais gente, menos garantia/)).toBeNull();
    fireEvent.click(outra);
    expect(screen.getByText("Não escolhida. Mais gente, menos garantia.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Só e-mail da universidade" })).toBeNull(); // a escolhida não é botão
  });
  it("nó vetado não conta: vale o nó novo do mesmo nível; outro ciclo fica de fora", () => {
    const nos = [NO(1, "vetado", { id: "v1" }), NO(1, "debatendo", { id: "n1b" }), NO(2, "decidido", { ciclo: 2, id: "c2" })];
    const { container } = render(<GalhoConselho ciclo={1} nos={nos as never} compacto />);
    expect([...container.querySelectorAll("li[data-nivel]")].map((li) => li.getAttribute("data-estado")).slice(0, 2)).toEqual(["debatendo", "futuro"]);
  });
});

describe("a ata na Sala: origem 'conselho'", () => {
  it("o arquivo do servidor com origem 'conselho' continua 'conselho' (não vira 'chat')", () => {
    expect(arquivoDoServidor({ id: "a", noId: "conselho-atas", nome: "Ata", tipo: "texto", conteudo: "x", origem: "conselho", createdAt: "2026-12-10T10:00:00Z" }).origem).toBe("conselho");
    expect(arquivoDoServidor({ id: "a", origem: "qualquer" }).origem).toBe("chat");
  });
});

describe("T-CIC2-3: Temporadas no painel", () => {
  const base = (ciclo: number, nos: unknown[], papel = "dono") => ({ ...VAZIO, carregado: true, eu: "u1", papel, conselho: { estado: "ativo", ciclo, nivelAtual: 4, pi: { agentKey: "zaeon", nome: "Zaeon", avatar: null }, membros: [] }, nos }) as never;
  const semBotao = (c: HTMLElement) => within(c).queryByRole("button", { name: /próximo nível|Abrir a Temporada/ });
  const n = (ciclo: number, nivel: number, estado: string) => ({ ...NO(nivel, estado, estado === "decidido" ? { registro: REG } : {}), id: `c${ciclo}n${nivel}`, ciclo });
  it("ciclo 2 aparece como 'Temporada 2'; o ciclo 1 não fala em temporada nem mostra o botão", async () => {
    const PainelConselho = (await import("./PainelConselho")).default;
    const um = render(<PainelConselho estado={base(1, [n(1, 1, "decidido")])} onAvancar={() => {}} />);
    expect(um.container.textContent).toContain("Os sete níveis · ciclo 1"); expect(um.container.textContent).not.toContain("Temporada");
    expect(semBotao(um.container)).toBeNull();
    um.unmount();
    const dois = render(<PainelConselho estado={base(2, [n(1, 7, "decidido"), n(2, 4, "decidido")])} onAvancar={() => {}} />);
    expect(dois.container.textContent).toContain("Os sete níveis · Temporada 2");
  });
  it("o botão de avançar é só do dono, só com o ciclo parado; com o 7 decidido ele abre a próxima Temporada", async () => {
    const PainelConselho = (await import("./PainelConselho")).default;
    let cliques = 0;
    const r = render(<PainelConselho estado={base(2, [n(2, 4, "decidido")])} onAvancar={() => { cliques++; }} />);
    const b = within(r.container).getByRole("button", { name: "Chamar o conselho para o próximo nível" });
    b.click(); expect(cliques).toBe(1);
    r.unmount();
    expect(semBotao(render(<PainelConselho estado={base(2, [n(2, 4, "decidido")], "editor")} onAvancar={() => {}} />).container)).toBeNull();
    expect(semBotao(render(<PainelConselho estado={base(2, [n(2, 4, "debatendo")])} onAvancar={() => {}} />).container)).toBeNull();
    const fim = render(<PainelConselho estado={base(2, [4, 5, 6, 7].map((k) => n(2, k, "decidido")))} onAvancar={() => {}} />);
    expect(within(fim.container).getByRole("button", { name: "Abrir a Temporada 3" })).toBeTruthy();
  });
});
