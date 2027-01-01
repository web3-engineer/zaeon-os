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
import { fontesEmMarkdown, notaDasFontes, resumoDasFontes } from "@/lib/scholar/notaDasFontes";
import { revisaoEmTexto, revisarSeguranca } from "@/lib/codigo/revisaoDeSeguranca";
import { cartaEmMarkdown, lerParecer } from "@/lib/docs/cartaAosRevisores";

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

const colado = (v: unknown, max = 200_000) => (typeof v === "string" ? v.slice(0, max) : "");
export function rodarNotaDasFontes(args: Record<string, unknown>): ToolResult {
  const lista = colado(args?.referencias), corpo = colado(args?.texto);
  if (!lista.trim()) return falha("passe em `referencias` a lista de referências (uma por linha ou numerada) e, se houver, o texto que as cita em `texto`");
  const r = notaDasFontes(corpo, lista);
  if (!r.fontes.length) return falha("não achei nenhuma referência na lista: mande uma por linha");
  return ok(cortado(`${resumoDasFontes(r)}\n\n${fontesEmMarkdown(r).trim()}`), "nota das fontes (leitura do formato da referência, sem consultar base nenhuma: não sabe fator de impacto nem retratação)");
}
export function rodarRevisarSeguranca(args: Record<string, unknown>): ToolResult {
  const codigo = colado(args?.codigo, 120_000);
  if (!codigo.trim()) return falha("passe em `codigo` o trecho a rever");
  return ok(cortado(revisaoEmTexto(revisarSeguranca(codigo), codigo.split("\n").length).trim()), "triagem de segurança por padrão de texto (OWASP Top 10 de 2021; deixa passar falha de verdade e aponta coisa certa: não substitui revisão)");
}
export function rodarCartaAosRevisores(args: Record<string, unknown>): ToolResult {
  const parecer = colado(args?.parecer);
  if (parecer.trim().length < 40) return falha("passe em `parecer` o texto dos revisores");
  const p = lerParecer(parecer);
  if (!p.total) return falha("não achei pontos no parecer: mande o texto dos revisores como veio");
  return ok(cortado(`${p.total} ${p.total === 1 ? "ponto" : "pontos"} de ${p.revisores.length} ${p.revisores.length === 1 ? "revisor" : "revisores"}, ${p.maiores} de peso maior. As respostas ficam em branco para a pessoa escrever.\n\n${cartaEmMarkdown(p, texto(args?.titulo).slice(0, 200)).trim()}`), "estrutura da carta de resposta (separa e numera os pontos; não escreve as respostas)");
}
export const notaDasFontesDef: ToolDef = { ...base, name: "nota_das_fontes", schema: { name: "nota_das_fontes", description: "Dá NOTA ÀS FONTES de um trabalho: cada referência da lista ganha de 0 a 10 pelo tipo (artigo, livro, norma, preprint, site, blog), pelos sinais de autoridade e por quanto o texto se apoia nela, e aponta a fonte fraca que sustenta muito, a que ninguém cita e a chamada sem referência. Use quando a pessoa colar as referências (e o texto) perguntando se as fontes estão boas.", parameters: { type: "OBJECT" as any, properties: { referencias: S("a lista de referências, uma por linha ou numerada"), texto: S("opcional: o texto que cita as referências com [1], [2]") }, required: ["referencias"] } }, async run(args) { return rodarNotaDasFontes(args ?? {}); } };
export const revisarSegurancaDef: ToolDef = { ...base, name: "revisar_seguranca", schema: { name: "revisar_seguranca", description: "Faz a TRIAGEM DE SEGURANÇA do código que a pessoa colou (JavaScript, TypeScript, Python, PHP): injeção, segredo no código, criptografia fraca, desserialização, validação ausente, cada achado com a linha, a categoria do OWASP Top 10, a gravidade e o conserto. Use quando a pessoa pedir para rever o próprio código antes de entregar; diga que é triagem por padrão e não substitui revisão.", parameters: { type: "OBJECT" as any, properties: { codigo: S("o trecho de código a rever") }, required: ["codigo"] } }, async run(args) { return rodarRevisarSeguranca(args ?? {}); } };
export const cartaAosRevisoresDef: ToolDef = { ...base, name: "carta_aos_revisores", schema: { name: "carta_aos_revisores", description: "Monta a ESTRUTURA da carta de resposta aos revisores a partir do parecer colado: separa por revisor, numera cada ponto (1.1, 1.2, 2.1), marca o peso (maior ou menor) e deixa, para cada um, o espaço da resposta e o da mudança no manuscrito. Use quando a pessoa receber o parecer de um artigo; as respostas são dela, não invente o que foi mudado.", parameters: { type: "OBJECT" as any, properties: { parecer: S("o texto dos revisores, como veio"), titulo: S("opcional: o título do manuscrito") }, required: ["parecer"] } }, async run(args) { return rodarCartaAosRevisores(args ?? {}); } };

