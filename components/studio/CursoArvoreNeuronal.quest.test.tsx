// @vitest-environment jsdom
/** P3 · curso-TRILHA na tela: responder, enviar, corrigido pelo servidor; Concluir só depois de passar; contador. */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import CursoArvoreNeuronal from "./CursoArvoreNeuronal";
import type { CursoRepo } from "@/lib/forja/tipos";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("@/components/study/PraticaDaLicao", () => ({ default: () => null }));

const no = (id: string, titulo: string, filhos: unknown[] = []) => ({ id, titulo, resumo: "resumo " + id, desde: "basico", refs: [], filhos });
const CURSO = {
  cursoId: "solana-basico", repo: "", modo: "curso", grafo: { nos: [], arestas: [] }, modulos: [], licoes: [], licencas: [],
  arvore: { raiz: no("raiz", "Solana", [no("mod:0", "Blockchain"), no("mod:1", "Contas")]) },
} as unknown as CursoRepo;
const LICOES = {
  "mod:0": { estudo: "Texto do módulo.", prova: [{ tipo: "escolha", enunciado: "Quantos lamports?", opcoes: ["1000", "10^9"] }, { tipo: "escrita", enunciado: "Menor unidade?" }] },
  "mod:1": { estudo: "Contas.", prova: [{ tipo: "escolha", enunciado: "Dono?", opcoes: ["x", "y"] }] },
} as never;

let posts: { url: string; body: any }[] = [];
let resultado: any;
beforeEach(() => {
  posts = [];
  localStorage.clear();
  resultado = { status: 200, body: { resultado: { acertos: 3, total: 3, aprovado: true, porQuestao: [{ i: 0, certa: true, explicacao: "Isso: 10⁹." }, { i: 1, certa: true }] }, aprovados: ["mod:0"], completou: false } };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === "POST") {
      posts.push({ url: u, body: JSON.parse(String(init.body)) });
      if (u === "/api/studio/forja/prova") return new Response(JSON.stringify(resultado.body), { status: resultado.status });
      return new Response(JSON.stringify({ concluidas: [] }));
    }
    if (u.startsWith("/api/studio/forja/prova")) return new Response(JSON.stringify({ aprovados: [], total: 10, completo: false }));
    return new Response(JSON.stringify({ userId: "u1", concluidas: ["raiz"] }));
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const abrirModulo = async () => {
  render(<CursoArvoreNeuronal curso={CURSO} cursoId="solana-basico" licoes={LICOES} titulo="Solana" quest />);
  await screen.findByText("Provas aprovadas: 0/10");
  fireEvent.click(document.querySelector('[data-no="mod:0"]')!);
};

it("responder e enviar: o servidor corrige, a tela marca certa/errada e mostra a explicação", async () => {
  await abrirModulo();
  fireEvent.click(document.querySelector('.qv-opt[data-q="0"][data-op="1"]')!);
  fireEvent.change(document.querySelector('.qv-txt[data-q="1"]')!, { target: { value: "lamport" } });
  fireEvent.click(document.querySelector(".qv-enviar")!);
  await waitFor(() => expect(posts.some((p) => p.url === "/api/studio/forja/prova")).toBe(true));
  expect(posts.find((p) => p.url === "/api/studio/forja/prova")!.body).toEqual({ cursoId: "solana-basico", noId: "mod:0", respostas: [{ i: 0, opcao: 1 }, { i: 1, texto: "lamport" }] });
  await waitFor(() => expect(document.querySelector(".qv-resultado")!.textContent).toContain("Aprovado: 3/3"));
  expect(document.querySelector('.qv-q[data-q="0"]')!.classList.contains("ok")).toBe(true);
  expect(document.querySelector('.qv-q[data-q="0"] .qv-exp')!.textContent).toBe("Isso: 10⁹.");
  await screen.findByText("Provas aprovadas: 1/10");
});

it("Concluir travado antes de passar, liberado depois", async () => {
  await abrirModulo();
  const concluir = () => screen.getByRole("button", { name: "concluir ✓" }) as HTMLButtonElement;
  expect(concluir().disabled).toBe(true);
  expect(concluir().title).toBe("Passe na prova para concluir");
  fireEvent.click(document.querySelector('.qv-opt[data-q="0"][data-op="1"]')!);
  fireEvent.click(document.querySelector(".qv-enviar")!);
  await waitFor(() => expect(concluir().disabled).toBe(false));
});

it("reprovou → 'Faltou pouco' e Concluir segue travado; limite (429) mostra a mensagem do servidor", async () => {
  resultado = { status: 200, body: { resultado: { acertos: 1, total: 3, aprovado: false, porQuestao: [{ i: 0, certa: false, explicacao: "Não." }, { i: 1, certa: false }] }, aprovados: [], completou: false } };
  await abrirModulo();
  fireEvent.click(document.querySelector(".qv-enviar")!);
  await waitFor(() => expect(document.querySelector(".qv-resultado")!.textContent).toContain("Faltou pouco: 1/3 — precisa de 80%"));
  expect((screen.getByRole("button", { name: "concluir ✓" }) as HTMLButtonElement).disabled).toBe(true);
  resultado = { status: 429, body: { error: "Você já tentou 5 vezes hoje. Revise o estudo e volte amanhã." } };
  fireEvent.click(document.querySelector(".qv-enviar")!);
  await waitFor(() => expect(document.querySelector(".qv-resultado")!.textContent).toBe("Você já tentou 5 vezes hoje. Revise o estudo e volte amanhã."));
});

it("o miolo da lição NÃO é redesenhado quando o estado muda (o React do app compara o __html por identidade)", async () => {
  await abrirModulo();
  const card = document.querySelector(".av-card") as any;
  const chave = Object.keys(card).find((k) => k.startsWith("__reactProps"))!;
  const antes = card[chave].dangerouslySetInnerHTML;
  fireEvent.click(document.querySelector('.qv-opt[data-q="0"][data-op="1"]')!);
  fireEvent.click(document.querySelector(".qv-enviar")!);
  await screen.findByText("Provas aprovadas: 1/10");   // aprovados mudou → re-render
  const depois = (document.querySelector(".av-card") as any)[chave].dangerouslySetInnerHTML;
  expect(depois).toBe(antes);
  expect(document.querySelector(".qv-resultado")!.textContent).toContain("Aprovado");
});

it("o motivo de Concluir travado aparece na tela (não só no title — no celular não existe hover)", async () => {
  await abrirModulo();
  expect(screen.getByText("Passe na prova para concluir")).toBeTruthy();
});
