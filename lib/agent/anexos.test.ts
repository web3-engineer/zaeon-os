import { describe, it, expect } from "vitest";
import {
  MAX_CHARS_ANEXO,
  MAX_CHARS_ANEXO_INDEXADO,
  MAX_CHARS_TRECHO,
  MIN_CHARS_UTIL,
  acharAnexo,
  anexoDe,
  anexoNoHarnessLigado,
  anexoUtil,
  blocoDosAnexos,
  buscarNoAnexo,
  chunksDoAnexo,
  claimDoTrecho,
  cortarTexto,
  inventarioDosAnexos,
  paginasAlvoVisao,
  paginasDeParagrafos,
  paginasSemTextoDe,
  perguntaPedeVisaoPagina,
  tetoDeLeituraDoModelo,
  trechoDoAnexo,
  type AnexoDoTurno,
} from "@/lib/agent/anexos";

const texto = (n: number, c = "a") => c.repeat(n);
const anexo = (over: Partial<AnexoDoTurno> = {}): AnexoDoTurno =>
  anexoDe({ id: "a1", nome: "artigo.pdf", tipo: "application/pdf", texto: texto(1000), paginas: 4, ...over });

describe("anexoUtil · é o que decide harness × caminho legado", () => {
  it("texto de verdade é útil", () => {
    expect(anexoUtil({ texto: texto(MIN_CHARS_UTIL) })).toBe(true);
  });
  it("PDF escaneado (nada ou quase nada extraído) NÃO é útil — só o multimodal o lê", () => {
    expect(anexoUtil({ texto: "" })).toBe(false);
    expect(anexoUtil({ texto: "   \n  " })).toBe(false);
    expect(anexoUtil({ texto: texto(MIN_CHARS_UTIL - 1) })).toBe(false);
  });
});

describe("anexoDe / cortarTexto", () => {
  it("corta no teto, de preferência num espaço (não parte palavra)", () => {
    const comEspacos = `${texto(MAX_CHARS_ANEXO - 5)} final`;
    const c = cortarTexto(comEspacos);
    expect(c.length).toBeLessThanOrEqual(MAX_CHARS_ANEXO);
    expect(c.endsWith(" ")).toBe(false);
  });
  it("texto dentro do teto sai intacto", () => {
    expect(cortarTexto("curto")).toBe("curto");
  });
  it("sem espaço perto do corte, corta seco (não devolve texto gigante)", () => {
    expect(cortarTexto(texto(MAX_CHARS_ANEXO + 500)).length).toBe(MAX_CHARS_ANEXO);
  });
  it("normaliza nome, tipo e páginas", () => {
    const a = anexoDe({ id: "a1", nome: "x".repeat(300), tipo: "application/pdf", texto: " oi " });
    expect(a.nome).toHaveLength(160);
    expect(a.texto).toBe("oi");
    expect("paginas" in a).toBe(false);   // 0 página não vira campo
  });
});

describe("o inventário · nomes, nunca conteúdo", () => {
  it("uma linha por anexo, com id, nome, páginas e tamanho", () => {
    const inv = inventarioDosAnexos([anexo(), anexo({ id: "a2", nome: "notas.md", texto: texto(3200), paginas: 0 })]);
    expect(inv).toContain('- a1: "artigo.pdf", 4 páginas (1 mil caracteres)');
    expect(inv).toContain('- a2: "notas.md" (3 mil caracteres)');
  });

  it("o BLOCO do systemContext não leva o texto do documento", () => {
    const corpo = "SEGREDO DO DOCUMENTO";
    const b = blocoDosAnexos([anexo({ texto: `${corpo} ${texto(1000)}` })]);
    expect(b).toContain("artigo.pdf");
    expect(b).not.toContain(corpo);   // o conteúdo vem pela TOOL, uma vez só
    expect(b).toMatch(/não invente o que ele diz/);
  });

  it("sem anexo, nada é dito", () => {
    expect(blocoDosAnexos([])).toBe("");
    expect(inventarioDosAnexos([])).toBe("");
  });
});

