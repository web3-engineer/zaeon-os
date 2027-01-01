/**
 * lib/agent/toolsRigor.ts — as conferências de rigor que só existiam como TELA na Bancada, agora chamáveis pelo agente:
 *   `rigor_do_texto`    lê um trecho de resultados e aponta causa em estudo observacional, significância sem efeito,
 *                       “quase significativo”, absolutos e amostra pequena (lib/scholar/rigorDosResultados);
 *   `conferir_numeros`  confere se cada número de um texto consta na fonte colada (lib/scholar/conferirNumeros);
 *   `conferir_latex`    acha no .tex e no .bib o que quebra a compilação ou a citação (lib/docs/conferirLatex);
 *   `validar_metodo`    linearidade, precisão e exatidão de um método analítico (lib/docs/validacaoDeMetodo).
 * Puras: sem rede, sem modelo, sempre registradas. O texto vem do pedido e não é guardado.
 */
import type { Finding, ToolDef, ToolResult } from "@/lib/agent/runtime";
import { rigorDosResultados, rigorEmTexto } from "@/lib/scholar/rigorDosResultados";
import { conferenciaEmTexto, conferirNumeros } from "@/lib/scholar/conferirNumeros";
import { conferirLatex } from "@/lib/docs/conferirLatex";
import { relatorioDaValidacao, validarMetodo } from "@/lib/docs/validacaoDeMetodo";
import { CONSTANTES, acharConstantes, constanteEmFrase } from "./constantes";
import { analisarResultados, relatorioEmMarkdown } from "@/lib/docs/analiseDeResultados";
import { comparacaoEmMarkdown, compararVersoes } from "@/lib/docs/compararVersoes";
import { lerPlano, listaEmMarkdown } from "@/lib/scholar/reprodutibilidade";

export const MAX_TEXTO = 20_000;
const ok = (claim: string, titulo: string): ToolResult => ({ ok: true, findings: [{ claim, source: { title: titulo }, confidence: "alta" } as Finding], provenance: { at: new Date().toISOString() } });
const falha = (error: string): ToolResult => ({ ok: false, error, code: "bad_args", provenance: {} });
const texto = (v: unknown): string => (typeof v === "string" ? v.trim().slice(0, MAX_TEXTO) : "");
const base = { runtime: "ts" as const, risk: "read" as const, minPlan: "free" as const, timeoutMs: 5_000 };
const S = (description: string) => ({ type: "STRING" as any, description });

export function rodarRigorDoTexto(args: Record<string, unknown>): ToolResult {
  const t = texto(args?.texto);
  if (t.length < 40) return falha("passe em `texto` o trecho a conferir (pelo menos uma frase inteira de resultados ou discussão)");
  const d = String(args?.desenho ?? "").toLowerCase(), desenho = /^obs/.test(d) ? "observacional" as const : /^exp/.test(d) ? "experimental" as const : undefined;
  return ok(rigorEmTexto(rigorDosResultados(t, { desenho })).trim(), "conferência de rigor dos resultados (regras fixas, sem modelo)");
}
export function rodarConferirNumeros(args: Record<string, unknown>): ToolResult {
  const t = texto(args?.texto), f = texto(args?.fonte);
  if (!t || !f) return falha("passe `texto` (o que foi escrito) e `fonte` (o trecho original de onde os números saíram)");
  return ok(conferenciaEmTexto(conferirNumeros(t, f)).trim(), "conferência dos números contra a fonte (regras fixas, sem modelo)");
}

