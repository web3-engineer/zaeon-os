import { describe, expect, it, vi } from "vitest";
import { achar, bloco, conferenciaLigada, conferirQuiz, conferirTexto, exercicioEm, partesDaLicao, soTrocaSigla, trocar, type Prova } from "./conferencia";
import type { Quiz } from "./didatica";

const TEXTO = [
  "## Fundamentos", "", "A valva mitral tem três folhetos finos. O ventrículo esquerdo ejeta o sangue na aorta [2].", "",
  "| Valva | Folhetos |", "|---|---|", "| Mitral | três |", "",
  "## Pratique", "", "Quantos folhetos tem a mitral? A valva mitral tem três folhetos finos.",
].join("\n");

/** um modelo de mentira: responde pela função do pedido (o system diz quem é) */
type Falas = { refeito?: unknown; revisor?: unknown[]; juiz?: (user: string) => unknown; solucao?: unknown[]; novas?: unknown };
const modelo = (f: Falas) => {
  const revisor = [...(f.revisor ?? [])], solucao = [...(f.solucao ?? [])];
  return vi.fn(async (system: string, user: string) => {
    if (/REVISOR/.test(system)) return revisor.length ? revisor.shift() : { erros: [] };
    if (/JUIZ/.test(system)) return f.juiz!(user);
    if (/corrige um livro/.test(system)) return f.refeito;
    if (/RESOLVE/.test(system)) return solucao.shift();
    return f.novas;
  });
};
/** o juiz que escolhe a opção que contém `certo` em cada caso (o lado muda, a escolha não) */
const juizQueSabe = (certo: string) => (user: string) => ({
  vereditos: user.split(/^### Caso /m).slice(1).map((c) => {
    const a = c.match(/^A: (.*)$/m)![1]!, b = c.match(/^B: (.*)$/m)![1]!;
    return { n: Number(c.match(/^\d+/)![0]), certa: a.includes(certo) ? "A" : b.includes(certo) ? "B" : "nenhuma" };
  }),
});
const semProva = async (): Promise<Prova[]> => [];
const base = { titulo: "Valvas", estudo: "Coração", fontes: [], provas: semProva, leituras: 1 };
const ERRO = { trecho: "A valva mitral tem três folhetos finos", problema: "são dois", correcao: "A valva mitral tem dois folhetos finos", busca: "mitral valve leaflets" };

describe("achar e trocar", () => {
  it("acha todas as vezes, mesmo com hífen, espaço ou negrito diferentes do original", () => {
    const t = "O fluxo é **uni‑direcional** sempre.\nE é uni-direcional sempre.";
    expect(achar(t, "uni-direcional sempre")).toHaveLength(2);
    expect(achar(t, "não existe")).toHaveLength(0);
  });
  it("não acha um pedaço no meio de outra palavra", () => { expect(achar("desaceleração", "aceleração")).toHaveLength(0); });
  it("troca todas as repetições da mesma frase", () => {
    const r = trocar(TEXTO, ERRO.trecho, ERRO.correcao)!;
    expect(r.match(/dois folhetos finos/g)).toHaveLength(2);
    expect(r).not.toContain("três folhetos finos");
  });
  it("recusa a troca que estraga a página: citação inventada, fórmula aberta, tabela com coluna a mais, bloco de código", () => {
    expect(trocar(TEXTO, "ejeta o sangue na aorta [2]", "ejeta o sangue na aorta [7]")).toBeNull();
    expect(trocar("Vale $x+1$ aqui.", "Vale $x+1$", "Vale $x+2")).toBeNull();
    expect(trocar(TEXTO, "| Mitral | três |", "| Mitral | dois | finos |")).toBeNull();
    expect(trocar(TEXTO, ERRO.trecho, "```js\n1\n```")).toBeNull();
    expect(trocar(TEXTO, "| Mitral | três |", "| Mitral | dois |")).toContain("| Mitral | dois |");
  });
  it("o negrito que ficaria aberto vai junto", () => {
    expect(trocar("Ela tem **três folhetos** finos.", "três folhetos finos", "dois folhetos finos")).toBe("Ela tem dois folhetos finos.");
  });
  it("no desenho, só se ele continua abrindo", () => {
    const d = "```mermaid\nflowchart LR\n  A[\"Mitral, três folhetos\"] --> B[\"Aorta\"]\n```";
    expect(trocar(d, "Mitral, três folhetos", "Mitral, dois folhetos")).toContain("dois folhetos");
    expect(trocar(d, "Mitral, três folhetos", "Mitral, \"dois folhetos")).toBeNull();
    const duas = "```mermaid\nflowchart LR\n  A[\"VE\"] --> B[\"Aorta\"]\n  C[\"Pulmonar\"] -->|\"coronárias\"| B\n```\n\nFim.";
    expect(trocar(duas, "C[\"Pulmonar\"] -->|\"coronárias\"| B", "REMOVER")).toBe("```mermaid\nflowchart LR\n  A[\"VE\"] --> B[\"Aorta\"]\n```\n\nFim.");
    expect(trocar(d, "A[\"Mitral, três folhetos\"] --> B[\"Aorta\"]", "REMOVER")).toBeNull(); // não sobra desenho
    expect(trocar(duas, "C[\"Pulmonar\"] -->|\"coronárias\"| B", "C[\"Pulmonar\"] -.->|\"coronárias\"| B")).toBeNull(); // só o traço
    expect(trocar("Fim.", "Fim.", "REMOVER")).toBeNull(); // fora do desenho não se apaga nada
  });
});

