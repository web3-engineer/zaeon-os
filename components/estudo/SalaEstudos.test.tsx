// @vitest-environment jsdom
/** A Sala de Estudos nova (flag ESTUDO_ARTEFATO): a lista, os convites, abrir pelo cartão do chat, "Em grupo" (#934),
 *  a lista na sidebar de qualquer tela (#934), as vistas Arquivos | Blueprint e o documento que o "Abrir" da sala pede. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";

const pedirTexto = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ui/avisos", () => ({ pedirTexto }));
// a sala do estudo tem o seu próprio teste; aqui ela só diz qual estudo abriu e devolve o "centro" que recebeu
vi.mock("./SalaEstudo", async () => {
  const { abrirDocumento } = await import("@/lib/chat/documentos");
  return {
    default: (p: { estudoId: string; centro?: ReactNode; onConversaAtiva?: (id: string | null) => void; onSairDoCentro?: () => void; onEstudoApagado?: () => void; onEstudoMudou?: () => void; voltar?: ReactNode; vistas?: ReactNode; vistasLado?: { id: string; rotulo: string; ativa: boolean; onClick: () => void }[] }) => (
      <div data-testid="sala" data-estudo={p.estudoId}>
        {/* #930: o "← Estudos" mora no cabeçalho da sala; dez/2026: as vistas, no lado esquerdo (aqui, pelo rótulo) */}
        {p.voltar}{p.vistas}
        {p.vistasLado?.map((v) => <button key={v.id} type="button" aria-pressed={v.ativa} onClick={v.onClick}>{v.rotulo}</button>)}
        <button type="button" onClick={() => abrirDocumento({ sala: "estudos", studioKind: "diagram", artifactId: "art1", titulo: "Mapa do crânio", focar: true })}>Abrir doc</button>
        <button type="button" onClick={() => p.onConversaAtiva?.("conv1")}>Escolher conversa</button>
        <button type="button" onClick={() => p.onSairDoCentro?.()}>Abrir arquivo</button>
        <button type="button" onClick={() => p.onEstudoApagado?.()}>Estudo apagado</button>
        <button type="button" onClick={() => p.onEstudoMudou?.()}>Estudo mudou</button>
        <div data-testid="centro">{p.centro ?? "arquivos"}</div>
      </div>
    ),
  };
});
vi.mock("@/components/studio/DocumentoArtefato", () => ({ default: ({ doc }: { doc: { titulo: string } }) => <div data-testid="doc">{doc.titulo}</div> }));
vi.mock("@/components/blueprint/PranchaBlueprint", () => ({ default: ({ id }: { id: string }) => <div data-testid="prancha">{id}</div> }));

vi.mock("./CartaoMissao", () => ({ default: (p: { onCriado: (id: string) => void; onFechar: () => void }) => (
  <div role="dialog" aria-label="Novo estudo do grupo"><button type="button" onClick={() => p.onCriado("g1")}>Criado</button><button type="button" onClick={p.onFechar}>Fechar cartão</button></div>
) }));
import SalaEstudos, { EstudosNaSidebar } from "./SalaEstudos";
import { _zerarFlagEstudo } from "./useEstudoFlag";
import { abrirBoard, abrirEstudo, consumirBoardPedido, consumirEstudoPedido, EVT_ABRIR_BOARD, EVT_ABRIR_ESTUDO_ARTEFATO } from "@/lib/chat/conversasNav";
import { abrirDocumento, EVT_ABRIR_DOC } from "@/lib/chat/documentos";

const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
const HOJE = new Date().toISOString();
const ESTUDOS = [
  { id: "e1", titulo: "Anatomia", ownerId: "eu", papel: "dono", updatedAt: HOJE },
  { id: "e2", titulo: "Cálculo I", ownerId: "ana", donoNome: "Ana", papel: "editor", updatedAt: HOJE },
];

function servidor(o: { estudos?: unknown[]; convites?: unknown[]; blueprint?: unknown; falhaPost?: boolean } = {}) {
  const chamadas: { url: string; metodo: string; corpo?: any }[] = [];
  let estudos = o.estudos ?? ESTUDOS;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any, init?: any) => {
    const url = String(u), metodo = init?.method ?? "GET";
    chamadas.push({ url, metodo, corpo: init?.body ? JSON.parse(init.body) : undefined });
    if (o.falhaPost && metodo === "POST") return ok({ error: "x" }, 500);
    if (url === "/api/estudo" && metodo === "GET") return ok({ estudos });
    if (url === "/api/estudo" && metodo === "POST") { estudos = [{ id: "novo", titulo: "Física", ownerId: "eu", papel: "dono", updatedAt: HOJE }, ...estudos]; return ok({ ok: true, id: "novo", rev: 0 }); }
    if (url === "/api/estudo/convites") return ok({ convites: o.convites ?? [] });
    if (url.startsWith("/api/estudo/convites/")) return ok({ ok: true });
    if (url.startsWith("/api/blueprint?")) return o.blueprint ? ok({ blueprint: o.blueprint }) : ok({ blueprint: null });
    if (url === "/api/estudos/board?lista=1") return ok({ meu: { id: "b1", titulo: "Meus estudos" }, compartilhados: [{ id: "b2", titulo: "MBA em Data Science", donoNome: "Martinez" }] });
    return ok({});
  });
  return chamadas;
}