export const rigorDoTextoDef: ToolDef = { ...base, name: "rigor_do_texto", schema: { name: "rigor_do_texto", description: "Confere o rigor de um trecho de RESULTADOS ou DISCUSSÃO escrito pela pessoa: aponta frase que afirma causa em estudo observacional, significância sem tamanho do efeito, “quase significativo”, termos absolutos (sempre, prova) e amostra pequena, com o conselho de como reescrever. Use antes de revisar ou reescrever um parágrafo de resultados, e quando pedirem para checar se um texto científico está exagerando.", parameters: { type: "OBJECT" as any, properties: { texto: S("o trecho a conferir, como a pessoa escreveu"), desenho: S("opcional: 'observacional' ou 'experimental', quando o desenho do estudo está dito em outra parte do trabalho") }, required: ["texto"] } }, async run(args) { return rodarRigorDoTexto(args ?? {}); } };
export const conferirNumerosDef: ToolDef = { ...base, name: "conferir_numeros", schema: { name: "conferir_numeros", description: "Confere se cada NÚMERO de um texto (percentuais, médias, contagens, valores de p) consta na fonte colada: diz quais constam, quais foram arredondados e quais não aparecem na fonte. Use quando a pessoa resumiu ou citou dados de um artigo, tabela ou relatório e quer saber se os números batem.", parameters: { type: "OBJECT" as any, properties: { texto: S("o texto escrito, com os números a conferir"), fonte: S("o trecho original (artigo, tabela, relatório) de onde os números deveriam ter saído") }, required: ["texto", "fonte"] } }, async run(args) { return rodarConferirNumeros(args ?? {}); } };

export const MAX_ACHADOS_NA_RESPOSTA = 30;
export function rodarConferirLatex(args: Record<string, unknown>): ToolResult {
  const bruto = (v: unknown) => (typeof v === "string" ? v.slice(0, 200_000) : ""), tex = bruto(args?.tex), bib = bruto(args?.bib);
  if (!tex.trim() && !bib.trim()) return falha("passe o conteúdo do arquivo em `tex` (e o das referências em `bib`, se houver)");
  const c = conferirLatex(tex, bib), graves = c.achados.filter((a) => a.grave).length, k = c.contagem;
  const cab = `${c.achados.length === 0 ? "Nada a corrigir" : `${c.achados.length} ${c.achados.length === 1 ? "apontamento" : "apontamentos"} (${graves} ${graves === 1 ? "grave" : "graves"})`}. Lidos: ${k.ambientes} ambientes, ${k.rotulos} rótulos, ${k.referencias} referências cruzadas, ${k.citacoes} citações, ${k.entradas} entradas de bibliografia.`;
  const linhas = c.achados.slice(0, MAX_ACHADOS_NA_RESPOSTA).map((a) => `- ${a.grave ? "GRAVE" : "aviso"} · ${a.onde} linha ${a.linha}: ${a.texto}`);
  if (c.achados.length > MAX_ACHADOS_NA_RESPOSTA) linhas.push(`(mais ${c.achados.length - MAX_ACHADOS_NA_RESPOSTA} apontamentos não listados)`);
  return ok([cab, ...linhas].join("\n"), "conferência do LaTeX (regras fixas, sem compilar)");
}
export function rodarValidarMetodo(args: Record<string, unknown>): ToolResult {
  const curva = texto(args?.curva), repeticoes = texto(args?.repeticoes), e = Number(args?.esperado);
  if (!curva && !repeticoes) return falha("passe `curva` (pares concentração e resposta, um por linha) e/ou `repeticoes` (as medidas repetidas)");
  const v = validarMetodo({ curva, repeticoes, esperado: Number.isFinite(e) && e > 0 ? e : undefined });
  if ("erro" in v) return falha(`não consegui validar: ${v.erro}`);
  return ok(relatorioDaValidacao(v, { metodo: texto(args?.metodo).slice(0, 120) || undefined }).trim(), "validação de método analítico (contas fixas, sem modelo)");
}
export const conferirLatexDef: ToolDef = { ...base, name: "conferir_latex", schema: { name: "conferir_latex", description: "Confere um documento LaTeX SEM compilar: ambiente aberto sem fechar, chave ou cifrão sem par, rótulo repetido, \\ref para rótulo que não existe, \\cite para chave que não está no .bib, entrada de bibliografia sem campo obrigatório ou nunca citada. Use quando a pessoa colar o .tex (e o .bib) dizendo que não compila ou pedindo revisão antes de entregar.", parameters: { type: "OBJECT" as any, properties: { tex: S("o conteúdo do arquivo .tex"), bib: S("opcional: o conteúdo do arquivo .bib") }, required: ["tex"] } }, async run(args) { return rodarConferirLatex(args ?? {}); } };
export const validarMetodoDef: ToolDef = { ...base, name: "validar_metodo", schema: { name: "validar_metodo", description: "Valida um MÉTODO ANALÍTICO a partir dos dados da pessoa: linearidade da curva de calibração (R², resíduos, limites de detecção e quantificação), precisão das repetições (desvio padrão relativo) e exatidão (recuperação contra o valor esperado), dizendo o que passa e o que não passa nos critérios usuais. Use em vez de calcular de cabeça quando vierem pontos de curva ou medidas repetidas de laboratório.", parameters: { type: "OBJECT" as any, properties: { curva: S("pares concentração e resposta, um por linha (ex.: '1; 0,102')"), repeticoes: S("as medidas repetidas da mesma amostra, separadas por espaço ou ponto e vírgula"), esperado: { type: "NUMBER" as any, description: "valor verdadeiro ou nominal da amostra repetida, para a recuperação (opcional)" }, metodo: S("nome do método, para o cabeçalho do relatório (opcional)") }, required: [] } }, async run(args) { return rodarValidarMetodo(args ?? {}); } };

