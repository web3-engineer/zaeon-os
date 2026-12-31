import { describe, expect, it, vi } from "vitest";
import type { GenJson } from "@/lib/map/gatekeeper";
import { areaDaLicao } from "./area";
import { semPontoNaResposta, acharTrecho, entregaResposta, escolherVisuais, fluxoEmMermaid, fontesDeVisual, linhaEmMermaid, promptDosVisuais, type FontesDeVisual } from "./visual";

const TEXTO = "## A valva\n\nA valva mitral separa o átrio esquerdo do ventrículo esquerdo e impede a volta do sangue.\n\n## O ciclo\n\nQuando o ventrículo se contrai, a pressão sobe e a valva se fecha. Harvey descreveu a circulação em 1628.";
const QUIZ = [
  { pergunta: "O que a valva impede?", opcoes: ["A volta do sangue", "A entrada de ar"], certa: 0 },
  { pergunta: "Quando ela se fecha?", opcoes: ["Na contração", "No repouso"], certa: 0 },
];
const FLUXO = { tipo: "fluxo", titulo: "O caminho", trecho: "Quando o ventrículo se contrai, a pressão sobe", perguntas: [2],
  nos: [{ id: "a", texto: "Átrio" }, { id: "b", texto: 'Valva "mitral" [M]' }, { id: "c", texto: "Ventrículo" }], ligacoes: [{ de: "a", para: "b" }, { de: "b", para: "c", texto: "abre; %%{init}%%" }] };
const VALVA = { tipo: "anatomia", titulo: "A valva mitral", termo: "mitral valve", nome: "valva mitral", trecho: "A valva mitral separa o átrio esquerdo", perguntas: [1] };
const fontes: FontesDeVisual = { anatomia: vi.fn(async (_t: string, nome: string) => ({ ok: true as const, naTela: nome, conteudo: `{"n":"${nome}"}`, semNome: "{}" })) };
const pedir = (respostas: unknown[], o: Partial<Parameters<typeof escolherVisuais>[0]> = {}) => {
  // a revisão tem fila própria; sem nada nela, está tudo certo
  const revisoes: unknown[] = [];
  const gen = vi.fn(async (_s: string, _u: string) => { const r = respostas.shift(); if (r instanceof Error) throw r; return r ?? {}; });
  const revisar = vi.fn(async (_u: string) => revisoes.shift() ?? { problemas: [] });
  const os2 = async (s: string, u: string) => (s.includes("revisor") ? revisar(u) : gen(s, u));
  return { gen, revisar, revisoes, r: escolherVisuais({ gen: os2 as unknown as GenJson, titulo: "Valva mitral", estudo: "Coração", texto: TEXTO, quiz: QUIZ, area: "corpo", fontes, ...o }) };
};

