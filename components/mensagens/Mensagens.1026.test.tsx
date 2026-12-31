// @vitest-environment jsdom
/** #1026 PR 1 — na tela: foto aberta (10, 11, 12), foto na conversa (2, 8), miniatura (3), apagada (4) e o ❤️ sem querer (5) */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: any) => <div>{text}</div> }));
vi.mock("@/components/agents/AgentAvatar", () => ({ default: ({ nome }: any) => <span>{nome?.[0]}</span> }));
import Bolha from "./Bolha";
import Encaminhar from "./Encaminhar";
import VerAnexo from "./VerAnexo";
import { FotosDaBolha } from "./ExtrasDaBolha";
import { esquecerCopia, guardarCopia, type FotoAberta } from "@/lib/mensagens/fotosDaTela";

const C = "c".repeat(24), F = ["1", "2", "3"].map((x) => x.repeat(24));
const anexo = (i: number, x: object = {}) => ({ id: F[i]!, nome: `foto${i + 1}.jpg`, bytes: 9, tipo: "foto" as const, largura: 1000, altura: 2000, ...x });
const agora = new Date().toISOString();
const lista: FotoAberta[] = [
  { chave: "a", anexo: anexo(0), autorNome: "Giulia", em: agora, legenda: "a lousa de hoje", n: 1, total: 2 },
  { chave: "b", anexo: anexo(1), autorNome: "Giulia", em: agora, legenda: "a lousa de hoje", n: 2, total: 2 },
  { chave: "c", anexo: anexo(2), autorNome: "Você", em: agora, legenda: "" },
];
beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:foto"); URL.revokeObjectURL = vi.fn();
  // o jsdom não desenha: a caixa da foto mede 400×600
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 400, height: 600, right: 400, bottom: 600, x: 0, y: 0, toJSON() {} } as DOMRect);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

const caixa = () => document.querySelector<HTMLElement>("[data-foto-grande]")!;
const zoom = () => Number(caixa().dataset.zoom);
const lugar = () => document.querySelector<HTMLElement>('[data-quadro="atual"] [data-foto-vista]')!.style.transform;
const dedo = (tipo: string, id: number, x: number, y: number) => act(() => {
  const e = new MouseEvent(`pointer${tipo}`, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { pointerId: { value: id }, pointerType: { value: "touch" } });
  caixa().dispatchEvent(e);
});
const toque = (x: number, y: number) => { dedo("down", 1, x, y); dedo("up", 1, x, y); };
const abrir = (i = 0, fechar = vi.fn()) => { render(<VerAnexo canalId={C} a={lista[i]!.anexo} fotos={lista} onFechar={fechar} />); return fechar; };