export function rodarConstante(args: Record<string, unknown>): ToolResult {
  const pedido = texto(args?.nome ?? args?.query).slice(0, 80);
  if (!pedido) return falha("diga em `nome` qual constante (ex.: 'constante de Planck', 'G', 'massa do elétron')");
  const achadas = acharConstantes(pedido);
  if (!achadas.length) return falha(`não tenho essa constante na tabela. As que tenho: ${CONSTANTES.map((c) => c.nome).join("; ")}.`);
  return ok(achadas.map(constanteEmFrase).join("\n"), "CODATA 2018 (NIST) e convenções do SI e da IAU");
}
export const constanteFisicaDef: ToolDef = { ...base, name: "constante_fisica", schema: { name: "constante_fisica", description: "Dá o valor de uma CONSTANTE FÍSICA com unidade e origem (CODATA 2018, SI, IAU): velocidade da luz, Planck, Boltzmann, Avogadro, gases, Faraday, gravitacional, cargas e massas do elétron, próton e nêutron, permissividade, estrutura fina, Rydberg, raio de Bohr, gravidade padrão, atmosfera, unidade astronômica, ano-luz, parsec. Use SEMPRE em vez de escrever o valor de memória numa conta ou explicação.", parameters: { type: "OBJECT" as any, properties: { nome: S("o nome ou o símbolo da constante, ex.: 'constante de Planck', 'G', 'massa do elétron'") }, required: ["nome"] } }, async run(args) { return rodarConstante(args ?? {}); } };

