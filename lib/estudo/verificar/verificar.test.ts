import { describe, it, expect } from "vitest";
import type { GenConferencia } from "@/lib/estudo/gerador/conferencia";
import { apurar, lerVoto, PROMPT_DO_PAPEL, type MembroVerificador } from "./debate";
import { comoVoto, emTextoDoCaso, foraDaVerificacao, resolvidaNoJuiz, PROMPT_JUIZ, type Caso, type PrimeiroVoto } from "./juiz";
import { cortarReferencias, registrarLicaoGerada, verificarLicao, type AfirmacaoRow, type DepsVerificar, type VerificacaoRow, type VerificarDb } from "./motor";
import { acervoDaLicao, citacaoConfere, provasDoAcervo, MAX_PEDIDOS } from "./provas";
import { afirmacoesDoQuiz, chaveDe, hashDoTexto, normalizarAfirmacoes, PROMPT_SEPARAR } from "./separar";
import { familiaDe, familiaPrincipal, modelosDosMembros, tetosDaVerificacao, verificarOn } from "./flag";
import type { Afirmacao, EventoVerificacao, VotoMembro } from "./tipos";

const A = (x: Partial<Afirmacao> = {}): Afirmacao => ({ chave: "k", tipo: "fato", texto: "O coração humano tem quatro câmaras.", trecho: "o coração tem quatro câmaras", busca: "human heart chambers", central: false, ...x });
const PROVA = { titulo: "Heart", texto: "The human heart has four chambers: two upper atria and two lower ventricles.", url: "https://en.wikipedia.org/wiki/Heart" };
const voto = (x: Partial<VotoMembro> = {}): VotoMembro => ({ membro: "m", papel: "verificador", modelo: "a", familia: "openai", voto: "verdadeira", porque: "é o que a anatomia descreve", ...x });
/** os votos da mesa, na ordem: verificador (modelo principal), especialista e refutador (outras famílias) */
const tres = (v: VotoMembro["voto"][], extra: Partial<VotoMembro>[] = []) => v.map((x, i) => voto({ voto: x, membro: `m${i}`, familia: ["openai", "zai-org", "moonshotai"][i]!, papel: (["verificador", "especialista", "refutador"] as const)[i]!, ...extra[i] }));

describe("as chaves e os tetos", () => {
  it("só liga com ESTUDO_VERIFICAR=1 e o estudo como artefato", () => {
    expect(verificarOn({})).toBe(false);
    expect(verificarOn({ ESTUDO_VERIFICAR: "1" })).toBe(false);
    expect(verificarOn({ ESTUDO_VERIFICAR: "1", ESTUDO_ARTEFATO: "1" })).toBe(true);
  });
  it("o especialista e o refutador são modelos do Claude DIFERENTES do principal (opus), e dá para trocar por env", () => {
    expect(modelosDosMembros({})).toEqual(["claude-sonnet", "claude-haiku"]);
    expect(new Set([familiaPrincipal({}), ...modelosDosMembros({}).map(familiaDe)]).size).toBe(3);   // três rótulos distintos na mesa
    expect(modelosDosMembros({ ESTUDO_VERIFICAR_MODELOS: "x/a:p, y/b:q, z/c" })).toEqual(["x/a:p", "y/b:q"]);
    expect(tetosDaVerificacao({ ESTUDO_VERIFICAR_TETO_LICAO: "3" }).licao).toBe(8);
    expect(tetosDaVerificacao({})).toEqual({ licao: 80, estudoDia: 1_500, dia: 8_000 });
  });
});