beforeEach(() => { pedirTexto.mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("SalaEstudos — a lista", () => {
  it("vazia: a frase do chat e o botão Novo estudo, que pede o nome e cria", async () => {
    const chamadas = servidor({ estudos: [] });
    pedirTexto.mockResolvedValue("Física");
    render(<SalaEstudos />);
    expect(await screen.findByText('Nenhum estudo ainda. Peça no chat: "cria um estudo de …"')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Novo estudo" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST" && c.url === "/api/estudo")?.corpo).toEqual({ titulo: "Física" }));
    expect((await screen.findByTestId("sala")).dataset.estudo).toBe("novo");
  });

  it("Novo estudo cancelado não cria nada", async () => {
    const chamadas = servidor({ estudos: [] });
    pedirTexto.mockResolvedValue(null);
    render(<SalaEstudos />);
    fireEvent.click(await screen.findByRole("button", { name: "Novo estudo" }));
    await waitFor(() => expect(pedirTexto).toHaveBeenCalled());
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false);
  });

  it("lista os estudos (o de outra pessoa com o nome dela) e clicar abre a sala", async () => {
    servidor();
    render(<SalaEstudos />);
    expect(await screen.findByRole("button", { name: /Cálculo I/ })).toBeTruthy();
    expect(screen.getByText(/com Ana/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Anatomia/ }));
    expect(screen.getByTestId("sala").dataset.estudo).toBe("e1");
    // e volta pra lista
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos estudos" }));
    expect(await screen.findByRole("button", { name: /Anatomia/ })).toBeTruthy();
    expect(screen.queryByTestId("sala")).toBeNull();
  });

  it("convites pendentes no topo: aceitar responde e abre o estudo; recusar some com ele", async () => {
    const chamadas = servidor({ convites: [{ id: "c1", estudoId: "e9", papel: "editor", titulo: "Histologia", deNome: "Bia" }, { id: "c2", estudoId: "e8", papel: "leitor", titulo: "Genética", deNome: "Caio" }] });
    render(<SalaEstudos />);
    const convites = await screen.findByRole("region", { name: "Convites" });
    expect(within(convites).getByText(/Bia convidou você para “Histologia”/)).toBeTruthy();
    fireEvent.click(within(convites).getByRole("button", { name: "Recusar o convite para Genética" }));
    await waitFor(() => expect(chamadas.find((c) => c.url === "/api/estudo/convites/c2")?.corpo).toEqual({ aceitar: false }));
    await waitFor(() => expect(within(convites).queryByText(/Genética/)).toBeNull());
    fireEvent.click(within(convites).getByRole("button", { name: "Aceitar e abrir o convite para Histologia" }));
    await waitFor(() => expect(chamadas.find((c) => c.url === "/api/estudo/convites/c1")?.corpo).toEqual({ aceitar: true }));
    expect((await screen.findByTestId("sala")).dataset.estudo).toBe("e9");
  });

  it("#917: o convite diz \"como leitor / como editor\" (igual ao Perfil) e mostra quando chegou", async () => {
    // relógio fixo ao meio-dia: perto da meia-noite "há 2 h" vira "ontem" e o teste falhava (CI das 00h22 UTC, #924)
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
    const ha2h = new Date(Date.now() - 2 * 3600_000).toISOString();
    servidor({ convites: [{ id: "c1", estudoId: "e9", papel: "editor", titulo: "Histologia", deNome: "Bia", em: ha2h }, { id: "c2", estudoId: "e8", papel: "leitor", titulo: "Genética", deNome: "Caio" }] });
    render(<SalaEstudos />);
    const convites = await screen.findByRole("region", { name: "Convites" });
    expect(convites.textContent).toContain("· como editor");
    expect(convites.textContent).toContain("· como leitor");
    expect(convites.textContent).not.toContain("só leitura");
    const hora = convites.querySelector("time");
    expect(hora?.getAttribute("dateTime")).toBe(ha2h);
    expect(hora?.textContent).toMatch(/2 h/);
    // sem data (servidor antigo): não mostra hora nenhuma, e não quebra
    expect(convites.querySelectorAll("time")).toHaveLength(1);
    vi.useRealTimers();
  });
});

describe("SalaEstudos — abrir pelo endereço (quem entrou por um link de convite)", () => {
  afterEach(() => { window.history.replaceState(null, "", "/"); });
  const ID = "a".repeat(24);
  it("?estudo=<id> abre esse estudo e o parâmetro sai do endereço (o resto fica)", async () => {
    servidor();
    window.history.replaceState(null, "", `/research-lab?tab=sala-de-estudos&estudo=${ID}`);
    render(<SalaEstudos />);
    expect((await screen.findByTestId("sala")).getAttribute("data-estudo")).toBe(ID);
    expect(window.location.search).toBe("?tab=sala-de-estudos");
  });
  it("um ?estudo= que não é um id não abre nada, e sai do endereço do mesmo jeito", async () => {
    servidor();
    window.history.replaceState(null, "", "/research-lab?estudo=../../x");
    render(<SalaEstudos />);
    expect(await screen.findByRole("button", { name: "Novo estudo" })).toBeTruthy();
    expect(screen.queryByTestId("sala")).toBeNull();
    expect(window.location.search).toBe("");
  });
});

