/**
 * Cyberespaço — o painel "A BORDO" da nave inicial (fatia "vivo" do coworking vivo). PURO.
 *
 * Um quadro de luz na copa que diz, sem ninguém pedir: quem está a bordo agora (e quem está falando), os estudos da
 * pessoa que estão em andamento e o que a mesa do Conselho está fazendo. É o "sinal de vida" barato: uma textura de
 * canvas que só é redesenhada quando o CONTEÚDO muda (`assinatura`), nunca a cada quadro.
 *
 * Só mostra os estudos de QUEM ESTÁ OLHANDO (vêm da sessão dela). O que os colegas estudam não trafega por aqui.
 */
export type ConteudoABordo = {
  /** quem está a bordo, você primeiro */ pessoas: { nome: string; falando: boolean; eu: boolean }[];
  /** quantos ficaram de fora da lista */ maisPessoas: number;
  /** os estudos em andamento de quem olha */ estudos: { titulo: string; pct: number }[];
  /** a linha de baixo (a mesa do Conselho), ou vazia */ rodape: string;
};
export const LIMITE_BORDO = { pessoas: 5, estudos: 3, nome: 22, titulo: 34, rodape: 60 } as const;
/** onde o quadro fica (local da nave): na copa, a estibordo da popa, virado pro meio da nave */
export const PAINEL_A_BORDO = { x: 8.55, z: -9.9, y: 2.35, largura: 2.6, altura: 1.47, olha: { x: 1.5, z: -6.5 } } as const;

const curto = (s: unknown, n: number): string => { const t = typeof s === "string" ? s.replace(/\s+/g, " ").trim() : ""; return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };

export function conteudoABordo(o: {
  eu: string;
  colegas: readonly { nome: string; falando?: boolean }[];
  estudos: readonly { titulo: string; licoes: number; feitas: number }[];
  /** a frase da mesa (lib/cyber/coworking/mesaConselho `fraseDaMesa`) quando há debate; null = mesa livre */
  mesa?: string | null;
}): ConteudoABordo {
  const todos = [{ nome: curto(o.eu, LIMITE_BORDO.nome) || "Você", falando: false, eu: true }, ...o.colegas.flatMap((c) => { const nome = curto(c.nome, LIMITE_BORDO.nome); return nome ? [{ nome, falando: c.falando === true, eu: false }] : []; })];
  const estudos = o.estudos.filter((e) => e.licoes > 0 && e.feitas > 0 && e.feitas < e.licoes).slice(0, LIMITE_BORDO.estudos)
    .flatMap((e) => { const titulo = curto(e.titulo, LIMITE_BORDO.titulo); return titulo ? [{ titulo, pct: Math.max(0, Math.min(100, Math.round((e.feitas / e.licoes) * 100))) }] : []; });
  return { pessoas: todos.slice(0, LIMITE_BORDO.pessoas), maisPessoas: Math.max(0, todos.length - LIMITE_BORDO.pessoas), estudos, rodape: o.mesa ? curto(`Conselho: ${o.mesa}`, LIMITE_BORDO.rodape) : "" };
}

/** muda só quando o que se VÊ muda (é o que decide redesenhar a textura) */
export const assinaturaABordo = (c: ConteudoABordo): string => JSON.stringify([c.pessoas.map((p) => [p.nome, p.falando ? 1 : 0]), c.maisPessoas, c.estudos.map((e) => [e.titulo, e.pct]), c.rodape]);

/** o aviso de quem chega (o chip do HUD) */
export const avisoDeChegada = (nome: string): string => `${curto(nome, LIMITE_BORDO.nome) || "Alguém"} chegou a bordo`;
