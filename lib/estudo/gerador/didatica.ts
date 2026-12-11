/**
 * lib/estudo/gerador/didatica — o que faz a lição gerada ficar do nível do chat (dez/2026, comparado com o modelo de
 * prod, gpt-oss-120b): a lição sai em MARKDOWN puro (o JSON quebrava quando a lição tinha código), com a estrutura de
 * professor particular; o quiz é uma 2ª chamada, feita a partir do texto pronto, que resolve cada pergunta antes de
 * marcar a certa (os gabaritos vinham errados). Tudo aqui é puro: o licao.ts chama o modelo e grava.
 */

/** a lição tem que ter corpo: abaixo disto (ou com menos de 4 seções ##) o modelo resumiu demais e tentamos de novo */
export const MIN_TEXTO = 2_500, MIN_SECOES = 4, MAX_TEXTO = 20_000, MAX_CODIGO = 12_000;

/**
 * O MÉTODO da lição (dez/2026 — os estudos saíam com quiz e diagrama soltos e pouca explicação):
 *  1. EXPLICAR PRIMEIRO. A lição é um texto de professor; pergunta e exercício só no fim.
 *  2. DESENHO DENTRO DA EXPLICAÇÃO. O diagrama fica no ponto do texto em que ajuda a entender (não é um arquivo solto).
 *  3. EXEMPLO RESOLVIDO antes de pedir qualquer coisa a quem aprende.
 *  4. CONFERIR antes de gravar: `avaliarLicao` diz o que falta e o gerador pede de novo dizendo exatamente o quê.
 */
const DIDATICA = [
  "Escreva como um bom professor particular: caloroso, direto, frases curtas, sem enrolação e sem falar de você nem da plataforma.",
  "A lição é EXPLICAÇÃO. Quem lê ainda não sabe o assunto: ensine do zero, com calma, antes de perguntar qualquer coisa. Nada de lista " +
    "de perguntas, nada de \"reflita sobre\": explique, mostre e só então proponha UM exercício no fim.",
  "ESTRUTURA (markdown, seções com ##, nesta ordem): 1) ## Por que isso importa — 2 a 3 frases ligando à lição anterior da trilha; " +
    "2) ## A ideia central — a intuição em 2 a 3 parágrafos, com uma analogia do dia a dia; 3) ## Como funciona, passo a passo — o mecanismo " +
    "completo em vários parágrafos, com os termos técnicos explicados na primeira vez que aparecem, E o desenho (bloco ```mermaid) logo depois " +
    "do parágrafo que ele ilustra, seguido de 1 a 2 frases dizendo como ler o desenho; 4) ## Exemplo resolvido — um caso concreto do tema, com " +
    "números ou código, mostrando cada passo até o resultado; 5) ## Erro comum — o equívoco típico e como evitar; 6) ## Resumo — 3 a 5 tópicos; " +
    "7) ## Pratique — 1 exercício com a resposta comentada dentro de <details><summary>Resposta</summary>…</details>.",
  "Profundidade: entre 900 e 1.400 palavras, a maior parte em parágrafos (listas só no Resumo e em passos numerados). Sem título de 1º nível (#).",
  "EXATIDÃO: confira cada número, equação e linha de código antes de escrever. Resolva você mesmo o exemplo e o exercício e confira que a " +
    "resposta bate. Se não tiver certeza de um valor, não o use.",
  "Fórmulas e contas em LaTeX: inline $...$ e em destaque $$...$$.",
  "DESENHO (obrigatório, 1 ou 2 blocos ```mermaid DENTRO do texto, nunca no fim solto): `flowchart LR` ou `flowchart TD`, de 4 a 12 nós; " +
    "TODO rótulo entre aspas duplas, ex.: A[\"ATP (via ATP sintase)\"] e setas com texto -->|\"texto\"|; sem `&`, sem `;`, sem estilos, " +
    "sem subgraph. O desenho mostra o mecanismo desta lição (as partes e o que passa de uma para a outra), não um índice dos títulos.",
].join("\n");

