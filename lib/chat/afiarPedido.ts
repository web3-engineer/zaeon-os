/**
 * AFIAR O PEDIDO (PURO): antes de enviar, olha o que o pedido não diz (para quem é, para que serve, em que formato,
 * de que tamanho e que fontes valem) e monta o pedido completo com o que a pessoa responder. Não chama modelo e não
 * reescreve a frase dela: só olha as palavras e acrescenta as linhas que faltam. Um pedido pode estar ótimo sem
 * nenhum dos cinco pontos; o que aparece é sugestão.
 */
export const PONTOS = ["quem", "paraque", "formato", "tamanho", "fontes"] as const;
export type Ponto = (typeof PONTOS)[number];
export const NOME_DO_PONTO: Record<Ponto, string> = { quem: "Para quem é e em que nível", paraque: "Para que você vai usar", formato: "Em que formato", tamanho: "De que tamanho", fontes: "Que fontes valem" };
const ROTULO: Record<Ponto, string> = { quem: "Para quem", paraque: "Para que", formato: "Formato", tamanho: "Tamanho", fontes: "Fontes" };
const SINAL: Record<Ponto, RegExp> = {
  quem: /(^|[^\p{L}])(sou|estou no|estou na|somos|para (um|uma|o|a|os|as|meu|minha|meus|minhas) |alun[oa]s?|crian[çc]as?|iniciantes?|leig[oa]s?|n[ií]vel|turma|\d+[ºo°] ano|gradua[çc][ãa]o|mestrado|doutorado|ensino (m[ée]dio|fundamental|superior))(?![\p{L}])/iu,
  paraque: /(^|[^\p{L}])(para (eu )?(estudar|apresentar|decidir|escrever|ensinar|entender|revisar|passar|montar|comparar|explicar|usar)|porque|pois|preciso|objetivo|a fim de|prova|tcc|semin[áa]rio|trabalho|apresenta[çc][ãa]o|entrevista)(?![\p{L}])/iu,
  formato: /(^|[^\p{L}])(t[óo]picos|tabela|lista|passo a passo|resumo|esquema|mapa|diagrama|c[óo]digo|par[áa]grafos?|roteiro|relat[óo]rio|slides?|fichamento|perguntas e respostas)(?![\p{L}])/iu,
  tamanho: /(^|[^\p{L}])(at[ée] \d+|no m[áa]ximo|em \d+ (linhas|palavras|par[áa]grafos|itens|minutos|p[áa]ginas|t[óo]picos)|\d+ (linhas|palavras|par[áa]grafos|p[áa]ginas)|curt[oa]s?|breves?|detalhad[oa]s?|complet[oa]s?|resumid[oa]s?|aprofundad[oa]s?)(?![\p{L}])/iu,
  fontes: /(^|[^\p{L}])(fontes?|refer[êe]ncias?|artigos?|cite|citar|cita[çc][õo]es|cita[çc][ãa]o|doi|autor(es)?|livros?|revis[ãa]o por pares|[úu]ltimos \d+ anos)(?![\p{L}])/iu,
};
export const MAX_PEDIDO = 8000, MAX_RESPOSTA = 200;
const limpo = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").replace(/[ \t]+/g, " ").trim().slice(0, max) : "");
export type Leitura = { palavras: number; tem: Ponto[]; falta: Ponto[]; avisos: string[] };
export function lerPedido(texto: string): Leitura {
  const t = limpo(texto, MAX_PEDIDO), palavras = t ? t.split(/\s+/).length : 0, tem = PONTOS.filter((p) => SINAL[p].test(t) || new RegExp(`(^|\\n)${ROTULO[p]}: \\S`).test(t)), avisos: string[] = [];
  if (palavras > 0 && palavras < 4) avisos.push(`O pedido tem só ${palavras} ${palavras === 1 ? "palavra" : "palavras"}: quase tudo vai ser suposto.`);
  const perguntas = (t.match(/\?/g) ?? []).length; if (perguntas >= 3) avisos.push(`Há ${perguntas} perguntas num pedido só: uma por vez costuma render mais.`);
  if (/^(isso|isto|aquilo|ele|ela|esse|essa|este|esta)\b/i.test(t) && palavras < 12) avisos.push("O pedido começa apontando para algo que não está nele: diga o que é.");
  return { palavras, tem, falta: PONTOS.filter((p) => !tem.includes(p)), avisos };
}
export function resumoDaLeitura(l: Leitura): string {
  if (!l.palavras) return "Escreva o pedido na caixa de mensagem para eu olhar.";
  return l.falta.length ? `O pedido não diz ${l.falta.length} de ${PONTOS.length} pontos que costumam mudar a resposta.` : "O pedido já diz os cinco pontos que eu procuro.";
}
export type Respostas = Partial<Record<Ponto, string>>;
/** o pedido da pessoa, do jeito que ela escreveu, mais uma linha por ponto respondido */
export function montarPedido(texto: string, respostas: Respostas): string {
  const base = limpo(texto, MAX_PEDIDO), linhas = PONTOS.map((p) => [p, limpo(respostas[p], MAX_RESPOSTA).replace(/\n+/g, " ")] as const).filter(([, v]) => v).map(([p, v]) => `${ROTULO[p]}: ${v}`);
  return linhas.length ? `${base}\n\n${linhas.join("\n")}` : base;
}
export const mudou = (texto: string, respostas: Respostas): boolean => montarPedido(texto, respostas) !== limpo(texto, MAX_PEDIDO);
