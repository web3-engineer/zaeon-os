/**
 * lib/mensagens/conversaVazia.ts — o que a conversa sem mensagens mostra (#968 PR 2, itens 9 e 10). PURO.
 * Com agente: "Oi! Eu sou a Aura", o papel e 3 sugestões que enviam ao tocar. Com pessoa: "Você e Fulana ainda não
 * conversaram" e o botão "Dizer oi". Antes era só "Diga oi para Aura." / "Nenhuma mensagem ainda.".
 */
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** o artigo do nome do agente ("a Aura", "o Caio"); agente que a lista não conhece fica sem artigo */
const FEMININOS = new Set(["aura", "zenita", "nina", "noether", "zaeon"]);
const MASCULINOS = new Set(["caio", "teo", "davi", "eiffel", "scholar", "examiner", "octa code"]);

export function apresentacaoDoAgente(nome: string): string {
  const n = semAcento(nome);
  const artigo = FEMININOS.has(n) ? "a " : MASCULINOS.has(n) ? "o " : "";
  return `Oi! Eu sou ${artigo}${nome}`;
}

export const SUGESTOES_PADRAO = [
  "Me explica um assunto da minha matéria",
  "Monta um plano de estudo para a semana",
  "Faz um quiz rápido comigo",
] as const;

/** 3 sugestões que combinam com o que cada agente faz (pelo nome, sem acento); o resto usa as da Aura */
const SUGESTOES: Record<string, readonly string[]> = {
  zenita: ["Organiza a minha semana de estudos", "Quando é a minha próxima prova?", "Me ajuda a montar um horário de revisão"],
  nina: ["Faz um resumo do meu último material", "Monta um plano de estudo para a semana", "Me ajuda a organizar o caderno"],
  caio: ["Me ajuda a estruturar o meu trabalho", "Revisa a introdução do meu texto", "Como escrevo a metodologia?"],
  teo: ["Me explica um erro no meu código", "Cria um exercício de programação para mim", "Revisa um trecho do meu código"],
  "octa code": ["Me explica um erro no meu código", "Cria um exercício de programação para mim", "Revisa um trecho do meu código"],
  eiffel: ["Me explica como calcular uma viga", "Desenha uma planta simples comigo", "Quais cargas atuam numa laje?"],
  noether: ["Resolve uma equação passo a passo", "Me explica uma demonstração", "Desenha o gráfico de uma função"],
  scholar: ["Formata uma referência na ABNT", "Como cito um artigo no texto?", "Confere as referências do meu trabalho"],
  examiner: ["Faz um quiz rápido comigo", "Me testa sobre o meu último material", "Cria 5 perguntas de revisão"],
  davi: ["O que tenho na agenda desta semana?", "Me lembra das próximas aulas", "Marca um horário de estudo"],
  zaeon: ["O que dá para fazer na Zaeon?", "Com qual agente devo falar?", "Me mostra a Sala de Estudos"],
};

export function sugestoesDoAgente(nome: string): readonly string[] {
  return SUGESTOES[semAcento(nome)] ?? SUGESTOES_PADRAO;
}

export const textoPessoaSemConversa = (nome: string) => `Você e ${nome} ainda não conversaram`;
/** o que o botão "Dizer oi" envia */
export const TEXTO_DIZER_OI = "Oi! 👋";
