/**
 * lib/estudo/gerador/didatica — o que faz a lição gerada ficar do nível do chat (dez/2026, comparado com o modelo de
 * prod, gpt-oss-120b): a lição sai em MARKDOWN puro (o JSON quebrava quando a lição tinha código), com a estrutura de
 * professor particular; o quiz é uma 2ª chamada, feita a partir do texto pronto, que resolve cada pergunta antes de
 * marcar a certa (os gabaritos vinham errados). Tudo aqui é puro: o licao.ts chama o modelo e grava.
 */

/** a lição tem que ter corpo: abaixo disto (ou com menos de 4 seções ##) o modelo resumiu demais e tentamos de novo */
export const MIN_TEXTO = 2_500, MIN_SECOES = 4, MAX_TEXTO = 40_000, MAX_CODIGO = 12_000;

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
  // dez/2026 (pedido do Martinez: "muito guia, coisa simples"): a lição é um CAPÍTULO, no molde do Dive into Deep Learning
  // (d2l.ai): intuição → formalização → mecanismo → exemplo → o que a literatura diz → prática real → exercícios.
  "ESTRUTURA (markdown, seções com ##, nesta ordem): 1) ## Por que isso importa — 1 parágrafo ligando à lição anterior da trilha e ao " +
    "projeto do grupo; 2) ## A ideia central — a intuição em 2 a 4 parágrafos, com uma analogia do dia a dia; 3) ## Fundamentos — as " +
    "definições formais, a notação e (quando o tema tiver) as equações em LaTeX, cada símbolo explicado; 4) ## Como funciona, passo a passo — " +
    "o mecanismo completo em vários parágrafos, com os termos técnicos explicados na primeira vez que aparecem, E o desenho (bloco ```mermaid) " +
    "logo depois do parágrafo que ele ilustra, seguido de 1 a 2 frases dizendo como ler o desenho; 5) ## Exemplo resolvido — um caso concreto " +
    "do tema, com números ou código, mostrando cada passo até o resultado; 6) ## O que a literatura diz — os resultados, as variações e os " +
    "debates do assunto, CITANDO as fontes numeradas; inclua as limitações conhecidas; 7) ## Na prática — onde isso aparece num produto ou " +
    "num trabalho real e as decisões que um profissional toma; 8) ## Erro comum — o equívoco típico e como evitar; 9) ## Resumo — 4 a 6 " +
    "tópicos; 10) ## Pratique — 3 exercícios em dificuldade crescente (conceito, aplicação, desafio), cada um com a resposta comentada dentro " +
    "de <details><summary>Resposta</summary>…</details>.",
  "RITMO: a lição é lida em CARDS que abrem um por vez. Cada parágrafo ensina UMA ideia completa, em 40 a 90 palavras, e termina antes de " +
    "a próxima ideia começar; nunca escreva parágrafo com mais de 110 palavras: divida em dois. Nas seções com mais de 3 parágrafos, abra " +
    "cada ideia nova com um subtítulo ### curto que diga o que se aprende ali. Isto muda o corte, não a profundidade: não resuma nada.",
  "Profundidade: entre 1.800 e 2.800 palavras, a maior parte em parágrafos (listas só no Resumo e em passos numerados). Sem título de 1º " +
    "nível (#). Nada de \"guia rápido\" nem de tópicos soltos: é um capítulo para estudar de verdade.",
  "REFERÊNCIAS: quando o pedido trouxer a lista FONTES, apoie as afirmações nelas e cite pelo número entre colchetes, ex.: [2] ou [1, 4] — " +
    "pelo menos 3 fontes diferentes, sobretudo em \"O que a literatura diz\". Cite SÓ as fontes da lista; não invente autor, ano, título " +
    "nem link. NÃO escreva a seção de referências: ela é montada depois, a partir dos números que você citar.",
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

/**
 * A INTRODUÇÃO do estudo (a 1ª lição da trilha, dez/2026): o que um bom livro faz no capítulo 1 — do que trata, por que
 * importa, a história com os marcos, o mapa do estudo inteiro (as 4 fases e o que o grupo constrói), os pré-requisitos,
 * o vocabulário e as leituras de base. Sem quiz de cálculo nem exercício pesado: ela orienta.
 */