describe("trechoDoAnexo · o recorte", () => {
  it("documento pequeno vem inteiro e marcado como fim", () => {
    const t = trechoDoAnexo(anexo({ texto: "curto" }));
    expect(t).toEqual({ texto: "curto", de: 0, ate: 5, total: 5, fim: true });
  });

  it("documento grande vem no teto e NÃO marcado como fim", () => {
    const t = trechoDoAnexo(anexo({ texto: texto(MAX_CHARS_TRECHO + 5000) }));
    expect(t.texto).toHaveLength(MAX_CHARS_TRECHO);
    expect(t.fim).toBe(false);
    expect(t.ate).toBe(MAX_CHARS_TRECHO);
  });

  it("`de` continua de onde parou e fecha o documento", () => {
    const a = anexo({ texto: texto(MAX_CHARS_TRECHO + 100) });
    const t = trechoDoAnexo(a, { de: MAX_CHARS_TRECHO });
    expect(t.texto).toHaveLength(100);
    expect(t.fim).toBe(true);
  });

  it("`de` fora da faixa é PRESO na faixa — trecho vazio seria lido como 'o documento acabou'", () => {
    const a = anexo({ texto: texto(500) });
    expect(trechoDoAnexo(a, { de: 99999 }).texto.length).toBeGreaterThan(0);
    expect(trechoDoAnexo(a, { de: -50 }).de).toBe(0);
    expect(trechoDoAnexo(a, { de: NaN as any }).de).toBe(0);
  });

  it("`chars` não passa do teto por mais que peçam", () => {
    const a = anexo({ texto: texto(MAX_CHARS_TRECHO * 3) });
    expect(trechoDoAnexo(a, { chars: 999_999 }).texto).toHaveLength(MAX_CHARS_TRECHO);
  });
});

describe("claimDoTrecho · o aviso que impede a conclusão errada", () => {
  it("documento inteiro é dito como inteiro", () => {
    const a = anexo({ texto: "curto" });
    expect(claimDoTrecho(a, trechoDoAnexo(a))).toContain("documento completo");
  });

  it("SOBROU documento ⇒ o claim grita isso", () => {
    const a = anexo({ texto: texto(MAX_CHARS_TRECHO + 5000) });
    const c = claimDoTrecho(a, trechoDoAnexo(a));
    // sem este aviso o modelo trata um terço do artigo como o artigo e afirma
    // que "o texto não menciona X"
    expect(c).toContain("HÁ MAIS DEPOIS DISTO");
    expect(c).toContain("a1");
    expect(c).toContain("artigo.pdf");
  });

  it("o último pedaço é dito como até o fim", () => {
    const a = anexo({ texto: texto(MAX_CHARS_TRECHO + 10) });
    expect(claimDoTrecho(a, trechoDoAnexo(a, { de: MAX_CHARS_TRECHO }))).toContain("até o fim");
  });
});

describe("acharAnexo", () => {
  const lista = [anexo(), anexo({ id: "a2", nome: "Notas da Aula.md" })];
  it("por id, por nome exato e por pedaço do nome", () => {
    expect(acharAnexo(lista, "a2")?.id).toBe("a2");
    expect(acharAnexo(lista, "A2")?.id).toBe("a2");
    expect(acharAnexo(lista, "Notas da Aula.md")?.id).toBe("a2");
    expect(acharAnexo(lista, "notas")?.id).toBe("a2");
  });
  it("sem referência, o primeiro", () => {
    expect(acharAnexo(lista, "")?.id).toBe("a1");
  });
  it("referência que não existe NÃO cai no primeiro", () => {
    // responder sobre o documento errado é pior que dizer que não achou
    expect(acharAnexo(lista, "tese-do-vizinho")).toBeUndefined();
  });
});

describe("a flag", () => {
  it("AUSENTE = LIGADA (dono: tudo ON); só 0/off/false/não desligam", () => {
    expect(anexoNoHarnessLigado({})).toBe(true);
    for (const v of ["0", "off", "false", "nao"]) expect(anexoNoHarnessLigado({ HARNESS_ANEXO: v }), v).toBe(false);
  });
  it("qualquer outro valor liga", () => {
    expect(anexoNoHarnessLigado({ HARNESS_ANEXO: "1" })).toBe(true);
  });
});

