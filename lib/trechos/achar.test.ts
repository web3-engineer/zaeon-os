import { describe, it, expect, vi } from "vitest";
import { acharTrechos, pedeTrechos, type Deps, type TrechoDoc } from "@/lib/trechos/achar";
import { comTrechos, blocoDosTrechos } from "@/lib/trechos/bloco";
import { folhasSemLugar, intercalar } from "@/lib/trechos/folhas";

const t = (id: string, doc: string, ordem: number, texto: string, pag = ordem + 1): TrechoDoc => ({
  trechoId: id, documentoId: doc, titulo: doc === "d1" ? "Apostila de Biologia" : "Livro de Química", texto,
  paginaIni: pag, paginaFim: pag, score: 1, similaridade: 0.8, porTexto: false, ordem,
});

const D1 = [
  t("a", "d1", 0, "Introdução à célula. A membrana plasmática controla o que entra e sai."),
  t("b", "d1", 1, "A fotossíntese ocorre nos cloroplastos, onde a clorofila absorve a luz solar."),
  t("c", "d1", 2, "Revisão: sem luz não há fotossíntese, e a planta passa a consumir suas reservas de amido."),
];
const D2 = [t("x", "d2", 0, "Combustão completa do metano libera CO2 e água.")];

function deps(over: Partial<Deps> = {}) {
  const llm = vi.fn(async (p: { fase: string; user: string }) => {
    if (p.fase === "plano") return JSON.stringify({ consultas: ["photosynthesis chloroplast"], termos: ["fotossint"], exaustivo: true });
    // o juiz: acha a citação exata em C(b), inventa uma paráfrase pra C(c), e aponta uma chave que não existe
    const chaves = [...p.user.matchAll(/\[(C\d+)\] ([^\n]+)\n([^\n]+)/g)].map((m) => ({ c: m[1], texto: m[3] }));
    const achados = chaves.flatMap(({ c, texto }) =>
      texto.includes("cloroplastos") ? [{ c, citacao: "A fotossíntese ocorre nos cloroplastos, onde a clorofila absorve a luz solar", motivo: "define onde ocorre", relevancia: 3 }]
        : texto.includes("sem luz") ? [{ c, citacao: "a planta para de crescer no escuro total", motivo: "inventada", relevancia: 2 }]
        : []);
    return JSON.stringify({ achados: [...achados, { c: "C99", citacao: "qualquer coisa longa demais", relevancia: 3 }] });
  });
  const d: Deps = {
    llm,
    buscar: async () => [D1[1]!, D2[0]!],
    lerDocumento: async (id) => (id === "d1" ? D1 : D2),
    ...over,
  };
  return { d, llm };
}

describe("a skill: pergunta em linguagem natural → passagens literais conferidas", () => {
  it("busca, varre o documento inteiro pelos termos, julga e só fica com o que está LETRA POR LETRA no documento", async () => {
    const { d } = deps();
    const r = await acharTrechos("ache todos os trechos da apostila sobre fotossíntese", d);
    expect(r.relatorio.exaustivo).toBe(true);
    expect(r.relatorio.varridos).toBe(4); // leu d1 e d2 inteiros
    expect(r.trechos).toHaveLength(1);
    expect(r.trechos[0]).toMatchObject({
      id: "T1", documentoId: "d1", titulo: "Apostila de Biologia", paginas: "2", relevancia: 3, motivo: "define onde ocorre",
      citacao: "A fotossíntese ocorre nos cloroplastos, onde a clorofila absorve a luz solar",
    });
    expect(r.relatorio.descartados).toBe(2); // a paráfrase e a chave inexistente
  });

  it("a varredura traz o trecho que a busca NÃO trouxe (o 'todas as vezes')", async () => {
    const vistos: string[] = [];
    const { d } = deps({
      llm: vi.fn(async (p: { fase: string; user: string }) => {
        if (p.fase === "plano") return JSON.stringify({ consultas: [], termos: ["fotossint"], exaustivo: true });
        vistos.push(p.user);
        return JSON.stringify({ achados: [] });
      }),
    });
    await acharTrechos("todas as vezes que fala de fotossíntese", d);
    expect(vistos.join("\n")).toContain("sem luz não há fotossíntese"); // trecho c: só a varredura acha
  });

  it("juiz fora do ar: reserva com a frase de mais termos (literal por construção, relevância 1)", async () => {
    const { d } = deps({
      llm: vi.fn(async (p: { fase: string }) => { if (p.fase === "plano") return JSON.stringify({ termos: ["clorofila"] }); throw new Error("503"); }),
    });
    const r = await acharTrechos("onde a apostila fala da clorofila?", d);
    expect(r.relatorio.reserva).toBe(true);
    expect(r.trechos[0]).toMatchObject({ relevancia: 1 });
    expect(r.trechos[0]!.citacao).toContain("clorofila absorve a luz");
  });

  it("juiz fora + TODAS as vezes: toda ocorrência entra, inclusive duas no MESMO pedaço (E2E nov/2026: p. 7 sumia)", async () => {
    const doc = [
      t("p1", "d1", 0, "O biofiltro de juncos é a segunda etapa do sistema e retém matéria orgânica dissolvida.", 3),
      { ...t("p2", "d1", 1, "A manutenção do biofiltro de juncos exige poda a cada três meses pelos alunos. Texto do meio sem o termo algum aqui. Na seca o biofiltro de juncos precisa de reserva mínima de água para as raízes.", 5), paginaFim: 7 },
    ];
    const { d } = deps({
      buscar: async () => doc, lerDocumento: async () => doc,
      llm: vi.fn(async (p: { fase: string }) => { if (p.fase === "plano") return JSON.stringify({ termos: ["biofiltro de juncos"], exaustivo: true }); throw new Error("503"); }),
    });
    const r = await acharTrechos("ache todas as vezes que a apostila fala do biofiltro de juncos", d);
    expect(r.relatorio.reserva).toBe(true);
    expect(r.trechos.filter((x) => x.citacao.includes("biofiltro de juncos"))).toHaveLength(3);
  });

  it("base vazia ou tudo falhando: lista vazia, nunca exceção", async () => {
    const { d } = deps({ buscar: async () => { throw new Error("pg fora"); } });
    expect((await acharTrechos("onde fala de x?", d)).trechos).toEqual([]);
    expect((await acharTrechos("   ", d)).trechos).toEqual([]);
  });
});

