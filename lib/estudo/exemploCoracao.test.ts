/** O exemplo da prévia passa pelo mesmo parser do gerador, e o texto cita as partes pelo nome (é assim que elas acendem). */
import { describe, expect, it } from "vitest";
import { validarCena3D } from "@/lib/visual3d/cena";
import { eh3D, ehPalcoCheio } from "./tipos";
import { liso } from "./passos";
import { CENA_DO_CORACAO, ESTUDO_CORACAO } from "./exemploCoracao";

describe("o estudo de exemplo do modelo 3D sob medida", () => {
  it("a cena passa no parser fechado, sem nada cortado", () => {
    const r = validarCena3D(CENA_DO_CORACAO);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.cena.partes.length).toBe(18); expect(r.cena.vistas.map((v) => v.id)).toEqual(["fora", "camaras", "valvulas"]); }
  });
  it("o arquivo do visual é um 3D de palco cheio e guarda a descrição", () => {
    const v = ESTUDO_CORACAO.arquivos.find((a) => a.ref?.kind === "cena3d")!;
    expect(eh3D(v) && ehPalcoCheio(v)).toBe(true);
    expect(JSON.parse(v.conteudo)).toEqual(CENA_DO_CORACAO);
  });
  it("o texto cita pelo nome as partes que devem acender", () => {
    const texto = ` ${liso(ESTUDO_CORACAO.arquivos.find((a) => a.id === "c-t")!.conteudo)} `;
    for (const nome of ["Veias cavas", "Aorta", "Átrio direito", "Ventrículo esquerdo", "Septo", "Válvula mitral", "Válvula aórtica"]) expect(texto).toContain(` ${liso(nome)} `);
  });
});