describe("escolherVisuais", () => {
  it("cada visual sai com o lugar no texto e as perguntas que explica; tudo coberto = uma chamada só", async () => {
    const { gen, r } = pedir([{ visuais: [VALVA, FLUXO] }]);
    expect(await r).toEqual([
      { nome: "A valva mitral", tipo: "imagem", conteudo: `{"n":"valva mitral"}`, ref: { kind: "anatomia", trecho: VALVA.trecho, perguntas: [QUIZ[0].pergunta] } },
      { nome: "O caminho", tipo: "diagrama", conteudo: expect.stringContaining("```mermaid\nflowchart TD\n"), ref: { trecho: FLUXO.trecho, perguntas: [QUIZ[1].pergunta] } },
    ]);
    expect(gen).toHaveBeenCalledTimes(1);
  });
  it("o que não abre volta uma vez com o motivo, sem repetir os prontos; pergunta sem visual também volta", async () => {
    const { gen, r } = pedir([{ visuais: [VALVA, { tipo: "grafico", titulo: "Pressão", dados: { funcoes: ["pressao(t)"] }, perguntas: [2] }] }, { visuais: [FLUXO] }]);
    expect((await r).map((v) => v.nome)).toEqual(["A valva mitral", "O caminho"]);
    const recado = (gen.mock.calls[1] as unknown[])[1] as string;
    expect(recado).toContain('"Pressão": não entendi');
    expect(recado).toContain("ainda sem visual: pergunta 2");
    expect(recado).toContain('não repita: "A valva mitral"');
  });
  it("o nome da estrutura é a resposta: na pergunta ela aparece sem o nome; no texto, com ele", async () => {
    const quiz = [{ pergunta: "Que valva fica à esquerda?", opcoes: ["Valva mitral", "Valva tricúspide"], certa: 0 }, QUIZ[1]];
    const { r } = pedir([{ visuais: [VALVA, FLUXO] }], { quiz });
    expect((await r).slice(0, 2)).toEqual([
      { nome: "A valva mitral", tipo: "imagem", conteudo: `{"n":"valva mitral"}`, ref: { kind: "anatomia", trecho: VALVA.trecho } },
      { nome: "Observe em 3D", tipo: "imagem", conteudo: "{}", ref: { kind: "anatomia", perguntas: [quiz[0].pergunta] } },
    ]);
  });
  it("a conta que resolve a pergunta volta; a que usa outros números fica", async () => {
    const quiz = [{ pergunta: "Se r = 3t², qual é v?", opcoes: ["6t", "9t", "3t"], certa: 0 }];
    const conta = (latex: string) => ({ tipo: "conta", titulo: "A derivada", trecho: VALVA.trecho, perguntas: [1], dados: [{ passo: 1, latex: "v = r'", explicacao: "derive" }, { passo: 2, latex, explicacao: "o resultado" }] });
    const { gen, r } = pedir([{ visuais: [conta("v = 6t\\,\\text{m/s}")] }, { visuais: [conta("v = 10t")] }], { quiz, area: "geral" });
    expect((await r).map((v) => v.ref.perguntas)).toContainEqual([quiz[0].pergunta]);
    expect(gen.mock.calls[1][1]).toContain("entrega a resposta da pergunta 1");
  });
  it("a revisão derruba o visual errado e o motivo volta para o modelo; o 3D da fonte não passa por ela", async () => {
    const x = pedir([{ visuais: [VALVA, FLUXO] }, { visuais: [{ ...FLUXO, titulo: "Certo", ligacoes: [...FLUXO.ligacoes].reverse(), nos: [...FLUXO.nos].reverse() }] }]);
    x.revisoes.push({ problemas: [{ n: 1, motivo: "a seta está ao contrário" }] });
    expect((await x.r).map((v) => v.nome)).toEqual(["A valva mitral", "Certo"]);
    expect(x.revisar.mock.calls[0][0]).not.toContain("1. A valva mitral\n");
    expect(x.gen.mock.calls[1][1]).toContain("a seta está ao contrário");
  });
  it("lição de corpo sem nenhum 3D é cobrada", async () => {
    const x = pedir([{ visuais: [{ ...FLUXO, perguntas: [1, 2] }] }, { visuais: [VALVA] }]);
    expect((await x.r).map((v) => v.nome)).toEqual(["O caminho", "A valva mitral"]);
    expect(x.gen.mock.calls[1][1]).toContain("ainda não mostra uma estrutura do corpo em 3D");
  });
  it("o modelo não acertou o 3D em nenhuma das vezes: entra a estrutura mais citada, no lugar dela no texto", async () => {
    const noAtlas = () => [{ termo: "mitral valve", nome: "valva mitral", trecho: "a valva mitral separa o atrio" }];
    const x = pedir([{ visuais: [{ ...FLUXO, perguntas: [1, 2] }] }, {}], { fontes: { ...fontes, noAtlas } });
    const r = await x.r;
    expect(r.map((v) => v.nome)).toEqual(["Valva mitral", "O caminho"]);
    expect(r[0].ref).toEqual({ kind: "anatomia", trecho: "a valva mitral separa o atrio" });
    expect(x.gen.mock.calls[0][1]).toContain("mitral valve (valva mitral)");
  });
  it("a mesma estrutura duas vezes entra uma vez só", async () => {
    expect((await pedir([{ visuais: [VALVA, { ...VALVA, titulo: "De novo", explica: "outra frase" }, FLUXO] }]).r).map((v) => v.nome)).toEqual(["A valva mitral", "O caminho"]);
  });
  it("trecho inventado sai; gráfico com números inventados não passa; peça não é oferecida sem o kernel", async () => {
    const { gen, r } = pedir([{ visuais: [{ ...VALVA, trecho: "uma frase que não está na lição", perguntas: [1, 2] }, { tipo: "grafico", titulo: "Casos", dados: { tipo: "barras", rotulos: ["a", "b"], valores: [1, 2], series: [{ nome: "s", valores: [1, 2] }], fonte: "eu" } }] }]);
    expect((await r)[0].ref).toEqual({ kind: "anatomia", perguntas: QUIZ.map((q) => q.pergunta) });
    expect((gen.mock.calls[0] as unknown[])[0]).not.toContain('"tipo":"peca"');
  });
  it("nada serviu, ou o modelo caiu: fica o desenho da lição, ou o mapa das partes; nunca vazio", async () => {
    expect((await pedir([new Error("caiu"), new Error("caiu")], { diagrama: "flowchart LR\n  A --> B" }).r)[0].conteudo).toContain("A --> B");
    const mapa = (await pedir([{}, { visuais: "x" }]).r)[0];
    expect(mapa).toMatchObject({ nome: "Mapa da lição", tipo: "diagrama" });
    expect(mapa.conteudo).toContain('["O ciclo"]');
  });
  it("na engenharia reversa: só fluxo e código, no máximo 2, e sem cobrar uma imagem por pergunta", async () => {
    const codigo = { tipo: "codigo", titulo: "A comparação", trecho: VALVA.trecho, dados: { lang: "asm", codigo: "cmp eax, 5\njne 0x10", passos: [{ linhas: [1], explica: "compara" }, { linhas: [2], explica: "desvia" }] } };
    const { gen, r } = pedir([{ visuais: [VALVA, codigo, FLUXO, { ...FLUXO, titulo: "Outro", nos: [...FLUXO.nos.slice(0, 2), { id: "c", texto: "Fim" }] }] }], { area: "reversa" });
    expect((await r).map((v) => v.nome)).toEqual(["A comparação", "O caminho"]);
    expect(gen).toHaveBeenCalledTimes(1);
    expect((gen.mock.calls[0] as unknown[])[0]).toContain("Ghidra");
  });
});

