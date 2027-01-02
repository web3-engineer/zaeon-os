/**
 * O PLANO EM PALAVRAS e A CONFIANÇA DO TURNO (PURO).
 *   • o plano: cada passo que o agente decidiu dar, dito do jeito que a pessoa entende ("Procurar artigos sobre …"),
 *     para aparecer na lista de passos do chat e para a prévia "o que eu faria" (planejarSemRodar, em trajectory.ts);
 *   • a confiança: quando a revisão interna não aprovou a resposta e o turno parou por limite, a resposta sai
 *     marcada, e a tela avisa. Não é opinião do modelo sobre si: é o que o motor mediu.
 */
type Passo = { tool: string; args?: any };

const corta = (t: unknown, max = 70): string => { const s = typeof t === "string" ? t.replace(/\s+/g, " ").trim() : ""; return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s; };
const sobre = (a: any): string => { const q = corta(a?.query ?? a?.q ?? a?.consulta ?? a?.pergunta ?? a?.tema ?? a?.titulo ?? a?.expressao ?? ""); return q ? ` sobre “${q}”` : ""; };
const NOME: Record<string, (a: any) => string> = {
  literature_search: (a) => `Procurar artigos${sobre(a)}`,
  web_search: (a) => `Procurar na internet${sobre(a)}`,
  book_search: (a) => `Procurar livros${sobre(a)}`,
  memory_search: (a) => `Lembrar o que já conversamos${sobre(a)}`,
  studio_generate: (a) => `Montar ${corta(a?.kind ?? a?.tipo, 30) || "um material"} de estudo`,
  research_generate: () => "Montar a estrutura do trabalho",
  abrir_url: () => "Abrir a página indicada",
  baixar_para_base: () => "Guardar o arquivo na sua base",
  ler_anexo: () => "Ler o arquivo anexado",
  listar_anexos: () => "Ver os arquivos anexados",
  buscar_no_anexo: (a) => `Procurar no arquivo anexado${sobre(a)}`,
  ver_pagina_anexo: (a) => `Olhar a página ${Number(a?.pagina) || ""} do anexo`.replace("  ", " "),
  descrever_imagem: () => "Olhar a imagem",
  descrever_video: () => "Ver o vídeo",
  calcular: () => "Fazer a conta",
  converter: () => "Converter a unidade",
  data_hora: () => "Conferir a data",
  estatistica: () => "Fazer a conta de estatística",
  sequencia: () => "Analisar a sequência",
  massa_molar: () => "Calcular a massa molar",
  rigor_do_texto: () => "Conferir o rigor do texto",
  conferir_numeros: () => "Conferir os números contra a fonte",
  conferir_latex: () => "Conferir o LaTeX",
  validar_metodo: () => "Validar o método analítico",
  constante_fisica: () => "Consultar a constante física",
  analisar_resultados: () => "Analisar os resultados",
  comparar_versoes: () => "Comparar as duas versões",
  conferir_reprodutibilidade: () => "Conferir a reprodutibilidade",
  nota_das_fontes: () => "Dar nota às fontes",
  revisar_seguranca: () => "Rever a segurança do código",
  carta_aos_revisores: () => "Montar a carta aos revisores",
  executar_codigo: () => "Rodar o código no ambiente isolado",
  compilar_latex: () => "Compilar o LaTeX em PDF",
  bancada: (a) => `Conferir na bancada${corta(a?.peca, 30) ? ` (${corta(a?.peca, 30)})` : ""}`,
  consultar_composto: (a) => `Consultar o composto${corta(a?.nome, 40) ? ` ${corta(a?.nome, 40)}` : ""} no PubChem`,
  viga: () => "Calcular o esforço na viga",
  buscar_no_guardado: () => "Procurar no texto guardado",
};
export const descreverPasso = (p: Passo): string => NOME[p.tool]?.(p.args ?? {}) ?? `Usar a ferramenta ${p.tool.replace(/_/g, " ")}`;
/** os passos em palavras, sem repetir a mesma linha; até 8 */
export const descreverPlano = (passos: readonly Passo[]): string[] => [...new Set(passos.map(descreverPasso))].slice(0, 8);
/** uma linha só, para o aviso de progresso: "Vou: procurar artigos sobre “x”; ler o arquivo anexado" */
export function planoEmUmaLinha(passos: readonly Passo[]): string {
  const ls = descreverPlano(passos);
  return ls.length ? `Vou: ${ls.map((l) => l.charAt(0).toLowerCase() + l.slice(1)).join("; ")}` : "";
}

export type Confianca = "normal" | "baixa";
/**
 * Baixa quando houve revisão interna, ela NÃO aprovou (nota abaixo do mínimo da intenção) e o turno parou por
 * limite (de revisões, de orçamento ou por repetir o mesmo texto), ou quando a resposta saiu degradada.
 */
export function confiancaDoTurno(st: { stop?: string; score?: number; degraded?: boolean; spec: { critic?: string; reviseThreshold?: number } }): Confianca {
  if (st.degraded) return "baixa";
  if (st.spec.critic === "off" || st.score == null) return "normal";
  const parouPorLimite = st.stop === "maxIter" || st.stop === "orcamento" || st.stop === "loop";
  return parouPorLimite && st.score < (st.spec.reviseThreshold ?? 7) ? "baixa" : "normal";
}
export const AVISO_CONFIANCA_BAIXA = "A revisão interna não aprovou esta resposta por inteiro. Confira antes de usar.";