describe("gatilho do turno", () => {
  it.each([
    "ache todos os trechos da minha apostila sobre mitose",
    "onde o livro fala de entropia?",
    "em que página aparece a definição de derivada?",
    "segundo o material, quais são as fases da mitose?",
    "o que o texto diz sobre a revolução francesa?",
    "mostre no meu pdf as partes sobre juros compostos",
    "todas as vezes que o autor cita Kant",
  ])("pede trechos: %s", (p) => expect(pedeTrechos(p)).toBe(true));
  it.each(["o que é mitose?", "me explica derivada", "crie um artigo sobre CRISPR", "oi"])("não pede: %s", (p) => expect(pedeTrechos(p)).toBe(false));
});

describe("no harness: marcadores viram âncoras e o texto sai limpo", () => {
  const trechos = [
    { id: "T1", documentoId: "d1", titulo: "Apostila", paginas: "2", citacao: "c1", relevancia: 3 as const },
    { id: "T2", documentoId: "d1", titulo: "Apostila", paginas: "3", citacao: "c2", relevancia: 2 as const },
  ];
  it("o bloco do prompt lista as chaves e a regra do marcador", () => {
    const b = blocoDosTrechos(trechos);
    expect(b).toContain("[[T1]] Apostila, p. 2 — «c1»");
    expect(b).toMatch(/SOZINHO numa linha/);
    expect(blocoDosTrechos([])).toBe("");
  });
  it("comTrechos: âncora por campo e parágrafo; trecho não marcado fica sem âncora (vai pro fim)", () => {
    const a = comTrechos({ nucleo: "Resposta direta.\n\n[[T2]]", desenvolvimento: "Explicação.\n\n[[T1]]\n\n[[T7]]" }, trechos);
    expect(a.nucleo).toBe("Resposta direta.");
    expect(a.desenvolvimento).toBe("Explicação.");
    expect(a.trechos!.find((x) => x.id === "T2")!.ancora).toEqual({ campo: "nucleo", paragrafo: 0 });
    expect(a.trechos!.find((x) => x.id === "T1")!.ancora).toEqual({ campo: "desenvolvimento", paragrafo: 0 });
    const sem = comTrechos({ nucleo: "Sem marcador nenhum." }, trechos);
    expect(folhasSemLugar(sem).map((x) => x.id)).toEqual(["T1", "T2"]);
  });
  it("o cliente intercala texto e folhas com a MESMA contagem de parágrafos; folha espera o parágrafo terminar", () => {
    const a = comTrechos({ nucleo: "P0.\n\n[[T1]]\n\nP1.\n\nP2.\n\n[[T2]]" }, trechos);
    const ped = intercalar(a.nucleo, "nucleo", a.trechos!);
    expect(ped.map((p) => (p.tipo === "md" ? p.md : p.trechos.map((x) => x.id).join()))).toEqual(["P0.", "T1", "P1.\n\nP2.", "T2"]);
    const digitando = intercalar("P0.\n\nP1", "nucleo", a.trechos!, false);
    expect(digitando.map((p) => p.tipo)).toEqual(["md", "folhas", "md"]); // T1 já pode (P0 terminou)
    expect(intercalar("P0", "nucleo", a.trechos!, false).map((p) => p.tipo)).toEqual(["md"]); // P0 ainda sendo escrito
  });
});

