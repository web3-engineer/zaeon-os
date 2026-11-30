import { describe, it, expect } from "vitest";
import { provaQuestHtml } from "./html";

const PROVA = [
  { tipo: "escolha" as const, enunciado: "Qual <script>alert(1)</script>?", opcoes: ["a", "<b>b</b>"], pontos: 1 },
  { tipo: "escrita" as const, enunciado: "Nome?", pontos: 2 },
];

describe("provaQuestHtml", () => {
  const h = provaQuestHtml(PROVA, "mod:0");
  it("sem gabarito no HTML (nada de data-ok / data-exp / data-resp)", () => {
    for (const k of ["data-ok", "data-exp", "data-resp"]) expect(h).not.toContain(k);
  });
  it("escapa o texto (nada de <script> cru)", () => {
    expect(h).not.toContain("<script>");
    expect(h).toContain("&lt;script&gt;");
    expect(h).toContain("&lt;b&gt;b&lt;/b&gt;");
  });
  it("opções, campo de texto, botão de enviar com o módulo e a área do resultado", () => {
    expect(h).toContain('class="qv-opt" data-q="0" data-op="1"');
    expect(h).toContain('class="qv-txt" data-q="1"');
    expect(h).toContain('class="qv-enviar" data-no="mod:0"');
    expect(h).toContain('class="qv-resultado" aria-live="polite"');
  });
});