it("trocar a sigla da lição pela inglesa não é correção; trocar AD por AE é", () => {
  const t = "O AE fica à esquerda. A artéria descendente anterior (ADA) sai do tronco. O AD recebe as veias pulmonares.";
  expect(soTrocaSigla(t, "artéria descendente anterior (ADA)", "artéria descendente anterior (LAD)")).toBe(true);
  expect(soTrocaSigla(t, "O AD recebe as veias pulmonares", "O AE recebe as veias pulmonares")).toBe(false);
  expect(soTrocaSigla(`${t} ACx`, "ACx (circunflexa)", "Cx (circunflexa)")).toBe(true);
  expect(soTrocaSigla(t, "o símbolo do sódio é So", "o símbolo do sódio é Na")).toBe(false);
  expect(soTrocaSigla(t, "três folhetos", "dois folhetos")).toBe(false);
});

it("trecho curto que se repete não é trocado em toda a página", () => {
  expect(trocar("Vale 0,5 aqui e 0,5 ali.", "0,5", "0,09")).toBeNull();
  expect(trocar("Vale 0,5 aqui.", "0,5", "0,09")).toBe("Vale 0,09 aqui.");
});

describe("erros já apontados por outro (o Conselho)", () => {
  it("não há leitura de revisor: só o julgamento às cegas e a troca do que os juízes preferirem", async () => {
    const gen = modelo({ juiz: juizQueSabe("dois folhetos") });
    const r = await conferirTexto({ ...base, texto: TEXTO, gen: gen as never, apontadas: [ERRO, { trecho: "ejeta o sangue na aorta", problema: "x", correcao: "ejeta o sangue na veia cava", busca: "" }] });
    expect(gen.mock.calls.some(([system]) => /REVISOR/.test(system))).toBe(false);
    expect(r.texto).toContain("A valva mitral tem dois folhetos finos");
    expect(r.texto).not.toContain("três folhetos finos");
    expect(r.texto).toContain("ejeta o sangue na aorta"); // a troca que os juízes não preferiram não entra
    expect(r.trocas.map((t) => t.para)).toEqual([ERRO.correcao]);
    expect(r.conferido).toBe(true);
  });
  it("apontada cujo trecho não está no texto é ignorada, sem chamar o modelo", async () => {
    const gen = modelo({});
    const r = await conferirTexto({ ...base, texto: TEXTO, gen: gen as never, apontadas: [{ ...ERRO, trecho: "frase que não existe na lição" }] });
    expect(r.texto).toBe(TEXTO);
    expect(gen).not.toHaveBeenCalled();
  });
});