describe("anexo do chat na skill", () => {
  const texto = [
    "Capítulo 1. A célula é a unidade básica da vida e todas as funções dependem dela.",
    "Capítulo 2. A fotossíntese ocorre nos cloroplastos e libera oxigênio a partir da água.",
    "Capítulo 3. A respiração celular acontece nas mitocôndrias e produz ATP.",
  ].join("\n\n".repeat(1)) + "\n\n" + "Texto de enchimento sobre outros assuntos. ".repeat(60);
  const marcas: Array<[number, number]> = [[0, 1], [texto.indexOf("Capítulo 2"), 2], [texto.indexOf("Capítulo 3"), 3]];

  it("pedaços do anexo carregam a página (e 0 quando não há paginação)", async () => {
    const { pedacosDoAnexo } = await import("@/lib/trechos/achar");
    const p = pedacosDoAnexo({ id: "a1", nome: "apostila.pdf", texto, marcasDePagina: marcas }, 120);
    expect(p[0]).toMatchObject({ documentoId: "anexo:a1", titulo: "apostila.pdf", paginaIni: 1 });
    expect(p.find((x) => x.texto.includes("fotossíntese"))!.paginaIni).toBe(2);
    expect(pedacosDoAnexo({ id: "a2", nome: "x.docx", texto: "a ".repeat(50) })[0]!.paginaIni).toBe(0);
  });

  it("acha no anexo mesmo SEM base, com a página certa, e nunca tenta varrer o anexo no banco", async () => {
    const lerDocumento = vi.fn(async () => []);
    const llm = vi.fn(async (p: { fase: string; user: string }) => {
      if (p.fase === "plano") return JSON.stringify({ termos: ["fotossint"] });
      const c = p.user.match(/\[(C\d+)\] apostila\.pdf/)?.[1];
      return JSON.stringify({ achados: c ? [{ c, citacao: "A fotossíntese ocorre nos cloroplastos e libera oxigênio a partir da água", relevancia: 3 }] : [] });
    });
    const r = await acharTrechos("onde o pdf fala de fotossíntese?", {
      llm, buscar: async () => [], lerDocumento, anexos: [{ id: "a1", nome: "apostila.pdf", texto, marcasDePagina: marcas }],
    });
    expect(r.trechos).toHaveLength(1);
    expect(r.trechos[0]).toMatchObject({ documentoId: "anexo:a1", titulo: "apostila.pdf", paginas: "2", relevancia: 3 });
    expect(lerDocumento).not.toHaveBeenCalled();
  });
});

describe("o caminho do pedaço indexado não é texto do documento (E2E nov/2026)", () => {
  it("semCabecalho tira 'Título › Seção' e desloca a página junto", async () => {
    const { semCabecalho } = await import("@/lib/trechos/achar");
    const texto = "Artigo X › O Sistema Tapiri:\n\nFrase da p. 4.\n\nO consumo caiu 62% no primeiro ano.";
    const pos62 = texto.indexOf("O consumo");
    const t = semCabecalho({ trechoId: "a", documentoId: "d", titulo: "Artigo X", texto, paginaIni: 4, paginaFim: 6, score: 0, similaridade: null, porTexto: true,
      paginaEm: (i: number) => (i >= pos62 ? 6 : 4) } as any);
    expect(t.texto.startsWith("Frase da p. 4.")).toBe(true);
    expect(t.paginaEm!(t.texto.indexOf("O consumo"))).toBe(6);
  });
  it("texto que não começa pelo título (anexo) fica intacto", async () => {
    const { semCabecalho } = await import("@/lib/trechos/achar");
    const t = { trechoId: "a", documentoId: "d", titulo: "Outro", texto: "Linha um\n\nLinha dois", paginaIni: 1, paginaFim: 1, score: 0, similaridade: null, porTexto: true } as any;
    expect(semCabecalho(t)).toBe(t);
  });

  it("#499 Parte 5 · anexo com blocos (bbox) propaga bbox para o TrechoEmPapel verificado e flag nasce ligada", async () => {
    const { trechosEmPapelLigado } = await import("@/lib/trechos/server");
    expect(trechosEmPapelLigado({})).toBe(true);
    expect(trechosEmPapelLigado({ TRECHOS_EM_PAPEL: "0" })).toBe(false);

    const textoDoc = "Capítulo 1. Introdução à célula.\n\nCapítulo 2. A fotossíntese ocorre nos cloroplastos e libera oxigênio a partir da água.";
    const marcasDoc: Array<[number, number]> = [[0, 1], [textoDoc.indexOf("Capítulo 2"), 2]];
    const llm = vi.fn(async (p: { fase: string; user: string }) => {
      if (p.fase === "plano") return JSON.stringify({ termos: ["clorofila"] });
      const c = p.user.match(/\[(C\d+)\] apostila\.pdf/)?.[1];
      return JSON.stringify({
        achados: c ? [{ c, citacao: "A fotossíntese ocorre nos cloroplastos e libera oxigênio a partir da água", relevancia: 3 }] : [],
      });
    });
    const r = await acharTrechos("fotossíntese", {
      llm,
      buscar: async () => [],
      anexos: [{
        id: "a1",
        nome: "apostila.pdf",
        texto: textoDoc,
        marcasDePagina: marcasDoc,
        blocos: [
          { page: 2, bbox: [72, 310, 520, 345], text: "Capítulo 2. A fotossíntese ocorre nos cloroplastos e libera oxigênio a partir da água." },
        ],
      }],
    });
    expect(r.trechos).toHaveLength(1);
    expect(r.trechos[0]!.paginas).toBe("2");
    expect(r.trechos[0]!.bbox).toEqual([72, 310, 520, 345]);
  });
});
