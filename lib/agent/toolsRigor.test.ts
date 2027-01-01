import { describe, expect, it } from "vitest";
import { MAX_TEXTO, TOOLS_RIGOR, rodarConferirNumeros, rodarRigorDoTexto } from "./toolsRigor";
import { getTool, permit, type ToolContext } from "./runtime";
import { CAPACIDADES, toolsPermitidas } from "@/lib/agents/capacidades";
import { soAsDeConsulta, semAsDeInternet } from "./preferenciasDoTurno";

const claim = (r: ReturnType<typeof rodarRigorDoTexto>) => (r.ok ? String(r.findings?.[0]?.claim ?? "") : "");

describe("as conferências de rigor como ferramentas do agente", () => {
  it("rigor_do_texto aponta a frase e dá o conselho; o desenho pode vir de fora do trecho", () => {
    const trecho = "O consumo de café causa insônia nos participantes. A diferença foi significativa (p < 0,05).";
    const semDesenho = claim(rodarRigorDoTexto({ texto: trecho }));
    expect(semDesenho).toContain("Significância sem tamanho do efeito"); expect(semDesenho).not.toContain("Causa afirmada");
    const obs = claim(rodarRigorDoTexto({ texto: trecho, desenho: "observacional" }));
    expect(obs).toContain("Causa afirmada em estudo observacional"); expect(obs).toContain("café causa insônia");
    expect(rodarRigorDoTexto({ texto: "curto" }).ok).toBe(false); expect(rodarRigorDoTexto({}).ok).toBe(false);
    expect(claim(rodarRigorDoTexto({ texto: "x".repeat(MAX_TEXTO + 500) + " fim." }))).not.toContain("fim.");
  });

  it("conferir_numeros diz o que consta, o que foi arredondado e o que não está na fonte", () => {
    const r = claim(rodarConferirNumeros({ texto: "A adesão foi de 73% entre 240 pessoas, e 12 desistiram.", fonte: "Dos 240 participantes, 72,6% aderiram ao tratamento." }));
    expect(r).toContain("Não constam na fonte"); expect(r).toContain("12"); expect(r).toMatch(/Arredondados[\s\S]*73/);
    expect(rodarConferirNumeros({ texto: "só texto" }).ok).toBe(false);
  });

  it("estão registradas, toda agente pode chamar, e ficam no turno sem internet e no modo só consulta", () => {
    expect(TOOLS_RIGOR.map((t) => t.name)).toEqual(["rigor_do_texto", "conferir_numeros"]);
    for (const nome of ["rigor_do_texto", "conferir_numeros"]) {
      const def = getTool(nome)!; expect(def, nome).toBeTruthy(); expect(def.risk).toBe("read");
      for (const [id, c] of Object.entries(CAPACIDADES)) {
        const permitidas = toolsPermitidas(c.habilidades);
        expect(permit(def, { userId: "u", plan: "free", toolsDoAgente: permitidas } as unknown as ToolContext), `${id}:${nome}`).toBe("ALLOW");
        expect(semAsDeInternet(permitidas).has(nome)).toBe(true); expect(soAsDeConsulta(permitidas, (n) => getTool(n)?.risk).has(nome)).toBe(true);
      }
    }
  });
});
