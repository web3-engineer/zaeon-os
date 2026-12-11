/**
 * lib/estudo/gerador/didatica — o que faz a lição gerada ficar do nível do chat (dez/2026, comparado com o modelo de
 * prod, gpt-oss-120b): a lição sai em MARKDOWN puro (o JSON quebrava quando a lição tinha código), com a estrutura de
 * professor particular; o quiz é uma 2ª chamada, feita a partir do texto pronto, que resolve cada pergunta antes de
 * marcar a certa (os gabaritos vinham errados). Tudo aqui é puro: o licao.ts chama o modelo e grava.
 */

/** a lição tem que ter corpo: abaixo disto (ou com menos de 4 seções ##) o modelo resumiu demais e tentamos de novo */
export const MIN_TEXTO = 2_500, MIN_SECOES = 4, MAX_TEXTO = 20_000, MAX_CODIGO = 12_000;

const DIDATICA = [
  "Escreva como um bom professor particular: caloroso, direto, frases curtas, sem enrolação e sem falar de você nem da plataforma.",
  "ESTRUTURA (markdown, seções com ##, nesta ordem): 1) ## Por que isso importa — 2 a 3 frases ligando à lição anterior da trilha; " +
    "2) ## A ideia central — a intuição, com uma analogia do dia a dia; 3) ## Como funciona, passo a passo — o mecanismo completo, com os termos " +
    "técnicos explicados na primeira vez que aparecem; 4) ## Exemplo resolvido — um caso concreto do tema, com números ou código, mostrando cada " +
    "passo até o resultado; 5) ## Erro comum — o equívoco típico e como evitar; 6) ## Resumo — 3 a 5 tópicos; 7) ## Pratique — 1 exercício com a " +
    "resposta comentada dentro de <details><summary>Resposta</summary>…</details>.",
  "Profundidade: entre 700 e 1.200 palavras. Sem título de 1º nível (#).",
  "EXATIDÃO: confira cada número, equação e linha de código antes de escrever. Resolva você mesmo o exemplo e o exercício e confira que a " +
    "resposta bate. Se não tiver certeza de um valor, não o use.",
  "Fórmulas e contas em LaTeX: inline $...$ e em destaque $$...$$.",
  "DIAGRAMA (mermaid): `flowchart LR` ou `flowchart TD`, de 4 a 12 nós; TODO rótulo entre aspas duplas, ex.: A[\"ATP (via ATP sintase)\"] e " +
    "setas com texto -->|\"texto\"|; sem `&`, sem `;`, sem estilos.",
].join("\n");

const formato = (comCodigo: boolean) =>
  "Responda em MARKDOWN puro (sem JSON, sem cerca em volta de tudo): a lição e, depois dela, UM bloco ```mermaid com o diagrama" +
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
  corpo = corpo.replace(/```mermaid[^\n]*\n([\s\S]*?)```/i, (_, d: string) => {
    const diagrama = consertarMermaid(d.trim());
    if (MERMAID.test(diagrama)) out.diagrama = diagrama;
    return "";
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