describe("a foto aberta", () => {
  it("diz quem mandou, a hora, a conta da mensagem e a legenda; baixar é da foto que está na tela", () => {
    abrir();
    const d = screen.getByRole("dialog", { name: "Foto: foto1.jpg" });
    expect(document.querySelector("[data-titulo-anexo]")!.textContent).toBe("Giulia");
    expect(document.querySelector("[data-detalhe-foto]")!.textContent).toMatch(/^\d\d:\d\d · 1 de 2$/);
    expect(document.querySelector("[data-legenda-foto]")!.textContent).toBe("a lousa de hoje");
    fireEvent.keyDown(window, { key: "ArrowRight" }); fireEvent.click(within(d).getByRole("button", { name: "Próxima foto" }));
    expect(document.querySelector("[data-titulo-anexo]")!.textContent).toBe("Você");
    expect(document.querySelector("[data-detalhe-foto]")!.textContent).toMatch(/^\d\d:\d\d$/);
    expect(document.querySelector("[data-legenda-foto]")).toBeNull();
    expect(screen.getByRole("link", { name: "Baixar foto3.jpg" }).getAttribute("href")).toContain(F[2]);
    // a última: não há próxima
    expect(screen.queryByRole("button", { name: "Próxima foto" })).toBeNull();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("dialog", { name: "Foto: foto3.jpg" })).toBeTruthy();
  });
  it("+ e − no centro; nas pontas o botão desliga; trocar de foto volta ao tamanho normal", () => {
    abrir();
    const mais = screen.getByRole("button", { name: "Aumentar" }), menos = screen.getByRole("button", { name: "Diminuir" }) as HTMLButtonElement;
    expect(menos.disabled).toBe(true);
    fireEvent.click(mais); fireEvent.click(mais);
    expect([zoom(), lugar()]).toEqual([2, "translate(0px, 0px) scale(2)"]);
    fireEvent.click(mais); fireEvent.click(mais);
    expect([zoom(), (mais as HTMLButtonElement).disabled]).toEqual([4, true]);
    fireEvent.keyDown(window, { key: "-" });
    expect(zoom()).toBe(3);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(zoom()).toBe(1);
  });
  it("dois toques aproximam onde tocou, e de novo voltam; tocar na seta não conta", () => {
    abrir();
    toque(250, 400); toque(250, 400);
    expect([zoom(), lugar()]).toEqual([2.5, "translate(-75px, -150px) scale(2.5)"]);
    toque(250, 400); toque(250, 400);
    expect(zoom()).toBe(1);
  });
  it("dois dedos: afasta e aproxima; soltar não troca de foto", () => {
    abrir();
    dedo("down", 1, 150, 300); dedo("down", 2, 250, 300);
    dedo("move", 1, 100, 300); dedo("move", 2, 300, 300);
    expect(zoom()).toBe(2);
    dedo("up", 2, 300, 300); dedo("move", 1, 20, 300); dedo("up", 1, 20, 300);
    expect(screen.getByRole("dialog", { name: "Foto: foto1.jpg" })).toBeTruthy();
    expect(lugar()).toBe("translate(-80px, 0px) scale(2)");
  });
  it("arrastar para o lado passa a foto; com zoom, só move; nas pontas não sai", () => {
    abrir();
    dedo("down", 1, 300, 300); dedo("move", 1, 100, 300); dedo("up", 1, 100, 300);
    expect(screen.getByRole("dialog", { name: "Foto: foto2.jpg" })).toBeTruthy();
    toque(200, 300); toque(200, 300);
    dedo("down", 1, 300, 300); dedo("move", 1, 100, 300); dedo("up", 1, 100, 300);
    expect(screen.getByRole("dialog", { name: "Foto: foto2.jpg" })).toBeTruthy();
    cleanup(); abrir();
    dedo("down", 1, 100, 300); dedo("move", 1, 300, 300); dedo("up", 1, 300, 300);
    expect(screen.getByRole("dialog", { name: "Foto: foto1.jpg" })).toBeTruthy();
  });
  it("Ctrl + roda dá zoom na foto e não na página; Esc fecha", () => {
    const fechar = abrir();
    const e = new WheelEvent("wheel", { deltaY: -60, ctrlKey: true, clientX: 200, clientY: 300, bubbles: true, cancelable: true });
    act(() => { caixa().dispatchEvent(e); });
    expect(e.defaultPrevented).toBe(true);
    expect(zoom()).toBeGreaterThan(1.2);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(fechar).toHaveBeenCalledTimes(1);
  });
  it("não abriu: avisa e deixa tentar de novo", () => {
    abrir(2);
    fireEvent.error(screen.getByAltText("foto3.jpg"));
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(screen.getByAltText("foto3.jpg")).toBeTruthy();
  });
});