describe("separar", () => {
  const texto = "## Anatomia\n\nNo adulto, **o coração tem quatro câmaras**. A valva mitral tem dois folhetos.\n";
  it("a mesma afirmação com outra pontuação ou acento dá a mesma chave", () => {
    expect(chaveDe("O coração tem 4 câmaras.")).toBe(chaveDe("o coracao tem 4 camaras"));
    expect(chaveDe("O coração tem 4 câmaras.")).not.toBe(chaveDe("O coração tem 3 câmaras."));
  });
  it("fica só o que está no texto, sem repetição; conta não tem busca", () => {
    const bruto = { afirmacoes: [
      { trecho: "o coração tem quatro câmaras", afirmacao: "O coração humano tem quatro câmaras.", tipo: "fato", busca: "heart chambers", central: true },
      { trecho: "o coração tem quatro câmaras", afirmacao: "O coracao humano tem quatro camaras", tipo: "fato", busca: "x", central: true },
      { trecho: "isto não está no texto", afirmacao: "O fígado tem dois lobos principais.", tipo: "fato", busca: "liver", central: false },
      { trecho: "A valva mitral tem dois folhetos", afirmacao: "A valva mitral tem dois folhetos.", tipo: "conta", busca: "mitral", central: true },
      { trecho: "o coração tem quatro câmaras", afirmacao: "curta", tipo: "fato", busca: "", central: false },
    ] };
    const l = normalizarAfirmacoes(bruto, texto);
    expect(l.map((a) => a.texto)).toEqual(["O coração humano tem quatro câmaras.", "A valva mitral tem dois folhetos."]);
    expect(l[1]!.busca).toBe("");
  });
  it("cada pergunta do quiz vira uma afirmação central, com o índice dela", () => {
    const [q] = afirmacoesDoQuiz([{ pergunta: "Quantas câmaras tem o coração?", opcoes: ["2", "4"], certa: 1 }]);
    expect(q).toMatchObject({ tipo: "quiz", central: true, quizIndice: 0, trecho: "Quantas câmaras tem o coração?" });
    expect(q!.texto).toContain("Resposta marcada como certa: b) 4");
  });
  it("o fim escrito pelo código (Referências) fica fora da verificação", () => {
    expect(cortarReferencias("corpo\n\n## Referências\n\n1. X")).toEqual(["corpo", "\n\n## Referências\n\n1. X"]);
    expect(cortarReferencias("só corpo")).toEqual(["só corpo", ""]);
  });
});

describe("a prova tem de dizer o que o modelo diz que ela diz", () => {
  it("citação inventada não confere", () => {
    expect(citacaoConfere("The human heart has four chambers", PROVA.texto)).toBe(true);
    expect(citacaoConfere("The human heart has three chambers and one valve", PROVA.texto)).toBe(false);
    expect(citacaoConfere("four", PROVA.texto)).toBe(false);
  });
  it("do acervo da lição saem só os parágrafos que falam da afirmação", () => {
    const acervo = [{ titulo: "Heart", texto: "The heart pumps blood.\nThe human heart has four chambers: two atria and two ventricles.\nThe heart weighs about 300 grams.", url: "u1" }, { titulo: "Kidney", texto: "The kidney filters blood and makes urine every day.", url: "u2" }];
    expect(provasDoAcervo(acervo, "human heart chambers")[0]).toMatchObject({ titulo: "Heart", texto: expect.stringContaining("four chambers"), url: "u1" });
    expect(provasDoAcervo(acervo, "graphene pacemaker lifetime")).toEqual([]);
    expect(provasDoAcervo(acervo, "")).toEqual([]);
  });
  it("o acervo é lido com poucos pedidos por lição, um de cada vez", async () => {
    const pedidos: string[] = [];
    const f = async (url: string) => {
      const u = new URL(url); pedidos.push(u.searchParams.get("gsrsearch") ?? `ler:${u.searchParams.get("titles")}`);
      return new Response(JSON.stringify({ query: { pages: u.searchParams.get("gsrsearch") ? { 1: { title: "Heart", index: 1, extract: "The heart is a muscular organ." }, 2: { title: "Atrium", index: 2, extract: "The atrium is an upper chamber." } } : { 1: { title: u.searchParams.get("titles"), extract: `Texto inteiro de ${u.searchParams.get("titles")}.` } } } }));
    };
    const r = await acervoDaLicao(Array.from({ length: 12 }, (_, i) => `busca ${i}`), { fetchImpl: f as never, esperar: async () => undefined });
    expect(pedidos.length).toBeLessThanOrEqual(MAX_PEDIDOS);
    expect(pedidos.filter((x) => x.startsWith("busca"))).toHaveLength(5);
    expect(r.ok).toBe(true);
    expect(r.artigos.find((a) => a.titulo === "Heart")).toMatchObject({ texto: "Texto inteiro de Heart.", url: "https://en.wikipedia.org/wiki/Heart" });
  });
  it("limite da enciclopédia: espera UMA vez o que ela pede; se continuar, para de pedir e avisa que a busca caiu", async () => {
    const esperas: number[] = [];
    let n = 0;
    const limitada = async () => { n++; return new Response("{}", { status: 429, headers: { "retry-after": "12" } }); };
    const r = await acervoDaLicao(["a", "b", "c"], { fetchImpl: limitada as never, esperar: async (ms) => { esperas.push(ms); } });
    expect(r).toEqual({ artigos: [], ok: false });
    expect(n).toBe(2); // o pedido, a espera, mais um, e nenhum outro
    expect(esperas).toEqual([12_500]);
    // voltou depois da espera: segue normalmente
    let m = 0;
    const volta = async () => (m++ === 0 ? new Response("{}", { status: 429, headers: { "retry-after": "3" } }) : new Response(JSON.stringify({ query: { pages: { 1: { title: "Heart", index: 1, extract: "The heart." } } } })));
    expect((await acervoDaLicao(["a"], { fetchImpl: volta as never, esperar: async () => undefined })).ok).toBe(true);
  });
  it("o verificador só basta sozinho com citação que confere, confiança alta, e fora do que é central, proposta ou conta", () => {
    const c: Caso = { a: A(), provas: [PROVA] };
    const v: PrimeiroVoto = { veredito: "sustentada", confianca: "alta", porque: "", prova: 1, citacao: "The human heart has four chambers", correcao: "" };
    expect(resolvidaNoJuiz(c, v)).toBe(true);
    expect(resolvidaNoJuiz(c, { ...v, citacao: "The heart has exactly nine separate chambers" })).toBe(false);
    expect(resolvidaNoJuiz(c, { ...v, confianca: "media" })).toBe(false);
    expect(resolvidaNoJuiz({ ...c, a: A({ central: true }) }, v)).toBe(false);
    expect(resolvidaNoJuiz({ ...c, a: A({ tipo: "proposta" }) }, v)).toBe(false);
    expect(resolvidaNoJuiz({ ...c, a: A({ tipo: "conta" }) }, v)).toBe(false);
    expect(comoVoto({ ...v, veredito: "contradita", correcao: "quatro" }, { nome: "Aura", familia: "openai" })).toMatchObject({ papel: "verificador", voto: "falsa", familia: "openai", correcao: "quatro", prova: 1 });
    expect(comoVoto({ ...v, veredito: "sem_prova" }, { nome: "Aura", familia: "openai" }).voto).toBe("incerta");
    // "não é afirmação que se confira" tira o caso da verificação, menos conta, quiz e o que é central
    expect(foraDaVerificacao(c, { ...v, veredito: "nao_se_aplica" })).toBe(true);
    expect(foraDaVerificacao(c, v)).toBe(false);
    for (const a of [A({ tipo: "conta" }), A({ tipo: "quiz" }), A({ central: true })]) expect(foraDaVerificacao({ ...c, a }, { ...v, veredito: "nao_se_aplica" })).toBe(false);
    expect(emTextoDoCaso({ ...c, contexto: "antes ⟦TRECHO⟧ depois" }, 1)).toContain("CONTEXTO: antes ⟦TRECHO⟧ depois\nPROVAS:");
    expect(emTextoDoCaso(c, 1)).not.toContain("CONTEXTO");
  });
});

