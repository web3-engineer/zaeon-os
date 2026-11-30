import { describe, it, expect, afterEach, vi } from "vitest";
import { chaveDoTitulo, normalizarPedido, cursoDoTema, paraCartao } from "./pedidos";
import { questsAtivas } from "./quests";
import { pedidosOn, exigirPedidos } from "./flags";

afterEach(() => vi.unstubAllEnvs());

const SOLANA = [{ cursoId: "solana-basico", titulo: "Solana Blockchain Basics", termos: ["solana", "blockchain"] }];

describe("chaveDoTitulo", () => {
  it("minúsculas, sem acento, sem pontuação, espaços colapsados", () => {
    expect(chaveDoTitulo("  Solana  BÁSICO!! ")).toBe("solana basico");
  });
  it("não junta temas diferentes: C++ ≠ C#; títulos em chinês/coreano/russo têm chave própria", () => {
    expect(chaveDoTitulo("C++ básico")).not.toBe(chaveDoTitulo("C# básico"));
    expect(chaveDoTitulo("区块链基础")).toBe("区块链基础");
    expect(chaveDoTitulo("블록체인 기초")).not.toBe("");
    expect(chaveDoTitulo("Основы блокчейна")).not.toBe(chaveDoTitulo("区块链基础"));
  });
  it("título só de pontuação → inválido (chave vazia)", () => {
    expect(normalizarPedido({ titulo: "!!!???" }).ok).toBe(false);
  });
});

describe("normalizarPedido", () => {
  it("título curto demais → erro", () => {
    expect(normalizarPedido({ titulo: "ab" })).toEqual({ ok: false, erro: "Diga em poucas palavras o tema do estudo." });
    expect(normalizarPedido(null).ok).toBe(false);
  });
  it("corta nos limites; tags minúsculas, sem repetição, no máximo 6", () => {
    const r = normalizarPedido({ titulo: "x".repeat(200), descricao: "d".repeat(2000), nicho: "n".repeat(100), tags: ["A", "a", "b", "c", "d", "e", "f", "g", "t".repeat(50)] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pedido.titulo).toHaveLength(120);
    expect(r.pedido.descricao).toHaveLength(1000);
    expect(r.pedido.nicho).toHaveLength(60);
    expect(r.pedido.tags).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
});

describe("cursoDoTema", () => {
  it("acha a trilha pelos termos", () => {
    expect(cursoDoTema("quero estudar o básico de blockchain Solana", SOLANA)).toBe("solana-basico");
  });
  it("sem sobreposição → null; lista vazia (P2) → null", () => {
    expect(cursoDoTema("receitas de bolo", SOLANA)).toBeNull();
    expect(cursoDoTema("solana blockchain", questsAtivas())).toBeNull(); // QUEST_PROVA desligada
  });
  it("um termo só não basta quando a trilha tem vários", () => {
    expect(cursoDoTema("blockchain do bitcoin", SOLANA)).toBeNull();
  });
});

describe("paraCartao", () => {
  it("quem pediu conta como apoio", () => {
    const c = paraCartao({ slug: "s", titulo: "T", descricao: "D", nicho: "N", status: "aberto", apoiadores: [] }, { autor: "Ana", quest: null });
    expect(c).toEqual({ slug: "s", titulo: "T", descricao: "D", nicho: "N", status: "aberto", apoios: 1, autor: "Ana", quest: null });
  });
});

describe("flag PEDIDOS_ESTUDO", () => {
  it("desligada por padrão; 1/true ligam; exigirPedidos 404 desligada", () => {
    vi.stubEnv("PEDIDOS_ESTUDO", "");
    expect(pedidosOn()).toBe(false);
    expect(exigirPedidos()?.status).toBe(404);
    vi.stubEnv("PEDIDOS_ESTUDO", "true");
    expect(pedidosOn()).toBe(true);
    expect(exigirPedidos()).toBeNull();
  });
});