const formato = (comCodigo: boolean) =>
  "Responda em MARKDOWN puro (sem JSON, sem cerca em volta de tudo): só a lição, com o(s) desenho(s) dentro dela" +
  (comCodigo
    ? " e, por último, UM bloco ```tsx arquivo (ou ```python arquivo) com um exemplo COMPLETO e curto que roda no navegador (no tsx, export " +
      "default de um componente). O código completo vai só nesse último bloco; no meio da lição, trechos de até 12 linhas e a frase " +
      "\"o exemplo completo está no arquivo ao lado\"."
    : ".");

export const promptDaLicao = (promptDoDominio: string, comCodigo: boolean) => `${promptDoDominio}\n${DIDATICA}\n${formato(comCodigo)}`;

export const PROMPT_QUIZ =
  "Você escreve o quiz de UMA lição, só sobre o que a lição ensina. Responda SOMENTE JSON: " +
  '{"quiz":[{"pergunta":"...","opcoes":["...","...","...","..."],"certa":0,"porque":"1 frase"}]} com exatamente 5 perguntas de 4 opções. ' +
  "Regras: para cada pergunta, RESOLVA antes de escolher `certa`; exatamente UMA opção correta (as outras inequivocamente erradas, mas " +
  "plausíveis); pelo menos 2 perguntas de aplicação (calcular, prever a saída do código, escolher o passo certo), não só definição; " +
  "código dentro da pergunta em `crase` simples numa linha só.";

export type Quiz = { pergunta: string; opcoes: string[]; certa: number; porque?: string }[];
export type LicaoMd = { texto: string; diagrama?: string; codigo?: { lang: "tsx" | "python"; fonte: string } };

const txt = (x: unknown): string => (typeof x === "string" ? x.trim() : "");
const MERMAID = /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|gantt|pie|mindmap|journey|timeline)\b/;
const LANG: Record<string, "tsx" | "python"> = { tsx: "tsx", jsx: "tsx", python: "python", py: "python" };
const linhasDe = (fonte: string) => fonte.split("\n").map((l) => l.trim()).filter((l) => l.length > 3);

/**
 * o markdown do modelo → texto + diagrama + código. O 1º bloco mermaid vira o diagrama; no domínio código, o bloco
 * marcado `arquivo` (ou, sem marca, o último tsx/python com mais de 12 linhas) vira o exemplo. null = curto demais.
 */
