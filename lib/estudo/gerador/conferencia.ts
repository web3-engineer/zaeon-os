/**
 * lib/estudo/gerador/conferencia — a CONFERÊNCIA DE FATOS da lição (dez/2026: no laboratório a lição do coração ensinava
 * "a mitral tem três folhetos", e o erro ia parar na pergunta e na legenda do 3D). Roda depois de escrever e ANTES do quiz e
 * dos visuais, que nascem do texto já corrigido.
 *   TEXTO   1) dois REVISORES leem a lição por partes, sem saber um do outro, e apontam trecho → correção;  2) cada suspeita ganha PROVAS (Wikipédia, a web
 *           quando configurada, o resumo da fonte citada);  3) dois JUÍZES escolhem às cegas entre as duas versões, em ordens
 *           trocadas, sem saber qual é a original nem o que o revisor alegou. Conta errada em exercício ou exemplo: ele é reescrito inteiro. Só
 *           troca se a corrigida ganhar nos dois; as duas erradas = o trecho é reescrito e julgado mais uma vez;  4) lê de novo, até duas vezes: o que ainda contradiz o que foi corrigido.
 *   QUIZ    alguém RESOLVE cada pergunta sem ver o gabarito. Discordou, resolve de novo: duas vezes a mesma outra opção
 *           corrige o gabarito; sem resposta única, a pergunta é trocada (e a nova passa pela mesma prova) ou sai.
 * Falha nossa não segura a lição: sem modelo ou sem tempo ela segue como estava, com `conferido: false` no registro.
 */
import { diagramaValido, normalizarQuiz, PROMPT_QUIZ, type Quiz } from "./didatica";
import type { Fonte } from "./referencias";

export type Prova = { titulo: string; texto: string; url?: string };
export type Suspeita = { trecho: string; problema: string; correcao: string; busca: string; /** correções que só valem juntas (os passos de uma mesma conta) */ grupo?: string };
export type Troca = { de: string; para: string; motivo: string };
export type GenConferencia = <T>(system: string, user: string, o?: { temperature?: number; timeoutMs?: number }) => Promise<T>;
type Comum = { titulo: string; estudo: string; texto: string; gen: GenConferencia; fontes: Fonte[]; provas: (busca: string) => Promise<Prova[]>; /** quanto tempo (ms) ainda há */ resta?: () => number };
export type TextoConferido = { texto: string; trocas: Troca[]; duvidas: Suspeita[]; conferido: boolean };
export type QuizConferido = { quiz: Quiz; corrigidas: number; trocadas: number; removidas: number; conferido: boolean };

export const conferenciaLigada = (env: Record<string, string | undefined> = process.env): boolean => env.ESTUDO_CONFERIR?.trim() !== "0";

/** refazer conta e lembrar fato pede raciocínio: a lição é escrita pensando pouco, a conferência pensa mais ("high" passava dos 45 s do provedor) */
export const PENSAR_DA_CONFERENCIA = "medium" as const;
const RELEITURAS = 2, MAX_SUSPEITAS = 18, POR_JUIZ = 5, MIN_TEMPO = 12_000, PRAZO = 90_000;
const txt = (x: unknown, max = 1_200): string => (typeof x === "string" ? x.trim().slice(0, max) : "");

// ───────────── achar e trocar (puro) ─────────────
/** o texto sem o que o modelo não copia igual (negrito, hífen e espaço especiais, aspas curvas), com o caminho de volta */
function simples(s: string): { t: string; de: number[] } {
  let t = "";
  const de: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s[i]!;
    if (c === "*" || c === "\u00ad" || c === "\u200b") continue;
    if (/\s/.test(c)) { if (t.endsWith(" ")) continue; c = " "; }
    else if (/[\u2010-\u2015\u2212]/.test(c)) c = "-";
    else if (/[“”„]/.test(c)) c = '"';
    else if (/[‘’]/.test(c)) c = "'";
    t += c; de.push(i);
  }
  return { t, de };
}
const letra = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/** PURO: onde o trecho está no texto (todas as vezes), como [início, fim) */
export function achar(texto: string, trecho: string): [number, number][] {
  const { t, de } = simples(texto), alvo = simples(trecho).t.trim(), out: [number, number][] = [];
  if (alvo.length < 3) return out;
  for (let i = t.indexOf(alvo); i >= 0; i = t.indexOf(alvo, i + alvo.length)) {
    const f = i + alvo.length;
    if ((letra(alvo[0]) && letra(t[i - 1])) || (letra(alvo.at(-1)) && letra(t[f]))) continue;
    out.push([de[i]!, de[f - 1]! + 1]);
  }
  return out;
}