describe("entregaResposta", () => {
  const q = (certa: string, ...erradas: string[]) => ({ pergunta: "Qual válvula?", opcoes: [certa, ...erradas], certa: 0 });
  it.each([
    ["Válvula mitral entre AE e VE", q("Válvula mitral", "Válvula aórtica"), true],
    ["Válvula mitral ou aórtica", q("Válvula mitral", "Válvula aórtica"), false],
    ["Válvula em destaque", q("Válvula mitral", "Válvula aórtica"), false],
    ["α ≈ 0.94", q("≈ 0,94 (94)", "≈ 0,01"), false],
    ["α ≈ 0.94 ou 94", q("≈ 0,94 (94)", "≈ 0,01"), true],
  ])("%s", (escrito, pergunta, da) => { expect(entregaResposta(escrito, pergunta)).toBe(da); });
  it("o trecho com uma palavra trocada ainda acha o lugar; inventado, não", () => {
    expect(acharTrecho(TEXTO, "a valva mitral separa o átrio direito")).toBe("a valva mitral separa o atrio");
    expect(acharTrecho(TEXTO, "nada disto está escrito aqui")).toBeUndefined();
  });
});

describe("os diagramas são montados aqui", () => {
  it("texto do modelo nunca vira sintaxe", () => {
    const r = fluxoEmMermaid(FLUXO);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.mermaid).toContain(`n1["Valva 'mitral' M"]`);
    expect(r.mermaid).not.toMatch(/%%\s*\{|;/);
  });
  it("maior e menor viram palavras em vez de sumir", () => {
    const r = fluxoEmMermaid({ ...FLUXO, nos: [{ id: "a", texto: "pressão > aorta" }, { id: "b", texto: "A -> B" }, { id: "c", texto: "x <= 3" }] });
    expect(r.ok && r.mermaid).toMatch(/pressão maior que aorta[\s\S]*A → B[\s\S]*x menor ou igual a 3/);
  });
  it("seta para caixa que não existe, caixa solta e data fora da lição não passam", () => {
    expect(fluxoEmMermaid({ ...FLUXO, ligacoes: [{ de: "a", para: "z" }] })).toMatchObject({ ok: false });
    expect(fluxoEmMermaid({ ...FLUXO, ligacoes: [{ de: "a", para: "b" }] })).toMatchObject({ ok: false, motivo: expect.stringContaining("Ventrículo") });
    const ev = (q: string) => ({ eventos: [{ quando: q, texto: "Harvey" }, { quando: "Depois", texto: "b" }, { quando: "Hoje", texto: "c" }] });
    expect(linhaEmMermaid(ev("1628"), TEXTO).ok).toBe(true);
    expect(linhaEmMermaid(ev("1700"), TEXTO)).toMatchObject({ ok: false, motivo: expect.stringContaining("1700") });
  });
});