describe("marcas de página do anexo (pra citar a página do trecho)", () => {
  it("acha onde cada página começa no texto final, tolerando markdown e acento", async () => {
    const { marcasDePagina, paginaNoOffset } = await import("@/lib/agent/anexos");
    const texto = "# Introducao\n\nPrimeiro paragrafo da pagina um, com bastante texto.\n\n## Metodo\n\nSegundo paragrafo, ja na pagina dois do arquivo.";
    const marcas = marcasDePagina(texto, [
      { page: 1, text: "Introdução" }, // curto demais: pulado
      { page: 1, text: "Primeiro parágrafo da página um, com bastante texto." },
      { page: 2, text: "Segundo parágrafo, já na página dois do arquivo." },
      { page: 2, text: "parágrafo que não existe no markdown final" },
    ]);
    expect(marcas.map((m) => m[1])).toEqual([1, 2]);
    expect(paginaNoOffset(marcas, texto.indexOf("Segundo"))).toBe(2);
    expect(paginaNoOffset(marcas, texto.indexOf("Primeiro") + 5)).toBe(1);
    expect(paginaNoOffset(undefined, 10)).toBe(0);
  });
});

describe("#499 Parte 3 · documento inteiro por página + buscarNoAnexo + teto do modelo", () => {
  const apostila150Paginas = (): AnexoDoTurno => {
    const paragrafos = Array.from({ length: 150 }, (_, i) => {
      const pagina = i + 1;
      const miolo = pagina === 120
        ? "Protocolo X-99 da usina termoelétrica: temperatura nominal é 482 K segundo o laudo final."
        : `Conteúdo padrão da seção ${pagina} sobre termodinâmica e processos industriais (${"x ".repeat(800)}).`;
      return { page: pagina, text: miolo };
    });
    const textoCompleto = paragrafos.map((p) => `[p. ${p.page}] ${p.text}`).join("\n\n");
    const base = anexoDe({
      id: "a1",
      nome: "apostila-150p.pdf",
      tipo: "application/pdf",
      texto: textoCompleto,
      paginas: 150,
      paginasTexto: paginasDeParagrafos(paragrafos),
      hash: "a".repeat(64),
    });
    return base;
  };

  it("anexo com páginas indexadas NÃO corta em 120k caracteres (~40 páginas)", () => {
    const a = apostila150Paginas();
    expect(a.texto.length).toBeGreaterThan(MAX_CHARS_ANEXO);
    expect(a.texto.length).toBeLessThanOrEqual(MAX_CHARS_ANEXO_INDEXADO);
    expect(a.cortado).toBeUndefined();
    expect(a.paginasTexto).toHaveLength(150);
    expect(a.paginasTexto![119]!.pagina).toBe(120);
    expect(a.paginasTexto![119]!.texto).toContain("482 K");
  });

  it("tetoDeLeituraDoModelo adapta a janela ao modelo real e trechoDoAnexo salta para a página pedida", () => {
    expect(tetoDeLeituraDoModelo("gemini-2.5-flash")).toBe(80_000);
    expect(tetoDeLeituraDoModelo("claude-sonnet")).toBe(60_000);
    expect(tetoDeLeituraDoModelo("openai/gpt-oss-120b:cerebras")).toBe(36_000);
    expect(tetoDeLeituraDoModelo("zaeon-local-lfm2")).toBe(16_000);
    expect(tetoDeLeituraDoModelo()).toBe(MAX_CHARS_TRECHO);

    const a = apostila150Paginas();
    const recorteGemini = trechoDoAnexo(a, { pagina: 120, maxChars: tetoDeLeituraDoModelo("gemini-2.5-flash") });
    expect(recorteGemini.texto).toContain("482 K");
    expect(recorteGemini.paginaInicio).toBe(120);
    expect(recorteGemini.texto.length).toBeGreaterThan(MAX_CHARS_TRECHO);
  });

  it("buscarNoAnexo encontra fato plantado na página 120 de um PDF de 150 páginas", () => {
    const a = apostila150Paginas();
    const porAssunto = buscarNoAnexo([a], "qual a temperatura nominal do protocolo X-99?");
    expect(porAssunto.length).toBeGreaterThan(0);
    expect(porAssunto[0]!.pagina).toBe(120);
    expect(porAssunto[0]!.texto).toContain("482 K");

    const porPagina = buscarNoAnexo([a], "o que diz na p. 120?");
    expect(porPagina[0]!.pagina).toBe(120);
  });

  it("buscarNoAnexo combina similaridade vetorial quando fornecida", () => {
    const doc = anexoDe({
      id: "a1",
      nome: "guia.pdf",
      tipo: "application/pdf",
      texto: "texto1 texto2",
      paginas: 2,
      paginasTexto: [
        { pagina: 1, texto: "Capítulo introdutório sobre conceitos básicos." },
        { pagina: 2, texto: "Detalhes experimentais do experimento principal." },
      ],
    });
    const hits = buscarNoAnexo([doc], "procedimento laboratorial", {
      scoresVetoriais: new Map([
        ["a1:0", 0.1],
        ["a1:1", 0.95],
      ]),
    });
    expect(hits[0]!.pagina).toBe(2);
  });
});

