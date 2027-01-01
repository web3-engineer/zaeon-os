/**
 * IMPRESSÃO DIGITAL DAS FERRAMENTAS EXTERNAS (PURO): um servidor MCP pode trocar a descrição ou os parâmetros de
 * uma ferramenta depois que ela foi aceita, e o nome continuar igual. A impressão resume nome, descrição,
 * parâmetros e marcas de risco; o PINO é a lista de impressões que o dono conferiu e guardou no catálogo.
 * Com pino, ferramenta que mudou ou que não estava nele NÃO entra no chat; sem pino, nada muda.
 */
import { createHash } from "node:crypto";

export type ToolParaImpressao = { name: string; description?: string; inputSchema?: unknown; annotations?: unknown };
export type Pino = Readonly<Record<string, string>>;
export type ConferenciaDoPino = { mudadas: string[]; novas: string[]; sumidas: string[] };

/** mesma estrutura, mesma escrita: chaves em ordem, para a impressão não depender da ordem em que o servidor as manda */
function canonico(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonico);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canonico((v as Record<string, unknown>)[k])]));
  return v ?? null;
}
const resumo = (texto: string, letras: number) => createHash("sha256").update(texto).digest("hex").slice(0, letras);

export function impressaoDaTool(t: ToolParaImpressao): string {
  return resumo(JSON.stringify(canonico({ name: t.name, description: t.description ?? "", inputSchema: t.inputSchema ?? null, annotations: t.annotations ?? null })), 16);
}

/** o pino de uma lista de ferramentas, pronto para colar na entrada do catálogo */
export function pinoDe(tools: readonly ToolParaImpressao[]): Record<string, string> {
  return Object.fromEntries([...tools].sort((a, b) => a.name.localeCompare(b.name)).map((t) => [t.name, impressaoDaTool(t)]));
}

/** uma impressão só para o conector inteiro (vai no log do boot: mudou entre um deploy e outro, algo mudou lá) */
export function impressaoDoConector(tools: readonly ToolParaImpressao[]): string {
  return tools.length ? resumo(Object.entries(pinoDe(tools)).map(([n, i]) => `${n}:${i}`).join("\n"), 12) : "";
}

export function compararComPino(tools: readonly ToolParaImpressao[], pino: Pino): ConferenciaDoPino {
  const agora = pinoDe(tools);
  return {
    mudadas: Object.keys(agora).filter((n) => n in pino && pino[n] !== agora[n]),
    novas: Object.keys(agora).filter((n) => !(n in pino)),
    sumidas: Object.keys(pino).filter((n) => !(n in agora)).sort(),
  };
}

/** o que o dono lê depois de conferir um conector: o pino novo e o que mudou desde o guardado */
export function relatorioDoPino(nome: string, tools: readonly ToolParaImpressao[], pino?: Pino): string {
  const linhas = [`Conector ${nome}: ${tools.length} ferramenta(s), impressão ${impressaoDoConector(tools) || "vazia"}.`];
  if (pino) {
    const c = compararComPino(tools, pino);
    if (!c.mudadas.length && !c.novas.length && !c.sumidas.length) linhas.push("Igual ao pino guardado.");
    if (c.mudadas.length) linhas.push(`Mudaram desde o pino: ${c.mudadas.join(", ")}.`);
    if (c.novas.length) linhas.push(`Fora do pino: ${c.novas.join(", ")}.`);
    if (c.sumidas.length) linhas.push(`Sumiram: ${c.sumidas.join(", ")}.`);
  } else linhas.push("Sem pino guardado: todas as ferramentas de leitura entram.");
  linhas.push("Pino para a entrada do catálogo (lib/agent/mcp.ts, campo pino):", JSON.stringify(pinoDe(tools), null, 2));
  return linhas.join("\n");
}