describe("a regra dos vereditos (apurar)", () => {
  const c: Caso = { a: A(), provas: [PROVA] }, alto = { buscaOk: true, basico: false }, cita = { prova: 1, citacao: "The human heart has four chambers" };
  it("'falsa' sem motivo concreto não derruba: vira 'incerta'", () => {
    const m = { nome: "R", papel: "refutador" as const };
    expect(lerVoto({ valor: { votos: [{ n: 1, voto: "falsa", porque: "não" }] }, modelo: "x", familia: "y" }, m, 1)!.voto).toBe("incerta");
    expect(lerVoto({ valor: { votos: [{ n: 1, voto: "falsa", porque: "o coração dos mamíferos tem quatro câmaras", correcao: "quatro" }] }, modelo: "x", familia: "y" }, m, 1)).toMatchObject({ voto: "falsa", correcao: "quatro" });
    expect(lerVoto({ valor: { votos: [] }, modelo: "x", familia: "y" }, m, 1)).toBeNull();
  });
  it("dois 'falsa' mandam corrigir, com a correção de quem votou", () => {
    const ap = apurar(c, tres(["falsa", "falsa", "verdadeira"], [{ correcao: "tem quatro câmaras", porque: "são quatro, não três" }, { porque: "a anatomia descreve quatro" }]), alto);
    expect(ap).toMatchObject({ veredito: "em_revisao", acao: "corrigir", correcao: "tem quatro câmaras" });
  });
  it("todos 'verdadeira' com citação que confere = comprovado por fonte", () => {
    expect(apurar(c, tres(["verdadeira", "verdadeira", "verdadeira"], [cita]), alto)).toMatchObject({ veredito: "comprovado", base: "fonte", fontes: [{ titulo: "Heart", citacao: cita.citacao }] });
  });
  it("um 'incerta' isolado não derruba o que a fonte diz; um 'falsa' sim", () => {
    expect(apurar(c, tres(["verdadeira", "verdadeira", "incerta"], [cita]), alto)).toMatchObject({ veredito: "comprovado", base: "fonte" });
    expect(apurar(c, tres(["verdadeira", "verdadeira", "falsa"], [cita, {}, { porque: "há mamíferos com três câmaras no embrião" }]), alto).veredito).toBe("suposicao");
  });
  it("sem fonte, só vale o acordo de famílias DIFERENTES de modelo; com uma só, espera (nunca vira etiqueta); proposta só passa se os três concordam", () => {
    const iguais = tres(["verdadeira", "verdadeira", "verdadeira"]).map((v) => ({ ...v, familia: "openai" }));
    expect(apurar(c, tres(["verdadeira", "verdadeira", "verdadeira"]), alto)).toMatchObject({ veredito: "comprovado", base: "consenso" });
    expect(apurar(c, tres(["verdadeira", "verdadeira"]), alto)).toMatchObject({ veredito: "comprovado", base: "consenso" });
    expect(apurar(c, iguais, alto)).toMatchObject({ veredito: "em_revisao", pendencia: "modelo" });
    expect(apurar({ a: A({ tipo: "conta" }), provas: [] }, iguais, alto)).toMatchObject({ veredito: "comprovado", base: "conta" });
    expect(apurar({ ...c, a: A({ tipo: "proposta" }) }, tres(["verdadeira", "verdadeira", "verdadeira"]), alto)).toMatchObject({ veredito: "comprovado", base: "consenso" });
    expect(apurar({ ...c, a: A({ tipo: "proposta" }) }, tres(["verdadeira", "verdadeira"]), alto).veredito).toBe("suposicao");
  });
  it("pergunta do quiz dividida nunca ganha etiqueta: espera gente, com o motivo", () => {
    const q = { ...c, a: A({ tipo: "quiz", central: true }) };
    expect(apurar(q, tres(["verdadeira", "verdadeira", "falsa"], [{}, {}, { porque: "a opção b também está correta" }]), alto)).toMatchObject({ veredito: "em_revisao", pendencia: "sugestao", motivo: "a opção b também está correta" });
    expect(apurar(q, tres(["verdadeira", "incerta", "incerta"]), { ...alto, buscaOk: false })).toMatchObject({ veredito: "em_revisao", pendencia: "fundamento" });
    expect(apurar(q, tres(["verdadeira", "verdadeira", "verdadeira"]), alto).veredito).toBe("comprovado");
  });
  it("sem consenso, no nível alto = SUPOSIÇÃO com os três itens (conhecido, onde começa, teste)", () => {
    const ap = apurar(c, tres(["verdadeira", "incerta", "incerta"], [cita, { conhecido: "Há estudos em animais.", teste: "x" }, { teste: "Um ensaio clínico controlado." }]), alto);
    expect(apurar(c, tres(["verdadeira", "verdadeira", "incerta"]), alto).veredito).toBe("suposicao");
    expect(ap).toMatchObject({ veredito: "suposicao", suposicao: { conhecido: "Há estudos em animais.", ondeComeca: c.a.trecho, teste: "Um ensaio clínico controlado." } });
    expect(ap.fontes).toHaveLength(1);
  });
  it("no nível básico não existe Suposição: o trecho vai ser generalizado", () => {
    expect(apurar(c, tres(["verdadeira", "incerta", "incerta"]), { buscaOk: true, basico: true })).toMatchObject({ veredito: "em_revisao", acao: "generalizar" });
  });
  it("busca que falhou não vira etiqueta: fica em revisão e volta para a fila", () => {
    expect(apurar(c, tres(["verdadeira", "incerta", "incerta"]), { buscaOk: false, basico: false })).toMatchObject({ veredito: "em_revisao", pendencia: "busca" });
  });
  it("menos de dois votos: o modelo falhou (ou o teto acabou), nada é decidido", () => {
    expect(apurar(c, tres(["verdadeira"]), alto)).toMatchObject({ veredito: "em_revisao", pendencia: "modelo" });
    expect(apurar(c, [], { ...alto, semOrcamento: true })).toMatchObject({ veredito: "em_revisao", pendencia: "teto" });
  });
});