describe("a fonte da anatomia (o atlas de verdade)", () => {
  it("acha a estrutura pedida, com o nome em português; recusa a parecida e o sistema inteiro", async () => {
    const f = await fontesDeVisual("u1");
    const femur = await f.anatomia!("femur", "fêmur", "Olhe a cabeça do osso.");
    expect(femur).toMatchObject({ ok: true });
    expect(JSON.parse((femur as { conteudo: string }).conteudo)).toMatchObject({ conceito: { nome: "femur" }, nomeNaTela: "fêmur", explicacao: "Olhe a cabeça do osso.", estado: { isolate: true } });
    for (const t of ["neuron", "knee joint", "human body", "thorax"]) expect(await f.anatomia!(t, "", ""), t).toMatchObject({ ok: false });
  });
});

describe("o gráfico não marca a resposta", () => {
  const g = (d: unknown) => "```grafico\n" + JSON.stringify(d) + "\n```";
  const d = { funcoes: [{ expr: "x+3", rotulo: "f" }], x: [-5, 5], pontos: [{ x: 3, y: 6, rotulo: "buraco" }, { x: 0, y: 3, rotulo: "corte" }] };
  it("o ponto em cima do valor certo sai; os outros e o resto do gráfico ficam", () => {
    expect(semPontoNaResposta(g(d), ["6"])).toBe(g({ ...d, pontos: [d.pontos[1]] }));
    expect(semPontoNaResposta(g(d), ["contínua em a"])).toBe(g(d));
    expect(semPontoNaResposta("```mermaid\nx\n```", ["6"])).toBe("```mermaid\nx\n```");
  });
});

describe("o que o atlas tem da lição", () => {
  it("acha as estruturas citadas, com o lado, da mais citada para a menos; classe solta (veia, osso) não entra", async () => {
    const f = await fontesDeVisual("u1");
    const r = f.noAtlas!("O coração fica no mediastino. O coração bombeia. O ventrículo esquerdo é forte. As veias e os ossos não contam. A liberdade também não.", "O coração por fora");
    expect(r.map((x) => [x.termo, x.nome])).toEqual([["heart", "coração"], ["left ventricle", "ventrículo (lado esquerdo)"]]);
    expect(r[0].trecho).toBe("coracao fica no mediastino o coracao bombeia");
  });
});

