/**
 * O documento aberto NA sala do estudo (origem "sala-estudo") não pode abrir, com foco, na conversa do chat escondido
 * nem na Pesquisa. Renderizar o chat inteiro num teste é pesado (veja StudyCoworkChat.ordem.test): aqui confere que os
 * dois ouvintes de EVT_ABRIR_DOC param nessa origem; o comportamento de destinoDoDoc está em lib/chat/documentos.test.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const semComentarios = (f: string) => f.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
/** o corpo do useEffect que chama addEventListener(EVT_ABRIR_DOC, …) */
function ouvinte(arquivo: string): string {
  const f = semComentarios(readFileSync(path.resolve(__dirname, arquivo), "utf8"));
  const fim = f.indexOf("addEventListener(EVT_ABRIR_DOC");
  expect(fim).toBeGreaterThan(-1);
  return f.slice(f.lastIndexOf("useEffect(", fim), fim);
}

describe("os ouvintes de EVT_ABRIR_DOC fora da sala ignoram a origem sala-estudo", () => {
  it("StudyCoworkChat (o chat escondido): para antes de abrir a aba", () => {
    const c = ouvinte("StudyCoworkChat.tsx");
    expect(c).toMatch(/daSalaDoEstudo\(d\)\)?\s*return/);
    expect(c.indexOf("daSalaDoEstudo(d)")).toBeLessThan(c.indexOf("setDocsPorAba"));
  });
  it("ResearchShell (a Pesquisa): para antes de abrir a janela", () => {
    const c = ouvinte("../../app/research-lab/ResearchShell.tsx");
    expect(c).toMatch(/daSalaDoEstudo\(d\)\)?\s*return/);
    expect(c.indexOf("daSalaDoEstudo(d)")).toBeLessThan(c.indexOf("addWindow"));
  });
});