describe("#499 Parte 4 · detecção de páginas sem texto, figuras/tabelas e seleção visual", () => {
  it("paginasSemTextoDe identifica páginas sem texto útil e perguntaPedeVisaoPagina detecta gráficos/figuras", () => {
    const pags = [
      { pagina: 1, texto: "Página 1 com bastante conteúdo textual para análise de dados." },
      { pagina: 3, texto: "Página 3 com discussão detalhada dos resultados." },
    ];
    expect(paginasSemTextoDe(3, pags)).toEqual([2]);
    expect(perguntaPedeVisaoPagina("o que mostra o gráfico da p. 2?")).toBe(true);
    expect(perguntaPedeVisaoPagina("qual o autor do artigo?")).toBe(false);
  });

  it("paginasAlvoVisao prioriza página citada, páginas sem texto e relevância visual", () => {
    const a = anexoDe({
      id: "a1",
      nome: "ensaio.pdf",
      tipo: "application/pdf",
      texto: "p1",
      paginas: 5,
      paginasTexto: [
        { pagina: 1, texto: "Introdução ao tema." },
        { pagina: 4, texto: "Gráfico comparativo de vazão por hora." },
      ],
      paginasSemTexto: [2, 3],
      hash: "c".repeat(64),
    });
    expect(paginasAlvoVisao(a, "veja o gráfico da p. 4")).toEqual([4, 2, 3]);
    expect(paginasAlvoVisao(a, "leia as páginas escaneadas")).toEqual([2, 3, 1]);
  });
});

describe("integração #499 · recortes honestos", () => {
  const doc = () => ({
    ...anexoDe({ id: "a1", nome: "d", tipo: "application/pdf", texto: "z".repeat(5_000), paginas: 3, paginasTexto: [1, 2, 3].map((p) => ({ pagina: p, texto: `página ${p} ${"k".repeat(300)}` })) }),
  });
  it("ler a ÚLTIMA página não é rotulado de documento completo", () => {
    const t = trechoDoAnexo(doc(), { pagina: 3 });
    expect(t.fim).toBe(true);
    expect(claimDoTrecho(doc(), t)).not.toContain("documento completo");
  });
  it("o teto do modelo também DIMINUI o recorte (o local lê 16 mil)", () => {
    const a = anexoDe({ id: "a1", nome: "d", tipo: "", texto: "m".repeat(60_000) });
    expect(trechoDoAnexo(a, { maxChars: 16_000 }).texto).toHaveLength(16_000);
  });
  it("os pedaços da busca cobrem o texto todo, mesmo quando o corte recua até um espaço", () => {
    const texto = Array.from({ length: 60 }, (_, i) => `INI${i}_${"w".repeat(300)}_FIM${i}`).join(" ");
    const pedacos = chunksDoAnexo(anexoDe({ id: "a1", nome: "d", tipo: "", texto })).map((c) => c.texto);
    for (let i = 0; i < 60; i++) expect(pedacos.some((p) => p.includes(`_FIM${i}`)), String(i)).toBe(true);
    let fim = 0;
    for (const p of pedacos) { const at = texto.indexOf(p); expect(at).toBeLessThanOrEqual(fim + 1); fim = Math.max(fim, at + p.length); }
    expect(fim).toBe(texto.length);
  });
});
