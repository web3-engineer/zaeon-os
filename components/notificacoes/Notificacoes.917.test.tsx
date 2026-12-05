// @vitest-environment jsdom
/**
 * #917: o pop-up só abre colado no ícone Perfil (nada na landing nem no celular), segue o ícone quando a barra muda,
 * explica o papel, junta vários convites num pop-up só e guarda o "já vi" na conta (outro aparelho não abre de novo).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import { readFileSync } from "node:fs";

const nav = { push: vi.fn(), path: "/research-lab" };
vi.mock("next-auth/react", () => ({ useSession: () => ({ status: "authenticated", data: { user: { email: "g@x" } } }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }), usePathname: () => nav.path }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: { nome: string }) => <span>{nome?.[0]}</span> }));
vi.mock("@/lib/chat/conversasNav", () => ({ abrirEstudo: vi.fn() }));

import { NotificacoesProvider, useNotificacoes } from "./NotificacoesProvider";
import PopupNotificacoes from "./PopupNotificacoes";
import SeloNotificacoes from "./SeloNotificacoes";
import { AncoraDeTeste, NA_TELA, type RetanguloDeTeste } from "./ancoraDeTeste";
import { explicacaoDoPapel, montarNotificacoes, numeroNoLinkLab, tituloDaFila } from "@/lib/notificacoes/central";

const pessoa = { id: "s".repeat(24), nome: "Susan", avatar: null };
const base = { direcao: "recebido", status: "pendente", pessoa, acao: true, em: Date.now(), respondidoEm: null };
const estudo = { ...base, chave: "sala:s1", id: "s1", origem: "sala", papel: "leitor", alvoId: "e1", texto: "Susan convidou você para o estudo “Bio” · como leitor" };
const board = { ...base, chave: "board:b1", id: "b1", origem: "board", papel: "editor", alvoId: "q1", texto: "Susan convidou você para o board “Sono” · pode editar" };
const amizade = { ...base, chave: "amizade:a1", id: "a1", origem: "amizade", papel: null, alvoId: null, texto: "Rafael quer ser seu amigo" };

let itens: unknown[] = [];
let popupsDaConta: string[] = [];
let chamadas: { url: string; init?: RequestInit }[] = [];
beforeEach(() => {
  localStorage.clear();
  nav.push.mockReset(); nav.path = "/research-lab";
  chamadas = []; popupsDaConta = [];
  itens = [estudo];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    chamadas.push({ url, init });
    if (url === "/api/notificacoes" && !init?.method) return { ok: true, json: async () => ({ itens, sino: { vistoEm: null, limpoAte: null } }) };
    if (url === "/api/onboard/vistos" && !init?.method) return { ok: true, json: async () => ({ vistos: [], popups: popupsDaConta }) };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const montar = (ancora: React.ReactNode = <AncoraDeTeste />) =>
  render(<NotificacoesProvider><p>página</p>{ancora}<PopupNotificacoes /></NotificacoesProvider>);
const esperarCarregar = async () => {
  await waitFor(() => expect(chamadas.some((c) => c.url === "/api/notificacoes")).toBe(true));
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
};
const postsDeVistos = () => chamadas.filter((c) => c.url === "/api/onboard/vistos" && c.init?.method === "POST").map((c) => JSON.parse(String(c.init!.body)));

describe("#917 grupo 1: onde o pop-up aparece", () => {
  it("landing (sem o ícone Perfil): nenhum pop-up — e ele não conta como visto", async () => {
    nav.path = "/";
    const { unmount } = montar(null);
    await esperarCarregar();
    expect(screen.queryByTestId("popup-notificacao")).toBeNull();
    expect(postsDeVistos()).toEqual([]);
    expect(localStorage.length).toBe(0);
    unmount();
    // entrou no Laboratório: agora abre, colado no ícone
    nav.path = "/research-lab";
    montar();
    expect(await screen.findByTestId("popup-notificacao")).toBeTruthy();
  });

  it("celular (ícone escondido fora da tela): nenhum pop-up, só o número", async () => {
    render(
      <NotificacoesProvider>
        <AncoraDeTeste rect={{ top: 400, left: -77, right: -39, bottom: 438, width: 38, height: 38 }} />
        <PopupNotificacoes />
        <Contador />
      </NotificacoesProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("contador").textContent).toBe("1"));
    await esperarCarregar();
    expect(screen.queryByTestId("popup-notificacao")).toBeNull();
  });

  it("segue o ícone quando a barra muda de tamanho (ResizeObserver), sem esperar o resize da janela", async () => {
    let avisar: () => void = () => {};
    vi.stubGlobal("ResizeObserver", class { constructor(cb: () => void) { avisar = cb; } observe() {} disconnect() {} unobserve() {} });
    const medida: { atual: RetanguloDeTeste } = { atual: { ...NA_TELA, left: 20, right: 276, width: 256 } }; // barra aberta
    montar(<AncoraDeTeste medida={medida} />);
    const pop = await screen.findByTestId("popup-notificacao");
    expect(pop.style.left).toBe("290px");
    medida.atual = { ...NA_TELA }; // fechou a barra: o ícone tem 38 px
    act(() => avisar());
    await waitFor(() => expect(pop.style.left).toBe("72px"));
  });

  it("o selo (lista pequena) também segue o ícone", () => {
    expect(readFileSync("components/notificacoes/SeloNotificacoes.tsx", "utf8")).toMatch(/useSeguirAncora\(caixa\.current, aberta, medir\)/);
  });
});

describe("#917 grupo 1: o número no link LABORATÓRIO", () => {
  it("fora do Laboratório mostra o número; dentro dele, não (já está no Perfil)", () => {
    expect(numeroNoLinkLab(2, "/")).toBe(2);
    expect(numeroNoLinkLab(2, "/marketplace")).toBe(2);
    expect(numeroNoLinkLab(2, "/research-lab")).toBe(0);
    expect(numeroNoLinkLab(0, "/")).toBe(0);
    expect(numeroNoLinkLab(3, null)).toBe(3);
  });
  it("o menu de cima usa a regra no link e no menu do celular", () => {
    const src = readFileSync("components/main/navbar.tsx", "utf8");
    expect(src).toMatch(/numeroNoLinkLab\(notificacoes, pathname\)/);
    expect(src).toMatch(/id === "laboratorio" && numeroNoLab > 0 && <NumeroNotificacoes/);
    expect(src).toMatch(/i\.href === "\/research-lab" && numeroNoLab > 0 && <NumeroNotificacoes/);
  });
});

describe("#917 grupo 2: o que tem dentro do pop-up", () => {
  it("uma linha explica o papel antes de aceitar", async () => {
    montar();
    const pop = await screen.findByTestId("popup-notificacao");
    expect(within(pop).getByTestId("papel-do-convite").textContent).toBe("Leitor: pode ler o estudo, não edita.");
    expect(within(pop).getByRole("button", { name: "Aceitar e abrir" }).className).toContain("bg-blue-600");
    expect(within(pop).getByRole("button", { name: "Ver depois" }).className).toContain("underline");
  });

  it("explicacaoDoPapel: nomes da sala e do board; sem papel, nada", () => {
    expect(explicacaoDoPapel({ origem: "sala", papel: "editor" })).toBe("Editor: mexe na árvore e conversa no estudo.");
    expect(explicacaoDoPapel({ origem: "board", papel: "leitor" })).toBe("Pode ver: vê o board, não edita.");
    expect(explicacaoDoPapel({ origem: "board", papel: "editor" })).toBe("Pode editar: cria e mexe nos cards do board.");
    expect(explicacaoDoPapel({ origem: "amizade", papel: null })).toBeNull();
    expect(tituloDaFila(1)).toBe("1 convite novo");
    expect(tituloDaFila(3)).toBe("3 convites novos");
  });

  it("montarNotificacoes guarda o papel (só board e sala)", () => {
    const [a, b] = montarNotificacoes([
      { origem: "sala", id: "s1", direcao: "recebido", status: "pendente", pessoa, papel: "leitor" },
      { origem: "amizade", id: "a1", direcao: "recebido", status: "PENDING", pessoa, papel: "editor" },
    ]);
    expect([a.papel, b.papel].sort()).toEqual(["leitor", null].sort());
  });

  it("vários convites: um pop-up só, com a lista; Aceitar numa linha responde só ela", async () => {
    itens = [estudo, board, amizade];
    montar();
    const pop = await screen.findByTestId("popup-notificacao");
    expect(pop.textContent).toContain("3 convites novos");
    expect(within(pop).getByTestId("fila-do-popup").querySelectorAll("li")).toHaveLength(3);
    fireEvent.click(within(pop).getByRole("button", { name: `Aceitar: ${board.texto}` }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/estudos/convites/b1" && c.init?.method === "POST")).toBe(true));
    const doBoard = chamadas.find((c) => c.url === "/api/estudos/convites/b1")!;
    expect(JSON.parse(String(doBoard.init!.body))).toEqual({ aceitar: true });
    expect(chamadas.some((c) => c.url === "/api/estudo/convites/s1")).toBe(false);
    expect(nav.push).not.toHaveBeenCalled(); // na lista, Aceitar não abre nada
  });

  it("Aceitar todos responde cada um, um de cada vez, sem abrir nada", async () => {
    itens = [estudo, board, amizade];
    // a 1ª resposta fica presa: a 2ª só pode sair depois dela
    let soltar!: () => void;
    const presa = new Promise<void>((r) => { soltar = r; });
    const original = fetch as unknown as (url: string, init?: RequestInit) => Promise<unknown>;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const r = original(url, init);
      if (url === "/api/estudo/convites/s1") await presa;
      return r;
    }));
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Aceitar todos" }));
    const respostas = () => chamadas.filter((c) => c.init?.method === "POST" && c.url !== "/api/onboard/vistos" || c.init?.method === "PATCH").map((c) => c.url);
    await waitFor(() => expect(respostas()).toContain("/api/estudo/convites/s1"));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(respostas()).toEqual(["/api/estudo/convites/s1"]);
    // durante o lote, "Ver depois" fica desligado (senão os que faltam eram aceitos mesmo assim)
    expect((screen.getByRole("button", { name: "Ver depois" }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { soltar(); });
    await waitFor(() => expect(respostas()).toEqual(["/api/estudo/convites/s1", "/api/estudos/convites/b1", "/api/network/respond"]));
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("se um aceite falha, o convite continua no pop-up, com o erro", async () => {
    itens = [estudo, board];
    const original = fetch as unknown as (url: string, init?: RequestInit) => Promise<unknown>;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/estudos/convites/b1") { chamadas.push({ url, init }); return { ok: false, status: 500, json: async () => ({ error: "Board fora do ar" }) }; }
      return original(url, init);
    }));
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Aceitar todos" }));
    await waitFor(() => expect(screen.getByTestId("erro-do-popup").textContent).toBe("Board fora do ar"));
    const pop = screen.getByTestId("popup-notificacao");
    expect(pop.textContent).toContain(board.texto);
    expect(postsDeVistos().flatMap((p) => p.popups ?? [])).not.toContain("board:b1");
  });

  it("Ver depois (e Esc) vale para todos da lista", async () => {
    itens = [estudo, board];
    montar();
    await screen.findByTestId("popup-notificacao");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("popup-notificacao")).toBeNull());
    expect(JSON.parse(localStorage.getItem("zaeon.notificacoes.popup:g@x")!).sort()).toEqual(["board:b1", "sala:s1"]);
  });
});

describe("#917 grupo 3: visto uma vez só, em qualquer aparelho", () => {
  it("o que a conta diz que já foi mostrado não abre de novo (outro aparelho)", async () => {
    itens = [estudo, amizade];
    popupsDaConta = ["sala:s1"];
    montar();
    const pop = await screen.findByTestId("popup-notificacao");
    expect(pop.textContent).toContain("Rafael");
    expect(pop.textContent).not.toContain("Bio");
  });

  it("espera a conta responder antes de abrir (não pisca o que já foi visto)", async () => {
    let soltar: () => void = () => {};
    const conta = new Promise<void>((r) => { soltar = r; });
    popupsDaConta = ["sala:s1"];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, init });
      if (url === "/api/notificacoes" && !init?.method) return { ok: true, json: async () => ({ itens, sino: { vistoEm: null } }) };
      if (url === "/api/onboard/vistos" && !init?.method) { await conta; return { ok: true, json: async () => ({ popups: popupsDaConta }) }; }
      return { ok: true, status: 200, json: async () => ({}) };
    }));
    montar();
    await esperarCarregar();
    expect(screen.queryByTestId("popup-notificacao")).toBeNull();
    await act(async () => { soltar(); await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByTestId("popup-notificacao")).toBeNull(); // a conta disse: já visto
  });

  it("Ver depois grava na conta só os pendentes (o campo não cresce para sempre)", async () => {
    localStorage.setItem("zaeon.notificacoes.popup:g@x", JSON.stringify(["board:velho"]));
    montar();
    await screen.findByTestId("popup-notificacao");
    fireEvent.click(screen.getByRole("button", { name: "Ver depois" }));
    await waitFor(() => expect(postsDeVistos()).toEqual([{ popups: ["sala:s1"] }]));
  });

  it("sem conta (rota fora do ar), decide pelo navegador", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, init });
      if (url === "/api/notificacoes" && !init?.method) return { ok: true, json: async () => ({ itens, sino: { vistoEm: null } }) };
      if (url === "/api/onboard/vistos") throw new Error("fora do ar");
      return { ok: true, status: 200, json: async () => ({}) };
    }));
    montar();
    expect(await screen.findByTestId("popup-notificacao")).toBeTruthy();
  });
});

describe("#917: selo e pop-up juntos", () => {
  it("o selo continua com o número enquanto o pop-up mostra a lista", async () => {
    itens = [estudo, board];
    render(
      <NotificacoesProvider>
        <SeloNotificacoes onVerTodas={() => {}}><button>Perfil</button></SeloNotificacoes>
        <PopupNotificacoes />
      </NotificacoesProvider>,
    );
    expect((await screen.findByTestId("selo-perfil")).textContent).toBe("2");
  });
});

function Contador() {
  const { contador } = useNotificacoes();
  return <span data-testid="contador">{contador}</span>;
}
