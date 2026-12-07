// @vitest-environment jsdom
/** Estudo revisado vira curso · o leitor na vitrine: a prévia (só títulos) pra quem não comprou; o curso (árvore, Visor
 *  pela rota de arquivos do curso e a prova de cada lição com cursoId "estudo:<id>") pra quem comprou. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

vi.mock("@/lib/chat/documentos", () => ({ abrirDocumento: vi.fn(), ORIGEM_SALA_ESTUDO: "sala-estudo", KINDS_EM_ABA: new Set(["diagram", "aula", "caderno"]) }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: { text: string }) => <div data-testid="md">{text}</div> }));
vi.mock("@/components/studio/DiagramView", () => ({ default: (p: { url?: string }) => <div data-testid="diagrama" data-url={p.url} /> }));
vi.mock("@/components/aula-interativa/AulaView", () => ({ default: () => <div data-testid="aula" /> }));

import CursoDoEstudo from "./CursoDoEstudo";

const SLUG = "fisica-x7k2", CID = `estudo:${"c".repeat(24)}`;
const ARVORE = [{ id: "m1", tipo: "modulo", titulo: "Módulo 1", filhos: [
  { id: "l1", tipo: "licao", titulo: "Lição 1", filhos: [{ id: "p1", tipo: "pasta", titulo: "Figuras", filhos: [] }] },
  { id: "l2", tipo: "licao", titulo: "Lição 2", filhos: [] },
] }];
const PREVIA = { slug: SLUG, titulo: "Física", resumo: "Do zero ao átomo.", autor: "Ana Dona", precoUsd: 9, arvore: ARVORE, licoes: 2, arquivos: 3 };
const PROVA = { estudo: "x", prova: [{ tipo: "escolha", enunciado: "Quanto é 2+2?", opcoes: ["3", "4"] }, { tipo: "escrita", enunciado: "Diga um átomo." }] };
const COMPRADO = {
  "prévia": PREVIA, acesso: "comprou", cursoId: CID,
  arquivos: [
    { id: "a1", noId: "l1", nome: "introducao.md", tipo: "texto", conteudo: "O átomo é pequeno." },
    { id: "a2", noId: "p1", nome: "suturas", tipo: "diagrama", conteudo: "", ref: { kind: "diagram" }, studio: true },
    { id: "a3", noId: "l2", nome: "b.md", tipo: "texto", conteudo: "Lição dois." },
  ],
  provas: { l1: PROVA, l2: PROVA },
};

let rotas: Record<string, { status: number; body: any }>;
let chamadas: { url: string; metodo: string; body?: any }[];
beforeEach(() => {
  chamadas = [];
  rotas = {
    [`GET /api/mercado/estudos/${SLUG}`]: { status: 200, body: { "prévia": PREVIA, acesso: "nao" } },
    [`GET /api/studio/forja/prova?cursoId=${encodeURIComponent(CID)}`]: { status: 200, body: { aprovados: ["l2"], total: 2, completo: false } },
    "POST /api/studio/forja/prova": { status: 200, body: { resultado: { acertos: 2, total: 2, aprovado: true, porQuestao: [{ i: 0, certa: true }, { i: 1, certa: true }] }, aprovados: ["l1", "l2"], completou: true } },
  };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    chamadas.push({ url: String(url), metodo, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const r = rotas[`${metodo} ${url}`] ?? { status: 404, body: {} };
    return { ok: r.status < 400, status: r.status, json: async () => r.body } as Response;
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("<CursoDoEstudo />", () => {
  it("prévia sem conteúdo: títulos, autor, preço, selo e o comprar; nada de arquivo nem prova", async () => {
    const comprar = vi.fn();
    render(<CursoDoEstudo slug={SLUG} onFechar={() => {}} onComprar={comprar} />);
    expect(await screen.findByRole("heading", { name: "Física" })).toBeTruthy();
    expect(screen.getByText("Lição 1")).toBeTruthy();
    expect(screen.getByText("Lição 2")).toBeTruthy();
    expect(screen.getByText(/Ana Dona/)).toBeTruthy();
    expect(screen.getByText(/US\$ 9/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "Revisado pelos agentes" })).toBeTruthy();
    expect(screen.queryByTestId("md")).toBeNull();
    expect(screen.queryByRole("button", { name: /Enviar a prova/ })).toBeNull();
    expect(chamadas.some((c) => c.url.startsWith("/api/studio/forja/prova"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Comprar/ }));
    expect(comprar).toHaveBeenCalled();
  });

  it("comprado abre o arquivo pela fonte do curso (o do Studio vem da rota de arquivos do curso)", async () => {
    rotas[`GET /api/mercado/estudos/${SLUG}`] = { status: 200, body: COMPRADO };
    render(<CursoDoEstudo slug={SLUG} onFechar={() => {}} />);
    // a primeira lição abre no primeiro arquivo dela
    expect((await screen.findByTestId("md")).textContent).toBe("O átomo é pequeno.");
    fireEvent.click(screen.getByRole("button", { name: "suturas" }));
    expect((await screen.findByTestId("diagrama")).dataset.url).toBe(`/api/mercado/estudos/${SLUG}/arquivos/a2?arquivo=1`);
    // o que já foi aprovado vem da prova (GET com o cursoId do curso)
    await waitFor(() => expect(screen.getByText(/1 de 2 lições/)).toBeTruthy());
  });

  it("prova da lição manda cursoId estudo:<id> e mostra a correção", async () => {
    rotas[`GET /api/mercado/estudos/${SLUG}`] = { status: 200, body: COMPRADO };
    render(<CursoDoEstudo slug={SLUG} onFechar={() => {}} />);
    await screen.findByText(/Quanto é 2\+2\?/);
    fireEvent.click(screen.getByLabelText("4"));
    fireEvent.change(screen.getByLabelText("Resposta 2"), { target: { value: "hidrogênio" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar a prova" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST")).toBe(true));
    expect(chamadas.find((c) => c.metodo === "POST")!.body).toEqual({ cursoId: CID, noId: "l1", respostas: [{ i: 0, opcao: 1 }, { i: 1, texto: "hidrogênio" }] });
    expect(await screen.findByText(/2\/2/)).toBeTruthy();
    expect(screen.getByText(/Curso concluído/)).toBeTruthy();
  });

  it("trocar de lição e voltar mantém as respostas não enviadas e a última correção de cada lição", async () => {
    rotas[`GET /api/mercado/estudos/${SLUG}`] = { status: 200, body: COMPRADO };
    rotas["POST /api/studio/forja/prova"] = { status: 200, body: { resultado: { acertos: 1, total: 2, aprovado: false, porQuestao: [{ i: 0, certa: true }, { i: 1, certa: false }] }, aprovados: ["l2"], completou: false } };
    render(<CursoDoEstudo slug={SLUG} onFechar={() => {}} />);
    await screen.findByText(/Quanto é 2\+2\?/);
    // l1: responde a 1ª e envia (1/2); depois escreve a 2ª sem enviar
    fireEvent.click(screen.getByLabelText("4"));
    fireEvent.click(screen.getByRole("button", { name: "Enviar a prova" }));
    expect(await screen.findByText(/1\/2/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Resposta 2"), { target: { value: "hélio" } });
    // vai pra l2 (prova vazia lá) e volta
    fireEvent.click(screen.getByRole("button", { name: /Lição 2/ }));
    await waitFor(() => expect((screen.getByLabelText("Resposta 2") as HTMLInputElement).value).toBe(""));
    expect(screen.queryByText(/1\/2/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Lição 1/ }));
    await waitFor(() => expect((screen.getByLabelText("Resposta 2") as HTMLInputElement).value).toBe("hélio"));
    expect((screen.getByLabelText("4") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/1\/2/)).toBeTruthy();
  });

  it("o dono lê o curso, mas a prova é pra quem comprou", async () => {
    rotas[`GET /api/mercado/estudos/${SLUG}`] = { status: 200, body: { ...COMPRADO, acesso: "dono" } };
    render(<CursoDoEstudo slug={SLUG} onFechar={() => {}} />);
    expect((await screen.findByTestId("md")).textContent).toBe("O átomo é pequeno.");
    expect(screen.queryByRole("button", { name: "Enviar a prova" })).toBeNull();
    expect(screen.getByText(/a prova é de quem comprou/)).toBeTruthy();
    expect(chamadas.some((c) => c.url.startsWith("/api/studio/forja/prova"))).toBe(false);
  });

  it("não existe (404) → o aviso", async () => {
    rotas[`GET /api/mercado/estudos/${SLUG}`] = { status: 404, body: {} };
    render(<CursoDoEstudo slug={SLUG} onFechar={() => {}} />);
    expect(await screen.findByText("Não consegui abrir o curso.")).toBeTruthy();
  });
});