describe("a foto na conversa", () => {
  const caixas = (a: ReturnType<typeof anexo>) => { render(<FotosDaBolha canalId={C} fotos={[a]} />); return document.querySelector<HTMLElement>("[data-fotos]")!; };
  it("em pé: aparece inteira (mais estreita); só a muito comprida é cortada, mostrando o começo", () => {
    const c = caixas(anexo(0, { largura: 1200, altura: 1600 }));
    expect([c.style.width, document.querySelector<HTMLElement>("[data-foto]")!.style.aspectRatio]).toEqual(["290px", "0.75"]);
    cleanup();
    expect(caixas(anexo(0)).style.width).toBe("195px"); // 1:2 → 195 × 390, inteira
    cleanup();
    expect(caixas(anexo(0, { largura: 500, altura: 5000 })).style.width).toBe("176px");
    expect(document.querySelector("[data-foto] img")!.className).toContain("object-top");
  });
  it("quem recebe: a pequenina desfocada até a foto completar", () => {
    caixas(anexo(0, { mini: "data:image/jpeg;base64,AAAA" }));
    const grande = document.querySelector<HTMLImageElement>("[data-foto] img:not([data-foto-mini])")!;
    expect(document.querySelector("[data-foto-mini]")).toBeTruthy();
    expect(grande.className).toContain("opacity-0");
    fireEvent.load(grande);
    expect(document.querySelector("[data-foto-mini]")).toBeNull();
    expect(grande.className).toContain("opacity-100");
  });
  it("quem envia: a cópia do aparelho, à mostra desde o começo; se ela sumir, a do servidor", () => {
    guardarCopia(F[0]!, new Blob(["x"]));
    caixas(anexo(0));
    const img = document.querySelector<HTMLImageElement>("[data-foto] img")!;
    expect([img.getAttribute("src"), img.className.includes("opacity-100")]).toEqual(["blob:foto", true]);
    fireEvent.error(img);
    expect(document.querySelector("[data-foto] img")!.getAttribute("src")).toBe(`/api/canal/${C}/anexo/${F[0]}`);
    esquecerCopia(F[0]!);
  });
});

describe("a bolha", () => {
  const msg = (x: object = {}) => ({ id: "9".repeat(24), canalId: C, autorTipo: "humano", autorId: "gi", autorNome: "Giulia", texto: "isso mesmo", mencoes: [], createdAt: agora, ...x }) as any;
  const reagir = vi.fn();
  const Tela = ({ m }: { m: any }) => <Bolha m={m} minha={false} primeiraDaSequencia mostrarNome={false} tique={null} eu="eu" onToqueDuplo={reagir} onAbrirMenu={vi.fn()} onSegurar={vi.fn()} onIrPara={vi.fn()} />;
  const resposta = { id: "8".repeat(24), autorNome: "Você", texto: "📷 Foto · a lousa", foto: F[0] };
  it("resposta a uma foto: a miniatura e a legenda", () => {
    render(<Tela m={msg({ respondeA: resposta })} />);
    expect(document.querySelector("[data-miniatura-foto]")!.getAttribute("src")).toContain(F[0]);
    expect(document.body.textContent).toContain("a lousa");
    fireEvent.error(document.querySelector("[data-miniatura-foto]")!);
    expect(document.querySelector("[data-miniatura-foto]")).toBeNull();
  });
  it("resposta apagada: sem o trecho em cima", () => {
    render(<Tela m={msg({ apagada: true, texto: "", respondeA: resposta })} />);
    expect(document.body.textContent).not.toContain("a lousa");
    expect(document.body.textContent).toMatch(/Mensagem apagada/i);
  });
  it("dois toques no texto mandam ❤️; em cima de botão ou link, não", () => {
    render(<Tela m={msg({ respondeA: resposta })} />);
    const tocar = (el: Element) => { fireEvent.touchStart(el, { touches: [{ clientX: 5, clientY: 5 }] }); fireEvent.touchEnd(el); };
    const botao = document.querySelector("[data-miniatura-foto]")!.closest("button")!;
    tocar(botao); tocar(botao); tocar(botao);
    expect(reagir).not.toHaveBeenCalled();
    const texto = screen.getByText("isso mesmo");
    tocar(texto); tocar(texto);
    expect(reagir).toHaveBeenCalledTimes(1);
  });
});

it("encaminhar uma foto: a miniatura ao lado da prévia", () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ agentes: [], conversas: [] }) })));
  render(<Encaminhar texto="📷 Foto · a lousa" foto={{ canalId: C, id: F[0]! }} canalAtual={C} onFechar={vi.fn()} {...({ onEnviar: vi.fn() } as any)} />);
  expect(document.querySelector("[data-encaminhar-previa]")!.textContent).toContain("a lousa");
  expect(document.querySelector("[data-miniatura-foto]")).toBeTruthy();
  vi.unstubAllGlobals();
});
