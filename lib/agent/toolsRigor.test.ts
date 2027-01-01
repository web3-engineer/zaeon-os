import { describe, expect, it } from "vitest";
import { menuDeTools, toolVisivel } from "./acao";
import { MAX_DESCRICAO_NO_CARDAPIO, MAX_TEXTO, TOOLS_RIGOR, rodarConferirLatex, rodarAnalisarResultados, rodarCartaAosRevisores, rodarCompararVersoes, rodarNotaDasFontes, rodarRevisarSeguranca, rodarConferirNumeros, rodarReprodutibilidade, rodarRigorDoTexto, rodarValidarMetodo } from "./toolsRigor";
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

  it("nota_das_fontes, revisar_seguranca e carta_aos_revisores respondem e recusam entrada vazia", () => {
    const f = claim(rodarNotaDasFontes({ texto: "Como mostra [1], e também [2] [2] [2].", referencias: "[1] SILVA, J. Título. Revista Brasileira de Física, v. 10, n. 2, p. 1-10, 2020. doi:10.1000/xyz\n[2] Blog do Zé. Disponível em: https://blogdoze.blogspot.com. Acesso em: 2024." }));
    expect(f).toContain("artigo de periódico"); expect(f).toMatch(/blog/i); expect(rodarNotaDasFontes({}).ok).toBe(false);
    const s = claim(rodarRevisarSeguranca({ codigo: "const q = \"SELECT * FROM u WHERE id = \" + req.query.id;\ndb.query(q);\neval(req.body.x);" }));
    expect(s).toMatch(/A03/); expect(s).toMatch(/linha/i); expect(rodarRevisarSeguranca({}).ok).toBe(false);
    const c = claim(rodarCartaAosRevisores({ parecer: "Revisor 1\n1. A amostra é pequena e o método precisa ser refeito.\n2. Corrigir o erro de digitação na página 3.\n\nRevisor 2\n1. Falta discutir as limitações do estudo.", titulo: "Café e sono" }));
    expect(c).toMatch(/^3 pontos de 2 revisores/); expect(c).toContain("1.1"); expect(c).toContain("2.1"); expect(c).toContain("[escreva a resposta]"); expect(c).toContain("Café e sono");
    expect(rodarCartaAosRevisores({ parecer: "curto" }).ok).toBe(false);
  });

  it("o cardápio não engorda: descrição curta por ferramenta e teto no peso que estas somam ao prompt de ação", () => {
    for (const t of TOOLS_RIGOR) { expect(t.schema.description!.length, t.name).toBeLessThanOrEqual(MAX_DESCRICAO_NO_CARDAPIO); expect(t.schema.description, t.name).toMatch(/Use /); }
    const peso = menuDeTools(TOOLS_RIGOR.map(toolVisivel)).length;
    expect(peso).toBeLessThan(3600); // eram 5,6 mil letras com as descrições longas
    expect(peso / TOOLS_RIGOR.length).toBeLessThan(330);
  });

  it("estão registradas, toda agente pode chamar, e ficam no turno sem internet e no modo só consulta", () => {
    expect(TOOLS_RIGOR.map((t) => t.name)).toEqual(["rigor_do_texto", "conferir_numeros", "conferir_latex", "validar_metodo", "constante_fisica", "analisar_resultados", "comparar_versoes", "conferir_reprodutibilidade", "nota_das_fontes", "revisar_seguranca", "carta_aos_revisores"]);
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