const PRATIQUE = "## Teoria\n\nVale 2.\n\n## Pratique\n\n1. **Um** – Some 1 e 1.\n\n   <details><summary>Resposta</summary>\n   1. Soma: 1 + 1 = 3.\n   </details>\n\n2. **Dois** – Some 2 e 2.\n\n## Fim\n\nx";
it("o exercício vai do enunciado à resposta (a lista de passos dentro dela não corta); fora de exercício, null", () => {
  expect(exercicioEm(PRATIQUE, PRATIQUE.indexOf("= 3"))).toMatch(/^1\. \*\*Um\*\*[\s\S]*<\/details>$/);
  expect(exercicioEm(PRATIQUE, PRATIQUE.indexOf("Dois"))).toBe("2. **Dois** – Some 2 e 2.");
  expect(exercicioEm(PRATIQUE, PRATIQUE.indexOf("Vale 2"))).toBeNull();
  expect(exercicioEm("## Exemplo resolvido\n\n**Dados** a\n\n1. b\n\n## Resumo", 30)).toBe("**Dados** a\n\n1. b");
});
it("conta errada num exercício: ele é reescrito inteiro, com o <details> no lugar, e só entra se os juízes ficarem com ele", async () => {
  const erros = [{ trecho: "1 + 1 = 3", problema: "é 2", correcao: "1 + 1 = 2", busca: "" }];
  const novo = "1. **Um** – Some 1 e 1.\n\n   <details><summary>Resposta</summary>\n   1. Soma: 1 + 1 = 2.\n   </details>";
  const f = (n: string) => modelo({ revisor: [{ erros }], refeito: { trechos: [{ n: 1, novo: n }] }, juiz: juizQueSabe("1 + 1 = 2") }) as never;
  expect((await conferirTexto({ ...base, texto: PRATIQUE, gen: f(novo), partes: 1 })).texto).toBe(PRATIQUE.replace("= 3", "= 2"));
  // o modelo repetiu o cabeçalho do pedido: só o trecho entra
  expect((await conferirTexto({ ...base, texto: PRATIQUE, gen: f(`Lição "x".\n\n### Caso 1\nTRECHO:\n${novo}`), partes: 1 })).texto).toBe(PRATIQUE.replace("= 3", "= 2"));
  // perdeu a resposta escondida: recusado
  expect((await conferirTexto({ ...base, texto: PRATIQUE, gen: f("1. **Um** – 1 + 1 = 2."), partes: 1 })).texto).toBe(PRATIQUE);
});

it("caixa trocada no desenho: os juízes veem o desenho inteiro, e o que ficou errado dos dois jeitos é redesenhado", async () => {
  const flow = 'flowchart LR\n    VD["VD"] --> P["Artérias Pulmonares"]\n    P --> AE["AE"]';
  const certo = 'flowchart LR\n    VD["VD"] --> P["Artérias Pulmonares"]\n    P --> V["Veias Pulmonares"]\n    V --> AE["AE"]';
  const erros = [{ trecho: 'P["Artérias Pulmonares"]', problema: "o retorno é pelas veias", correcao: 'P["Veias Pulmonares"]', busca: "" }];
  const vistos: string[] = [];
  const juiz = (u: string) => { vistos.push(u); return juizQueSabe('V["Veias')(u); };
  const c = await conferirTexto({ ...base, texto: `## A\n\n\`\`\`mermaid\n${flow}\n\`\`\`\n\nFim.`, gen: modelo({ revisor: [{ erros }], juiz, refeito: { trechos: [{ n: 1, novo: certo }] } }) as never, partes: 1 });
  expect(vistos[0]).toContain('P --> AE["AE"]');
  expect(c.texto).toBe(`## A\n\n\`\`\`mermaid\n${certo}\n\`\`\`\n\nFim.`);
});

