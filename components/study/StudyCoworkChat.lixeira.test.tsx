/**
 * A lixeira de conversas no chat principal. Renderizar o chat inteiro num teste é pesado (ver o teste de ordem); aqui confere,
 * na fonte, que apagar uma conversa guarda a cópia ANTES de tirá-la da lista, e, na biblioteca, que a cópia vai e volta no
 * escopo deste chat sem aparecer na lixeira da sala de pesquisa.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { jogarNaLixeira, listarLixeira, tirarDaLixeira } from "@/lib/chat/lixeira";
import { ESCOPO_COWORK, ESCOPO_PESQUISA, type Armazem, type Thread } from "@/lib/chat/threads";

const fonte = readFileSync(path.resolve(__dirname, "StudyCoworkChat.tsx"), "utf8");
const corpo = fonte.slice(fonte.indexOf("function ChatDaConta(")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("lixeira de conversas no chat principal", () => {
  it("apagar guarda a cópia antes de tirar da lista e de apagar no servidor", () => {
    const ini = corpo.indexOf("const fecharAba = useCallback("), fim = corpo.indexOf("}, []);", ini), f = corpo.slice(ini, fim);
    expect(ini).toBeGreaterThan(-1);
    const guarda = f.indexOf("jogarNaLixeira(armazem, ESCOPO_COWORK"), tira = f.indexOf("fecharThread("), servidor = f.indexOf("apagarNoServidor(");
    expect(guarda).toBeGreaterThan(-1); expect(tira).toBeGreaterThan(guarda); expect(servidor).toBeGreaterThan(guarda);
  });
  it("a lixeira está na tela, ligada ao escopo certo, e o restaurar é definido antes de ser usado", () => {
    expect(corpo).toContain("<LixeiraDeConversas<Msg> armazem={armazem} escopo={ESCOPO_COWORK}");
    expect(corpo.indexOf("const restaurarDaLixeira")).toBeGreaterThan(-1);
    expect(corpo.indexOf("aoRestaurar={restaurarDaLixeira}")).toBeGreaterThan(corpo.indexOf("const restaurarDaLixeira"));
    expect(corpo.slice(corpo.indexOf("const restaurarDaLixeira"), corpo.indexOf("return true;", corpo.indexOf("const restaurarDaLixeira")))).toContain('surface: "estudos"');
  });
  it("a cópia vai e volta no escopo deste chat, sem vazar para a sala de pesquisa", () => {
    const m = new Map<string, string>();
    const a = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Armazem;
    const t: Thread = { id: "c1", titulo: "Entropia", criadaEm: 1, tocadaEm: 2 };
    expect(jogarNaLixeira(a, ESCOPO_COWORK, t, [{ role: "user", text: "o que é entropia?" }])).toBe(true);
    expect(listarLixeira(a, ESCOPO_COWORK).map((i) => i.thread.titulo)).toEqual(["Entropia"]);
    expect(listarLixeira(a, ESCOPO_PESQUISA)).toEqual([]);
    expect(tirarDaLixeira(a, ESCOPO_COWORK, "c1")?.mensagens).toHaveLength(1); expect(listarLixeira(a, ESCOPO_COWORK)).toEqual([]);
  });
});
