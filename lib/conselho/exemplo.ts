/**
 * lib/conselho/exemplo.ts — 3 temas fixos com a resposta de um "modelo de mentira" (prévia /zz-conselho e testes).
 * Nada aqui chama rede: a Ficha passa por `normalizarFicha` e o conselho por `montarConselho`, como em produção.
 */
import type { Dominio } from "@/lib/estudo/gerador/tipos";
import { normalizarFicha, type Ficha, type FonteConferida } from "./ficha";
import { montarConselho, type Especialista } from "./especialistas";
import { referenciaPorId, type Referencia } from "./referencias";

export type TemaExemplo = { tema: string; dominio: Dominio; fontes: FonteConferida[]; resposta: unknown };

export const TEMAS_EXEMPLO: readonly TemaExemplo[] = [
  {
    tema: "App de caronas para a universidade", dominio: "codigo",
    fontes: [{ titulo: "Ridesharing in university communities: adoption and trust", ano: 2021, doi: "10.0000/exemplo.1" }],
    resposta: {
      academico: { area: "Computação", subarea: "Sistemas de informação", conceitos: ["confiança entre pares", "pareamento de rotas", "efeito de rede"], pergunta: "O que faz estudantes confiarem em dividir carona com colegas que não conhecem?", estadoDaArte: [{ titulo: "Ridesharing in university communities: adoption and trust", doi: "10.0000/exemplo.1" }, { titulo: "Fonte que o modelo inventou", doi: "10.9999/nao.existe" }], lacuna: "Pouco se sabe sobre campus do interior, com ônibus escasso." },
      pratico: { problema: "Quem mora longe do campus perde aula por falta de transporte.", publico: "Estudantes com cadastro e login pelo e-mail institucional", podeVirar: "Um app web de caronas só para a comunidade da universidade", inovacao: "Pareamento por horário de aula, não por rota livre.", menorPasso: "Entrevistar 5 colegas que pegam carona hoje" },
      referencias: [{ refId: "produto-web", porque: "é um site que os colegas abrem no celular" }, { refId: "nao-existe", porque: "x" }],
      hipoteses: ["A maioria toparia dividir o combustível"],
    },
  },
  {
    tema: "Eficácia da vacina X em idosos (revisão)", dominio: "pesquisa",
    fontes: [{ titulo: "Vaccine effectiveness in adults over 65: a cohort study", ano: 2023, doi: "10.0000/exemplo.2" }, { titulo: "Immunosenescence and vaccine response", ano: 2020, url: "https://example.org/imuno" }],
    resposta: {
      academico: { area: "Saúde coletiva", subarea: "Epidemiologia", conceitos: ["eficácia vs. efetividade", "imunossenescência", "viés de seleção", "desfecho clínico"], pergunta: "Qual é a eficácia medida da vacina X em pessoas com mais de 65 anos, comparada a adultos jovens?", estadoDaArte: [{ titulo: "Vaccine effectiveness in adults over 65: a cohort study" }, { titulo: "Immunosenescence and vaccine response", url: "https://example.org/imuno" }], lacuna: "Os estudos misturam faixas etárias e desfechos diferentes." },
      pratico: { problema: "Profissionais da atenção básica não têm uma síntese clara para orientar idosos.", publico: "Equipes de saúde da família", podeVirar: "Uma revisão publicada com uma tabela-resumo", inovacao: "Separar o resultado por faixa etária e por desfecho.", menorPasso: "Escrever a pergunta no formato PICO" },
      referencias: [{ refId: "revisao-sistematica", porque: "sintetiza a literatura" }],
      hipoteses: [],
    },
  },
  {
    tema: "Estação meteorológica com ESP32", dominio: "hardware",
    fontes: [],
    resposta: {
      academico: { area: "Engenharia", subarea: "Sistemas embarcados", conceitos: ["sensor e calibração", "amostragem", "consumo de energia"], pergunta: "Com que precisão um conjunto de sensores de baixo custo mede temperatura e umidade ao ar livre?", estadoDaArte: [], lacuna: "Faltam medições locais contínuas no bairro." },
      pratico: { problema: "A horta da escola não sabe quando regar.", publico: "Quem cuida da horta", podeVirar: "Uma estação que publica a leitura numa página simples", inovacao: "Alimentação solar com peças reaproveitadas.", menorPasso: "Listar as peças e o preço de cada uma" },
      referencias: [{ refId: "prototipo-eletronico", porque: "é um aparelho que mede o mundo físico" }],
      hipoteses: ["O sensor escolhido aguenta chuva dentro de um abrigo simples"],
    },
  },
];

export type ConselhoExemplo = { tema: string; ficha: Ficha; refs: Referencia[]; membros: Especialista[] };

export function conselhosDeExemplo(): ConselhoExemplo[] {
  return TEMAS_EXEMPLO.map((t) => {
    const ficha = normalizarFicha(t.resposta, t.fontes)!;
    const refs = ficha.referencias.map((r) => referenciaPorId(r.refId)!).filter(Boolean);
    return { tema: t.tema, ficha, refs, membros: montarConselho(refs, ficha).membros };
  });
}
