/**
 * lib/ilustracao/metodo — QUANDO DESENHAR E QUANDO USAR DIAGRAMA (o método, dez/2026). Saiu dos testes da skill em 40
 * assuntos e 4 desenhos montados (docs/ILUSTRACAO_PROVA.md, "Assuntos variados"):
 *   - a skill desenha COISAS com peças (rolamento: 2 montagens, ficou certo); não desenha ideia, processo, nem bicho,
 *     planta ou pessoa inteiros; e a triagem dela é por lista de palavras (aceitou "AES" e "ciclo de Krebs" como coisa),
 *     então quem decide somos nós, ANTES de pedir o desenho;
 *   - montar sem erro não quer dizer ficar parecido (a ventoinha montou e ficou ruim): só entra na lição o desenho que
 *     está no ACERVO, já visto por alguém. O que falta vira pedido, e a lição usa os outros visuais.
 * A regra que o gerador segue (./visual): a forma do assunto decide o visual; a ilustração vem primeiro quando o acervo
 * tem a coisa de que a lição fala, e os outros visuais entram junto para o que não é coisa. PURO.
 */
import { liso } from "@/lib/estudo/passos";
import type { FichaDoAcervo } from "./tipos";

type Env = Record<string, string | undefined>;
/** o gerador só escolhe ilustração com ESTUDO_ILUSTRAR=1 (nasce desligada) */
export const ilustrarLigado = (env: Env = process.env): boolean => env.ESTUDO_ILUSTRAR === "1";

/** vai no pedido do gerador de visuais, antes da lista de tipos */
export const METODO_DE_ESCOLHA = `Como escolher (olhe a FORMA do que a lição ensina naquele ponto):
1. Uma COISA física com peças (órgão, máquina, peça, aparelho, instrumento): o desenho dela vem primeiro e acompanha a lição inteira. Use "ilustracao" quando o acervo tem a coisa; senão o 3D dela (anatomia, peca).
2. Um PROCESSO, ciclo, protocolo ou causa e efeito (ciclo de Krebs, ciclo da água, handshake, algoritmo): fluxo. Se ele acontece DENTRO de uma coisa que o acervo tem, use os dois: a ilustração mostra onde, o fluxo mostra a ordem.
3. Uma IDEIA sem corpo (criptografia, função hash, teorema, conceito): nunca um desenho de coisa. Use fluxo, codigo, conta ou grafico.
4. GRANDEZAS que variam ou "o que acontece se": simulacao; curva ou figura: grafico e geometria.
5. Uma SUBSTÂNCIA: molecula. DATAS: linha.
6. Animal, planta ou pessoa INTEIROS não têm desenho em corte: mostre um órgão ou parte (se o acervo tem) e o ciclo em fluxo.
7. MONTAGEM de eletrônica (placa, sensor, fios): "montagem" quando ele está na lista de tipos (a bancada mostra o que liga em quê) e codigo para o programa. Sem ele na lista: fluxo para as ligações e codigo para o programa.`;

const comPalavraInteira = (texto: string, nome: string): number => {
  const n = liso(nome);
  if (n.length < 3) return 0;
  return (` ${texto} `.match(new RegExp(`(?<![a-z0-9])${n.replace(/[^a-z0-9 ]/g, "")}(?![a-z0-9])`, "g")) ?? []).length;
};

/** os desenhos do acervo que a lição cita, do mais citado para o menos (o título vale mais) */
export function citadasNoTexto(fichas: readonly FichaDoAcervo[], texto: string, titulo: string): { ficha: FichaDoAcervo; vezes: number }[] {
  const t = liso(texto), tit = liso(titulo);
  return fichas.map((ficha) => ({ ficha, vezes: [...new Set([ficha.nome, ...ficha.nomes].map(liso))].reduce((n, nome) => n + comPalavraInteira(t, nome) + 6 * comPalavraInteira(tit, nome), 0) }))
    .filter((x) => x.vezes > 0).sort((a, b) => b.vezes - a.vezes);
}

/** o desenho pedido pelo gerador: pelo termo em inglês ou por um dos nomes em português */
export function acharFicha(fichas: readonly FichaDoAcervo[], termo: string, nome = ""): FichaDoAcervo | undefined {
  const t = liso(termo), n = liso(nome);
  return fichas.find((f) => liso(f.termo) === t || f.chave === t.replace(/ /g, "-")) ?? (n ? fichas.find((f) => [f.nome, ...f.nomes].some((x) => liso(x) === n)) : undefined);
}
