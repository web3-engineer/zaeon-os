/**
 * lib/estudo/tipos — o ESTUDO como artefato: uma árvore de módulos → lições → pastas, com os ARQUIVOS que o chat
 * gera presos a um nó. (Rascunho do visual, /zz-estudo; o modelo do banco vem depois do visual aprovado.)
 */
export type TipoNo = "modulo" | "licao" | "pasta";

/** a revisão de uma lição: ninguém olhou ainda, os agentes aprovaram, os agentes pediram ajuste, ou um professor da área aprovou */
export type Revisao = "pendente" | "agentes" | "ajustar" | "professor";

/** um problema apontado pela revisão (opcionalmente preso a um arquivo da lição) */
export type Problema = { arquivoId?: string; texto: string };

export type NoEstudo = {
  id: string;
  tipo: TipoNo;
  titulo: string;
  filhos: NoEstudo[];
  revisao?: Revisao;
  /** problemas da última revisão (só quando revisao === "ajustar") */
  problemas?: Problema[];
};

export type TipoArquivo = "texto" | "diagrama" | "aula" | "codigo" | "imagem" | "documento";

export type Arquivo = {
  id: string;
  /** o nó (lição ou pasta) onde o arquivo mora */
  noId: string;
  nome: string;
  tipo: TipoArquivo;
  /** texto/diagrama/código: markdown (o diagrama é um bloco ```mermaid); aula: slides separados por "\n---\n"; imagem: SVG */
  conteudo: string;
  lang?: string;
  /** quem criou: a conversa do estudo ("chat"), a pessoa ("voce"), o gerador do estudo do grupo ("ia") ou a ata do conselho ("conselho") */
  origem: "chat" | "voce" | "ia" | "conselho";
  criadoEm: number;
  autorId?: string;
  /** vínculo com um documento do Studio (com o kind dele, que reabre do jeito certo) ou um trabalho da pesquisa */
  ref?: { studio?: string; kind?: string; research?: string };
  conversaId?: string;
};

export type StatusEstudo = "rascunho" | "em_revisao" | "aguardando_professor" | "revisado" | "publicado";

export type Estudo = {
  id: string;
  titulo: string;
  rev: number;
  status: StatusEstudo;
  arvore: NoEstudo[];
  arquivos: Arquivo[];
};

/** o caminho de um nó até a raiz (módulo › lição › pasta) */
export function caminhoDo(arvore: NoEstudo[], id: string): NoEstudo[] {
  for (const n of arvore) {
    if (n.id === id) return [n];
    const c = caminhoDo(n.filhos, id);
    if (c.length) return [n, ...c];
  }
  return [];
}

/** todos os ids de um nó e dos seus descendentes */
export function idsAbaixo(n: NoEstudo): string[] {
  return [n.id, ...n.filhos.flatMap(idsAbaixo)];
}

/** quantas lições, e quantas revisadas (por agentes ou professor) */
export function progressoRevisao(arvore: NoEstudo[]): { licoes: number; revisadas: number } {
  let licoes = 0, revisadas = 0;
  const andar = (ns: NoEstudo[]) => ns.forEach((n) => {
    if (n.tipo === "licao") { licoes++; if (n.revisao && n.revisao !== "pendente" && n.revisao !== "ajustar") revisadas++; }
    andar(n.filhos);
  });
  andar(arvore);
  return { licoes, revisadas };
}