const CURTO = 25;
const conta = (s: string, x: RegExp) => (s.match(x) ?? []).length;
const citacoes = (s: string) => new Set([...s.matchAll(/\[(\d[\d\s,–-]*)\]/g)].flatMap((m) => m[1]!.match(/\d+/g) ?? []));
/** os títulos, blocos de código e <details>: a troca não cria nem apaga nenhum */
const esqueleto = (s: string) => (s.match(/^\s*#{1,6}\s|```|<\/?(?:details|summary)/gim) ?? []).map((x) => x.trim().toLowerCase()).join();
const saldo = (s: string) => ["()", "[]", "{}"].map(([a, b]) => s.split(a!).length - s.split(b!).length).join();

/** o desenho mermaid que contém a posição `i` */
const blocoEm = (s: string, i: number) => s.slice(s.lastIndexOf("```mermaid", i)).replace(/^```mermaid[^\n]*\n/i, "").split("```")[0]!.trim();
/** no desenho, uma seta falsa sai inteira: a correção dela é esta palavra */
const REMOVER = /^\(?remover\)?$/i;
const soLetras = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** PURO: o texto com o trecho corrigido em todas as vezes, ou null se não dá para trocar sem estragar a página */
export function trocar(texto: string, trecho: string, correcao: string): string | null {
  const para = correcao.trim();
  const lugares = achar(texto, trecho);
  // trecho curto que se repete ("0,5") quer dizer coisas diferentes em cada lugar
  if (!lugares.length || (lugares.length > 1 && trecho.trim().length < CURTO) || !para || para.length > trecho.length * 3 + 200 || (para.includes("\n") && !trecho.includes("\n"))) return null;
  let out = texto;
  for (const [i, f] of [...lugares].reverse()) {
    let ini = i, fim = f;
    // o negrito que abre fora e fecha dentro (ou o contrário) entra inteiro na troca
    if (conta(out.slice(ini, fim), /\*\*/g) % 2) { if (out.slice(ini - 2, ini) === "**") ini -= 2; else if (out.slice(fim, fim + 2) === "**") fim += 2; }
    const noDesenho = /```mermaid[^`]*$/i.test(out.slice(0, ini));
    if (REMOVER.test(para)) {
      const de = out.lastIndexOf("\n", ini - 1), ate = out.indexOf("\n", fim);
      if (!noDesenho || de < 0 || ate < 0 || soLetras(out.slice(de, ate)) !== soLetras(out.slice(ini, fim)) || !/--|==|-\.-/.test(out.slice(ini, fim))) return null;
      const sem = out.slice(0, de) + out.slice(ate);
      if (!diagramaValido(blocoEm(sem, de))) return null;
      out = sem; continue;
    }
    const antes = out.slice(ini, fim);
    if (noDesenho && soLetras(antes) === soLetras(para)) return null; // só o traço da seta mudou: nenhum fato
    if (esqueleto(antes) !== esqueleto(para)) return null;
    if (conta(antes, /\*\*/g) % 2 !== conta(para, /\*\*/g) % 2 || conta(antes, /\$/g) % 2 !== conta(para, /\$/g) % 2) return null;
    if (conta(antes, /`/g) % 2 !== conta(para, /`/g) % 2 || saldo(antes) !== saldo(para)) return null;
    const naLinha = out.slice(out.lastIndexOf("\n", ini - 1) + 1, ini);
    if (/^\s*\|/.test(naLinha + antes) && (conta(antes, /\|/g) !== conta(para, /\|/g) || para.includes("\n"))) return null;
    const havia = citacoes(antes);
    if ([...citacoes(para)].some((n) => !havia.has(n))) return null;
    const novo = out.slice(0, ini) + para + out.slice(fim);
    if (noDesenho && !diagramaValido(blocoEm(novo, ini))) return null;
    out = novo;
  }
  return out === texto ? null : out;
}

/** PURO: a lição em até `n` partes de tamanho parecido, sem partir seção (o modelo acha mais erro em texto curto) */
export function partesDaLicao(texto: string, n: number): string[] {
  const secoes = texto.split(/(?=^## )/m), alvo = texto.length / n, out: string[] = [];
  for (const s of secoes) {
    const u = out.at(-1);
    if (u !== undefined && (u.length + s.length / 2 <= alvo || out.length >= n)) out[out.length - 1] = u + s;
    else out.push(s);
  }
  return out;
}

// ───────────── os pedidos ─────────────
const REVISOR =
  "Você é o REVISOR técnico de um livro didático: especialista no assunto, cético, e responsável por nenhum aluno aprender nada errado. " +
  "Leia cada frase e procure ERRO DE FATO: afirmação falsa, número ou unidade errada, nome trocado, causa e efeito invertidos, lado ou direção " +
  "trocada, conta errada (REFAÇA cada conta, passo a passo), resposta de exercício errada, fórmula aplicada ao caso errado, comando, menu ou função " +
  "que não existe, contradição com outra parte do texto, afirmação com [n] que a fonte n não sustenta, seta do desenho que diz algo falso. " +
  "NÃO aponte estilo, ênfase, falta de detalhe, simplificação que continua verdadeira, arredondamento aceitável, analogia nem sigla: a sigla em português que o texto define vale, não troque pela inglesa. Na dúvida se é erro, não aponte. " +
  'Responda SOMENTE JSON: {"erros":[{"trecho":"...","problema":"...","correcao":"...","busca":"...","grupo":""}]}. ' +
  "`trecho`: copiado LETRA POR LETRA do texto, a menor parte que contém o erro inteiro e faz sentido sozinha (5 a 40 palavras; numa tabela, a linha; no desenho, o rótulo). Seta falsa no desenho: `trecho` = a linha inteira dela e `correcao` = \"REMOVER\". " +
  "O mesmo erro em frases diferentes = um item para cada frase. Se a conta errada passa para os passos seguintes, um item para CADA número afetado, até o resultado final e o comentário sobre ele, " +
  "todos com o mesmo `grupo` (\"g1\", \"g2\"…): eles só valem juntos. " +
  "`problema`: uma frase. `correcao`: o texto que entra no lugar EXATO do trecho, em português, no mesmo tom e formato (fórmulas, negrito e [n] iguais), só com o fato consertado; " +
  "nunca um comentário. Comando, menu, função, nome ou número que você não SABE qual é o certo: a correção tira o detalhe e diz o geral (\"pelo menu de exportação\"), sem pôr outro palpite no lugar. " +
  "Não diga que uma fonte não existe: só confira se ela sustenta a frase. `busca`: 3 a 7 palavras em INGLÊS para achar esse fato numa enciclopédia. Sem erro: {\"erros\":[]}.";
const JUIZ =
  "Você é o JUIZ de fatos de um livro didático. Em cada caso há duas versões da mesma frase, A e B, em ordem sorteada, e às vezes PROVAS. Decida qual é " +
  "VERDADEIRA. Leia as provas primeiro: elas valem mais que a sua memória, mas só quando falam do mesmo assunto. Conta ou dedução: refaça inteira; só é correta se cada passo, o resultado e o enunciado fecham entre si. Desenho (flowchart): siga cada seta, do começo ao fim; só é correto se todas dizem algo verdadeiro. " +
  'Responda SOMENTE JSON: {"vereditos":[{"n":1,"porque":"1 frase","certa":"A"}]}, um por caso. `certa`: "A" ou "B" quando só essa é correta (ou a outra contém um erro que ' +
  'essa não tem); "ambas" se as duas são corretas; "nenhuma" se as duas têm erro ou se não dá para saber. Versão que cita um menu, comando ou nome que você não reconhece com segurança não é correta. Não escolha por estilo nem por ser mais completa.';
const REESCREVE =
  "Você corrige um livro didático. Cada caso traz um TRECHO com um erro apontado e uma correção que também não serviu. Escreva o trecho INTEIRO de novo, verdadeiro do começo ao fim: refaça a conta ou " +
  "dedução com os números do enunciado, ajuste todos os passos e o comentário sobre o resultado, e mantenha o tamanho, o tom e o formato (markdown, fórmulas, negrito, [n], <details>). Se o enunciado não decide a resposta (falta dizer se é ácido ou base, por exemplo), complete o enunciado. No desenho (flowchart), crie a caixa que faltar para toda seta ser verdadeira. O que você não sabe com certeza " +
  "(menu, comando, nome, número) sai, trocado por uma frase geral verdadeira. Só o trecho, sem comentário sobre a correção. " +
  'Responda SOMENTE JSON: {"trechos":[{"n":1,"novo":"..."}]}.';
const RESOLVE =
  "Você é um especialista que RESOLVE um quiz sem conhecer o gabarito. Para cada pergunta, resolva do zero (faça as contas) e só então olhe as opções. A lição serve de " +
  "contexto; se ela contrariar um fato estabelecido, vale o fato. " +
  'Responda SOMENTE JSON: {"respostas":[{"n":1,"porque":"1 frase explicando a resposta para o aluno","certas":["b"]}]}, uma por pergunta. `certas`: as letras de TODAS as opções ' +
  "defensáveis como corretas: uma só, quando a pergunta é boa; mais de uma, se há ambiguidade; [] se nenhuma está certa ou se a pergunta parte de algo falso.";

/** cada revisor começa por um lado: dois olhares iguais deixam passar a mesma coisa */
const FOCOS = [
  " Comece pelos FATOS: nomes, quantidades, lugares, direções, causas, datas, o que cada coisa faz; confira também tabelas, desenho e o que é repetido em outra seção.",
  " Comece pelas CONTAS e pelos EXERCÍCIOS: refaça cada conta com os números dados, confira se a fórmula é a certa para o caso, se os dados do enunciado são possíveis entre si, se as unidades fecham, se o resultado é plausível no mundo real (valor muito longe do que se mede de verdade = fórmula ou dado errado) e se cada resposta está certa; depois comandos, código e o resto.",
];
const cabeca = (a: Comum) => `Lição "${a.titulo}" (estudo: ${a.estudo})`;
const tempo = (a: Comum) => Math.min(PRAZO, (a.resta ?? (() => Infinity))());
const listaDe = (x: unknown, campo: string): Record<string, unknown>[] | null => {
  const l = x && typeof x === "object" ? (x as Record<string, unknown>)[campo] : null;
  return Array.isArray(l) ? l.filter((i): i is Record<string, unknown> => !!i && typeof i === "object") : null;
};
const daFonte = (f: Fonte) => `[${f.n}] ${f.titulo}${f.resumo ? `: ${f.resumo}` : ""}`;

// ───────────── o texto ─────────────
/** PURO: a única novidade da correção é uma sigla que a lição não usa (ADA → LAD): não é fato, e deixaria duas siglas para a mesma coisa */
export function soTrocaSigla(texto: string, trecho: string, correcao: string): boolean {
  const palavras = (s: string): string[] => s.match(/[\p{L}\p{N}]+/gu) ?? [], antes = new Set(palavras(trecho)), daLicao = new Set(palavras(texto));
  const depois = palavras(correcao), novas = depois.filter((p) => !antes.has(p));
  return novas.length > 0 && novas.every((p) => /^[A-Z]{1,5}[a-z]?$/.test(p) && !daLicao.has(p)) && [...antes].some((p) => /^[A-Z]{2,5}[a-z]?$/.test(p) && !depois.includes(p));
}

/** uma leitura do revisor: as suspeitas que estão mesmo no texto e que daria para trocar (null = o modelo não respondeu) */
async function revisar(a: Comum, texto: string, parte: string, extra = ""): Promise<Suspeita[] | null> {
  const citadas = citacoes(parte), fontes = a.fontes.filter((f) => citadas.has(String(f.n)));
  const user = `${cabeca(a)}.${extra}\n\nTEXTO:\n${parte}` + (fontes.length ? `\n\nFONTES citadas neste texto (confira se sustentam o que é atribuído a elas):\n${fontes.map(daFonte).join("\n")}` : "");
  const erros = listaDe(await a.gen<unknown>(REVISOR, user, { temperature: 0.1, timeoutMs: tempo(a) }).catch(() => null), "erros");
  return erros && erros.map((e) => ({ trecho: txt(e.trecho), problema: txt(e.problema, 400), correcao: txt(e.correcao), busca: txt(e.busca, 160), ...(txt(e.grupo, 20) ? { grupo: txt(e.grupo, 20) } : {}) }))
    .filter((s) => s.trecho && s.correcao && !soTrocaSigla(texto, s.trecho, s.correcao) && trocar(texto, s.trecho, s.correcao) !== null);
}

/** o parágrafo em volta, com o trecho em branco: contexto sem dizer qual é a versão original */
function contexto(texto: string, trecho: string): string {
  const [i, f] = achar(texto, trecho)[0]!;
  return `${secaoEm(texto, i)} … ${texto.slice(0, i).split(/\n\n/).at(-1)!.slice(-350)}[…]${texto.slice(f).split(/\n\n/)[0]!.slice(0, 250)}`.replace(/\s+/g, " ");
}
const secaoEm = (texto: string, i: number) => texto.slice(0, i).match(/^#{2,4} .+$/gm)?.at(-1) ?? "";

const LIMITE = /^\s*(#{1,6}\s|```|<\/?details|<\/?summary)|<\/?(details|summary)/i;
/** PURO: as linhas inteiras em volta de [i, f), até a linha em branco, título, bloco de código ou <details>; `vizinhos` = quantos blocos a mais de cada lado */
export function bloco(texto: string, i: number, f: number, vizinhos = 0): string {
  const linhas = texto.split("\n");
  let pos = 0, a = 0, b = 0;
  linhas.forEach((l, k) => { if (pos <= i) a = k; if (pos < f) b = k; pos += l.length + 1; });
  const andar = (k: number, passo: 1 | -1) => {
    for (let n = 0; ; n++) {
      while (linhas[k + passo]?.trim() && !LIMITE.test(linhas[k + passo]!)) k += passo;
      let q = k + passo;
      while (q >= 0 && q < linhas.length && !linhas[q]!.trim()) q += passo;
      if (n >= vizinhos || q < 0 || q >= linhas.length || LIMITE.test(linhas[q]!)) return k;
      k = q;
    }
  };
  return linhas.slice(andar(a, -1), andar(b, 1) + 1).join("\n");
}

/** PURO: o exercício ou o exemplo resolvido que contém a posição (enunciado, passos e resposta), ou null fora deles */
export function exercicioEm(texto: string, i: number): string | null {
  const ini = Math.max(0, texto.lastIndexOf("\n## ", i) + 1), prox = texto.indexOf("\n## ", Math.max(i, ini));
  const secao = texto.slice(ini, prox < 0 ? undefined : prox), titulo = secao.match(/^## .*\n+/)?.[0] ?? "";
  if (!/^## +(Exemplo|Pratique|Exerc)/i.test(titulo)) return null;
  // cada exercício começa numa linha "1. …" ou "### …" que não está dentro de uma resposta
  const inicios: number[] = [];
  let pos = 0, dentro = 0;
  for (const l of secao.split("\n")) {
    if (!dentro && pos && (/^### /.test(l) || (/^## +(Pratique|Exerc)/i.test(titulo) && /^\d+[.)] /.test(l)))) inicios.push(pos);
    dentro += conta(l, /<details/gi) - conta(l, /<\/details>/gi); pos += l.length + 1;
  }
  const pratica = /^## +(Pratique|Exerc)/i.test(titulo) && inicios.length > 0, cortes = pratica ? inicios : [titulo.length];
  const k = cortes.filter((c) => ini + c <= i).length - 1;
  return k < 0 ? null : secao.slice(cortes[k], cortes[k + 1]).trim() || null;
}

/** o que vai a julgamento: uma correção, ou todas as de uma mesma conta */
type Caso = { itens: Suspeita[]; antes: string; depois: string; contexto: string; /** o exercício inteiro, quando é ele que vai ser reescrito */ alvo?: string };
const DE_CONTA = /[$=≈×\\]/, MAX_BLOCO = 5_000;
function casosDe(texto: string, suspeitas: Suspeita[]): Caso[] {
  const grupos = new Map<string, Suspeita[]>();
  // a caixa do desenho vale para todas as setas que passam por ela: o desenho muda inteiro ou não muda (tirar uma seta falsa é local)
  const noDesenho = (s: Suspeita) => !REMOVER.test(s.correcao) && ((texto.slice(0, achar(texto, s.trecho)[0]?.[0] ?? 0).match(/^\s*```.*$/gm) ?? []).length % 2 === 1);
  suspeitas.forEach((s, i) => { const k = noDesenho(s) ? "desenho" : s.grupo ?? `só ${i}`; grupos.set(k, [...(grupos.get(k) ?? []), s]); });
  return [...grupos.values()].map((itens) => {
    const lugares = itens.map((s) => achar(texto, s.trecho)[0]!), i = Math.min(...lugares.map((l) => l[0])), f = Math.max(...lugares.map((l) => l[1]));
    if (itens.length > 1 || DE_CONTA.test(itens[0]!.trecho) || noDesenho(itens[0]!)) {
      // a conta inteira, antes e depois: dá para ver se os passos fecham
      const antes = bloco(texto, i, f, 1);
      const depois = itens.reduce<string | null>((t, s) => t && trocar(t, s.trecho, s.correcao), antes);
      if (depois && antes.length <= MAX_BLOCO && !antes.includes("```")) return { itens, antes, depois, contexto: secaoEm(texto, i) };
    }
    return { itens, antes: itens.map((s) => s.trecho).join("\n"), depois: itens.map((s) => s.correcao).join("\n"), contexto: contexto(texto, itens[0]!.trecho) };
  });
}

type Voto = "nova" | "original" | "nenhuma";
/** o veredito dos dois juízes para cada caso ("nova" só se os dois ficarem com ela), com as provas que leram */
async function julgar(a: Comum, casos: Caso[]): Promise<{ votos: Voto[]; respondeu: boolean }> {
  const comProvas = await Promise.all(casos.map(async (c) => ({ c, provas: (await Promise.all([...new Set(c.itens.map((s) => s.busca).filter(Boolean))].slice(0, 2).map((b) => a.provas(b).catch(() => [] as Prova[])))).flat() })));
  const grupos = Array.from({ length: Math.ceil(casos.length / POR_JUIZ) }, (_, g) => comProvas.slice(g * POR_JUIZ, (g + 1) * POR_JUIZ));
  const perguntar = async (grupo: typeof comProvas, inverte: number): Promise<Record<string, unknown>[] | null> => {
    const user = `${cabeca(a)}.\n\n` + grupo.map(({ c, provas }, i) => {
      const [A, B] = (i + inverte) % 2 ? [c.antes, c.depois] : [c.depois, c.antes];
      const citadas = citacoes(c.antes);
      const provado = [...a.fontes.filter((f) => citadas.has(String(f.n))).map((f) => `- FONTE ${daFonte(f)}`), ...provas.map((p) => `- ${p.titulo}: ${p.texto}`)].join("\n").slice(0, 3_500);
      const linha = (x: string) => (REMOVER.test(x) ? "(o desenho fica sem esta seta)" : x.replace(/\s*\n\s*/g, " ⏎ "));
      return `### Caso ${i + 1}\nContexto: ${c.contexto}\nA: ${linha(A)}\nB: ${linha(B)}\nPROVAS:\n${provado || "(nenhuma achada)"}`;
    }).join("\n\n");
    const vs = listaDe(await a.gen<unknown>(JUIZ, user, { temperature: 0, timeoutMs: tempo(a) }).catch(() => null), "vereditos");
    if (vs || grupo.length < 2 || tempo(a) < MIN_TEMPO) return vs;
    // a resposta não veio (em geral, comprida demais): em duas metades, para um caso difícil não derrubar os outros
    const m = Math.ceil(grupo.length / 2), [x, y] = await Promise.all([perguntar(grupo.slice(0, m), inverte), perguntar(grupo.slice(m), inverte + m)]);
    return x || y ? [...(x ?? []), ...(y ?? []).map((v) => ({ ...v, n: Number(v.n) + m }))] : null;
  };
  const res = await Promise.all(grupos.map((g) => Promise.all([perguntar(g, 0), perguntar(g, 1)])));
  const votos = res.flatMap((dois, g) => grupos[g]!.map((_, i): Voto => {
    const cada = dois.map((vs, inverte): Voto => {
      const v = txt(vs?.find((x) => Number(x.n) === i + 1)?.certa).toUpperCase();
      return v === "NENHUMA" ? "nenhuma" : v === ((i + inverte) % 2 ? "B" : "A") ? "nova" : "original";
    });
    return cada.every((v) => v === "nova") ? "nova" : cada.includes("original") ? "original" : "nenhuma";
  }));
  return { votos, respondeu: res.some((dois) => dois.every(Boolean)) };
}

/** as duas versões estavam erradas: o trecho é escrito de novo, inteiro */
async function reescrever(a: Comum, texto: string, casos: Caso[]): Promise<Caso[]> {
  const alvos = casos.map((c) => {
    if (c.alvo) return { c, trecho: c.alvo };
    const l = c.itens.map((s) => achar(texto, s.trecho)[0]).filter((x) => !!x);
    return { c, trecho: l.length ? bloco(texto, Math.min(...l.map((x) => x![0])), Math.max(...l.map((x) => x![1])), c.itens.some((s) => DE_CONTA.test(s.trecho)) ? 1 : 0) : "" };
  }).filter((x) => x.trecho && x.trecho.length <= MAX_BLOCO && !x.trecho.includes("```"));
  if (!alvos.length) return [];
  const user = `${cabeca(a)}.\n\n` + alvos.map(({ c, trecho }, i) => `### Caso ${i + 1}\nTRECHO:\n${trecho}\nERRO APONTADO: ${c.itens.map((s) => s.problema).join(" ")}\nCORREÇÃO QUE NÃO SERVIU: ${c.itens.map((s) => s.correcao).join(" / ")}`).join("\n\n");
  const novos = listaDe(await a.gen<unknown>(REESCREVE, user, { temperature: 0.1, timeoutMs: tempo(a) }).catch(() => null), "trechos") ?? [];
  return alvos.flatMap(({ c, trecho }, i) => {
    const novo = txt(novos.find((x) => Number(x.n) === i + 1)?.novo, MAX_BLOCO * 2).replace(/^[\s\S]*?\bTRECHO:\s*/, "").replace(/\n+(?:ERRO APONTADO|CORREÇÃO QUE NÃO SERVIU):[\s\S]*$/, "");
    if (!novo || trocar(texto, trecho, novo) === null) return [];
    return [{ itens: [{ trecho, correcao: novo, problema: c.itens.map((s) => s.problema).join(" "), busca: c.itens.find((s) => s.busca)?.busca ?? "" }], antes: trecho, depois: novo, contexto: c.contexto }];
  });
}

export async function conferirTexto(a: Comum & { partes?: number; /** quantos revisores leem cada parte */ leituras?: number; /** erros JÁ apontados por outro (o Conselho, lib/estudo/verificar): não há leitura de revisor, só o julgamento às cegas e a troca */ apontadas?: Suspeita[] }): Promise<TextoConferido> {
  let texto = a.texto, conferido = false;
  const trocas: Troca[] = [], duvidas: Suspeita[] = []; // dúvida = apontada, mas os juízes não ficaram com a correção
  const rodada = async (achados: (Suspeita[] | null)[]) => {
    const vistos = new Set<string>();
    const novas = achados.flatMap((x) => x ?? []).filter((s) => {
      const k = simples(s.trecho).t;
      // a 2ª leitura não desfaz a 1ª, nem volta ao que o juiz já recusou
      if (vistos.has(k) || trocas.some((t) => simples(t.para).t.includes(k) || k.includes(simples(t.para).t)) || duvidas.some((d) => simples(d.trecho).t === k)) return false;
      vistos.add(k); return true;
    }).slice(0, MAX_SUSPEITAS);
    if (!novas.length) return true;
    if (tempo(a) < MIN_TEMPO) { duvidas.push(...novas); return false; }
    // conta errada em exercício: o conserto é o exercício inteiro (o número do enunciado mexe em todos os passos)
    const deExercicio = new Map<string, Suspeita[]>(), soltas: Suspeita[] = [];
    for (const s of novas) {
      const ex = DE_CONTA.test(s.trecho + s.correcao) || s.grupo || /\d/.test(s.correcao) ? exercicioEm(texto, achar(texto, s.trecho)[0]![0]) : null;
      if (ex && ex.length <= MAX_BLOCO && !ex.includes("```")) deExercicio.set(ex, [...(deExercicio.get(ex) ?? []), s]); else soltas.push(s);
    }
    const [casos, exercicios] = await Promise.all([casosDe(texto, soltas), reescrever(a, texto, [...deExercicio].map(([alvo, itens]) => ({ itens, antes: alvo, depois: alvo, contexto: "", alvo })))]);
    const { votos: todos, respondeu } = await julgar(a, [...casos, ...exercicios]), votos = todos.slice(0, casos.length);
    const aplicar = (c: Caso) => {
      // outra troca pode ter mexido no mesmo lugar; meia conta corrigida é pior que a errada inteira: ou entram todas, ou nenhuma
      const novo = c.itens.reduce<string | null>((t, s) => t && trocar(t, s.trecho, s.correcao), texto);
      if (!novo) { duvidas.push(...c.itens); return; }
      texto = novo;
      trocas.push(...c.itens.map((s) => ({ de: s.trecho, para: s.correcao, motivo: s.problema })));
    };
    exercicios.forEach((c, i) => { if (todos[casos.length + i] === "nova") aplicar(c); });
    duvidas.push(...[...deExercicio.values()].flat());
    casos.forEach((c, i) => { if (votos[i] === "nova") aplicar(c); else if (votos[i] === "original") duvidas.push(...c.itens); });
    const erradas = casos.filter((_, i) => votos[i] === "nenhuma");
    if (erradas.length && tempo(a) >= MIN_TEMPO) {
      const refeitas = await reescrever(a, texto, erradas);
      const { votos: v2 } = refeitas.length ? await julgar(a, refeitas) : { votos: [] as Voto[] };
      refeitas.forEach((c, i) => { if (v2[i] === "nova") aplicar(c); });
    }
    duvidas.push(...erradas.flatMap((c) => c.itens));
    return respondeu;
  };
  if (tempo(a) < MIN_TEMPO) return { texto, trocas, duvidas, conferido };
  if (a.apontadas) {
    conferido = await rodada([a.apontadas.filter((s) => s.trecho && s.correcao && trocar(texto, s.trecho, s.correcao) !== null)]);
    return { texto, trocas, duvidas: duvidas.filter((s) => achar(texto, s.trecho).length), conferido };
  }
  const leituras = a.leituras ?? 2;
  // o "g1" de um revisor não é o do outro
  const primeira = await Promise.all(partesDaLicao(texto, a.partes ?? 3).flatMap((p) => Array.from({ length: leituras }, () => p)).map(async (p, i) => (await revisar(a, texto, p, leituras > 1 ? FOCOS[(i % leituras) % FOCOS.length] : ""))?.map((s) => (s.grupo ? { ...s, grupo: `${i}:${s.grupo}` } : s)) ?? null));
  // cada parte lida por pelo menos um dos revisores
  conferido = (await rodada(primeira)) && primeira.every((_, i) => i % leituras !== 0 || primeira.slice(i, i + leituras).some((x) => x !== null));
  for (let i = 0, antes = 0; i < RELEITURAS && trocas.length > antes && tempo(a) >= MIN_TEMPO; i++) {
    antes = trocas.length;
    const extra = ` Estes fatos JÁ foram corrigidos no texto; aponte o que em qualquer outro lugar ainda os contradiz (resumo, tabela, desenho, resposta de exercício) e qualquer outro erro. Esta lista é só para comparar, não a revise:\n${trocas.map((t) => `- ${t.para.replace(/\s+/g, " ").slice(0, 300)}`).join("\n")}`;
    await rodada([await revisar(a, texto, texto, extra)]);
  }
  // o que uma troca acabou resolvendo não é mais dúvida
  return { texto, trocas, duvidas: duvidas.filter((s) => achar(texto, s.trecho).length), conferido };
}

// ───────────── o quiz ─────────────
const LETRAS = "abcde";
type Resolvida = { certas: number[]; porque: string };
async function resolver(a: Comum, quiz: Quiz): Promise<(Resolvida | null)[] | null> {
  const user = `${cabeca(a)}.\n\nLIÇÃO:\n${a.texto}\n\nPERGUNTAS:\n${quiz.map((q, i) => `${i + 1}. ${q.pergunta}\n${q.opcoes.map((o, j) => `   ${LETRAS[j]}) ${o}`).join("\n")}`).join("\n\n")}`;
  const r = listaDe(await a.gen<unknown>(RESOLVE, user, { temperature: 0.1, timeoutMs: tempo(a) }).catch(() => null), "respostas");
  return r && quiz.map((q, i) => {
    const x = r.find((y) => Number(y.n) === i + 1);
    if (!Array.isArray(x?.certas)) return null;
    const certas = [...new Set(x.certas.map((c) => (typeof c === "number" ? c : LETRAS.indexOf(String(c).trim().toLowerCase()[0] ?? "?"))))].filter((c) => c >= 0 && c < q.opcoes.length);
    return { certas, porque: txt(x.porque, 400) };
  });
}
const bate = (q: Quiz[number], r: Resolvida | null) => !r || (r.certas.length === 1 && r.certas[0] === q.certa);

export async function conferirQuiz(a: Comum & { quiz: Quiz }): Promise<QuizConferido> {
  const out = { quiz: a.quiz, corrigidas: 0, trocadas: 0, removidas: 0, conferido: false };
  if (tempo(a) < MIN_TEMPO) return out;
  const r1 = await resolver(a, a.quiz);
  if (!r1 || r1.every((x) => !x)) return out;
  out.conferido = r1.every(Boolean);
  const discordou = a.quiz.map((_, i) => i).filter((i) => !bate(a.quiz[i]!, r1[i]!));
  if (!discordou.length) return out;
  const quiz: (Quiz[number] | null)[] = [...a.quiz];
  const r2 = tempo(a) >= MIN_TEMPO ? await resolver(a, discordou.map((i) => a.quiz[i]!)) : null;
  const ruins: number[] = [];
  discordou.forEach((i, k) => {
    const um = r1[i]!, dois = r2?.[k];
    if (dois && bate(a.quiz[i]!, dois)) return;
    if (dois && um.certas.length === 1 && dois.certas.length === 1 && um.certas[0] === dois.certas[0]) {
      quiz[i] = { ...a.quiz[i]!, certa: dois.certas[0]!, porque: dois.porque || um.porque }; out.corrigidas++;
    } else ruins.push(i);
  });
  if (ruins.length) {
    const pedido = `${cabeca(a)}:\n\n${a.texto}\n\nO quiz já tem estas perguntas:\n${quiz.map((q) => `- ${q!.pergunta}`).join("\n")}\n\n` +
      `Estas foram RECUSADAS (sem resposta única ou com premissa falsa):\n${ruins.map((i) => `- ${a.quiz[i]!.pergunta}${r1[i]!.porque ? ` (${r1[i]!.porque})` : ""}`).join("\n")}\n\nEscreva exatamente ${ruins.length} pergunta(s) nova(s), sobre outros pontos da lição.`;
    const novas = tempo(a) >= MIN_TEMPO ? normalizarQuiz(await a.gen<unknown>(PROMPT_QUIZ.replace("exatamente 5 perguntas", `exatamente ${ruins.length} pergunta(s)`).replace("Espalhe as 5", "Espalhe-as"), pedido, { temperature: 0.3, timeoutMs: tempo(a) }).catch(() => null), ruins.length) : null;
    const r3 = novas && tempo(a) >= MIN_TEMPO ? await resolver(a, novas) : null;
    ruins.forEach((i, k) => {
      const boa = novas && r3?.[k] && bate(novas[k]!, r3[k]!);
      quiz[i] = boa ? novas[k]! : null;
      if (boa) out.trocadas++; else out.removidas++;
    });
  }
  return { ...out, quiz: quiz.filter((q): q is Quiz[number] => !!q) };
}

/** as provas de um fato: a enciclopédia e, onde houver busca na web configurada, os trechos dela. Nunca lança. */
export async function provasDoFato(busca: string): Promise<Prova[]> {
  const [{ buscarEnciclopedia }, { webSearch, webSearchConfigurada }] = await Promise.all([import("@/lib/search/enciclopedia"), import("@/lib/search/web")]);
  const [enc, web] = await Promise.all([buscarEnciclopedia(busca), webSearchConfigurada() ? webSearch(busca, { max: 4, timeoutMs: 6_000 }) : null]);
  return [...enc, ...(web?.ok ? web.results.map((r) => ({ titulo: r.title, texto: r.snippet, url: r.url })) : [])];
}