const MAX_RELATORIO = 6000, cortado = (s: string) => (s.length > MAX_RELATORIO ? `${s.slice(0, MAX_RELATORIO)}\n(relatório cortado: peça por partes)` : s);
export function rodarAnalisarResultados(args: Record<string, unknown>): ToolResult {
  const dados = typeof args?.dados === "string" ? args.dados.slice(0, 200_000) : "";
  if (!dados.trim()) return falha("passe em `dados` a tabela da pessoa (uma coluna por grupo, ou uma coluna de grupo e outra de medida)");
  const a = analisarResultados(dados);
  if ("erro" in a) return falha(`não consegui analisar: ${a.erro}`);
  return ok(cortado(relatorioEmMarkdown(a).trim()), "análise dos resultados (contas fixas, sem modelo)");
}
export function rodarCompararVersoes(args: Record<string, unknown>): ToolResult {
  const bruto = (v: unknown) => (typeof v === "string" ? v.slice(0, 200_000) : ""), antes = bruto(args?.antes), depois = bruto(args?.depois);
  if (!antes.trim() || !depois.trim()) return falha("passe as duas versões do texto, em `antes` e `depois`");
  const c = compararVersoes(antes, depois);
  const cab = `${c.mudaram} ${c.mudaram === 1 ? "parágrafo mudou" : "parágrafos mudaram"}, ${c.novos} ${c.novos === 1 ? "novo" : "novos"}, ${c.sairam} ${c.sairam === 1 ? "saiu" : "saíram"}, ${c.iguais} ${c.iguais === 1 ? "igual" : "iguais"}; ${c.palavrasAntes} palavras antes, ${c.palavrasDepois} depois.${c.cortado ? " Texto longo demais: a comparação foi cortada." : ""}`;
  return ok(c.mudaram + c.novos + c.sairam === 0 ? `As duas versões são iguais. ${cab}` : cortado(`${cab}\n\n${comparacaoEmMarkdown(c).trim()}`), "comparação das duas versões (parágrafo a parágrafo, sem modelo)");
}
export function rodarReprodutibilidade(args: Record<string, unknown>): ToolResult {
  const t = typeof args?.texto === "string" ? args.texto.slice(0, 200_000) : "";
  if (t.trim().length < 40) return falha("passe em `texto` o plano ou a seção de método do experimento");
  const l = lerPlano(t);
  return ok(cortado(`${l.atendidos} de ${l.itens.length} itens aparecem no texto.\n\n${listaEmMarkdown(l).trim()}`), "lista de reprodutibilidade (busca de palavras, frase a frase: dizer que fala do assunto não é dizer que está bem feito)");
}
export const analisarResultadosDef: ToolDef = { ...base, name: "analisar_resultados", schema: { name: "analisar_resultados", description: "Analisa os RESULTADOS de um experimento a partir da tabela da pessoa: descreve cada grupo (média, desvio, mediana), compara os grupos dois a dois com teste e tamanho de efeito, corrige para várias comparações e devolve o relatório. Use em vez de fazer a estatística de cabeça quando vierem medidas de dois ou mais grupos.", parameters: { type: "OBJECT" as any, properties: { dados: S("a tabela colada: uma coluna por grupo com cabeçalho, ou uma coluna com o nome do grupo e outra com a medida") }, required: ["dados"] } }, async run(args) { return rodarAnalisarResultados(args ?? {}); } };
export const compararVersoesDef: ToolDef = { ...base, name: "comparar_versoes", schema: { name: "comparar_versoes", description: "Compara DUAS VERSÕES de um texto parágrafo a parágrafo e palavra a palavra: o que mudou, o que entrou, o que saiu e quantas palavras cada uma tem. Use quando a pessoa colar a versão antiga e a nova e perguntar o que mudou, em vez de comparar de olho.", parameters: { type: "OBJECT" as any, properties: { antes: S("a versão antiga"), depois: S("a versão nova") }, required: ["antes", "depois"] } }, async run(args) { return rodarCompararVersoes(args ?? {}); } };
export const reprodutibilidadeDef: ToolDef = { ...base, name: "conferir_reprodutibilidade", schema: { name: "conferir_reprodutibilidade", description: "Confere a REPRODUTIBILIDADE de um experimento: lê o plano ou a seção de método e, para dez itens que outra pessoa precisa para repetir o estudo (dados, código, versões, semente, ambiente, entre outros), diz quais o texto já cobre (com a frase) e o que falta escrever. Use antes de a pessoa entregar o método ou submeter o trabalho.", parameters: { type: "OBJECT" as any, properties: { texto: S("o plano do experimento ou a seção de método") }, required: ["texto"] } }, async run(args) { return rodarReprodutibilidade(args ?? {}); } };

export const TOOLS_RIGOR: readonly ToolDef[] = [rigorDoTextoDef, conferirNumerosDef, conferirLatexDef, validarMetodoDef, constanteFisicaDef, analisarResultadosDef, compararVersoesDef, reprodutibilidadeDef];