describe("SalaEstudos — abrir pelo cartão do chat", () => {
  it("o evento do cartão abre o estudo", async () => {
    servidor();
    render(<SalaEstudos />);
    await screen.findByRole("button", { name: /Anatomia/ });
    act(() => { window.dispatchEvent(new CustomEvent(EVT_ABRIR_ESTUDO_ARTEFATO, { detail: { estudoId: "e2" } })); });
    expect(screen.getByTestId("sala").dataset.estudo).toBe("e2");
  });

  it("pedido feito antes da sala montar (o cartão leva pra aba): abre ao montar, uma vez só", async () => {
    servidor();
    abrirEstudo("e2");
    render(<SalaEstudos />);
    expect((await screen.findByTestId("sala")).dataset.estudo).toBe("e2");
    cleanup();
    render(<SalaEstudos />);
    expect(await screen.findByRole("button", { name: /Anatomia/ })).toBeTruthy();
    expect(screen.queryByTestId("sala")).toBeNull();
  });
});

/** #947: na lista grande, "Em grupo" mora numa aba */
async function abrirAbaEmGrupo() {
  fireEvent.click(await screen.findByRole("tab", { name: /^Em grupo/ }));
  return screen.findByRole("region", { name: "Em grupo" });
}

describe("SalaEstudos — #934: sem Estudos antigos; o board e o fórum em Em grupo", () => {
  it("não há mais Estudos antigos; Em grupo mostra o meu board e os de convite, e abrir pede o board à Sala", async () => {
    servidor();
    const pedidos: (string | null)[] = [];
    const on = (e: Event) => pedidos.push((e as CustomEvent<{ boardId: string | null }>).detail.boardId);
    window.addEventListener(EVT_ABRIR_BOARD, on);
    render(<SalaEstudos />);
    const grupo = await abrirAbaEmGrupo();
    expect(screen.queryByRole("button", { name: "Estudos antigos" })).toBeNull();
    fireEvent.click(await within(grupo).findByRole("button", { name: /MBA em Data Science/ }));
    expect(within(grupo).getByText("de Martinez")).toBeTruthy();
    fireEvent.click(within(grupo).getByRole("button", { name: /Meu board/ }));
    expect(pedidos).toEqual(["b2", "b1"]);
    expect(consumirBoardPedido()).toEqual({ id: "b1" });
    window.removeEventListener(EVT_ABRIR_BOARD, on);
  });

  it("#936: sem dois 'Meus estudos' iguais — o meu é 'Meu board'; o de outra pessoa com o nome padrão é 'Board de Fulano'", async () => {
    servidor();
    vi.mocked(globalThis.fetch).mockImplementation(async (u: any) => {
      const url = String(u);
      if (url === "/api/estudo") return ok({ estudos: ESTUDOS });
      if (url === "/api/estudo/convites") return ok({ convites: [] });
      if (url === "/api/estudos/board?lista=1") return ok({ meu: { id: "b1", titulo: "Anatomia geral" }, compartilhados: [{ id: "b2", titulo: "Meus estudos", donoNome: "Ana" }, { id: "b3", titulo: "MBA", donoNome: "Martinez" }] });
      return ok({});
    });
    render(<SalaEstudos />);
    const grupo = await abrirAbaEmGrupo();
    const meu = await within(grupo).findByRole("button", { name: /Meu board/ });
    expect(within(meu).getByText("Anatomia geral")).toBeTruthy();
    const daAna = within(grupo).getByRole("button", { name: /Board de Ana/ });
    expect(within(daAna).queryByText("de Ana")).toBeNull();
    expect(within(within(grupo).getByRole("button", { name: /MBA/ })).getByText("de Martinez")).toBeTruthy();
    expect(within(grupo).queryByText("Meus estudos")).toBeNull();
  });

  it("quem ainda não tem board vê 'Meu board' (abre e cria)", async () => {
    servidor();
    const f = vi.mocked(globalThis.fetch).getMockImplementation()!;
    vi.mocked(globalThis.fetch).mockImplementation(async (u: any, i?: any) => (String(u) === "/api/estudos/board?lista=1" ? ok({ meu: null, compartilhados: [] }) : f(u, i)));
    const pedidos: (string | null)[] = [];
    const on = (e: Event) => pedidos.push((e as CustomEvent<{ boardId: string | null }>).detail.boardId);
    window.addEventListener(EVT_ABRIR_BOARD, on);
    render(<SalaEstudos />);
    await abrirAbaEmGrupo();
    fireEvent.click(await screen.findByRole("button", { name: /Meu board/ }));
    expect(pedidos).toEqual([null]);
    consumirBoardPedido();
    window.removeEventListener(EVT_ABRIR_BOARD, on);
  });
});