const INTRODUCAO = [
  "Escreva a INTRODUÇÃO de um estudo completo, como o capítulo 1 de um bom livro: caloroso, claro, frases curtas, sem falar de você nem da plataforma.",
  "ESTRUTURA (markdown, seções com ##, nesta ordem): 1) ## Do que trata este estudo — o assunto em 2 a 3 parágrafos, para quem nunca ouviu " +
    "falar; 2) ## Por que isso importa agora — as aplicações reais e o que muda para quem domina o tema; 3) ## Um pouco de história — os " +
    "marcos em ordem, do começo ao estado da arte, com quem fez o quê (cite as fontes numeradas); 4) ## O mapa do estudo — as 4 fases da " +
    "trilha (Fundamento, Prova de conceito, Produto, Final), o que se aprende em cada uma e o que o grupo constrói no fim, COM um desenho " +
    "(bloco ```mermaid flowchart LR) da trilha; 5) ## Antes de começar — os pré-requisitos e como suprir cada um; 6) ## Vocabulário essencial " +
    "— uma tabela markdown | termo | o que significa | com 8 a 15 termos do tema; 7) ## Como estudar este estudo — o ritmo, o que fazer em " +
    "cada lição e como usar o projeto; 8) ## Exemplo resolvido — um primeiro contato concreto com o tema, com números ou código, levado até o " +
    "resultado; 9) ## Resumo — 4 a 6 tópicos; 10) ## Pratique — 2 exercícios de aquecimento com a resposta dentro de <details><summary>Resposta</summary>…</details>.",
  "RITMO: a lição é lida em CARDS que abrem um por vez. Cada parágrafo traz UMA ideia completa, em 40 a 90 palavras (nunca mais de 110: " +
    "divida em dois), sem resumir o conteúdo.",
  "Profundidade: entre 1.800 e 2.800 palavras, a maior parte em parágrafos. Sem título de 1º nível (#).",
  "REFERÊNCIAS: apoie a história e o panorama nas FONTES numeradas do pedido, citando pelo número entre colchetes (pelo menos 3 diferentes). " +
    "Cite SÓ as da lista; não invente nada. NÃO escreva a seção de referências: ela é montada depois.",
  "Fórmulas em LaTeX: inline $...$ e em destaque $$...$$.",
  "DESENHO: o bloco ```mermaid com `flowchart LR`, de 4 a 12 nós, cada nó com um id e o rótulo entre aspas duplas, ex.: " +
    "F1[\"Fundamento\"] -->|\"entender os conceitos\"| F2[\"Prova de conceito\"]; sem `&`, sem `;`, sem estilos, sem subgraph.",
].join("\n");
export const promptDaIntroducao = (promptDoDominio: string) => `${promptDoDominio}\n${INTRODUCAO}\n${formato(false)}`;

/** a 1ª lição da trilha é a introdução do estudo (o esqueleto garante o título "Introdução…") */
export const ehIntroducao = (titulo: string): boolean => /^introdu[çc][ãa]o\b/i.test(titulo.trim());

export const PROMPT_QUIZ =
  "Você escreve o quiz de UMA lição, só sobre o que a lição ensina. Responda SOMENTE JSON: " +
  '{"quiz":[{"pergunta":"...","opcoes":["...","...","...","..."],"certa":0,"porque":"1 frase","trecho":"..."}]} com exatamente 5 perguntas de 4 opções. ' +
  "Regras: para cada pergunta, RESOLVA antes de escolher `certa`; exatamente UMA opção correta (as outras inequivocamente erradas, mas " +
  "plausíveis); pelo menos 2 perguntas de aplicação (calcular, prever a saída do código, escolher o passo certo), não só definição; " +
  "código dentro da pergunta em `crase` simples numa linha só. " +
  "`trecho`: a pergunta aparece no meio da leitura, logo depois da ideia que ela testa. Copie da lição, LETRA POR LETRA, de 6 a 12 palavras " +
  "seguidas da frase que termina de ensinar essa ideia. Espalhe as 5 por seções diferentes, na ordem da lição; nenhuma sobre algo que só é " +
  "explicado depois do trecho, e nenhum trecho de Resumo, Pratique, Referências, código ou desenho.";

export type Quiz = { pergunta: string; opcoes: string[]; certa: number; porque?: string; /** depois de que palavras da lição ela entra */ trecho?: string }[];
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