describe("areaDaLicao", () => {
  it.each([
    ["Derivadas e a reta tangente", "Cálculo I", "matematica"], ["Movimento uniforme", "Física básica", "fisica"], ["Lendo a função main no Ghidra", "Segurança em C", "reversa"],
    ["Engenharia reversa de um crackme", "Python para segurança", "reversa"], ["Recursão", "Python", "codigo"], ["A valva mitral", "Anatomia do coração", "corpo"],
    ["Ligações covalentes", "Química orgânica", "quimica"], ["Trem de engrenagens", "Máquinas", "maquinas"], ["Origami", "Papel", "geral"],
  ])("%s (%s) → %s", (l, e, area) => { expect(areaDaLicao(l, e)).toBe(area); });
  it("cada área começa pelo visual que combina com ela", () => {
    const comeca = (a: Parameters<typeof promptDosVisuais>[0]) => promptDosVisuais(a, fontes).split("(comece por eles):\n- ")[1].split(" ")[0];
    expect([comeca("corpo"), comeca("fisica"), comeca("matematica"), comeca("codigo")]).toEqual(["anatomia", "simulacao", "grafico", "codigo"]);
  });
});

describe("a montagem de eletrônica (ESTUDO_MONTAGEM)", () => {
  const LED_TXT = "## O circuito\n\nNo Arduino, o pino 13 passa por um resistor de 220 ohms e chega ao anodo do LED. O catodo do LED volta para o GND com um jumper.\n\n## O programa\n\nO programa liga e desliga o pino 13 a cada segundo.";
  const LED_QUIZ = [{ pergunta: "Para que serve o resistor?", opcoes: ["Limitar a corrente", "Aumentar a tensão"], certa: 0 }];
  const BANCADA = { tipo: "montagem", titulo: "A bancada", trecho: "o pino 13 passa por um resistor de 220 ohms", perguntas: [1], explica: "Siga o fio amarelo.",
    pecas: [{ id: "uno", tipo: "arduino-uno" }, { id: "r1", tipo: "resistor", valor: 220 }, { id: "led1", tipo: "led", cor: "vermelho" }],
    ligacoes: [{ de: "uno:13", para: "r1:1" }, { de: "r1:2", para: "led1:A" }, { de: "led1:C", para: "uno:GND" }],
    passos: [{ trecho: "passa por um resistor de 220 ohms", pecas: ["r1", "led1", "fantasma"] }, { trecho: "isto não está na lição de jeito nenhum", pecas: ["r1"] }] };
  const noLed = (respostas: unknown[], fontes: FontesDeVisual, texto = LED_TXT, titulo = "Piscar um LED com Arduino") => pedir(respostas, { titulo, estudo: "Arduino na prática", texto, quiz: LED_QUIZ, area: "codigo", fontes });

  it("a lição monta um circuito: o tipo é oferecido na frente, com o catálogo, e a bancada é gravada conferida", async () => {
    const { gen, r } = noLed([{ visuais: [BANCADA] }], { montagem: true });
    const [v] = await r;
    expect(String(gen.mock.calls[0]?.[0])).toMatch(/comece por eles\):\n- montagem \(/);
    expect(String(gen.mock.calls[0]?.[1])).toContain("O CATÁLOGO DE PEÇAS");
    expect(v).toMatchObject({ nome: "A bancada", tipo: "imagem", ref: { kind: "montagem", perguntas: [LED_QUIZ[0].pergunta] } });
    const d = JSON.parse(v.conteudo!);
    expect(d.pecas.map((p: { id: string }) => p.id)).toEqual(["uno", "r1", "led1"]);
    expect(d.ligacoes[2]).toEqual({ de: "led1:C", para: "uno:GND.1", cor: "#3a3f47" });
    expect(d.passos).toEqual([{ trecho: "passa por um resistor de 220 ohms", pecas: ["r1", "led1"] }]);
  });
  it("montagem com pino que não existe volta com o motivo e a lista de pinos", async () => {
    const { gen, r } = noLed([{ visuais: [{ ...BANCADA, ligacoes: [{ de: "uno:D99", para: "r1:1" }] }] }, { visuais: [BANCADA] }], { montagem: true });
    expect((await r)[0].ref.kind).toBe("montagem");
    expect(String(gen.mock.calls[2]?.[1] ?? gen.mock.calls[1]?.[1])).toContain('não tem o pino "D99"');
  });
  it("com a chave desligada, ou em lição que não monta circuito, o tipo nem aparece e é recusado", async () => {
    const desligada = noLed([{ visuais: [BANCADA] }, { visuais: [] }], {});
    await desligada.r;
    expect(String(desligada.gen.mock.calls[0]?.[0])).not.toContain("montagem (");
    expect(String(desligada.gen.mock.calls[0]?.[1])).not.toContain("O CATÁLOGO DE PEÇAS");
    const historia = noLed([{ visuais: [BANCADA] }, { visuais: [] }], { montagem: true }, "## A origem\n\nO Arduino nasceu em 2005 na Itália, numa escola de design, para estudantes que não eram engenheiros.", "A história do Arduino");
    expect((await historia.r).some((x) => x.ref.kind === "montagem")).toBe(false);
    expect(String(historia.gen.mock.calls[0]?.[0])).not.toContain("- montagem (");
  });
});