describe("SalaEstudos — dentro do estudo", () => {
  const abrir = async () => { render(<SalaEstudos />); fireEvent.click(await screen.findByRole("button", { name: /Anatomia/ })); };

  it("o Abrir de um documento DENTRO da sala mostra o documento no centro; abrir um arquivo volta", async () => {
    servidor();
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: "Abrir doc" }));
    expect(within(screen.getByTestId("centro")).getByTestId("doc").textContent).toBe("Mapa do crânio");
    expect(screen.getByRole("button", { name: /Mapa do crânio/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Abrir arquivo" }));
    expect(screen.getByTestId("centro").textContent).toBe("arquivos");
  });

  it("um documento pedido FORA da sala (o chat escondido) não entra nela", async () => {
    servidor();
    await abrir();
    act(() => { abrirDocumento({ sala: "estudos", studioKind: "aula", artifactId: "x", titulo: "Aula solta", focar: true }); });
    expect(screen.queryByTestId("doc")).toBeNull();
  });

  it("o Abrir dentro da sala sai marcado com a origem sala-estudo (o chat escondido e a Pesquisa ignoram)", async () => {
    servidor();
    await abrir();
    const vistos: any[] = [];
    const on = (e: Event) => vistos.push((e as CustomEvent).detail);
    window.addEventListener(EVT_ABRIR_DOC, on);
    try { fireEvent.click(screen.getByRole("button", { name: "Abrir doc" })); } finally { window.removeEventListener(EVT_ABRIR_DOC, on); }
    expect(vistos).toHaveLength(1);
    expect(vistos[0].origem).toBe("sala-estudo");
  });

  it("um documento marcado com a origem sala-estudo (o Visor) entra na sala mesmo sem o clique", async () => {
    servidor();
    await abrir();
    act(() => { abrirDocumento({ sala: "estudos", studioKind: "aula", artifactId: "x", titulo: "Aula do visor", focar: true, origem: "sala-estudo" }); });
    expect(screen.getByTestId("doc").textContent).toBe("Aula do visor");
  });

  it("o estudo apagado: volta pra lista e relê; renomeado: relê a lista", async () => {
    const chamadas = servidor();
    await abrir();
    const antes = chamadas.filter((c) => c.url === "/api/estudo").length;
    fireEvent.click(screen.getByRole("button", { name: "Estudo mudou" }));
    await waitFor(() => expect(chamadas.filter((c) => c.url === "/api/estudo").length).toBe(antes + 1));
    fireEvent.click(screen.getByRole("button", { name: "Estudo apagado" }));
    expect(screen.queryByTestId("sala")).toBeNull();
    expect(await screen.findByRole("heading", { name: "Estudos" })).toBeTruthy();
    await waitFor(() => expect(chamadas.filter((c) => c.url === "/api/estudo").length).toBe(antes + 2));
  });

  it("Blueprint sem conversa aberta: o aviso; com a conversa: a prancha do blueprint dela", async () => {
    const chamadas = servidor({ blueprint: { id: "bp1", scopeId: "conv1", doc: {}, rev: 1, papel: "dono", updatedAt: HOJE, compartilhado: 0 } });
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: "Mapa da conversa" }));
    expect(screen.getByText("Nada desenhado ainda. Peça um mapa à Aura e ele aparece aqui.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Escolher conversa" }));
    expect((await screen.findByTestId("prancha")).textContent).toBe("bp1");
    expect(chamadas.some((c) => c.url === "/api/blueprint?scopeId=conv1")).toBe(true);
    // clicar de novo na vista ativa volta aos arquivos
    fireEvent.click(screen.getByRole("button", { name: "Mapa da conversa" }));
    expect(screen.getByTestId("centro").textContent).toBe("arquivos");
  });

  it("Blueprint de uma conversa que não tem: o aviso", async () => {
    servidor();
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: "Escolher conversa" }));
    fireEvent.click(screen.getByRole("button", { name: "Mapa da conversa" }));
    expect(await screen.findByText("Nada desenhado ainda. Peça um mapa à Aura e ele aparece aqui.")).toBeTruthy();
    // #926: a tela vazia tem caminho de volta
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos arquivos" }));
    expect(screen.getByTestId("centro").textContent).toBe("arquivos");
  });

});

