/**
 * lib/obras/tipos.ts — o vocabulário da MEMÓRIA LIGADA A OBRAS. CLIENT-SAFE (zero import de servidor).
 *
 * Três registros, um desenho:
 *   Obra     — uma publicação que existe fora da Zaeon (artigo, livro, página, documento). Uma só por DOI/ISBN/endereço,
 *              para todo mundo: é o catálogo. Nada de pessoa mora aqui.
 *   Ligação  — "esta memória se apoia nesta obra, neste trecho". É da pessoa. Diz se o trecho foi CONFERIDO na obra.
 *   Estante  — a obra na biblioteca da pessoa (em que prateleira, quanto já leu).
 *
 * O grafo (lib/obras/grafo) junta as memórias da pessoa (lib/agent/memory), as ligações e as obras: cada memória é um
 * neurônio, cada obra é um livro, e a cor do neurônio diz em que ele se apoia.
 */

export type TipoObra = "artigo" | "livro" | "capitulo" | "pagina" | "documento" | "video";
export const TIPOS_OBRA: readonly TipoObra[] = ["artigo", "livro", "capitulo", "pagina", "documento", "video"];

/**
 * O quanto se sabe que a obra existe:
 *   identificada — veio de um catálogo (Crossref, OpenAlex, Open Library…) com DOI, ISBN ou registro próprio
 *   declarada    — só o que o texto disse (título e, às vezes, endereço); ninguém achou num catálogo
 *   retratada    — o catálogo diz que foi retirada
 */
export type EstadoObra = "identificada" | "declarada" | "retratada";

export type Obra = {
  id?: string;
  /** identidade única: "doi:10.…", "isbn:978…", "arxiv:…", "url:…" ou "titulo:…" (lib/obras/chave) */
  chave: string;
  tipo: TipoObra;
  titulo: string;
  autores: string[];
  ano?: number;
  /** revista, editora ou site */
  veiculo?: string;
  doi?: string;
  isbn?: string;
  arxivId?: string;
  /** página da obra na fonte */
  url?: string;
  /** cópia livre para ler (só https e nunca de biblioteca pirata: lib/livros/busca DOMINIOS_PROIBIDOS) */
  pdfUrl?: string;
  lerUrl?: string;
  licenca?: string;
  idiomas?: string[];
  paginas?: number;
  capaUrl?: string;
  /** cor da lombada quando não há capa (derivada da chave: a mesma obra tem sempre a mesma cor) */
  capaCor: string;
  citacoes?: number;
  /** catálogos que confirmaram a obra ("crossref", "openalex", "openlibrary"…) */
  catalogos: string[];
  estado: EstadoObra;
  criadaEm?: string;
  atualizadaEm?: string;
};

/**
 * Em que pé está o apoio de UMA memória em UMA obra:
 *   conferida   — o trecho foi achado, letra por letra, no texto da obra (lib/scholar/verify) ou o Conselho comprovou pela fonte
 *   citada      — a obra foi apontada, mas ninguém conferiu o trecho nela
 *   contestada  — a conferência achou que a obra NÃO diz isso (ou o Conselho corrigiu a afirmação)
 */
export type EstadoLigacao = "conferida" | "citada" | "contestada";
export const ESTADOS_LIGACAO: readonly EstadoLigacao[] = ["conferida", "citada", "contestada"];

/** De onde a ligação nasceu (para a pessoa saber e para reprocessar). */
export type OrigemLigacao = "chat" | "pesquisa" | "conselho" | "estudo" | "leitura" | "pessoa";

/** Onde, dentro da obra, o trecho está. */
export type Localizador = { pagina?: number; paragrafo?: number; secao?: string; ancora?: string };

export type Ligacao = {
  id?: string;
  userId: string;
  obraId: string;
  /** o que se apoia na obra: uma gaveta da memória L3, um nó do grafo do estudo ou uma afirmação verificada */
  alvo: { tipo: "gaveta" | "no" | "afirmacao"; id: string; escopo?: string };
  /** a afirmação, como a memória a guarda (para o grafo mostrar sem ir buscar a gaveta) */
  afirmacao: string;
  /** o trecho da obra, letra por letra, quando há */
  trecho?: string;
  localizador?: Localizador;
  estado: EstadoLigacao;
  origem: OrigemLigacao;
  /** estudo ou conversa onde isto aconteceu */
  escopo?: string;
  em?: string;
};

export type Prateleira = "lendo" | "referencias" | "para_ler" | "lidos";
export const PRATELEIRAS: readonly Prateleira[] = ["lendo", "referencias", "para_ler", "lidos"];
export const NOME_PRATELEIRA: Record<Prateleira, string> = {
  lendo: "Lendo agora",
  referencias: "Em que a sua memória se apoia",
  para_ler: "Para ler",
  lidos: "Lidos",
};

export type ItemDaEstante = {
  id?: string;
  userId: string;
  obraId: string;
  prateleira: Prateleira;
  /** 0..1 */
  progresso: number;
  /** a pessoa pôs à mão (true) ou a obra chegou porque uma memória se apoia nela (false) */
  aMao: boolean;
  em?: string;
};

/** A obra como a estante a mostra: o registro + o que a pessoa tem com ela. */
export type LivroNaEstante = Obra & {
  prateleira: Prateleira;
  progresso: number;
  aMao: boolean;
  /** quantas memórias da pessoa se apoiam nela, por estado */
  apoios: Record<EstadoLigacao, number>;
};

export const MAX_TITULO = 300;
export const MAX_TRECHO = 1200;
export const MAX_AFIRMACAO = 600;
export const MAX_AUTORES = 12;