it("o juiz não devolve o lote inteiro: ele é repartido, e cada lado continua valendo para a versão certa", async () => {
  const frases = ["um", "dois", "tres"].map((x) => `A frase de número ${x} diz que o valor é errado`);
  const erros = frases.map((trecho) => ({ trecho, problema: "x", correcao: trecho.replace("errado", "certo"), busca: "" }));
  const tamanhos: number[] = [];
  const juiz = (u: string) => { const n = u.split(/^### Caso /m).length - 1; tamanhos.push(n); if (n > 1) throw new Error("json cortado"); return juizQueSabe("certo")(u); };
  const c = await conferirTexto({ ...base, texto: `## A\n\n${frases.join(".\n\n")}.`, gen: modelo({ revisor: [{ erros }], juiz }) as never, partes: 1 });
  expect(c.texto).not.toContain("errado");
  expect(c.trocas).toHaveLength(3);
  expect(Math.max(...tamanhos)).toBe(3);
});

it("o bloco em volta vai até a linha em branco, e o vizinho não passa de título nem de <details>", () => {
  const t = "## A\n\num\n\ndois\nlinha\n\ntrês\n<details><summary>Resposta</summary>\nquatro\n</details>";
  const em = (x: string, v = 0) => bloco(t, t.indexOf(x), t.indexOf(x) + x.length, v);
  expect(em("linha")).toBe("dois\nlinha");
  expect(em("linha", 1)).toBe("um\n\ndois\nlinha\n\ntrês");
  expect(em("quatro", 1)).toBe("quatro");
});

describe("partesDaLicao", () => {
  it("divide por seções, sem perder nada e sem partir uma seção", () => {
    const t = Array.from({ length: 7 }, (_, i) => `## S${i}\n\n${"palavra ".repeat(200)}`).join("\n\n");
    const p = partesDaLicao(t, 3);
    expect(p).toHaveLength(3);
    expect(p.join("")).toBe(t);
    expect(p.every((x) => x.startsWith("## "))).toBe(true);
  });
});

describe("conferirTexto", () => {
  it("corrige o que o revisor apontou e o juiz confirmou às cegas; procura o que sobrou na 2ª leitura", async () => {
    const gen = modelo({ revisor: [{ erros: [ERRO] }, { erros: [] }, { erros: [{ trecho: "| Mitral | três |", problema: "são dois", correcao: "| Mitral | dois |", busca: "mitral valve" }] }], juiz: juizQueSabe("dois") });
    const r = await conferirTexto({ ...base, texto: TEXTO, gen: gen as never, partes: 2 });
    expect(r.texto).not.toContain("três");
    expect(r.trocas.map((t) => t.para)).toEqual(["A valva mitral tem dois folhetos finos", "| Mitral | dois |"]);
    expect(r.conferido).toBe(true);
    // às cegas: o juiz não lê o motivo do revisor nem sabe qual é a original
    const doJuiz = gen.mock.calls.find(([s]) => /JUIZ/.test(s))!;
    expect(doJuiz[1]).not.toContain("são dois");
  });
  it("o juiz fica com a original: nada muda, e vira dúvida", async () => {
    const r = await conferirTexto({ ...base, texto: TEXTO, gen: modelo({ revisor: [{ erros: [ERRO] }], juiz: juizQueSabe("três") }) as never, partes: 1 });
    expect(r.texto).toBe(TEXTO);
    expect(r.trocas).toEqual([]);
    expect(r.duvidas).toHaveLength(1);
  });
  it("são dois juízes, com as versões em ordens trocadas: um só não basta", async () => {
    let n = 0;
    const gen = modelo({ revisor: [{ erros: [ERRO] }], juiz: () => ({ vereditos: [{ n: 1, certa: (n++, "A") }] }) }); // sempre "A" = nunca a mesma versão
    const r = await conferirTexto({ ...base, texto: TEXTO, gen: gen as never, partes: 1 });
    expect(n).toBe(2);
    expect(r.texto).toBe(TEXTO);
  });
  it("o juiz recebe a prova achada e o resumo da fonte citada no trecho", async () => {
    const gen = modelo({ revisor: [{ erros: [{ trecho: "O ventrículo esquerdo ejeta o sangue na aorta [2]", problema: "x", correcao: "O ventrículo direito ejeta o sangue na aorta [2]", busca: "aorta" }] }], juiz: juizQueSabe("esquerdo") });
    const provas = vi.fn(async () => [{ titulo: "Aorta", texto: "The left ventricle pumps into the aorta.", url: "https://en.wikipedia.org/wiki/Aorta" }]);
    await conferirTexto({ ...base, provas, fontes: [{ n: 2, titulo: "Artigo da aorta", autores: ["A"], resumo: "RESUMO DA FONTE" }], texto: TEXTO, gen: gen as never, partes: 1 });
    const pedido = gen.mock.calls.find(([s]) => /JUIZ/.test(s))![1];
    expect(provas).toHaveBeenCalledWith("aorta");
    expect(pedido).toContain("The left ventricle pumps");
    expect(pedido).toContain("RESUMO DA FONTE");
  });
  const CONTA = "## Conta\n\nA fração vale 0,5 aqui.\n\nA dose absorvida fica em 200 mg no fim.\n\n## Outra\n\nNada.";
  const DA_CONTA = [{ trecho: "A fração vale 0,5 aqui", problema: "x", correcao: "A fração vale 0,09 aqui", busca: "", grupo: "g1" }, { trecho: "fica em 200 mg no fim", problema: "x", correcao: "fica em 36 mg no fim", busca: "", grupo: "g1" }];
  it("os passos da mesma conta são um caso só: o juiz vê a conta inteira, antes e depois, e entram todos ou nenhum", async () => {
    const gen = modelo({ revisor: [{ erros: DA_CONTA }], juiz: juizQueSabe("0,09 aqui. ⏎ A dose absorvida fica em 36 mg") });
    const r = await conferirTexto({ ...base, texto: CONTA, gen: gen as never, partes: 1 });
    expect(r.texto).toContain("0,09 aqui.\n\nA dose absorvida fica em 36 mg");
    expect(gen.mock.calls.find(([s]) => /JUIZ/.test(s))![1].match(/### Caso/g)).toHaveLength(1);
    const nada = await conferirTexto({ ...base, texto: CONTA, gen: modelo({ revisor: [{ erros: DA_CONTA }], juiz: juizQueSabe("200 mg") }) as never, partes: 1 });
    expect(nada).toMatchObject({ texto: CONTA, trocas: [] });
    expect(nada.duvidas).toHaveLength(2);
  });
  it("as duas versões erradas: o bloco é reescrito inteiro e julgado de novo", async () => {
    const novo = "A fração vale 0,09 aqui.\n\nA dose absorvida fica em 36,4 mg no fim.";
    const f = { refeito: { trechos: [{ n: 1, novo }] }, juiz: juizQueSabe("36,4 mg") };
    const r = await conferirTexto({ ...base, texto: CONTA, gen: modelo({ ...f, revisor: [{ erros: DA_CONTA }] }) as never, partes: 1 });
    expect(r.texto).toBe(`## Conta\n\n${novo}\n\n## Outra\n\nNada.`);
    expect(r.duvidas).toEqual([]);
    // a reescrita também não passou: fica como estava, e registrada como dúvida
    const n = await conferirTexto({ ...base, texto: CONTA, gen: modelo({ ...f, juiz: juizQueSabe("nada disso"), revisor: [{ erros: DA_CONTA }] }) as never, partes: 1 });
    expect(n.texto).toBe(CONTA);
    expect(n.duvidas).toHaveLength(2);
  });
  it("trecho que não está na lição é ignorado, sem gastar o juiz", async () => {
    const gen = modelo({ revisor: [{ erros: [{ ...ERRO, trecho: "uma frase que ninguém escreveu aqui" }] }] });
    const r = await conferirTexto({ ...base, texto: TEXTO, gen: gen as never, partes: 1 });
    expect(r.texto).toBe(TEXTO);
    expect(gen).toHaveBeenCalledTimes(1);
  });
  it("modelo fora: a lição segue como estava, marcada como não conferida", async () => {
    const r = await conferirTexto({ ...base, texto: TEXTO, gen: (async () => { throw new Error("fora"); }) as never, partes: 2 });
    expect(r).toMatchObject({ texto: TEXTO, conferido: false, trocas: [] });
  });
  it("sem tempo: não chama ninguém", async () => {
    const gen = modelo({});
    const r = await conferirTexto({ ...base, texto: TEXTO, gen: gen as never, resta: () => 1_000 });
    expect(r.conferido).toBe(false);
    expect(gen).not.toHaveBeenCalled();
  });
});

const q = (n: number, certa = 0): Quiz[number] => ({ pergunta: `P${n}?`, opcoes: [`a${n}`, `b${n}`, `c${n}`, `d${n}`], certa, porque: "porque sim" });
const QUIZ = [1, 2, 3, 4, 5].map((n) => q(n));
const solucao = (...certas: number[][]) => ({ respostas: certas.map((c, i) => ({ n: i + 1, certas: c, porque: `conta ${i + 1}` })) });

describe("conferirQuiz", () => {
  it("quem resolve não vê o gabarito; tudo bate = o quiz fica igual, com uma chamada só", async () => {
    const gen = modelo({ solucao: [solucao([0], [0], [0], [0], [0])] });
    const r = await conferirQuiz({ ...base, texto: TEXTO, quiz: QUIZ, gen: gen as never });
    expect(r).toMatchObject({ quiz: QUIZ, trocadas: 0, conferido: true });
    expect(gen).toHaveBeenCalledTimes(1);
    expect(gen.mock.calls[0]![1]).not.toContain("porque sim");
    expect(gen.mock.calls[0]![1]).not.toContain("certa");
  });
  it("duas resoluções seguidas concordam em outra opção: o gabarito é corrigido, com o porquê novo", async () => {
    const gen = modelo({ solucao: [solucao([0], [2], [0], [0], [0]), solucao([2])] });
    const r = await conferirQuiz({ ...base, texto: TEXTO, quiz: QUIZ, gen: gen as never });
    expect(r.quiz[1]).toMatchObject({ pergunta: "P2?", certa: 2, porque: "conta 1" });
    expect(r.quiz).toHaveLength(5);
  });
  it("a 2ª resolução dá razão ao gabarito: fica como estava", async () => {
    const gen = modelo({ solucao: [solucao([0], [2], [0], [0], [0]), solucao([0])] });
    expect((await conferirQuiz({ ...base, texto: TEXTO, quiz: QUIZ, gen: gen as never })).quiz).toEqual(QUIZ);
  });
  it("sem resposta única (nenhuma ou duas certas): a pergunta é trocada por outra, que também é resolvida às cegas", async () => {
    const nova = { ...q(9, 1), trecho: "O ventrículo esquerdo ejeta o sangue na aorta" };
    const gen = modelo({ solucao: [solucao([0], [0], [], [0], [0]), solucao([]), solucao([1])], novas: { quiz: [nova] } });
    const r = await conferirQuiz({ ...base, texto: TEXTO, quiz: QUIZ, gen: gen as never });
    expect(r.quiz.map((x) => x.pergunta)).toEqual(["P1?", "P2?", "P9?", "P4?", "P5?"]);
    expect(r.trocadas).toBe(1);
  });
  it("a substituta também não passa: a pergunta sai, e as outras ficam", async () => {
    const gen = modelo({ solucao: [solucao([0], [0], [0, 1], [0], [0]), solucao([0, 1]), solucao([])], novas: { quiz: [q(9, 1)] } });
    expect((await conferirQuiz({ ...base, texto: TEXTO, quiz: QUIZ, gen: gen as never })).quiz.map((x) => x.pergunta)).toEqual(["P1?", "P2?", "P4?", "P5?"]);
  });
  it("modelo fora ou resposta sem sentido: o quiz segue como estava, marcado como não conferido", async () => {
    expect(await conferirQuiz({ ...base, texto: TEXTO, quiz: QUIZ, gen: (async () => { throw new Error("fora"); }) as never })).toMatchObject({ quiz: QUIZ, conferido: false });
    expect(await conferirQuiz({ ...base, texto: TEXTO, quiz: QUIZ, gen: (async () => ({ nada: 1 })) as never })).toMatchObject({ quiz: QUIZ, conferido: false });
  });
});

it("a conferência vem ligada; ESTUDO_CONFERIR=0 desliga", () => {
  expect(conferenciaLigada({})).toBe(true);
  expect(conferenciaLigada({ ESTUDO_CONFERIR: "0" })).toBe(false);
});
