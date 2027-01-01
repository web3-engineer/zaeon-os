import { describe, expect, it } from "vitest";
import { MAX_TEXTO, TOOLS_RIGOR, rodarConferirLatex, rodarAnalisarResultados, rodarCompararVersoes, rodarConferirNumeros, rodarReprodutibilidade, rodarRigorDoTexto, rodarValidarMetodo } from "./toolsRigor";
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

  it("conferir_latex acha o que quebra sem compilar, e diz quando está limpo", () => {
    const ruim = claim(rodarConferirLatex({ tex: "\\begin{figure}\nVeja a \\ref{fig:nao} e \\cite{silva2020}.\n", bib: "@article{outro2019, title={T}}" }));
    expect(ruim).toMatch(/GRAVE/); expect(ruim).toContain("fig:nao"); expect(ruim).toContain("silva2020"); expect(ruim).toMatch(/linha \d+/);
    expect(claim(rodarConferirLatex({ tex: "\\section{Intro}\nTexto simples.\n" }))).toContain("Nada a corrigir");
    expect(rodarConferirLatex({}).ok).toBe(false);
  });

  it("validar_metodo faz a conta da curva e das repetições e recusa dado insuficiente", () => {
    const r = claim(rodarValidarMetodo({ curva: "1; 0,101\n2; 0,199\n4; 0,402\n8; 0,798\n16; 1,603", repeticoes: "4,02 3,98 4,05 3,97 4,01 4,03", esperado: 4, metodo: "Cafeína por UV" }));
    expect(r).toContain("Cafeína por UV"); expect(r).toMatch(/R²|r²/i); expect(r).toMatch(/recupera/i);
    expect(rodarValidarMetodo({}).ok).toBe(false); expect(claim(rodarValidarMetodo({ curva: "1; 2" }))).toContain("pelo menos 3 pontos"); // dado insuficiente vira aviso no relatório, não conta inventada
  });

  it("analisar_resultados, comparar_versoes e conferir_reprodutibilidade respondem com o relatório e recusam entrada vazia", () => {
    const a = claim(rodarAnalisarResultados({ dados: "controle;tratado\n10,1;12,4\n9,8;12,9\n10,4;13,1\n10,0;12,2\n9,9;12,8" }));
    expect(a).toContain("controle"); expect(a).toContain("tratado"); expect(a).toMatch(/p /i);
    expect(rodarAnalisarResultados({}).ok).toBe(false); expect(rodarAnalisarResultados({ dados: "só texto sem número" }).ok).toBe(false);
    const c = claim(rodarCompararVersoes({ antes: "O café faz mal à saúde de quem dorme pouco.\n\nSegundo parágrafo igual.", depois: "O café faz muito mal à saúde de quem dorme pouco.\n\nSegundo parágrafo igual.\n\nParágrafo novo." }));
    expect(c).toMatch(/^1 parágrafo mudou, 1 novo, 0 saíram, 1 igual/); expect(c).toContain("muito"); // parágrafo parecido conta como mudança; um reescrito por inteiro sai como saída + entrada
    expect(claim(rodarCompararVersoes({ antes: "Igual.", depois: "Igual." }))).toMatch(/^As duas versões são iguais/); expect(rodarCompararVersoes({ antes: "x" }).ok).toBe(false);
    const r = claim(rodarReprodutibilidade({ texto: "Usamos a semente 42 em todas as execuções. O código está disponível no repositório público do grupo." }));
    expect(r).toMatch(/^\d+ de 10 itens aparecem no texto/); expect(r).toContain("semente 42"); expect(rodarReprodutibilidade({ texto: "curto" }).ok).toBe(false);
  });

  it("estão registradas, toda agente pode chamar, e ficam no turno sem internet e no modo só consulta", () => {
    expect(TOOLS_RIGOR.map((t) => t.name)).toEqual(["rigor_do_texto", "conferir_numeros", "conferir_latex", "validar_metodo", "constante_fisica", "analisar_resultados", "comparar_versoes", "conferir_reprodutibilidade"]);
    for (const nome of TOOLS_RIGOR.map((t) => t.name)) {
      const def = getTool(nome)!; expect(def, nome).toBeTruthy(); expect(def.risk).toBe("read");
      for (const [id, c] of Object.entries(CAPACIDADES)) {
        const permitidas = toolsPermitidas(c.habilidades);
        expect(permit(def, { userId: "u", plan: "free", toolsDoAgente: permitidas } as unknown as ToolContext), `${id}:${nome}`).toBe("ALLOW");
        expect(semAsDeInternet(permitidas).has(nome)).toBe(true); expect(soAsDeConsulta(permitidas, (n) => getTool(n)?.risk).has(nome)).toBe(true);
      }
    }
  });
});
