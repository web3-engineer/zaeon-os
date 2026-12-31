// @vitest-environment jsdom
/** A vista "Estudar": Play → card do título + feed que avança card a card → fim marca a lição e segue para a próxima. */
import type { EventoLicao } from "@/lib/estudo/resultado";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";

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

function Tela({ concluir, inicio = [], arquivos = ARQUIVOS, comecar, onAnotar }: { concluir: (id: string) => Promise<boolean>; inicio?: string[]; arquivos?: Record<string, ArquivoSala[]>; comecar?: string; onAnotar?: (id: string, e: EventoLicao) => void }) {
  const [feitas, setFeitas] = useState<string[]>(inicio), [licao, setLicao] = useState<string | null>(null);
  return (
    <>
      <button type="button" onClick={() => setLicao("l2")}>árvore: l2</button>
      <ModoEstudo estudoId="e1" titulo="Anatomia" comecar={comecar} onAnotar={onAnotar} arvore={ARVORE} feitas={new Set(feitas)} licao={licao} onLicao={setLicao}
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

  it("a imagem fica no palco, fora dos cards, desde o começo e também na pergunta; com mais de uma, dá para trocar", async () => {
    const l1 = [...ARQUIVOS.l1!, arq("v2", "l1", "y", "imagem")];
    render(<Tela concluir={async () => true} arquivos={{ l1 }} />);
    await play();
    const palco = () => screen.getByRole("region", { name: "O que a lição mostra" });
    expect(palco().textContent).toContain("arquivo v");
    expect(palco().closest("[data-rolo]")).toBeNull();
    continuar();
    expect(screen.getByText(/O que une/)).toBeTruthy();
    expect(palco().textContent).toContain("arquivo v");
    fireEvent.click(screen.getByRole("button", { name: "V2" }));
    expect(palco().getAttribute("data-palco")).toBe("v2");
    fireEvent.click(screen.getByRole("button", { name: /Suturas/ }));
    expect(palco().getAttribute("data-palco")).toBe("v2"); // responder não desfaz a escolha
  });

  it("cada pergunta puxa o visual dela; o nome do próximo não aparece antes da hora; rolar de volta traz o do card", async () => {
    const vis = (id: string, ref: object) => ({ ...arq(id, "l1", "```mermaid\nx\n```", "diagrama"), ref }) as ArquivoSala;
    const l1 = [arq("t", "l1", "## Suturas\n\nOs ossos do crânio se unem por suturas."), vis("geral", { trecho: "Os ossos do crânio se unem" }), vis("zoom", { perguntas: ["O que une os ossos do crânio?"], trecho: "Os ossos do crânio se unem" }), arq("q", "l1", QUIZ)];
    render(<Tela concluir={async () => true} arquivos={{ l1 }} />);
    await play();
    const palco = () => screen.getByRole("region", { name: "O que a lição mostra" }).getAttribute("data-palco");
    expect(palco()).toBe("geral");
    expect(screen.queryByRole("button", { name: "Zoom" })).toBeNull();
    continuar();
    expect(palco()).toBe("zoom");
    expect(screen.getByRole("button", { name: "Geral" })).toBeTruthy();
    // a pessoa rola de volta para o texto
    const rolo = document.querySelector<HTMLElement>("[data-rolo]")!, itens = [...rolo.querySelectorAll("ol > li")];
    Object.defineProperty(rolo, "clientHeight", { value: 600 });
    itens.forEach((li, i) => Object.defineProperty(li, "offsetTop", { value: 100 + i * 700 }));
    rolo.scrollTop = 0; fireEvent.scroll(rolo); await passar(200);
    expect(palco()).toBe("geral");
    rolo.scrollTop = 700; fireEvent.scroll(rolo); await passar(200);
    expect(palco()).toBe("zoom");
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
    expect(screen.getByRole("button", { name: /^Continuar$/ })).toBeTruthy();
  });

  it("o fim marca a lição, mostra quanto falta e abre a próxima sozinho; a última encerra", async () => {
    const concluir = vi.fn(async () => true);
    render(<Tela concluir={concluir} />);
    await play(); continuar();
    fireEvent.click(screen.getByRole("button", { name: /Suturas/ })); continuar();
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
  it("a música: escolher troca a faixa na hora e fica guardada; Sem música cala só a música; Esc fecha", async () => {
    const abrir = () => fireEvent.click(screen.getByRole("button", { name: "Escolher a música" }));
    const { unmount } = render(<Tela concluir={async () => true} />);
    await play();
    expect(som.tocar).toHaveBeenLastCalledWith("/assets/sounds/estudo-piano.mp3", expect.objectContaining({ loop: true }));
    abrir(); fireEvent.click(screen.getByRole("radio", { name: "Chuva" }));
    expect(som.tocar).toHaveBeenLastCalledWith("/assets/sounds/estudo-chuva.mp3", expect.objectContaining({ loop: true }));
    expect(screen.getByRole("radio", { name: "Chuva" }).getAttribute("aria-checked")).toBe("true");
    som.parar.mockClear(); fireEvent.click(screen.getByRole("radio", { name: "Sem música" }));
    expect(som.parar).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Desligar o som" })).toBeTruthy(); // os sonzinhos seguem ligados
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("radiogroup", { name: "Música de fundo" })).toBeNull();
    unmount(); som.tocar.mockClear();
    render(<Tela concluir={async () => true} />); await play();
    expect(som.tocar).not.toHaveBeenCalled(); // "Sem música" vale na próxima visita
    abrir(); fireEvent.click(screen.getByRole("radio", { name: "Lo-fi leve" }));
    expect(som.tocar).toHaveBeenLastCalledWith("/assets/sounds/estudo-lofi.mp3", expect.anything());
  });
  it("vindo do Resumo a lição já abre, sem passar pelo anel; o que acontece nela é anotado", async () => {
    const onAnotar = vi.fn();
    render(<StrictMode><Tela concluir={async () => true} comecar="l1" onAnotar={onAnotar} /></StrictMode>);
    await passar(100);
    expect(document.querySelector("[data-card]")).not.toBeNull();
    expect(onAnotar).toHaveBeenCalledWith("l1", expect.objectContaining({ vistos: 1, total: expect.any(Number) }));
    await passar(16_000);
    expect(onAnotar.mock.calls.some(([id, e]) => id === "l1" && e.seg >= 15)).toBe(true);
  });

  describe("fim de módulo com visual 3D no acervo", () => {
    const PEIXES: NoEstudo[] = [
      { id: "m1", tipo: "modulo", titulo: "Anatomia dos peixes", filhos: [lic("p1", "Nadadeiras")] },
      { id: "m2", tipo: "modulo", titulo: "Ecologia", filhos: [lic("p2", "Cadeia alimentar")] },
    ];
    const TEXTOS: Record<string, ArquivoSala[]> = { p1: [arq("a", "p1", "## Nadadeiras\n\nA caudal empurra.")], p2: [arq("b", "p2", "## Cadeia\n\nQuem come quem.")] };
    function Sala({ titulo = "Biologia", arvore = PEIXES }: { titulo?: string; arvore?: NoEstudo[] }) {
      const [feitas, setFeitas] = useState<string[]>([]), [licao, setLicao] = useState<string | null>(null);
      return <ModoEstudo estudoId="e2" titulo={titulo} arvore={arvore} feitas={new Set(feitas)} licao={licao} onLicao={setLicao} arquivosDa={(id) => TEXTOS[id] ?? []} vazioDa={() => "Vazia"}
        conteudoDoArquivo={(a) => <span>arquivo {a.id}</span>} onConcluir={async (id) => { setFeitas((f) => [...f, id]); return true; }} />;
    }
    // a lição destes testes tem um card só: o "Continuar" dele é o fim da lição
    const terminarLicao = async () => { continuar(); await passar(3000); };

    it("o estudo para no convite: link público para a página viva, e só segue quando a pessoa manda", async () => {
      render(<Sala />);
      await passar(100); fireEvent.click(screen.getByRole("button", { name: /Biologia$/ })); await passar(1500);
      expect(screen.getByRole("heading", { name: "Nadadeiras" })).toBeTruthy();
      await terminarLicao();
      const convite = screen.getByRole("region", { name: "Visual 3D do módulo" });
      expect(convite.textContent).toContain("Fase “Anatomia dos peixes” completa");
      const link = screen.getByRole("link", { name: /Ver em 3D: Peixe ósseo/ }) as HTMLAnchorElement;
      expect(link.getAttribute("href")).toBe("/visual/peixe-osseo");
      expect(link.target).toBe("_blank");
      // não pulou sozinho para a lição seguinte
      await passar(6000);
      expect(screen.queryByRole("heading", { name: "Cadeia alimentar" })).toBeNull();
      expect(screen.getByRole("region", { name: "Visual 3D do módulo" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Seguir estudando" }));
      await passar(1500);
      expect(screen.getByRole("heading", { name: "Cadeia alimentar" })).toBeTruthy();
      expect(screen.queryByRole("region", { name: "Visual 3D do módulo" })).toBeNull();
    });

    it("Copiar link leva só o endereço do visual, sem nada do estudo", async () => {
      const escrever = vi.fn(async (_texto: string) => {});
      Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
      render(<Sala />);
      await passar(100); fireEvent.click(screen.getByRole("button", { name: /Biologia$/ })); await passar(1500);
      await terminarLicao();
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copiar link" })); });
      expect(escrever).toHaveBeenCalledWith(`${window.location.origin}/visual/peixe-osseo`);
      expect(escrever.mock.calls[0]![0]).not.toContain("e2");
      expect(screen.getByText("Link copiado")).toBeTruthy();
    });

    it("módulo sem visual no acervo: nada de convite, e o estudo segue sozinho como antes", async () => {
      render(<Sala arvore={[{ id: "m1", tipo: "modulo", titulo: "Base", filhos: [lic("p1", "Nadadeiras")] }, PEIXES[1]!]} titulo="Natação" />);
      await passar(100); fireEvent.click(screen.getByRole("button", { name: /Natação$/ })); await passar(1500);
      await terminarLicao();
      expect(screen.queryByRole("region", { name: "Visual 3D do módulo" })).toBeNull();
      await passar(6000);
      expect(screen.getByRole("heading", { name: "Cadeia alimentar" })).toBeTruthy();
    });
  });

  describe("fim de módulo com o 3D que o gerador escreveu para este estudo", () => {
    const ARVORE: NoEstudo[] = [
      { id: "m1", tipo: "modulo", titulo: "Fundamento", filhos: [lic("c1", "As quatro câmaras")] },
      { id: "m2", tipo: "modulo", titulo: "Método", filhos: [lic("c2", "Válvulas")] },
    ];
    const TEXTOS: Record<string, ArquivoSala[]> = { c1: [arq("a", "c1", "## Câmaras\n\nDois átrios.")], c2: [arq("b", "c2", "## Válvulas\n\nQuatro.")] };
    const GERADO = `/visual/e/${"a".repeat(24)}-AbCdEfGh12345678`;
    function Sala({ titulo = "Cardiologia" }: { titulo?: string }) {
      const [feitas, setFeitas] = useState<string[]>([]), [licao, setLicao] = useState<string | null>(null);
      return <ModoEstudo estudoId="e9" titulo={titulo} arvore={ARVORE} feitas={new Set(feitas)} licao={licao} onLicao={setLicao} arquivosDa={(id) => TEXTOS[id] ?? []} vazioDa={() => "Vazia"}
        conteudoDoArquivo={(a) => <span>arquivo {a.id}</span>} onConcluir={async (id) => { setFeitas((f) => [...f, id]); return true; }} />;
    }
    const resposta = (corpo: unknown, ok = true) => ({ ok, json: async () => corpo }) as Response;
    let rede: ReturnType<typeof vi.fn>;
    const comRede = (get: unknown, post: unknown = { visual: null }) => {
      rede = vi.fn(async (_url: string, o?: RequestInit) => resposta(o?.method === "POST" ? post : get));
      vi.stubGlobal("fetch", rede);
    };
    const posts = () => rede.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "POST");
    afterEach(() => { vi.unstubAllGlobals(); });
    const terminarLicao = async () => { continuar(); await passar(3000); };
    const comecar = async () => { render(<Sala />); await passar(100); fireEvent.click(screen.getByRole("button", { name: /Cardiologia$/ })); await passar(1500); };

    it("o módulo já tem 3D: o convite leva à página dele, e nada é pedido de novo", async () => {
      comRede({ ligado: true, visuais: [{ noId: "m1", titulo: "Coração humano", resumo: "Gire e toque.", endereco: GERADO }] });
      await comecar();
      expect(rede).toHaveBeenCalledWith("/api/estudo/e9/visual3d", expect.anything());
      await terminarLicao();
      const link = screen.getByRole("link", { name: /Ver em 3D: Coração humano/ }) as HTMLAnchorElement;
      expect(link.getAttribute("href")).toBe(GERADO);
      expect(posts()).toHaveLength(0);
    });

    it("estudo antigo, sem 3D no módulo: pede uma vez ao começar a lição, e o convite aparece no fim", async () => {
      comRede({ ligado: true, visuais: [] }, { visual: { noId: "m1", titulo: "Coração humano", resumo: "Gire.", endereco: GERADO } });
      await comecar();
      expect(posts()).toHaveLength(1);
      expect(posts()[0]![0]).toBe("/api/estudo/e9/visual3d");
      expect(JSON.parse(String((posts()[0]![1] as RequestInit).body))).toEqual({ noId: "m1" });
      await terminarLicao();
      expect((screen.getByRole("link", { name: /Ver em 3D: Coração humano/ }) as HTMLAnchorElement).getAttribute("href")).toBe(GERADO);
    });

    it("o 3D ficou pronto depois (o gerador fechou o módulo): a lição seguinte do módulo relê a lista, sem pedir de novo", async () => {
      const DUAS: NoEstudo[] = [{ id: "m1", tipo: "modulo", titulo: "Fundamento", filhos: [lic("c1", "As quatro câmaras"), lic("c2", "Válvulas")] }];
      function SalaDeDuas() {
        const [feitas, setFeitas] = useState<string[]>([]), [licao, setLicao] = useState<string | null>(null);
        return <ModoEstudo estudoId="e9" titulo="Cardiologia" arvore={DUAS} feitas={new Set(feitas)} licao={licao} onLicao={setLicao} arquivosDa={(id) => TEXTOS[id] ?? []} vazioDa={() => "Vazia"}
          conteudoDoArquivo={(a) => <span>arquivo {a.id}</span>} onConcluir={async (id) => { setFeitas((f) => [...f, id]); return true; }} />;
      }
      let pronta = false;
      rede = vi.fn(async (_url: string, o?: RequestInit) => resposta(o?.method === "POST" ? { visual: null } : { ligado: true, visuais: pronta ? [{ noId: "m1", titulo: "Coração humano", resumo: "Gire.", endereco: GERADO }] : [] }));
      vi.stubGlobal("fetch", rede);
      render(<SalaDeDuas />); await passar(100); fireEvent.click(screen.getByRole("button", { name: /Cardiologia$/ })); await passar(1500);
      expect(posts()).toHaveLength(1);
      pronta = true;
      await terminarLicao(); await passar(6000);
      expect(screen.getByRole("heading", { name: "Válvulas" })).toBeTruthy();
      expect(posts()).toHaveLength(1);
      await terminarLicao();
      expect((screen.getByRole("link", { name: /Ver em 3D: Coração humano/ }) as HTMLAnchorElement).getAttribute("href")).toBe(GERADO);
    });

    it("desligado, ou sem resposta: não pede nada e o estudo segue como antes", async () => {
      comRede({ ligado: false, visuais: [] });
      await comecar();
      await terminarLicao();
      expect(posts()).toHaveLength(0);
      expect(screen.queryByRole("region", { name: "Visual 3D do módulo" })).toBeNull();
      await passar(6000);
      expect(screen.getByRole("heading", { name: "Válvulas" })).toBeTruthy();
    });

    it("endereço que não é de visual gerado (resposta torta) não vira link", async () => {
      comRede({ ligado: true, visuais: [{ noId: "m1", titulo: "X", resumo: "r", endereco: "https://outro.test/visual/e/x" }, { noId: "m1", titulo: "Y", resumo: "r", endereco: "javascript:alert(1)" }] }, { visual: { noId: "m1", titulo: "Z", resumo: "r", endereco: "//outro.test/visual/e/x" } });
      await comecar();
      await terminarLicao();
      expect(screen.queryByRole("region", { name: "Visual 3D do módulo" })).toBeNull();
    });
  });
});
