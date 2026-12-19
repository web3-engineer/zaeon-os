/** #947: as regras de toque da sala — o "⋯" do estudo e o "×" do arquivo com 44 px; no celular deitado, as barras de
 *  cima com alvos de 32 px (o jsdom não aplica media query: aqui confere as regras e onde elas são usadas) */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CSS } from "./estilo";

const sala = readFileSync("components/estudo/SalaEstudo.tsx", "utf8");
const menu = readFileSync("components/estudo/MenuNo.tsx", "utf8");

describe("#947: alvos de toque", () => {
  it("toque: .z-toque com 44 px", () => {
    const toque = CSS.slice(CSS.indexOf("@media (pointer: coarse)"));
    expect(toque).toMatch(/\.z-icone\.z-toque \{ min-width: 44px; min-height: 44px; \}/);
  });

  it("celular deitado: .z-barra-fina baixa para 32 px, DEPOIS da regra de toque (ganha dela)", () => {
    const i = CSS.indexOf("@media (max-height: 500px) and (pointer: coarse)");
    expect(i).toBeGreaterThan(CSS.indexOf("@media (pointer: coarse)"));
    expect(CSS.slice(i)).toMatch(/\.z-barra-fina \.z-alvo \{ min-height: 32px; \}/);
  });

  it("o × do arquivo e o ⋯ do estudo usam o z-toque; cabeçalho e abas usam o z-barra-fina", () => {
    expect(sala.split("\n").find((l) => l.includes("aria-label={`Fechar ${a.nome}`}"))).toContain("z-toque");
    expect(menu.split("\n").find((l) => l.includes('rotulo="Mais ações do estudo"'))).toContain(" toque>");
    // dez/2026: a barra do passo saiu (cabeçalho e abas ficaram)
    expect(sala.match(/z-barra-fina/g)?.length).toBe(2);
    // os botões dessas barras têm o z-alvo, que é o que a regra do celular deitado afina (revisão do PR)
    const linha = (trecho: string) => sala.split("\n").find((l) => l.includes(trecho)) ?? "";
    for (const t of ["onClick={() => setCompartilhar(true)}", 'role="tab" aria-selected={sel && !centro}', "aria-pressed={chatAberto}"]) expect(linha(t)).toContain("z-alvo");
  });
});