// ───────────── o motor inteiro, com banco em memória e modelos de mentira ─────────────
const E = "e".repeat(24), F1 = "f1", P1 = "p1";
const LICAO = "## O coração\n\nNo adulto, o coração tem três câmaras e bombeia o sangue para o corpo todo.\n\nA valva mitral tem dois folhetos, do lado esquerdo.\n\nUm marca-passo de grafeno vai dobrar a vida útil dos implantes atuais.\n\n## Referências\n\n1. Autor (2020). **Título**\n";
const QUIZ = "# Quiz\n\n1. Quantos folhetos tem a valva mitral?\n   a) dois\n   b) três\n\n<details><summary>Gabarito</summary>\n\n1. a — a mitral é bicúspide\n\n</details>\n";

function banco(o: { noId?: string; hashGerado?: boolean; outras?: AfirmacaoRow[] } = {}) {
  const noId = o.noId ?? P1;
  const arquivos = [{ id: "t", estudoId: E, chave: `ia:${noId}:texto`, conteudo: LICAO }, { id: "q", estudoId: E, chave: `ia:${noId}:quiz`, conteudo: QUIZ }];
  const afirmacoes: (AfirmacaoRow & Record<string, unknown>)[] = [...(o.outras ?? [])];
  const verificacoes: (VerificacaoRow & Record<string, unknown>)[] = [];
  let agora = Date.UTC(2026, 11, 24, 12);
  const db: VerificarDb = {
    estudo: { findUnique: async () => ({ id: E, ownerId: "u", titulo: "Coração", arvore: [{ id: "a", titulo: "Fundamento", filhos: [{ id: F1, titulo: "Anatomia", filhos: [] }] }, { id: "b", titulo: "Prova de conceito", filhos: [{ id: P1, titulo: "Implantes", filhos: [] }] }] }) },
    estudoArquivo: {
      findFirst: async ({ where }) => arquivos.find((a) => a.chave === where.chave) ?? null,
      updateMany: async ({ where, data }) => { const a = arquivos.find((x) => x.id === where.id && x.conteudo === where.conteudo); if (a) a.conteudo = data.conteudo; return { count: a ? 1 : 0 }; },
    },
    estudoAfirmacao: {
      findMany: async ({ where }) => afirmacoes.filter((r) => (where.estudoId ? r.estudoId === where.estudoId && r.noId === where.noId : (where.chave as { in: string[] }).in.includes(r.chave) && r.veredito === where.veredito)),
      upsert: async ({ where, create, update }) => { const k = where.estudoId_noId_chave, r = afirmacoes.find((x) => x.estudoId === k.estudoId && x.noId === k.noId && x.chave === k.chave); if (r) Object.assign(r, update); else afirmacoes.push({ id: `a${afirmacoes.length}`, ...create } as never); },
      updateMany: async ({ where, data }) => { const ids = (where.id as { in: string[] }).in; afirmacoes.filter((r) => ids.includes(r.id)).forEach((r) => Object.assign(r, data)); return { count: ids.length }; },
    },
    estudoVerificacao: {
      findMany: async () => verificacoes,
      upsert: async ({ where, create, update }) => { const k = where.estudoId_noId; let r = verificacoes.find((x) => x.estudoId === k.estudoId && x.noId === k.noId); if (r) Object.assign(r, update); else { r = { id: `v${verificacoes.length}`, tentativas: 0, chamadas: 0, updatedAt: new Date(agora), ...create } as never; verificacoes.push(r!); } return r!; },
      update: async ({ where, data }) => { Object.assign(verificacoes.find((x) => x.id === where.id)!, data, { updatedAt: new Date(agora) }); },
    },
  };
  return { db, arquivos, afirmacoes, verificacoes, noId, agora: () => agora, andar: (ms: number) => { agora += ms; }, texto: () => arquivos[0]!.conteudo };
}