export type Falta = "curta" | "sem_desenho" | "sem_exemplo" | "pouca_explicacao" | "pergunta_cedo" | "sem_citacao" | "sem_literatura" | "paragrafo_longo";
const RECADO: Record<Falta, string> = {
  curta: "a lição ficou curta: escreva entre 1.800 e 2.800 palavras, com vários parágrafos em \"A ideia central\", \"Fundamentos\" e \"Como funciona, passo a passo\"",
  sem_desenho: "faltou o desenho: ponha um bloco ```mermaid (flowchart, rótulos entre aspas) dentro de \"Como funciona, passo a passo\", logo depois do parágrafo que ele ilustra",
  sem_exemplo: "faltou a seção \"## Exemplo resolvido\" com um caso concreto levado até o resultado",
  pouca_explicacao: "tem lista e pergunta demais e explicação de menos: as seções de explicação precisam ser parágrafos corridos (pelo menos 60% do texto)",
  pergunta_cedo: "há perguntas para o leitor antes da explicação: explique primeiro; os exercícios vão na seção \"## Pratique\", no fim",
  sem_citacao: "faltou citar as fontes: apoie as afirmações na lista FONTES e cite pelo número entre colchetes ([2], [1, 4]), pelo menos 3 fontes diferentes",
  paragrafo_longo: "há parágrafos longos demais: cada um ensina UMA ideia em 40 a 90 palavras; divida os que passam de 110, sem cortar conteúdo",
  sem_literatura: "faltou a seção \"## O que a literatura diz\" com os resultados e debates do assunto, citando as fontes numeradas",
};
/** mínimo de palavras para a lição contar como explicação de verdade (dez/2026: o capítulo pede 1.800+; abaixo disto, refaz) */
export const MIN_PALAVRAS = 1_200;
/** parágrafo acima disto não cabe num card; até 2 passam (o modelo não conta palavras direito e refazer custa caro) */
const PARAGRAFO_MAX = 140, LONGOS_MAX = 2;

/**
 * PURO: o que FALTA para a lição passar no método (vazio = passou). Mede o texto que a pessoa vai ler: tamanho, desenho
 * dentro do texto, exemplo resolvido, quanto é parágrafo corrido e se há pergunta ao leitor antes da metade.
 */
export function avaliarLicao(texto: string, o: { fontes?: number; introducao?: boolean } = {}): Falta[] {
  const faltas: Falta[] = [];
  // com fontes à mão: cita pelo menos 3 diferentes (ou todas, se a busca achou menos); a lição comum tem a seção da literatura
  const fontes = o.fontes ?? 0;
  if (fontes > 0) {
    const citadas = new Set<number>();
    for (const m of texto.matchAll(/\[(\d{1,2}(?:\s*[-–,]\s*\d{1,2})*)\]/g)) for (const x of m[1]!.split(/[,–-]/)) { const n = Number(x.trim()); if (n >= 1 && n <= fontes) citadas.add(n); }
    if (citadas.size < Math.min(3, fontes)) faltas.push("sem_citacao");
    if (!o.introducao && !/^##\s+O que a literatura diz/im.test(texto)) faltas.push("sem_literatura");
  }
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
  if (corridas.filter((l) => conta([l]) > PARAGRAFO_MAX).length > LONGOS_MAX) faltas.push("paragrafo_longo");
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
  // nó solto só com aspas ("Fundamento" --> "Produto") é erro de sintaxe: ganha um id (n1, n2…), o mesmo rótulo = o mesmo nó.
  // É nó quando vem no começo da linha, depois de seta (>), de & ou de um rótulo de seta já fechado (| "B"); o próprio rótulo |"x"| fica.
  const ids = new Map<string, string>();
  const soltos = (linha: string) => linha.replace(/(^\s*|>\s*|&\s*|\|\s*)"([^"\n]+)"(?!\s*[\])}|])/g, (_, antes: string, r: string) => {
    if (!ids.has(r)) ids.set(r, `n${ids.size + 1}`);
    return `${antes}${ids.get(r)}[${aspas(r)}]`;
  });
  return d.split("\n").map((linha) => (/^\s*(%%|classDef|class|style|linkStyle|click)\b/.test(linha) ? linha : regras.reduce((l, f) => fora(l, f), soltos(linha)))).join("\n");
}

/** o JSON do quiz → `quantas` perguntas válidas (opções distintas, certa no lugar) ou null */
export function normalizarQuiz(raw: unknown, quantas = 5): Quiz | null {
  const lista = (raw && typeof raw === "object" ? (raw as Record<string, unknown>).quiz : null) as Record<string, unknown>[] | null;
  if (!Array.isArray(lista) || lista.length !== quantas) return null;
  const quiz: Quiz = [];
  for (const q of lista) {
    const pergunta = txt(q?.pergunta);
    const opcoes = Array.isArray(q?.opcoes) ? (q.opcoes as unknown[]).map(txt) : [];
    const certa = q?.certa;
    if (!pergunta || opcoes.length < 2 || opcoes.length > 5 || opcoes.some((o) => !o)) return null;
    if (new Set(opcoes.map((o) => o.toLowerCase())).size !== opcoes.length) return null; // duas iguais = duas certas
    if (typeof certa !== "number" || !Number.isInteger(certa) || certa < 0 || certa >= opcoes.length) return null;
    const porque = txt(q?.porque), trecho = txt(q?.trecho).slice(0, 300);
    quiz.push({ pergunta, opcoes, certa, ...(porque ? { porque } : {}), ...(trecho ? { trecho } : {}) });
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
