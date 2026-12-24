// @vitest-environment jsdom
/** A vista "Estudar": Play → card do título + feed que avança card a card → fim marca a lição e segue para a próxima. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

const som = vi.hoisted(() => ({ tocar: vi.fn(async () => true), parar: vi.fn(async () => {}), destravar: vi.fn() }));
const efeito = vi.hoisted(() => vi.fn());
vi.mock("@/lib/audio/efeitos", () => ({ tocarEfeito: efeito }));
vi.mock("@/lib/audio/musica", () => ({ musica: () => som }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: { text: string }) => <p>{text}</p> }));
import ModoEstudo from "./ModoEstudo";
import type { ArquivoSala } from "../useEstudo";
import type { NoEstudo } from "@/lib/estudo/tipos";

const lic = (id: string, titulo: string): NoEstudo => ({ id, tipo: "licao", titulo, filhos: [] });
const ARVORE: NoEstudo[] = [{ id: "m1", tipo: "modulo", titulo: "Base", filhos: [lic("l1", "Crânio"), lic("l2", "Coluna")] }];
const arq = (id: string, noId: string, conteudo: string, tipo = "texto") => ({ id, noId, nome: `${id}.md`, tipo, conteudo, origem: "ia", criadoEm: 1 }) as unknown as ArquivoSala;
const QUIZ = "# Quiz\n\n1. O que une os ossos do crânio?\n   a) Tendões\n   b) Suturas\n\n<details><summary>Gabarito</summary>\n\n1. b — São fibrosas.\n\n</details>\n";
const ARQUIVOS: Record<string, ArquivoSala[]> = {
  l1: [arq("t", "l1", "## Suturas\n\nOs ossos do crânio se unem por suturas."), arq("v", "l1", "x", "imagem"), arq("q", "l1", QUIZ)],
  l2: [arq("t2", "l2", "## Vértebras\n\nSão 33.")],
};

function Tela({ concluir, inicio = [], arquivos = ARQUIVOS }: { concluir: (id: string) => Promise<boolean>; inicio?: string[]; arquivos?: Record<string, ArquivoSala[]> }) {
  const [feitas, setFeitas] = useState<string[]>(inicio), [licao, setLicao] = useState<string | null>(null);
  return (
    <>
      <button type="button" onClick={() => setLicao("l2")}>árvore: l2</button>
      <ModoEstudo estudoId="e1" titulo="Anatomia" arvore={ARVORE} feitas={new Set(feitas)} licao={licao} onLicao={setLicao}
        arquivosDa={(id) => arquivos[id] ?? []} vazioDa={() => "Vazia"} conteudoDoArquivo={(a) => <span>arquivo {a.id}</span>}
        onConcluir={async (id) => { const ok = await concluir(id); if (ok) setFeitas((f) => [...f, id]); return ok; }} />
    </>
  );
}
const passar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const play = async () => { await passar(100); fireEvent.click(screen.getByRole("button", { name: /Anatomia$/ })); await passar(1500); };
const continuar = () => fireEvent.click(screen.getByRole("button", { name: /^Continuar$/ }));

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("ModoEstudo", () => {
  it("Play abre só o 1º card; cada avanço abre o próximo e os anteriores ficam", async () => {
    render(<Tela concluir={async () => true} />);
    await play();
    expect(screen.getByRole("heading", { name: "Crânio" })).toBeTruthy();
    expect(screen.getByText(/se unem por suturas/)).toBeTruthy();
    expect(screen.queryByText(/O que une/)).toBeNull();
    continuar();
    expect(screen.getByText(/O que une/)).toBeTruthy();
    expect(screen.getByText(/se unem por suturas/)).toBeTruthy();
  });

  it("dentro do feed o anel do estudo inteiro continua à vista, com a peça de agora", async () => {
    render(<Tela concluir={async () => true} />);
    await play();
    const pecas = [...document.querySelectorAll("[data-feed] [data-mapa]")];
    expect(pecas.map((x) => (x as SVGElement).dataset.mapa)).toEqual(["l1", "l2"]);
    expect(pecas.map((x) => x.hasAttribute("data-aqui"))).toEqual([true, false]);
  });

  it("errar: som de erro, a certa não aparece, a lição não anda e não dá para seguir; acertar libera", async () => {
    render(<Tela concluir={async () => true} />);
    await play(); continuar();
    const quanto = () => Number(screen.getByRole("progressbar").getAttribute("aria-valuenow"));
    const antes = quanto();
    fireEvent.click(screen.getByRole("button", { name: /Tendões/ }));
    expect(efeito).toHaveBeenLastCalledWith("erro", 0);
    expect(screen.getByText("Ainda não.")).toBeTruthy();
    expect(screen.queryByText("São fibrosas.")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Continuar$/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Rever a explicação/ })).toBeTruthy();
    expect(quanto()).toBe(antes);
    expect(document.querySelector("[data-sinal]")?.getAttribute("data-sinal")).toBe("erro");
    // clicar de novo na errada não conta
    fireEvent.click(screen.getByRole("button", { name: /Tendões/ }));
    expect(efeito).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /Suturas/ }));
    expect(efeito).toHaveBeenLastCalledWith("acerto", 1);
    expect(screen.getByText("Agora sim!")).toBeTruthy();
    expect(screen.getByText("São fibrosas.")).toBeTruthy();
    expect(quanto()).toBe(antes + 1);
    continuar();
    expect(screen.getByText("arquivo v")).toBeTruthy();
  });

  it("o fim marca a lição, mostra quanto falta e abre a próxima sozinho; a última encerra", async () => {
    const concluir = vi.fn(async () => true);
    render(<Tela concluir={concluir} />);
    await play(); continuar();
    fireEvent.click(screen.getByRole("button", { name: /Suturas/ })); continuar(); continuar();
    await passar(700);
    expect(concluir).toHaveBeenCalledWith("l1");
    // a comemoração: som, a peça que acende e o aro do estudo que anda
    expect(screen.getByText("Lição concluída! 1 de 2 feitas · falta 1")).toBeTruthy();
    expect(efeito).toHaveBeenLastCalledWith("licao", undefined);
    expect(document.querySelector("[data-acabou]")?.closest("[data-peca]")?.getAttribute("data-peca")).toBe("l1");
    expect(document.querySelector("[data-aro]")?.getAttribute("data-aro")).toBe("1/2");
    await passar(5000);
    expect(document.querySelector("[data-acabou]")).toBeNull();
    expect(screen.getByRole("heading", { name: "Coluna" })).toBeTruthy();
    continuar(); await passar(4000);
    expect(screen.getByText("Você terminou todas as lições deste estudo.")).toBeTruthy();
    expect(efeito).toHaveBeenLastCalledWith("estudo", undefined);
    expect(document.querySelector("[data-tudo]")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Coluna" })).toBeNull();
  });

  it("não gravou: volta ao anel sem dizer que fez e sem pular para a próxima", async () => {
    render(<Tela concluir={async () => false} arquivos={{ l1: ARQUIVOS.l2! }} />);
    await play(); continuar(); await passar(5000);
    expect(screen.queryByText(/feitas/)).toBeNull();
    expect(efeito).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Coluna" })).toBeNull();
  });

  it("voltar ao anel e dar Play de novo retoma no card em que parou; lição feita abre inteira", async () => {
    render(<Tela concluir={async () => true} />);
    await play(); continuar();
    fireEvent.click(screen.getByRole("button", { name: /Voltar ao anel/ })); await passar(1000);
    expect(document.activeElement?.hasAttribute("data-play")).toBe(true);
    await play();
    expect(screen.getByText(/O que une/)).toBeTruthy();
    cleanup(); localStorage.clear();
    render(<Tela concluir={async () => true} inicio={["l1"]} />);
    await passar(100);
    fireEvent.click(screen.getByRole("button", { name: "1.1 Crânio (feita)" })); await passar(1500);
    expect(screen.getByText("arquivo v")).toBeTruthy();
  });

  it("escolher outra lição na árvore troca o feed; lição vazia diz por quê", async () => {
    render(<Tela concluir={async () => true} arquivos={{ l1: ARQUIVOS.l1! }} />);
    await play();
    fireEvent.click(screen.getByText("árvore: l2")); await passar(100);
    expect(screen.getByRole("heading", { name: "Coluna" })).toBeTruthy();
    expect(screen.getByText("Vazia")).toBeTruthy();
  });

  it("o som entra no Play, o botão desliga e a escolha fica guardada; sair da vista para a música", async () => {
    const { unmount } = render(<Tela concluir={async () => true} />);
    expect(som.tocar).not.toHaveBeenCalled();
    await play();
    expect(som.tocar).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Desligar o som" }));
    expect(som.parar).toHaveBeenCalledTimes(1);
    unmount(); cleanup(); som.tocar.mockClear();
    const outra = render(<Tela concluir={async () => true} />);
    await play(); continuar();
    fireEvent.click(screen.getByRole("button", { name: /Suturas/ }));
    expect(efeito).not.toHaveBeenCalled(); // desligou o som: nem os sonzinhos
    expect(som.tocar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ligar o som" }));
    som.parar.mockClear(); outra.unmount();
    expect(som.parar).toHaveBeenCalledTimes(1);
  });
});