/**
 * O CARDÁPIO vai inteiro no prompt de ação, até duas vezes por turno: onze descrições longas quase dobravam o peso dele
 * (de 6,1 mil para 11,7 mil letras). No cardápio vai a frase CURTA daqui, com o "quando usar"; os detalhes e os limites
 * de cada conferência voltam na própria resposta da ferramenta (campo `source`). O teto é conferido em teste.
 */
export const MAX_DESCRICAO_NO_CARDAPIO = 170;
const CURTAS: Record<string, string> = {
  rigor_do_texto: "Aponta, num texto científico, frase que afirma mais do que o estudo sustenta (causa sem experimento, certeza, generalização). Use ao revisar resultados ou conclusão.",
  conferir_numeros: "Confere se cada número de um texto consta na fonte colada (igual, arredondado ou ausente). Use antes de citar dados de um artigo ou tabela.",
  conferir_latex: "Acha num .tex (e .bib) o que quebra a compilação ou a citação, sem compilar. Use quando a pessoa colar LaTeX que não compila ou pedir revisão.",
  validar_metodo: "Valida método analítico pelos dados: linearidade da curva, precisão das repetições e exatidão. Use com pontos de calibração ou medidas repetidas.",
  constante_fisica: "Valor de uma constante física com unidade e origem (CODATA, SI, IAU). Use SEMPRE em vez de escrever o valor de memória.",
  analisar_resultados: "Estatística de um experimento pela tabela colada: descreve os grupos e compara com teste e tamanho de efeito. Use com medidas de dois ou mais grupos.",
  comparar_versoes: "Diz o que mudou, entrou e saiu entre duas versões de um texto. Use quando a pessoa colar a versão antiga e a nova.",
  conferir_reprodutibilidade: "Confere se o método traz o que outra pessoa precisa para repetir o experimento (dados, código, versões, semente). Use antes de entregar o método.",
  nota_das_fontes: "Dá nota de 0 a 10 a cada referência colada e aponta a fonte fraca que sustenta muito. Use quando perguntarem se as fontes estão boas.",
  revisar_seguranca: "Triagem de segurança do código colado (OWASP Top 10), com linha e conserto. Use quando pedirem para rever o código; não substitui revisão.",
  carta_aos_revisores: "Monta a estrutura da carta de resposta aos revisores pelo parecer colado, com as respostas em branco. Use quando a pessoa receber o parecer de um artigo.",
};
const enxuta = (d: ToolDef): ToolDef => ({ ...d, schema: { ...d.schema, description: CURTAS[d.name] ?? d.schema.description } });

export const TOOLS_RIGOR: readonly ToolDef[] = [rigorDoTextoDef, conferirNumerosDef, conferirLatexDef, validarMetodoDef, constanteFisicaDef, analisarResultadosDef, compararVersoesDef, reprodutibilidadeDef, notaDasFontesDef, revisarSegurancaDef, cartaAosRevisoresDef].map(enxuta);
