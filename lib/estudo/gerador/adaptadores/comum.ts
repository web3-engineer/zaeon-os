/**
 * O que todo adaptador divide: o molde dos prompts (as 4 fases fixas e o tom), com o que muda por domínio encaixado.
 */
import { FASES, type Adaptador, type Dominio, type TipoProva } from "../tipos";

export type DefAdaptador = {
  dominio: Dominio; rotulo: string;
  /** o que cada fase É neste domínio, na ordem de FASES */
  fases: [string, string, string, string];
  /** o que são as "partes" do projeto neste domínio */
  partes: string;
  /** como escrever uma lição deste domínio */
  licao: string;
  tiposDeProva: TipoProva[]; provaFinal: TipoProva; tiposDeParte: string[]; codigoRoda?: boolean;
};

export function adaptador(d: DefAdaptador): Adaptador {
  const fases = FASES.map((f, i) => `- ${f}: ${d.fases[i]}`).join("\n");
  return {
    dominio: d.dominio, rotulo: d.rotulo, tiposDeProva: d.tiposDeProva, provaFinal: d.provaFinal, tiposDeParte: d.tiposDeParte,
    codigoRoda: d.codigoRoda ?? false,
    promptEsqueleto:
      `Você traça um ESTUDO DE GRUPO completo (domínio: ${d.rotulo}). O grupo aprende e, juntos, constroem um projeto final com prova.\n` +
      `As 4 fases são fixas, nesta ordem:\n${fases}\n` +
      `Cada fase tem de 3 a 6 lições (título curto + objetivo de 1 linha, em português, sem numeração). A 1ª lição do Fundamento é ` +
      `"Introdução: <o tema>" (o panorama do estudo). Depois dela, o Fundamento cobre a teoria de base COMPLETA (conceitos, notação, ` +
      `os clássicos da área), sem pular passo; a Prova de conceito testa a ideia central na menor versão que funciona; o Produto ` +
      `leva ao uso real (qualidade, escala, avaliação); o Final integra, avalia e mostra o trabalho.\n` +
      `Marque com "chave": true de 2 a 4 lições NO ESTUDO INTEIRO — as de conceito mais difícil, as que mais pedem um vídeo ` +
      `explicando (a teoria, o mecanismo); nunca uma lição de ferramenta, processo ou entrega (testes, deploy, CI, documentação, ` +
      `relatório, apresentação). Todas as outras ficam "chave": false.\n` +
      `As PARTES do projeto: ${d.partes} Use só estes tipos de parte: ${d.tiposDeParte.join(", ")}. Cada parte pertence à fase 1 (Prova de conceito), 2 (Produto) ou 3 (Final).\n` +
      `As TAREFAS dividem o projeto final entre as pessoas: título, descrição, critério de prova verificável, tipo de prova (${d.tiposDeProva.join(", ")}), peso 1 a 3 e a parte ligada.\n` +
      `Nada genérico: cada lição e cada tarefa é deste tema, não de qualquer tema.`,
    promptLicao:
      `Você escreve o conteúdo de UMA lição de um estudo de grupo (domínio: ${d.rotulo}), em português claro, para quem está aprendendo.\n` +
      `${d.licao}\n` +
      `Você recebe a trilha inteira e o resumo das lições já prontas: não repita o que já foi dito, avance a partir dali e prepare o que vem depois.`,
  };
}