export function licaoDoMarkdown(md: unknown, comCodigo: boolean): LicaoMd | null {
  let corpo = txt(md).replace(/^```(?:markdown|md)?\s*\n([\s\S]*)\n```$/i, "$1");
  if (/^\s*\{/.test(corpo)) return null; // devolveu JSON mesmo assim
  const out: Partial<LicaoMd> = {};
  // os desenhos ficam ONDE estão, dentro da explicação (consertados); o que não é mermaid válido sai, para não virar erro na tela
  corpo = corpo.replace(/```mermaid[^\n]*\n([\s\S]*?)```/gi, (_, d: string) => {
    const diagrama = consertarMermaid(d.trim());
    if (!diagramaValido(diagrama)) return "";
    out.diagrama ??= diagrama;
    return "```mermaid\n" + diagrama + "\n```";
  });
  if (comCodigo) {
    const blocos = [...corpo.matchAll(/```([^\n`]*)\n([\s\S]*?)```/g)]
      .map((m) => ({ inteiro: m[0], info: m[1].trim().toLowerCase().split(/\s+/), fonte: m[2].replace(/\n+$/, "") }))
      .filter((b) => LANG[b.info[0] ?? ""]);
    const escolhido = blocos.filter((b) => b.info.includes("arquivo")).pop() ?? blocos.filter((b) => b.fonte.split("\n").length > 12).pop();
    if (escolhido) {
      out.codigo = { lang: LANG[escolhido.info[0]], fonte: escolhido.fonte.slice(0, MAX_CODIGO) };
      corpo = corpo.replace(escolhido.inteiro, "");
      // o modelo costuma colar o mesmo exemplo inteiro no meio do texto também (93% igual no teste): vira um aviso
      const doArquivo = new Set(linhasDe(escolhido.fonte));
      for (const b of blocos) {
        if (b === escolhido || b.fonte.split("\n").length <= 12) continue;
        const ls = linhasDe(b.fonte);
        if (ls.length && ls.filter((x) => doArquivo.has(x)).length / ls.length >= 0.6) corpo = corpo.replace(b.inteiro, "_O exemplo completo está no arquivo de código ao lado._");
      }
    }
  }
  const texto = corpo.replace(/^#\s+.+\n+/, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_TEXTO);
  if (texto.length < MIN_TEXTO || (texto.match(/^##\s/gm) ?? []).length < MIN_SECOES) return null;
  return { ...out, texto };
}

/** o desenho abre? (tipo conhecido, com conteúdo, pelo menos uma seta no fluxo, colchetes/parênteses/aspas fechando em cada linha) */
export function diagramaValido(d: string): boolean {
  if (!MERMAID.test(d)) return false;
  const linhas = d.split("\n").slice(1).map((l) => l.trim()).filter((l) => l && !l.startsWith("%%"));
  if (!linhas.length) return false;
  if (!/^(graph|flowchart)\b/.test(d)) return true;
  if (!linhas.some((l) => /--|==|-\.-/.test(l))) return false; // fluxo sem nenhuma seta
  for (const l of linhas) {
    if ((l.match(/"/g) ?? []).length % 2) return false;
    const sem = l.replace(/"[^"]*"/g, "");
    for (const [ab, fe] of [["[", "]"], ["(", ")"], ["{", "}"]]) if (sem.split(ab).length !== sem.split(fe).length) return false;
  }
  return true;
}

export type Falta = "curta" | "sem_desenho" | "sem_exemplo" | "pouca_explicacao" | "pergunta_cedo";
const RECADO: Record<Falta, string> = {
  curta: "a lição ficou curta: escreva entre 900 e 1.400 palavras, com vários parágrafos em \"A ideia central\" e \"Como funciona, passo a passo\"",
  sem_desenho: "faltou o desenho: ponha um bloco ```mermaid (flowchart, rótulos entre aspas) dentro de \"Como funciona, passo a passo\", logo depois do parágrafo que ele ilustra",
  sem_exemplo: "faltou a seção \"## Exemplo resolvido\" com um caso concreto levado até o resultado",
  pouca_explicacao: "tem lista e pergunta demais e explicação de menos: as seções de explicação precisam ser parágrafos corridos (pelo menos 60% do texto)",
  pergunta_cedo: "há perguntas para o leitor antes da explicação: explique primeiro; o único exercício vai na seção \"## Pratique\", no fim",
};
/** mínimo de palavras para a lição contar como explicação de verdade */
export const MIN_PALAVRAS = 650;

/**
 * PURO: o que FALTA para a lição passar no método (vazio = passou). Mede o texto que a pessoa vai ler: tamanho, desenho
 * dentro do texto, exemplo resolvido, quanto é parágrafo corrido e se há pergunta ao leitor antes da metade.
 */
export function avaliarLicao(texto: string): Falta[] {
  const faltas: Falta[] = [];
  const semBlocos = texto.replace(/```[\s\S]*?```/g, "").replace(/<details>[\s\S]*?<\/details>/g, "");
  const palavras = semBlocos.split(/\s+/).filter(Boolean).length;
  if (palavras < MIN_PALAVRAS) faltas.push("curta");
  if (!/```mermaid\n/.test(texto)) faltas.push("sem_desenho");
  if (!/^##\s+Exemplo/im.test(texto)) faltas.push("sem_exemplo");
  // parágrafo corrido = linha que não é título, item de lista, tabela nem citação
  const linhas = semBlocos.split("\n").map((l) => l.trim()).filter(Boolean);
  const conta = (ls: string[]) => ls.join(" ").split(/\s+/).filter(Boolean).length;
  const corridas = linhas.filter((l) => !/^(#{1,6}\s|[-*+]\s|\d+[.)]\s|\||>)/.test(l));
  if (palavras >= 200 && conta(corridas) / Math.max(1, conta(linhas)) < 0.6) faltas.push("pouca_explicacao");
  const pratique = semBlocos.search(/^##\s+Pratique/im);
  const antes = pratique >= 0 ? semBlocos.slice(0, pratique) : semBlocos;
  const primeiraMetade = antes.slice(0, Math.floor(antes.length / 2));
  if ((primeiraMetade.match(/\?/g) ?? []).length > 3) faltas.push("pergunta_cedo");
  return faltas;
}
/** o recado que volta para o modelo na 2ª tentativa: exatamente o que faltou */
export const recadoDasFaltas = (f: Falta[]): string => `A versão anterior foi recusada. Corrija e escreva a lição inteira de novo: ${f.map((x) => RECADO[x]).join("; ")}.`;

/** PURO: o nome do arquivo a partir do título da lição (sem barra, sem quebra, até 100 letras) — nada de "Diagrama.diagrama" repetido */
export function nomeDoArquivoDaLicao(titulo: string, prefixo = "", ext = ".md"): string {
  const t = String(titulo ?? "").replace(/[\\/\n\r]/g, " ").replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "").slice(0, 100) || "Lição";
  return `${prefixo ? `${prefixo} — ` : ""}${t}${ext}`;
}

/**
 * rótulo de flowchart sem aspas com ( ) , : etc. quebra o parser do mermaid (2 de 3 diagramas do teste). Põe aspas nos
 * rótulos de nó [..] (..) {..} e de seta |..| que ainda não têm — o resto do diagrama fica como veio.
 */
export function consertarMermaid(d: string): string {
  if (!/^(graph|flowchart)\b/.test(d)) return d;
  const aspas = (s: string) => `"${s.trim()}"`;
  // cada regra só olha o que está FORA de aspas (um f(x) dentro de um rótulo já com aspas fica quieto)
  const fora = (linha: string, f: (s: string) => string) => linha.split(/("[^"]*")/).map((p, i) => (i % 2 ? p : f(p))).join("");
  const regras: ((s: string) => string)[] = [
    (s) => s.replace(/\b([A-Za-z_][\w-]*)\[(?![\[(/\\])([^\]]+)\]/g, (_, id, r) => `${id}[${aspas(r)}]`),
    (s) => s.replace(/\b([A-Za-z_][\w-]*)\{(?!\{)([^}]+)\}/g, (_, id, r) => `${id}{${aspas(r)}}`),
    (s) => s.replace(/\b([A-Za-z_][\w-]*)\((?![(\[])([^()]+)\)/g, (_, id, r) => `${id}(${aspas(r)})`),
    (s) => s.replace(/\|([^|]+)\|/g, (_, r) => `|${aspas(r)}|`),
  ];
  return d.split("\n").map((linha) => (/^\s*(%%|classDef|class|style|linkStyle|click)\b/.test(linha) ? linha : regras.reduce((l, f) => fora(l, f), linha))).join("\n");
}

/** o JSON do quiz → 5 perguntas válidas (opções distintas, certa no lugar) ou null */
export function normalizarQuiz(raw: unknown): Quiz | null {
  const lista = (raw && typeof raw === "object" ? (raw as Record<string, unknown>).quiz : null) as Record<string, unknown>[] | null;
  if (!Array.isArray(lista) || lista.length !== 5) return null;
  const quiz: Quiz = [];
  for (const q of lista) {
    const pergunta = txt(q?.pergunta);
    const opcoes = Array.isArray(q?.opcoes) ? (q.opcoes as unknown[]).map(txt) : [];
    const certa = q?.certa;
    if (!pergunta || opcoes.length < 2 || opcoes.length > 5 || opcoes.some((o) => !o)) return null;
    if (new Set(opcoes.map((o) => o.toLowerCase())).size !== opcoes.length) return null; // duas iguais = duas certas
    if (typeof certa !== "number" || !Number.isInteger(certa) || certa < 0 || certa >= opcoes.length) return null;
    const porque = txt(q?.porque);
    quiz.push({ pergunta, opcoes, certa, ...(porque ? { porque } : {}) });
  }
  return quiz;
}

/** o modelo põe a certa quase sempre na mesma letra: embaralha as opções aqui (a certa vai junto) */
export function embaralharQuiz(q: Quiz, rand: () => number = Math.random): Quiz {
  return q.map((x) => {
    const ordem = x.opcoes.map((_, i) => i);
    for (let i = ordem.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
    return { ...x, opcoes: ordem.map((i) => x.opcoes[i]), certa: ordem.indexOf(x.certa) };
  });
}
