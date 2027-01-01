// @vitest-environment jsdom
/**
 * Teto de gasto e "baixar a conversa" no chat principal. Como no teste da lixeira, renderizar o chat inteiro é pesado: aqui
 * confere, na fonte, a ordem do envio (o teto barra antes de qualquer pedido à rede) e, de verdade, as peças que ele usa.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CHAVE_TETO, SimDoTeto, TetoDaConversa, guardarTeto, passouDoTeto } from "@/components/chat/TetoDaConversa";
import type { Armazem } from "@/lib/chat/threads";

const fonte = readFileSync(path.resolve(__dirname, "StudyCoworkChat.tsx"), "utf8");
const corpo = fonte.slice(fonte.indexOf("function ChatDaConta(")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const armazem = (): Armazem => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Armazem; };
afterEach(cleanup);

describe("teto de gasto no chat principal", () => {
  it("no envio, o teto barra depois das travas locais e antes de qualquer pedido; o sim vale até trocar de conversa", () => {
    const ini = corpo.indexOf("const send = useCallback("), f = corpo.slice(ini, corpo.indexOf("conversaRepetida(", ini));
    expect(ini).toBeGreaterThan(-1);
    const teto = f.indexOf("passouDoTeto(armazem"), semRede = f.indexOf("navigator.onLine === false");
    expect(teto).toBeGreaterThan(semRede); expect(f.slice(0, teto)).not.toContain("fetch("); expect(f).toContain("!tetoLiberadoRef.current && passouDoTeto(");
    expect(corpo).toMatch(/useEffect\(\(\) => \{ tetoLiberadoRef\.current = false; setPedeSimDoTeto\(null\); \}, \[abaAtiva\]\)/);
    expect(corpo).toContain("tetoLiberadoRef.current = true; setPedeSimDoTeto(null); void send(t);");
  });
  it("os ajustes do turno ficam acima do campo, com baixar a conversa e o teto dentro, e vão no pedido só quando mudados", () => {
    const linha = corpo.indexOf("data-mais-da-conversa"), campo = corpo.indexOf('data-tour="composer-estudos"');
    expect(linha).toBeGreaterThan(-1); expect(campo).toBeGreaterThan(linha);
    const trecho = corpo.slice(linha, campo);
    expect(trecho).toContain("<AjustesDoTurno valor={prefs} aoMudar={setPrefs} daConversa={daConversa} aoMudarDaConversa={abaAtiva ? mudarDaConversa : undefined} pedido={input}"); expect(trecho).toContain("<BaixarConversa titulo="); expect(trecho).toContain("<TetoDaConversa armazem={armazem}");
    const pedido = corpo.slice(corpo.indexOf("await pedirAura({"), corpo.indexOf("agentContext: {", corpo.indexOf("await pedirAura({")));
    expect(pedido).toContain("...((pp) => (ehPadrao(pp) ? {} : { preferencias: pp }))(comAsDaConversa(prefsRef.current, daConversaRef.current))");
  });
  it("as peças: sem teto nada barra; com teto de 10 mil tokens, 40 mil letras barram; o sim e o desistir chamam o que devem", () => {
    const a = armazem();
    expect(passouDoTeto(a, 1_000_000)).toBe(false);
    guardarTeto(a, 10_000); expect(a.getItem(CHAVE_TETO)).toBe("10000");
    expect(passouDoTeto(a, 20_000)).toBe(false); expect(passouDoTeto(a, 40_000)).toBe(true);
    render(<TetoDaConversa armazem={a} letras={40_000} />);
    expect(screen.getByRole("status").textContent).toBe("O teto de 10 mil tokens foi atingido.");
    const enviar = vi.fn(), desistir = vi.fn(); render(<SimDoTeto aoEnviar={enviar} aoDesistir={desistir} />);
    const bts = screen.getAllByRole("button"); bts.forEach((b) => fireEvent.click(b));
    expect(enviar).toHaveBeenCalledTimes(1); expect(desistir).toHaveBeenCalledTimes(1);
  });
});