const SEPARADAS = { afirmacoes: [
  { trecho: "o coração tem três câmaras", afirmacao: "O coração humano adulto tem três câmaras.", tipo: "numero", busca: "human heart chambers", central: false },
  { trecho: "A valva mitral tem dois folhetos", afirmacao: "A valva mitral tem dois folhetos.", tipo: "fato", busca: "mitral valve leaflets", central: false },
  { trecho: "Um marca-passo de grafeno vai dobrar a vida útil dos implantes atuais", afirmacao: "Um marca-passo de grafeno vai dobrar a vida útil dos implantes atuais.", tipo: "proposta", busca: "graphene pacemaker lifetime", central: false },
] };
const PROVAS: Record<string, { titulo: string; texto: string }[]> = {
  "human heart chambers": [PROVA],
  "mitral valve leaflets": [{ titulo: "Mitral valve", texto: "The mitral valve has two leaflets, the anterior and the posterior leaflet." }],
  "graphene pacemaker lifetime": [],
};
/** o modelo principal de mentira: separa, é o verificador da mesa, generaliza e, na conferência, escolhe a versão que tem "quatro" */
function principal(chamadas: string[]): GenConferencia {
  return (async (system: string, user: string) => {
    if (system === PROMPT_SEPARAR) { chamadas.push("separar"); return user.includes("três câmaras") || user.includes("mitral") ? SEPARADAS : { afirmacoes: [] }; }
    if (system === PROMPT_JUIZ) {
      chamadas.push("juiz");
      return { casos: [...user.matchAll(/### Caso (\d+)[^\n]*\nAFIRMAÇÃO: ([^\n]+)/g)].map(([, n, af]) =>
        af!.includes("três câmaras") ? { n: Number(n), veredito: "contradita", confianca: "alta", prova: 1, citacao: "The human heart has four chambers", porque: "são quatro", correcao: "o coração tem quatro câmaras" }
        : af!.includes("mitral") ? { n: Number(n), veredito: "sustentada", confianca: "alta", prova: 1, citacao: "The mitral valve has two leaflets", porque: "bicúspide", correcao: "" }
        : { n: Number(n), veredito: "sem_prova", confianca: "baixa", prova: 0, citacao: "", porque: "ninguém mostrou", correcao: "" }) };
    }
    if (system.includes("Você conserta um livro")) { chamadas.push("encaixar"); return { trechos: [...user.matchAll(/### Caso (\d+)\nTRECHO:\n([^\n]+)/g)].map(([, n, t]) => ({ n: Number(n), novo: t!.replace("três", "quatro") })) }; }
    if (system.includes("nível BÁSICO")) { chamadas.push("generalizar"); return { trechos: [{ n: 1, novo: "Novos materiais vêm sendo estudados para os implantes" }] }; }
    if (system.includes("JUIZ de fatos")) { chamadas.push("cego"); return { vereditos: [...user.matchAll(/### Caso (\d+)\n[^\n]*\nA: ([^\n]*)\nB: ([^\n]*)/g)].map(([, n, a, b]) => ({ n: Number(n), certa: a!.includes("quatro") ? "A" : b!.includes("quatro") ? "B" : "nenhuma" })) }; }
    chamadas.push("?"); return null;
  }) as GenConferencia;
}
/** os outros dois da mesa, de mentira, em outras famílias: o coração é falso, o quiz e a mitral são verdadeiros, o grafeno é incerto */
const mesa = (chamadas: string[]): MembroVerificador[] => (["especialista", "refutador"] as const).map((papel, i) => ({
  nome: papel, papel, agentKey: papel,
  gen: async (system, user) => {
    expect(system).toBe(PROMPT_DO_PAPEL[papel]);
    chamadas.push(`mesa:${papel}`);
    return { modelo: `m${i}`, familia: ["zai-org", "moonshotai"][i]!, valor: { votos: [...user.matchAll(/### Caso (\d+)[^\n]*\nAFIRMAÇÃO: ([^\n]+)/g)].map(([, n, af]) =>
      af!.includes("três câmaras") ? { n: Number(n), voto: "falsa", porque: "o coração humano tem quatro câmaras", prova: 1, citacao: "The human heart has four chambers", correcao: "o coração tem quatro câmaras" }
      : af!.includes("grafeno") ? { n: Number(n), voto: "incerta", porque: "não há estudo de longo prazo em humanos", conhecido: "O grafeno conduz bem e já foi testado em eletrodos.", teste: "Um ensaio com implantes acompanhados por dez anos." }
      : { n: Number(n), voto: "verdadeira", porque: "é o que a anatomia descreve" }) } };
  },
}));
const deps = (b: ReturnType<typeof banco>, chamadas: string[], extra: Partial<DepsVerificar> = {}): DepsVerificar => ({
  db: b.db, agora: b.agora, gen: principal(chamadas), verificador: { nome: "Aura", familia: "openai" }, membros: mesa(chamadas), esperar: async () => undefined, provas: async (busca) => ({ provas: PROVAS[busca] ?? [], ok: true }), ...extra,
});
const porTrecho = (b: ReturnType<typeof banco>, pedaco: string) => b.afirmacoes.find((r) => r.trecho.includes(pedaco))!;

describe("verificarLicao", () => {
  it("nível alto: o falso é corrigido no texto, o provado ganha a fonte, a proposta vira Suposição e o quiz fica comprovado", async () => {
    const b = banco(), chamadas: string[] = [], eventos: EventoVerificacao[] = [];
    await registrarLicaoGerada(b.db, E, P1, LICAO);
    const r = await verificarLicao(deps(b, chamadas, { emitir: (e) => eventos.push(e) }), E, P1);
    expect(r).toMatchObject({ estado: "feita", trocas: 1, resumo: { comprovado: 2, corrigido: 1, suposicao: 1, em_revisao: 0 } });
    expect(b.texto()).toContain("o coração tem quatro câmaras");
    expect(b.texto()).toContain("## Referências\n\n1. Autor (2020)");
    expect(porTrecho(b, "três câmaras")).toMatchObject({ veredito: "corrigido", correcao: { de: "o coração tem três câmaras", para: "o coração tem quatro câmaras", aplicada: true } });
    expect(porTrecho(b, "mitral tem dois")).toMatchObject({ veredito: "comprovado", base: "fonte", fontes: [{ titulo: "Mitral valve" }] });
    expect(porTrecho(b, "grafeno")).toMatchObject({ veredito: "suposicao", suposicao: { conhecido: "O grafeno conduz bem e já foi testado em eletrodos.", teste: "Um ensaio com implantes acompanhados por dez anos." } });
    expect(porTrecho(b, "Quantos folhetos")).toMatchObject({ tipo: "quiz", veredito: "comprovado", base: "consenso", quizIndice: 0 });
    // a mitral se resolveu no verificador, com a fonte: os outros dois nem a leram
    expect(eventos.filter((e) => e.tipo === "voto" && e.afirmacao === "A valva mitral tem dois folhetos.").map((e) => e.tipo === "voto" && e.voto.papel)).toEqual(["verificador"]);
    expect(porTrecho(b, "três câmaras").votos).toHaveLength(3);
    expect(eventos.at(-1)).toMatchObject({ tipo: "fim", chamadas: r.chamadas });
    const v = b.verificacoes[0]!;
    expect(v).toMatchObject({ estado: "feita", hashVerificado: hashDoTexto(b.texto()!), hashGerado: hashDoTexto(b.texto()!), proximaEm: null });
    expect(v.chamadas).toBe(r.chamadas);
    // de novo, sem mudança no texto: não gasta nada
    const antes = chamadas.length;
    expect((await verificarLicao(deps(b, chamadas), E, P1)).estado).toBe("ja_verificada");
    expect(chamadas).toHaveLength(antes);
  });

  it("nível básico: nada de Suposição — o trecho sem prova é reescrito de forma geral", async () => {
    const b = banco({ noId: F1 }), chamadas: string[] = [];
    await registrarLicaoGerada(b.db, E, F1, LICAO);
    const r = await verificarLicao(deps(b, chamadas), E, F1);
    expect(r.resumo!.suposicao).toBe(0);
    expect(chamadas).toContain("generalizar");
    expect(b.texto()).toContain("Novos materiais vêm sendo estudados para os implantes.");
    expect(b.texto()).not.toContain("grafeno");
    expect(porTrecho(b, "grafeno")).toMatchObject({ veredito: "corrigido", correcao: { aplicada: true } });
  });

  it("lição que uma pessoa editou (ou sem registro de como a IA deixou): o texto não muda, fica a sugestão", async () => {
    const b = banco(), chamadas: string[] = [];
    const r = await verificarLicao(deps(b, chamadas), E, P1);
    expect(b.texto()).toBe(LICAO);
    expect(r.trocas).toBe(0);
    expect(porTrecho(b, "três câmaras")).toMatchObject({ veredito: "em_revisao", pendencia: "sugestao", correcao: { para: "o coração tem quatro câmaras", aplicada: false } });
    expect(chamadas).not.toContain("cego");
    expect(b.verificacoes[0]!.estado).toBe("feita"); // sugestão espera gente, não o relógio
  });

  it("a busca caiu: a afirmação não ganha etiqueta, a lição fica parcial e volta mais tarde", async () => {
    const b = banco(), chamadas: string[] = [];
    await registrarLicaoGerada(b.db, E, P1, LICAO);
    const r = await verificarLicao(deps(b, chamadas, { provas: async () => ({ provas: [], ok: false }) }), E, P1);
    expect(r.estado).toBe("parcial");
    expect(porTrecho(b, "grafeno")).toMatchObject({ veredito: "em_revisao", pendencia: "busca" });
    expect(b.afirmacoes.some((a) => a.veredito === "suposicao")).toBe(false);
    expect(b.verificacoes[0]!.proximaEm!.getTime()).toBeGreaterThan(b.agora());
    // a 2ª passada só refaz o que ficou em revisão: o quiz, já decidido, não volta à mesa
    const antes = chamadas.filter((c) => c.startsWith("mesa")).length;
    b.andar(3_600_000);
    const r2 = await verificarLicao(deps(b, chamadas), E, P1);
    expect(r2.estado).toBe("feita");
    expect(porTrecho(b, "grafeno").veredito).toBe("suposicao");
    expect(chamadas.filter((c) => c.startsWith("mesa")).length - antes).toBe(2);
  });

  it("com o acervo da lição, a prova vem dele e a busca por afirmação fica só para o que é central ou proposta", async () => {
    const b = banco(), chamadas: string[] = [], buscadas: string[] = [], pedidas: string[][] = [];
    await registrarLicaoGerada(b.db, E, P1, LICAO);
    const acervo = async (bs: string[]) => { pedidas.push(bs); return { ok: true, artigos: [PROVA, { titulo: "Mitral valve", texto: "The mitral valve has two leaflets, the anterior and the posterior leaflet." }] }; };
    const r = await verificarLicao(deps(b, chamadas, { acervo, provas: async (busca) => { buscadas.push(busca); return { provas: [], ok: true }; } }), E, P1);
    expect(pedidas).toHaveLength(1);
    // a proposta (grafeno) e a prova para o julgamento às cegas da correção; o fato simples (mitral) não sai da lição
    expect(buscadas).toContain("graphene pacemaker lifetime");
    expect(buscadas).not.toContain("mitral valve leaflets");
    expect(r).toMatchObject({ estado: "feita", resumo: { comprovado: 2, corrigido: 1, suposicao: 1 } });
    expect(porTrecho(b, "mitral tem dois")).toMatchObject({ veredito: "comprovado", base: "fonte", fontes: [{ titulo: "Mitral valve" }] });
  });
  it("o modelo principal fora do ar (crédito acabado): a mesa não decide sozinha, o teto não é queimado e a lição volta mais tarde", async () => {
    const b = banco(), chamadas: string[] = [];
    await registrarLicaoGerada(b.db, E, P1, LICAO);
    const p = principal(chamadas);
    const gen = (async (s: string, u: string) => { if (s === PROMPT_JUIZ) { chamadas.push("juiz"); throw new Error("402"); } return p(s, u); }) as GenConferencia;
    const r = await verificarLicao(deps(b, chamadas, { gen }), E, P1);
    expect(r.estado).toBe("falhou");
    expect(chamadas.filter((c) => c === "juiz").length).toBeLessThanOrEqual(6); // sem o disjuntor seriam 7 aqui, e o teto inteiro numa lição de verdade
    expect(chamadas.some((c) => c.startsWith("mesa"))).toBe(false);
    expect(b.afirmacoes).toHaveLength(0);
    expect(b.verificacoes[0]).toMatchObject({ estado: "falhou" });
    expect(b.verificacoes[0]!.proximaEm).toBeTruthy();
  });
  it("fato público já comprovado em outro estudo é reaproveitado, sem juiz nem mesa", async () => {
    const outra: AfirmacaoRow = { id: "x", estudoId: "o".repeat(24), noId: "n", chave: chaveDe("A valva mitral tem dois folhetos."), tipo: "fato", texto: "", trecho: "", central: false, veredito: "comprovado", base: "fonte", fontes: [{ titulo: "Gray's Anatomy" }] };
    const b = banco({ outras: [outra] }), chamadas: string[] = [];
    await registrarLicaoGerada(b.db, E, P1, LICAO);
    await verificarLicao(deps(b, chamadas, { provas: async (busca) => { expect(busca).not.toContain("mitral"); return { provas: PROVAS[busca] ?? [], ok: true }; } }), E, P1);
    expect(b.afirmacoes.find((r) => r.estudoId === E && r.trecho.includes("mitral tem dois"))).toMatchObject({ veredito: "comprovado", base: "reuso", fontes: [{ titulo: "Gray's Anatomy" }] });
  });

  it("teto do dia estourado: nem começa, e marca para amanhã", async () => {
    const b = banco(), chamadas: string[] = [];
    const r = await verificarLicao(deps(b, chamadas, { tetos: { licao: 45, estudoDia: 0, dia: 4_000 } }), E, P1);
    expect(r).toMatchObject({ estado: "teto", chamadas: 0 });
    expect(chamadas).toHaveLength(0);
    expect(b.verificacoes[0]!.proximaEm!.toISOString()).toBe("2026-12-25T00:00:00.000Z");
  });

  it("o modelo não separa nada: a lição fica 'falhou' com hora para tentar de novo, e nada é gravado", async () => {
    const b = banco(), r = await verificarLicao(deps(b, [], { gen: (async () => { throw new Error("fora"); }) as GenConferencia }), E, P1);
    expect(r.estado).toBe("falhou");
    expect(b.afirmacoes).toHaveLength(0);
    expect(b.verificacoes[0]).toMatchObject({ estado: "falhou", tentativas: 1 });
  });

  it("alguém edita a lição enquanto a mesa vota: nada é trocado, fica a sugestão", async () => {
    const b = banco(), chamadas: string[] = [];
    await registrarLicaoGerada(b.db, E, P1, LICAO);
    const membros = mesa(chamadas);
    const gen0 = membros[1]!.gen;
    membros[1]!.gen = async (s, u, o) => { b.arquivos[0]!.conteudo = LICAO + "\nnota da pessoa"; return gen0(s, u, o); };
    const r = await verificarLicao(deps(b, chamadas, { membros }), E, P1);
    expect(b.texto()).toBe(LICAO + "\nnota da pessoa");
    expect(r.trocas).toBe(0);
    expect(porTrecho(b, "três câmaras")).toMatchObject({ veredito: "em_revisao", pendencia: "sugestao", correcao: { aplicada: false } });
  });
});
