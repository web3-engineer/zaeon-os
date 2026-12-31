/**
 * lib/ilustracao/tipos — a ILUSTRAÇÃO VIVA do estudo (dez/2026): o desenho em corte de uma coisa física (órgão, máquina,
 * peça), feito em CAMADAS. A lição abre com a camada 0 (a arte inicial) e as mais ricas entram conforme o assunto avança,
 * carregadas enquanto a pessoa lê. O desenho vem do ACERVO (./acervo): páginas montadas pela skill illustrate
 * (github.com/boraiks/illustrate, MIT), guardadas como um motor igual para todas + uma folha pequena por camada.
 */
export type Camada = 0 | 1 | 2 | 3;

/** o que o desenho mostra num ponto da lição. `foco` e `destaque` são ids de PEÇA (o número do passo muda entre camadas) */
export type EstadoDoDesenho = { fechado?: boolean; /** 0 = fechado, 1 = todo aberto */ corte?: number; foco?: string; destaque?: string; /** false esconde os nomes e legendas */ rotulos?: boolean };

/** num ponto da lição (as palavras do texto, ou a pergunta), o desenho fica assim */
export type Momento = { trecho?: string; pergunta?: string; camada?: Camada; estado: EstadoDoDesenho };

export type PecaDoDesenho = { id: string; nome: string };

/** o conteúdo do arquivo da lição (ref.kind === "ilustracao") */
export type DadosDaIlustracao = { chave: string; nome: string; camadas: number; pecas: PecaDoDesenho[]; explica?: string; momentos?: Momento[] };

/** o que muda de uma página para outra; o resto é o motor */
export type Folha = { titulo: string; cabeca: string; dados: string };

/** um desenho do acervo */
export type FichaDoAcervo = {
  chave: string;
  /** o nome em inglês (como o gerador pede) e os nomes em português pelos quais a lição o cita */
  termo: string; nome: string; nomes: string[];
  camadas: number; pecas: PecaDoDesenho[];
  /** tudo que se lê no desenho (nomes e legendas): serve para saber se ele entrega uma resposta */
  escrito: string;
  motor: string;
};

export const KIND_ILUSTRACAO = "ilustracao";

export function ehDadosDaIlustracao(x: unknown): x is DadosDaIlustracao {
  const d = x as DadosDaIlustracao | null;
  return !!d && typeof d === "object" && typeof d.chave === "string" && /^[a-z0-9-]{1,60}$/.test(d.chave) && Number.isInteger(d.camadas) && d.camadas >= 1 && d.camadas <= 4 && Array.isArray(d.pecas);
}
