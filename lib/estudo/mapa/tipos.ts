/**
 * lib/estudo/mapa/tipos — o MAPA ÚNICO do estudo (desenho: docs/superpowers/specs/2026-12-09-estudo-generativo-coletivo-design.md).
 * Qualquer estudo — código, hardware, anatomia, pesquisa, projeto — vira o mesmo formato: nós com pai, estado e autor,
 * mais relações entre nós. Os estilos de desenho (components/estudo/mapa/estilos) sabem desenhar QUALQUER mapa.
 */

/** feito = feito com prova · agora = alguém está fazendo · falta = ninguém começou · falhou = a prova não passou */
export type EstadoNo = "feito" | "agora" | "falta" | "falhou";

export type NoMapa = {
  id: string;
  /** null = a raiz */
  pai: string | null;
  nome: string;
  /** do domínio: fase, licao, pasta, arquivo, peca, estrutura, hipotese… (só rótulo; o desenho não depende dele) */
  tipo: string;
  estado: EstadoNo;
  /** quem fez (a borda do nó fica na cor dessa pessoa) */
  autorId?: string;
  /** o tamanho relativo da folha (bolhas, anéis); ≤ 0 conta 1 */
  peso: number;
  /** fatia 2: a IA ainda está escrevendo esta lição (o desenho a mostra apagada e girando) */
  gerando?: boolean;
};

export type RelacaoMapa = { de: string; para: string; rotulo?: string };

export type MapaEstudo = { titulo: string; nos: NoMapa[]; relacoes: RelacaoMapa[] };

/** fatia 3: o que o mapa recebe de cada tarefa do projeto do grupo (o estado vem de lib/estudo/tarefas/regras) */
export type TarefaMapa = {
  indice: number; titulo: string; parte?: string; final: boolean;
  estado: "aberta" | "pega" | "entregue" | "aguardando" | "provada";
  donoId?: string; donoNome?: string; recusada: boolean;
};

/** o mapa já em árvore, com o peso somado das folhas */
export type NoArvore = NoMapa & { filhos: NoArvore[]; pesoTotal: number };