describe("a ilustração do acervo (ESTUDO_ILUSTRAR)", () => {
  const RIM_TXT = "## O rim\n\nO rim filtra o sangue no córtex, a camada de fora do órgão.\n\n## A saída\n\nA urina pinga gota a gota na pelve renal e segue pelo ureter.";
  const RIM_QUIZ = [{ pergunta: "Onde o sangue é filtrado?", opcoes: ["No córtex", "Na pelve renal"], certa: 0 }];
  const PECAS = [{ id: "rind", nome: "Córtex" }, { id: "way-out", nome: "Pelve renal" }];
  const comAcervo = (cita = true): FontesDeVisual => ({
    noAcervo: () => (cita ? [{ termo: "kidney", nome: "rim", pecas: PECAS }] : []),
    ilustracao: vi.fn(async (termo: string) => (termo === "kidney" || termo === "heart" ? { ok: true as const, dados: { chave: termo === "kidney" ? "rim" : "coracao", nome: "x", camadas: 4, pecas: PECAS } } : { ok: false as const, motivo: "não tem" })),
  });
  const DESENHO = { tipo: "ilustracao", titulo: "O rim por dentro", termo: "kidney", nome: "rim", explica: "Veja as camadas.", perguntas: [1],
    momentos: [{ trecho: "filtra o sangue no córtex, a camada", peca: "rind" }, { trecho: "pinga gota a gota na pelve renal", peca: "nao-existe" }, { trecho: "isto não está na lição de jeito nenhum", peca: "rind" }] };
  const noRim = (respostas: unknown[], f: FontesDeVisual, area: Parameters<typeof escolherVisuais>[0]["area"] = "corpo") => pedir(respostas, { titulo: "O rim", estudo: "Sistema urinário", texto: RIM_TXT, quiz: RIM_QUIZ, area, fontes: f });

  it("o modelo escolhe o desenho: os momentos ficam presos ao texto e só com peça que existe", async () => {
    const [v] = await noRim([{ visuais: [DESENHO] }], comAcervo()).r;
    expect(v).toMatchObject({ nome: "O rim por dentro", tipo: "imagem", ref: { kind: "ilustracao", perguntas: [RIM_QUIZ[0].pergunta] } });
    expect(JSON.parse(v.conteudo!)).toEqual({ chave: "rim", nome: "O rim por dentro", camadas: 4, pecas: PECAS, explica: "Veja as camadas.",
      momentos: [{ trecho: DESENHO.momentos[0].trecho, estado: { corte: 1, foco: "rind" } }, { trecho: DESENHO.momentos[1].trecho, estado: { corte: 1 } }] });
  });
  it("a lição fala da coisa e o modelo não escolheu o desenho: ele entra na frente assim mesmo", async () => {
    const fluxo = { ...FLUXO, trecho: "A urina pinga gota a gota na pelve renal", perguntas: [1], nos: [{ id: "a", texto: "Sangue" }, { id: "b", texto: "Filtro" }, { id: "c", texto: "Urina" }], ligacoes: [{ de: "a", para: "b" }, { de: "b", para: "c" }] };
    const r = await noRim([{ visuais: [fluxo] }], comAcervo()).r;
    expect(r.map((x) => x.ref.kind ?? x.tipo)).toEqual(["ilustracao", "diagrama"]);
    expect(r[0].nome).toBe("Rim por dentro");
  });
  it("desenho do acervo de que a lição não fala é recusado, com o motivo", async () => {
    const { gen, r } = noRim([{ visuais: [{ ...DESENHO, termo: "heart" }] }, { visuais: [] }], comAcervo());
    expect((await r)[0].ref.kind).toBe("ilustracao"); // entra o da lição
    expect(String(gen.mock.calls[1]?.[1])).toContain('a lição não fala de "heart"');
  });
  it("sem nada do acervo na lição o tipo nem é oferecido; na engenharia reversa, nunca", async () => {
    expect(promptDosVisuais("corpo", comAcervo(), false)).not.toContain('"tipo":"ilustracao"');
    expect(promptDosVisuais("corpo", comAcervo(), true).split("(comece por eles):\n- ")[1].split(" ")[0]).toBe("ilustracao");
    expect(promptDosVisuais("corpo", comAcervo(), true)).toContain("Como escolher");
    expect(promptDosVisuais("corpo", fontes)).not.toContain("Como escolher");
    const r = await noRim([{ visuais: [DESENHO] }], comAcervo(), "reversa").r;
    expect(r.some((x) => x.ref.kind === "ilustracao")).toBe(false);
  });
});

