/**
 * lib/estudo/gerador/tipos — o vocabulário do GERADOR do estudo do grupo (fatia 2;
 * desenho: docs/superpowers/specs/2026-12-09-estudo-generativo-coletivo-design.md §1).
 * Tema → [domínio] → adaptador do domínio → esqueleto (4 fases, partes do projeto, tarefas).
 */

export type Dominio = "codigo" | "hardware" | "saude" | "pesquisa" | "projeto" | "geral";
export const DOMINIOS: Dominio[] = ["codigo", "hardware", "saude", "pesquisa", "projeto", "geral"];
export const ehDominio = (x: unknown): x is Dominio => typeof x === "string" && (DOMINIOS as string[]).includes(x);

/** o que vale como prova de uma tarefa (a fatia 3 confere) */
export type TipoProva = "commit" | "link" | "foto_video" | "log" | "quiz" | "caso" | "fonte" | "post_forum" | "texto";

/** as 4 fases fixas de todo estudo gerado, nesta ordem (as do blueprint prático) */
export const FASES = ["Fundamento", "Prova de conceito", "Produto", "Final"] as const;

export type Adaptador = {
  dominio: Dominio;
  rotulo: string;
  /** o que gerar em cada fase deste domínio, o tom e as partes do projeto (vai no system do esqueleto) */
  promptEsqueleto: string;
  /** como escrever o conteúdo de UMA lição deste domínio (vai no system da fila) */
  promptLicao: string;
  tiposDeProva: TipoProva[];
  /** a prova da "Entrega final" */
  provaFinal: TipoProva;
  /** os tipos das partes do mapa, do mais geral pro mais fino */
  tiposDeParte: string[];
  /** as lições de Prova de conceito e Produto ganham um exemplo de código que roda no navegador */
  codigoRoda: boolean;
};