describe("EstudosNaSidebar — #934: a lista dos estudos na sidebar, de qualquer tela", () => {
  const CONVITE = { id: "c1", estudoId: "e9", papel: "editor", titulo: "Histologia", deNome: "Bia" };
  afterEach(() => { consumirEstudoPedido(); consumirBoardPedido(); });

  it("carrega sozinha (sem a Sala montada): Novo estudo, os estudos por dia, os convites e Em grupo", async () => {
    servidor({ convites: [CONVITE] });
    render(<EstudosNaSidebar ativo={false} onEntrar={() => {}} />);
    expect(await screen.findByRole("button", { name: /Cálculo I/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Novo estudo" })).toBeTruthy();
    expect(screen.getByText("Hoje")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Convites" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: /MBA em Data Science/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Estudos antigos" })).toBeNull();
  });

  it("clicar num estudo entra na Sala e pede o estudo; o board também entra na Sala", async () => {
    servidor();
    const onEntrar = vi.fn();
    const pedidos: string[] = [];
    const on = (e: Event) => pedidos.push((e as CustomEvent<{ estudoId: string }>).detail.estudoId);
    window.addEventListener(EVT_ABRIR_ESTUDO_ARTEFATO, on);
    render(<EstudosNaSidebar ativo onEntrar={onEntrar} />);
    fireEvent.click(await screen.findByRole("button", { name: /Cálculo I/ }));
    expect(pedidos).toEqual(["e2"]);
    expect(onEntrar).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByRole("button", { name: /MBA em Data Science/ }));
    expect(onEntrar).toHaveBeenCalledTimes(2);
    expect(consumirBoardPedido()).toEqual({ id: "b2" });
    window.removeEventListener(EVT_ABRIR_ESTUDO_ARTEFATO, on);
  });

  it("relê a lista toda vez que a seção abre", async () => {
    const chamadas = servidor();
    const { rerender } = render(<EstudosNaSidebar ativo={false} onEntrar={() => {}} />);
    await screen.findByRole("button", { name: /Anatomia/ });
    const antes = chamadas.filter((c) => c.url === "/api/estudo").length;
    rerender(<EstudosNaSidebar ativo onEntrar={() => {}} />);
    await waitFor(() => expect(chamadas.filter((c) => c.url === "/api/estudo").length).toBe(antes + 1));
  });

  it("o estudo aberto na Sala fica marcado (âmbar) na sidebar", async () => {
    servidor();
    render(<><SalaEstudos /><div data-testid="barra"><EstudosNaSidebar ativo onEntrar={() => {}} /></div></>);
    const barra = screen.getByTestId("barra");
    await within(barra).findByRole("button", { name: /Anatomia/ });
    // abre pela lista grande (a primeira "Anatomia" é a da Sala)
    fireEvent.click(screen.getAllByRole("button", { name: /Anatomia/ })[0]);
    await waitFor(() => expect(within(barra).getByRole("button", { name: /Anatomia/ }).getAttribute("aria-current")).toBe("true"));
  });

  it("o estudo aberto também clica: de outra tela, leva de volta à Sala", async () => {
    servidor();
    const onEntrar = vi.fn();
    render(<><SalaEstudos /><div data-testid="barra"><EstudosNaSidebar ativo onEntrar={onEntrar} /></div></>);
    const barra = screen.getByTestId("barra");
    await within(barra).findByRole("button", { name: /Anatomia/ });
    fireEvent.click(screen.getAllByRole("button", { name: /Anatomia/ })[0]);
    const marcado = await waitFor(() => { const b = within(barra).getByRole("button", { name: /Anatomia/ }); expect(b.getAttribute("aria-current")).toBe("true"); return b; });
    fireEvent.click(marcado);
    expect(onEntrar).toHaveBeenCalledTimes(1);
  });

  it("a lista de boards não veio: Em grupo continua, com o Meu board", async () => {
    servidor();
    const f = vi.mocked(globalThis.fetch).getMockImplementation()!;
    vi.mocked(globalThis.fetch).mockImplementation(async (u: any, i?: any) => (String(u) === "/api/estudos/board?lista=1" ? ok({ error: "x" }, 429) : f(u, i)));
    render(<EstudosNaSidebar ativo onEntrar={() => {}} />);
    const grupo = await screen.findByRole("region", { name: "Em grupo" });
    expect(within(grupo).getByRole("button", { name: /Meu board/ })).toBeTruthy();
  });

  it("uma resposta velha que chega depois não pisa na lista nova", async () => {
    let n = 0;
    const soltar: (() => void)[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => {
      const url = String(u);
      if (url === "/api/estudo") {
        const vez = ++n;
        const lista = vez === 1 ? [{ ...ESTUDOS[0], titulo: "Velho" }] : [{ ...ESTUDOS[0], titulo: "Novo" }];
        if (vez === 1) await new Promise<void>((r) => soltar.push(r));
        return ok({ estudos: lista });
      }
      if (url === "/api/estudo/convites") return ok({ convites: [] });
      return ok({});
    });
    const { rerender } = render(<EstudosNaSidebar ativo={false} onEntrar={() => {}} />);
    rerender(<EstudosNaSidebar ativo onEntrar={() => {}} />);
    expect(await screen.findByRole("button", { name: /Novo$/ })).toBeTruthy();
    await act(async () => { soltar.forEach((s) => s()); await new Promise((r) => setTimeout(r, 0)); });
    expect(screen.queryByRole("button", { name: /Velho/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Novo$/ })).toBeTruthy();
  });

  it("o pedido mais novo vence: board e depois estudo (ou o contrário) não deixam o outro na fila", () => {
    abrirBoard("b2"); abrirEstudo("e1");
    expect(consumirBoardPedido()).toBeNull();
    expect(consumirEstudoPedido()).toBe("e1");
    abrirEstudo("e1"); abrirBoard("b2");
    expect(consumirEstudoPedido()).toBeNull();
    expect(consumirBoardPedido()).toEqual({ id: "b2" });
  });

  it("Novo estudo que falhou: o aviso aparece na sidebar", async () => {
    servidor({ falhaPost: true });
    pedirTexto.mockResolvedValue("Física");
    render(<EstudosNaSidebar ativo onEntrar={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Novo estudo" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Não consegui criar o estudo agora. Tente de novo.");
  });

  it("responder um convite que falhou: o aviso aparece, e o convite fica", async () => {
    servidor({ falhaPost: true, convites: [CONVITE] });
    render(<EstudosNaSidebar ativo onEntrar={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Aceitar e abrir o convite para Histologia" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Não consegui responder o convite agora. Tente de novo.");
    expect(screen.getByText(/Bia convidou você para “Histologia”/)).toBeTruthy();
  });
});

describe("SalaEstudos — avisos na lista", () => {

  it("só a lista (nenhum estudo aberto): o aviso aparece nela; abrir um estudo apaga o aviso de antes", async () => {
    servidor({ falhaPost: true });
    pedirTexto.mockResolvedValue("Física");
    render(<SalaEstudos />);
    fireEvent.click(await screen.findByRole("button", { name: "Novo estudo" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Não consegui criar o estudo agora. Tente de novo.");
    fireEvent.click(screen.getByRole("button", { name: /Anatomia/ }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("SalaEstudos — #926: Continuar de onde parou", () => {
  const COM_PROGRESSO = [
    { ...ESTUDOS[0], progresso: { licoes: 4, feitas: 1, em: 100 } },
    { ...ESTUDOS[1], progresso: { licoes: 3, feitas: 3, em: 999 } },
    { id: "e3", titulo: "Física", ownerId: "eu", papel: "dono", updatedAt: HOJE, progresso: { licoes: 0, feitas: 0 } },
  ];

  it("mostra o estudo começado e não terminado, com o passo, e Continuar abre ele", async () => {
    servidor({ estudos: COM_PROGRESSO });
    render(<SalaEstudos />);
    const card = await screen.findByRole("region", { name: "Continuar de onde parou" });
    // #930: numa linha, "Anatomia · Passo 2 de 4" (o nome da lição vem quando a rota manda o passoNome)
    const linha = within(card).getByText((_, el) => el?.hasAttribute("data-linha-continuar") === true && el.textContent === "Anatomia · Passo 2 de 4");
    // #936: sem cortar com "…" no fim nem a dica (title) do navegador
    expect(linha.className).not.toContain("truncate");
    expect(linha.getAttribute("title")).toBeNull();
    // #938: o título pode ir em até 2 linhas (celular), mas o PASSO tem o seu próprio elemento — nunca é cortado
    const [titulo, , passo] = Array.from(linha.children) as HTMLElement[];
    expect(titulo.textContent).toBe("Anatomia");
    expect(titulo.className).toContain("line-clamp-2");
    expect(passo.textContent).toBe("Passo 2 de 4");
    expect(passo.className).not.toMatch(/line-clamp|truncate/);
    expect(passo.className).toContain("block");
    fireEvent.click(within(card).getByRole("button", { name: "Continuar →" }));
    expect(screen.getByTestId("sala").dataset.estudo).toBe("e1");
  });

  it("cada linha diz onde a pessoa está", async () => {
    servidor({ estudos: COM_PROGRESSO });
    render(<SalaEstudos />);
    expect(await screen.findByText("1 de 4")).toBeTruthy();
    expect(screen.getByText("concluído")).toBeTruthy();
    expect(screen.getByText("sem lições ainda")).toBeTruthy();
  });

  it("sem nada começado, não há cartão de continuar", async () => {
    servidor();
    render(<SalaEstudos />);
    await screen.findByRole("button", { name: /Anatomia/ });
    expect(screen.queryByRole("region", { name: "Continuar de onde parou" })).toBeNull();
  });
});

describe("SalaEstudos — #930: a lista igual ao desenho", () => {
  const COMECO = [
    { ...ESTUDOS[0], progresso: { licoes: 2, feitas: 0, passo: 1, passoNome: "Fase clara" } },
    { ...ESTUDOS[1], progresso: { licoes: 0, feitas: 0 } },
  ];

  it("o Continuar diz o nome da lição, numa linha", async () => {
    servidor({ estudos: [{ ...ESTUDOS[0], progresso: { licoes: 2, feitas: 1, em: 50, passo: 2, passoNome: "Fase escura" } }] });
    render(<SalaEstudos />);
    const card = await screen.findByRole("region", { name: "Continuar de onde parou" });
    expect(within(card).getByText((_, el) => el?.hasAttribute("data-linha-continuar") === true && el.textContent === "Anatomia · Passo 2 de 2: Fase escura")).toBeTruthy();
  });

  it("sem nada começado: Pronto para começar, e Começar agora abre o estudo", async () => {
    servidor({ estudos: COMECO });
    render(<SalaEstudos />);
    const card = await screen.findByRole("region", { name: "Pronto para começar" });
    expect(within(card).getByText((_, el) => el?.hasAttribute("data-linha-continuar") === true && el.textContent === "Anatomia · Passo 1 de 2: Fase clara")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Continuar de onde parou" })).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: "Começar agora →" }));
    expect(screen.getByTestId("sala").dataset.estudo).toBe("e1");
  });

  it("Seus estudos: um cartão por estudo, com o progresso e o dono à direita", async () => {
    servidor({ estudos: COMECO });
    render(<SalaEstudos />);
    const lista = await screen.findByRole("region", { name: "Seus estudos" });
    expect(within(lista).getAllByRole("listitem")).toHaveLength(2);
    expect(within(lista).getByText("não começou")).toBeTruthy();
    expect(within(lista).getByText("com Ana")).toBeTruthy();
    // sem a divisão por dia na lista grande
    expect(within(lista).queryByText("Hoje")).toBeNull();
  });

  it("não há botão de criar estudo em grupo: só Novo estudo; as salas que já existem moram em Em grupo", async () => {
    servidor();
    const f = vi.mocked(globalThis.fetch).getMockImplementation()!;
    vi.mocked(globalThis.fetch).mockImplementation(async (u: any, i?: any) => (String(u) === "/api/coletivo/flag" ? ok({ ligado: true }) : String(u) === "/api/coletivo" ? ok({ salas: [{ id: "s1", titulo: "Cálculo 1", topico: "x", souDono: true, pessoas: 3 }] }) : f(u, i)));
    render(<SalaEstudos />);
    const novo = await screen.findByRole("button", { name: "Novo estudo" });
    const linha = novo.parentElement!;
    expect(screen.queryByRole("button", { name: "Estudos antigos" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Novo estudo coletivo" })).toBeNull();
    // a sala coletiva mora em Em grupo, com a etiqueta
    const grupo = await abrirAbaEmGrupo();
    const sala = await within(grupo).findByRole("link", { name: /Cálculo 1/ });
    expect(sala.getAttribute("href")).toBe("/coletivo/s1");
    expect(within(linha).getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Estudo em grupo" })).toBeNull();
    expect(within(sala).getByText("coletivo")).toBeTruthy();
    expect(within(sala).getByText("3 pessoas")).toBeTruthy();
  });

  it("defeito C: voltando de um estudo, o progresso velho não pisca — espera os números novos", async () => {
    let feitas = 1;
    let soltar: () => void = () => {};
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => {
      const url = String(u);
      if (url === "/api/estudo") {
        const corpo = { estudos: [{ ...ESTUDOS[0], progresso: { licoes: 2, feitas, em: 10, passo: feitas + 1 } }] };
        if (feitas === 1) return ok(corpo);
        return new Promise<Response>((r) => { soltar = () => r(ok(corpo)); });
      }
      if (url === "/api/estudo/convites") return ok({ convites: [] });
      return ok({});
    });
    render(<SalaEstudos />);
    expect(await screen.findByText("1 de 2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continuar →" }));
    feitas = 0; // na sala, a pessoa desmarcou a lição
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos estudos" }));
    await screen.findByRole("region", { name: "Seus estudos" });
    // a resposta nova ainda não chegou: nada do "1 de 2" nem do "Continuar" velhos
    expect(screen.queryByText("1 de 2")).toBeNull();
    expect(screen.queryByRole("region", { name: "Continuar de onde parou" })).toBeNull();
    act(() => soltar());
    expect(await screen.findByText("não começou")).toBeTruthy();
  });
});

describe("SalaEstudos — #947: abas \"Meus estudos | Em grupo (N)\" no topo da lista", () => {
  it("abre em Meus estudos; Em grupo mostra a contagem e não aparece embaixo dos estudos", async () => {
    servidor();
    render(<SalaEstudos />);
    const abas = await screen.findByRole("tablist", { name: "Estudos" });
    const meus = within(abas).getByRole("tab", { name: "Meus estudos" });
    expect(meus.getAttribute("aria-selected")).toBe("true");
    // o meu board e o MBA do Martinez
    const grupo = await within(abas).findByRole("tab", { name: "Em grupo (2)" });
    expect(grupo.getAttribute("aria-selected")).toBe("false");
    expect(await screen.findByRole("region", { name: "Seus estudos" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Em grupo" })).toBeNull();
    expect(screen.queryByText("EM GRUPO")).toBeNull();
  });

  it("um clique troca: Em grupo mostra só os boards; voltar mostra os estudos", async () => {
    servidor();
    render(<SalaEstudos />);
    await screen.findByRole("region", { name: "Seus estudos" });
    fireEvent.click(await screen.findByRole("tab", { name: /^Em grupo/ }));
    const painel = screen.getByRole("tabpanel");
    expect(painel.getAttribute("aria-labelledby")).toBe("aba-lista-grupo");
    expect(await within(painel).findByRole("button", { name: /Meu board/ })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Seus estudos" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Meus estudos" }));
    expect(await screen.findByRole("region", { name: "Seus estudos" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Em grupo" })).toBeNull();
  });

  it("teclado: as setas trocam de aba e levam o foco", async () => {
    servidor();
    render(<SalaEstudos />);
    const meus = await screen.findByRole("tab", { name: "Meus estudos" });
    expect(meus.tabIndex).toBe(0);
    fireEvent.keyDown(meus, { key: "ArrowRight" });
    const grupo = screen.getByRole("tab", { name: /^Em grupo/ });
    expect(grupo.getAttribute("aria-selected")).toBe("true");
    expect(grupo.tabIndex).toBe(0);
    expect(meus.tabIndex).toBe(-1);
    await waitFor(() => expect(document.activeElement).toBe(grupo));
    fireEvent.keyDown(grupo, { key: "Home" });
    expect(screen.getByRole("tab", { name: "Meus estudos" }).getAttribute("aria-selected")).toBe("true");
  });

  it("a sidebar não tem abas: os estudos e, embaixo, Em grupo", async () => {
    servidor();
    render(<EstudosNaSidebar ativo onEntrar={() => {}} />);
    expect(await screen.findByRole("region", { name: "Em grupo" })).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
  });
});

describe("SalaEstudos — #947: revisão do PR", () => {
  it("os dois painéis ficam na página (o aria-controls de cada aba aponta para um que existe); o da outra aba, escondido", async () => {
    servidor();
    const { container } = render(<SalaEstudos />);
    await screen.findByRole("region", { name: "Seus estudos" });
    for (const aba of screen.getAllByRole("tab")) expect(container.querySelector(`#${aba.getAttribute("aria-controls")}`)).toBeTruthy();
    expect((container.querySelector("#painel-lista-grupo") as HTMLElement).hidden).toBe(true);
    expect((container.querySelector("#painel-lista-meus") as HTMLElement).hidden).toBe(false);
    fireEvent.click(screen.getByRole("tab", { name: /^Em grupo/ }));
    expect((container.querySelector("#painel-lista-meus") as HTMLElement).hidden).toBe(true);
  });

  it("Em grupo espera as salas coletivas: sem elas, a aba não mostra contagem de só os boards", async () => {
    servidor();
    let soltar!: () => void;
    const f = vi.mocked(globalThis.fetch).getMockImplementation()!;
    vi.mocked(globalThis.fetch).mockImplementation(async (u: any, i?: any) => {
      if (String(u) === "/api/coletivo/flag") return ok({ ligado: true });
      if (String(u) === "/api/coletivo") { await new Promise<void>((r) => { soltar = r; }); return ok({ salas: [{ id: "s1", titulo: "Cálculo 1", topico: "x", souDono: true, pessoas: 3 }] }); }
      return f(u, i);
    });
    render(<SalaEstudos />);
    await screen.findByRole("region", { name: "Seus estudos" });
    await waitFor(() => expect(soltar).toBeTypeOf("function"));
    expect(screen.getByRole("tab", { name: /^Em grupo/ }).textContent).toBe("Em grupo");
    act(() => soltar());
    expect(await screen.findByRole("tab", { name: "Em grupo (3)" })).toBeTruthy();
  });
});

describe("Novo estudo com o gerador (fatia 2)", () => {
  beforeEach(() => _zerarFlagEstudo());
  afterEach(() => _zerarFlagEstudo());
  it("gerador ligado: Novo estudo abre o Cartão de missão (sem pedir o nome) e o estudo criado abre", async () => {
    const chamadas = servidor({ estudos: [] });
    const f = globalThis.fetch as unknown as { getMockImplementation(): (u: any, i?: any) => Promise<Response>; mockImplementation(fn: (u: any, i?: any) => Promise<Response>): void };
    const antes = f.getMockImplementation();
    f.mockImplementation(async (u: any, i?: any) => (String(u) === "/api/estudo/flag" ? ok({ ligado: true, curso: false, gerador: true }) : antes(u, i)));
    render(<SalaEstudos />);
    await waitFor(() => expect(chamadas.length).toBeGreaterThan(0));
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    fireEvent.click(await screen.findByRole("button", { name: "Novo estudo" }));
    expect(await screen.findByRole("dialog", { name: "Novo estudo do grupo" })).toBeTruthy();
    expect(pedirTexto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Criado" }));
    expect((await screen.findByTestId("sala")).dataset.estudo).toBe("g1");
  });
  it("gerador desligado: Novo estudo continua pedindo o nome", async () => {
    servidor({ estudos: [] });
    pedirTexto.mockResolvedValue(null);
    render(<SalaEstudos />);
    fireEvent.click(await screen.findByRole("button", { name: "Novo estudo" }));
    await waitFor(() => expect(pedirTexto).toHaveBeenCalled());
    expect(screen.queryByRole("dialog", { name: "Novo estudo do grupo" })).toBeNull();
  });
  it("fechar o cartão (mesmo depois de pronto) relê a lista: o estudo criado aparece", async () => {
    const chamadas = servidor({ estudos: [] });
    const f = globalThis.fetch as unknown as { getMockImplementation(): (u: any, i?: any) => Promise<Response>; mockImplementation(fn: (u: any, i?: any) => Promise<Response>): void };
    const antes = f.getMockImplementation();
    f.mockImplementation(async (u: any, i?: any) => (String(u) === "/api/estudo/flag" ? ok({ ligado: true, curso: false, gerador: true }) : antes(u, i)));
    render(<SalaEstudos />);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    fireEvent.click(await screen.findByRole("button", { name: "Novo estudo" }));
    await screen.findByRole("dialog", { name: "Novo estudo do grupo" });
    const lidas = () => chamadas.filter((c) => c.url === "/api/estudo" && c.metodo === "GET").length;
    const n = lidas();
    fireEvent.click(screen.getByRole("button", { name: "Fechar cartão" }));
    await waitFor(() => expect(lidas()).toBe(n + 1));
  });
});