describe("cena: o modelo 3D sob medida no painel da lição (ESTUDO_VISUAL3D)", () => {
  const forma = { tipo: "esfera" as const, em: [0, 0, 0] as [number, number, number], gira: [0, 0, 0] as [number, number, number], tam: [1, 1, 1] as [number, number, number], pontos: [], cor: "#c0392b", brilho: 0, espelha: false };
  const CENA = { titulo: "Flor em corte", resumo: "Gire e toque.", vistas: [{ id: "fora", nome: "Por fora" }],
    partes: [{ id: "petala", nome: "Pétala", texto: "Atrai o polinizador.", vista: "fora", formas: [forma] }, { id: "estame", nome: "Estame", texto: "Produz o pólen.", vista: "fora", formas: [forma] }, { id: "ovario", nome: "Ovário", texto: "Guarda os óvulos.", vista: "fora", formas: [forma] }] };
  const TEXTO_FLOR = "## A flor\n\nA pétala atrai o polinizador e o estame produz o pólen que chega ao ovário da flor.\n\n## O fruto\n\nDepois da fecundação, o ovário cresce e vira o fruto que protege as sementes.";
  const QUIZ_FLOR = [{ pergunta: "O que o estame produz?", opcoes: ["Pólen", "Néctar"], certa: 0 }];
  const PEDIDA = { tipo: "cena", titulo: "A flor por dentro", termo: "flor de angiosperma em corte", partes: ["pétala", "estame", "ovário"], trecho: "A pétala atrai o polinizador e o estame", perguntas: [1] };
  const comCena = (cena: FontesDeVisual["cena"]) => ({ titulo: "A flor", estudo: "Botânica", texto: TEXTO_FLOR, quiz: QUIZ_FLOR, area: "geral" as const, fontes: { cena } });

  it("sem a fonte o tipo nem é oferecido; com ela entra na lista, com a regra de quando usar", () => {
    expect(promptDosVisuais("geral", {})).not.toContain('"tipo":"cena"');
    const com = promptDosVisuais("geral", { cena: async () => null });
    expect(com).toContain('"tipo":"cena"');
    expect(com).toContain("No máximo UMA por lição");
    expect(promptDosVisuais("reversa", { cena: async () => null })).not.toContain('"tipo":"cena"');
  });
  it("o modelo pede a cena: a fonte recebe o que modelar, as partes e a lição; o arquivo guarda a descrição (kind cena3d)", async () => {
    const cena = vi.fn(async () => CENA);
    const { r, revisar } = pedir([{ visuais: [PEDIDA] }], comCena(cena));
    expect(await r).toEqual([{ nome: "A flor por dentro", tipo: "imagem", conteudo: JSON.stringify(CENA), ref: { kind: "cena3d", trecho: PEDIDA.trecho, perguntas: [QUIZ_FLOR[0].pergunta] } }]);
    expect(cena).toHaveBeenCalledWith({ oQue: "flor de angiosperma em corte", partes: ["pétala", "estame", "ovário"], licao: "A flor", estudo: "Botânica", texto: TEXTO_FLOR });
    // o revisor lê os nomes e os textos das partes, não as coordenadas
    const lido = (revisar.mock.calls[0] as unknown[])[0] as string;
    expect(lido).toContain("Estame: Produz o pólen.");
    expect(lido).not.toContain('"formas"');
  });
  it("uma cena por lição: a segunda pedida volta na hora com o motivo, sem chamar a fonte de novo", async () => {
    const cena = vi.fn(async () => CENA);
    const { gen, r } = pedir([{ visuais: [PEDIDA, { ...PEDIDA, titulo: "Outra flor", perguntas: [] }] }, { visuais: [] }], comCena(cena));
    expect((await r).map((v) => v.nome)).toEqual(["A flor por dentro"]);
    expect(cena).toHaveBeenCalledTimes(1);
    expect((gen.mock.calls[1] as unknown[])[1] as string).toContain("já foi pedida uma vez");
  });
  it("a revisão reprova a cena: ela sai e não é feita de novo", async () => {
    const cena = vi.fn(async () => CENA);
    const p = pedir([{ visuais: [PEDIDA] }, { visuais: [] }], comCena(cena));
    p.revisoes.push({ problemas: [{ n: 1, motivo: "o estame não produz néctar" }] });
    expect((await p.r).map((v) => v.nome)).toEqual(["Mapa da lição"]);
    expect(cena).toHaveBeenCalledTimes(1);
  });
  it("nada passou: no lugar do mapa entra o modelo 3D do assunto da lição", async () => {
    const cena = vi.fn(async () => CENA);
    const { r } = pedir([{ visuais: [] }, { visuais: [] }], comCena(cena));
    expect(await r).toEqual([{ nome: "Flor em corte", tipo: "imagem", conteudo: JSON.stringify(CENA), ref: { kind: "cena3d" } }]);
    expect(cena).toHaveBeenCalledWith(expect.objectContaining({ oQue: "A flor", partes: [] }));
  });
  it("a reserva em 3D também passa pelo revisor; reprovada ou sem ficar pronta, o mapa continua sendo a última saída", async () => {
    const reprovada = pedir([{ visuais: [] }, { visuais: [] }], comCena(async () => CENA));
    reprovada.revisoes.push({ problemas: [{ n: 1, motivo: "texto errado" }] });
    expect((await reprovada.r).map((v) => v.nome)).toEqual(["Mapa da lição"]);
    expect((await pedir([{ visuais: [] }, { visuais: [] }], comCena(async () => null)).r).map((v) => v.nome)).toEqual(["Mapa da lição"]);
    expect((await pedir([{ visuais: [] }, { visuais: [] }], comCena(async () => { throw new Error("caiu"); })).r).map((v) => v.nome)).toEqual(["Mapa da lição"]);
  });
  it("a lição tem o desenho dela: ele é a reserva e a cena nem é pedida; sem a fonte, tudo como antes", async () => {
    const cena = vi.fn(async () => CENA);
    const { r } = pedir([{ visuais: [] }, { visuais: [] }], { ...comCena(cena), diagrama: "flowchart TD\n  a[Flor] --> b[Fruto]" });
    expect((await r).map((v) => v.nome)).toEqual(["Diagrama"]);
    expect(cena).not.toHaveBeenCalled();
    expect((await pedir([{ visuais: [PEDIDA] }, { visuais: [] }], { ...comCena(undefined), fontes: {} }).r).map((v) => v.nome)).toEqual(["Mapa da lição"]);
  });
  it("engenharia reversa continua só com fluxo e código", async () => {
    const cena = vi.fn(async () => CENA);
    const { r } = pedir([{ visuais: [PEDIDA] }, { visuais: [] }], { ...comCena(cena), area: "reversa" });
    await r;
    expect(cena).not.toHaveBeenCalled();
  });
});
