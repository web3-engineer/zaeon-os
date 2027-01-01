/**
 * Parar a resposta no chat principal. Renderizar o chat inteiro é pesado (como nos testes do teto e da lixeira): aqui
 * confere, na fonte, que o pedido leva o sinal de parar, que a parada é tratada antes de "falha de rede" nos dois
 * caminhos, e que o turno parado não é reaplicado; a marca em si é testada em lib/chat/interrompida.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MARCA_INTERROMPIDA, textoInterrompido } from "@/lib/chat/interrompida";

const fonte = readFileSync(path.resolve(__dirname, "StudyCoworkChat.tsx"), "utf8");
const corpo = fonte.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const ini = corpo.indexOf("const send = useCallback("), envio = corpo.slice(ini, corpo.indexOf("conferirCerebro.current();", ini));

describe("parar a resposta no chat principal", () => {
  it("cada envio cria o seu sinal, o pedido o leva, e o campo ganha o botão de parar", () => {
    expect(ini).toBeGreaterThan(-1);
    expect(envio).toContain("const ctl = new AbortController(); pararRef.current = ctl;"); expect(envio).toContain("signal: ctl.signal,");
    expect(corpo).toContain("const pararResposta = useCallback(() => { pararRef.current?.abort(); }, []);"); expect(corpo).toContain("onStop={pararResposta}");
  });
  it("parada não vira “a internet caiu”: é conferida antes da falha, na resposta e na exceção", () => {
    expect(envio).toMatch(/if \(ctl\.signal\.aborted\) ficarInterrompida\(\);\s+else if \(!res\.ok\) \{/);
    expect(envio).toContain("if (ctl.signal.aborted) ficarInterrompida(); else devolverPergunta();");
  });
  it("o turno parado não é reaplicado nem retomado, e o sinal de um envio não sobra para o seguinte", () => {
    const parada = envio.slice(envio.indexOf("const ficarInterrompida = () => {"), envio.indexOf("const focusTitles"));
    expect(parada).toContain("if (turnoVivo) aplicados.current.add(turnoVivo);"); expect(parada).toContain("pendente: false, streaming: false"); expect(parada).toContain("textoInterrompido(jaNaTela())");
    expect(envio).toContain("if (pararRef.current === ctl) pararRef.current = null;");
  });
  it("o que fica na tela: o texto já visto com a marca; sem texto, só o aviso", () => {
    expect(textoInterrompido("A cafeína bloqueia").texto).toBe(`A cafeína bloqueia\n\n${MARCA_INTERROMPIDA}`); expect(textoInterrompido("").texto).toBe("Resposta interrompida.");
  });
});

describe("comandos de barra no chat principal", () => {
  it("o envio troca “/nome texto” pelo pedido guardado antes de qualquer trava, e o campo sugere e deixa editar os comandos", () => {
    const expande = envio.indexOf("const prompt = expandir(cru, lerComandos(armazem))?.texto ?? cru;");
    expect(expande).toBeGreaterThan(-1); expect(envio.indexOf("if (!prompt || sending) return;")).toBeGreaterThan(expande);
    expect(corpo).toContain("<SugestoesDeComando texto={input} armazem={armazem} aoEscolher={setInput} />"); expect(corpo).toContain("<ComandosDaPessoa armazem={armazem} />");
  });
});
