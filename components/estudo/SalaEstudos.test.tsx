// @vitest-environment jsdom
/** A Sala de Estudos nova (flag ESTUDO_ARTEFATO): a lista, os convites, abrir pelo cartão do chat, Estudos antigos,
 *  as vistas Arquivos | Blueprint e o documento que o "Abrir" da sala pede. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";

const pedirTexto = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ui/avisos", () => ({ pedirTexto }));
// a sala do estudo tem o seu próprio teste; aqui ela só diz qual estudo abriu e devolve o "centro" que recebeu
vi.mock("./SalaEstudo", async () => {
  const { abrirDocumento } = await import("@/lib/chat/documentos");
  return {
    default: (p: { estudoId: string; centro?: ReactNode; onConversaAtiva?: (id: string | null) => void; onSairDoCentro?: () => void; onEstudoApagado?: () => void; onEstudoMudou?: () => void; voltar?: ReactNode; vistas?: ReactNode }) => (
      <div data-testid="sala" data-estudo={p.estudoId}>
        {/* #930: o "← Estudos" e o "Ver mapa" moram no cabeçalho da sala */}
        {p.voltar}{p.vistas}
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

import SalaEstudos from "./SalaEstudos";
import { abrirEstudo, EVT_ABRIR_ESTUDO_ARTEFATO } from "@/lib/chat/conversasNav";
import { abrirDocumento, EVT_ABRIR_DOC } from "@/lib/chat/documentos";
import { BlueprintsSlotContext } from "@/components/blueprint/BlueprintsSlot";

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

describe("SalaEstudos — Estudos antigos", () => {
  it("uma entrada na lista mostra a sala de hoje, e dá pra voltar", async () => {
    servidor();
    render(<SalaEstudos antigos={<div data-testid="antiga">sala de hoje <button type="button">Abrir board compartilhado</button></div>} />);
    fireEvent.click(await screen.findByRole("button", { name: "Estudos antigos" }));
    expect(screen.getByTestId("antiga")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir board compartilhado" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos estudos" }));
    expect(screen.queryByTestId("antiga")).toBeNull();
    expect(await screen.findByRole("button", { name: /Anatomia/ })).toBeTruthy();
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
    fireEvent.click(screen.getByRole("button", { name: "Ver mapa" }));
    expect(screen.getByText("Nada desenhado ainda. Peça um blueprint à Aura e ele aparece aqui.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Escolher conversa" }));
    expect((await screen.findByTestId("prancha")).textContent).toBe("bp1");
    expect(chamadas.some((c) => c.url === "/api/blueprint?scopeId=conv1")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Fechar o mapa" }));
    expect(screen.getByTestId("centro").textContent).toBe("arquivos");
  });

  it("Blueprint de uma conversa que não tem: o aviso", async () => {
    servidor();
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: "Escolher conversa" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver mapa" }));
    expect(await screen.findByText("Nada desenhado ainda. Peça um blueprint à Aura e ele aparece aqui.")).toBeTruthy();
    // #926: a tela vazia tem caminho de volta
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos arquivos" }));
    expect(screen.getByTestId("centro").textContent).toBe("arquivos");
  });

  it("com a sidebar principal: a lista dos estudos vai pra ela, com os convites e Estudos antigos", async () => {
    servidor({ convites: [{ id: "c1", estudoId: "e9", papel: "editor", titulo: "Histologia", deNome: "Bia" }] });
    const slot = document.createElement("div");
    document.body.appendChild(slot);
    render(<BlueprintsSlotContext.Provider value={{ el: slot }}><SalaEstudos antigos={<div />} /></BlueprintsSlotContext.Provider>);
    fireEvent.click(await screen.findByRole("button", { name: /Anatomia/ }));
    await waitFor(() => expect(within(slot).getByRole("button", { name: /Cálculo I/ })).toBeTruthy());
    expect(within(slot).getByRole("region", { name: "Convites" })).toBeTruthy();
    expect(within(slot).getByRole("button", { name: "Estudos antigos" })).toBeTruthy();
    fireEvent.click(within(slot).getByRole("button", { name: /Cálculo I/ }));
    expect(screen.getByTestId("sala").dataset.estudo).toBe("e2");
    slot.remove();
  });
});

describe("SalaEstudos — erros com um estudo aberto (a lista mora na sidebar)", () => {
  const CONVITE = { id: "c1", estudoId: "e9", papel: "editor", titulo: "Histologia", deNome: "Bia" };
  const abrirComSidebar = async () => {
    const slot = document.createElement("div");
    document.body.appendChild(slot);
    render(<BlueprintsSlotContext.Provider value={{ el: slot }}><SalaEstudos /></BlueprintsSlotContext.Provider>);
    fireEvent.click(await screen.findByRole("button", { name: /Anatomia/ }));
    await waitFor(() => expect(within(slot).getByRole("button", { name: "Novo estudo" })).toBeTruthy());
    return slot;
  };

  it("Novo estudo que falhou: o aviso aparece", async () => {
    servidor({ falhaPost: true });
    pedirTexto.mockResolvedValue("Física");
    const slot = await abrirComSidebar();
    fireEvent.click(within(slot).getByRole("button", { name: "Novo estudo" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Não consegui criar o estudo agora. Tente de novo.");
    expect(screen.getByTestId("sala").dataset.estudo).toBe("e1");
    slot.remove();
  });

  it("responder um convite que falhou: o aviso aparece, e o convite fica", async () => {
    servidor({ falhaPost: true, convites: [CONVITE] });
    const slot = await abrirComSidebar();
    fireEvent.click(within(slot).getByRole("button", { name: "Aceitar e abrir o convite para Histologia" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Não consegui responder o convite agora. Tente de novo.");
    expect(within(slot).getByText(/Bia convidou você para “Histologia”/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fechar o aviso" }));
    expect(screen.queryByRole("alert")).toBeNull();
    slot.remove();
  });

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
    expect(within(card).getByText("Anatomia · Passo 2 de 4")).toBeTruthy();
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
    expect(within(card).getByText("Anatomia · Passo 2 de 2: Fase escura")).toBeTruthy();
  });

  it("sem nada começado: Pronto para começar, e Começar agora abre o estudo", async () => {
    servidor({ estudos: COMECO });
    render(<SalaEstudos />);
    const card = await screen.findByRole("region", { name: "Pronto para começar" });
    expect(within(card).getByText("Anatomia · Passo 1 de 2: Fase clara")).toBeTruthy();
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

  it("Estudos antigos e Estudo em grupo ficam na linha do Novo estudo", async () => {
    servidor();
    const f = vi.mocked(globalThis.fetch).getMockImplementation()!;
    vi.mocked(globalThis.fetch).mockImplementation(async (u: any, i?: any) => (String(u) === "/api/coletivo/flag" ? ok({ ligado: true }) : String(u) === "/api/coletivo" ? ok({ salas: [] }) : f(u, i)));
    render(<SalaEstudos antigos={<div />} />);
    const novo = await screen.findByRole("button", { name: "Novo estudo" });
    const linha = novo.parentElement!;
    expect(within(linha).getByRole("button", { name: "Estudos antigos" })).toBeTruthy();
    expect(await within(linha).findByRole("button", { name: "Estudo em grupo" })).toBeTruthy();
    // e não se repetem lá embaixo
    expect(screen.getAllByRole("button", { name: "Estudos antigos" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Novo estudo coletivo" })).toBeNull();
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
