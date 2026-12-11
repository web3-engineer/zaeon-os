/**
 * lib/reuniao/prompts.ts — os prompts do `run_meeting` (virtual-lab, MIT) em PT-BR (PURO).
 * Os cabeçalhos `###` da ata ficam em inglês: `extrairSecoes` os lê de forma determinística.
 */
import type { Pauta } from "./tipos";

const numerada = (xs: string[]) => xs.map((x, i) => `${i + 1}. ${x}`).join("\n");
const blocos = (rotulo: string, xs: string[] | undefined) =>
  (xs ?? []).map((x, i) => `[begin ${rotulo} ${i + 1}]\n\n${x}\n\n[end ${rotulo} ${i + 1}]`).join("\n\n");

/** Pauta + opções + perguntas + regras, como DADO (reusado na abertura e no lembrete final). */
export function corpoDaPauta(p: Pauta): string {
  const partes = [`Pauta:\n\n${p.titulo}`];
  if (p.opcoes?.length) partes.push(`Opções em discussão:\n\n${p.opcoes.map((o) => `(${o.id}) ${o.titulo} — ${o.racional}`).join("\n")}`);
  if (p.perguntas.length) partes.push(`Perguntas da pauta que precisam ser respondidas:\n\n${numerada(p.perguntas)}`);
  if (p.regras.length) partes.push(`Regras da pauta que precisam ser seguidas:\n\n${numerada(p.regras)}`);
  return partes.join("\n\n");
}

function antecedentes(p: Pauta): string {
  const partes: string[] = [];
  if (p.contexto.length) partes.push(`Contexto para esta reunião:\n\n${blocos("context", p.contexto)}`);
  if (p.resumosAnteriores?.length) partes.push(`Resumos das reuniões anteriores:\n\n${blocos("summary", p.resumosAnteriores)}`);
  return partes.length ? partes.join("\n\n") + "\n\n" : "";
}

export function abertura(pi: string, membros: string[], pauta: Pauta, rodadas: number): string {
  return (
    `Este é o início de uma reunião de equipe para discutir o projeto. Reunião com o líder, ${pi}, e os membros: ${membros.join(", ")}.\n\n` +
    antecedentes(pauta) + corpoDaPauta(pauta) + "\n\n" +
    `${pi} abre a reunião. Depois, cada membro dá sua opinião, um por um, na ordem acima. Quando todos tiverem falado, ${pi} vai ` +
    `sintetizar os pontos de cada membro, tomar decisões sobre a pauta com base nas contribuições e fazer perguntas de acompanhamento. ` +
    `Isso se repete por ${rodadas} rodada${rodadas === 1 ? "" : "s"}. Ao final, ${pi} vai resumir a reunião em detalhe para discussões futuras, ` +
    `dar uma recomendação específica sobre a pauta e responder às perguntas da pauta (se houver), seguindo estritamente as regras (se houver).`
  );
}

export const piInicial = (pi: string) =>
  `${pi}, dê suas ideias iniciais sobre a pauta e as perguntas que vão guiar a discussão entre os membros.`;

export const membro = (nome: string, rodada: number, rodadas: number) =>
  `${nome}, dê sua opinião sobre a discussão (rodada ${rodada} de ${rodadas}). ` +
  `Se não tiver nada novo ou relevante a acrescentar, pode dizer "pass". ` +
  `Lembre que você pode e deve (educadamente) discordar dos outros membros se tiver uma perspectiva diferente.`;

export const piIntermediario = (pi: string, rodada: number, rodadas: number) =>
  `Isso encerra a rodada ${rodada} de ${rodadas}. ${pi}, por favor sintetize os pontos de cada membro, ` +
  `tome decisões sobre a pauta com base nas contribuições e faça perguntas de acompanhamento.`;

export function estruturaDoResumo(temPerguntas: boolean): string {
  return [
    "### Agenda\n\nReformule a pauta com suas palavras.",
    "### Team Member Input\n\nResuma todos os pontos importantes de cada membro (preserve os detalhes para reuniões futuras).",
    "### Recommendation\n\nSua recomendação de especialista: considere cada membro, mas use sua expertise para decidir e escolher uma opção entre as discutidas. Pode contrariar membros se bem justificado. Seja claro, específico, acionável e justificado.",
    ...(temPerguntas ? ["### Answers\n\nPara cada pergunta da pauta:\n\nAnswer: uma resposta específica, baseada na recomendação.\n\nJustification: uma breve justificativa."] : []),
    "### Next Steps\n\nOs próximos passos da equipe.",
  ].join("\n\n");
}

export function piFinal(pi: string, pauta: Pauta): string {
  return (
    `${pi}, por favor resuma a reunião em detalhe para discussões futuras, dê uma recomendação específica sobre a pauta e ` +
    `responda às perguntas da pauta (se houver), seguindo estritamente as regras (se houver).\n\n` +
    `Lembrete:\n\n${corpoDaPauta(pauta)}\n\nSeu resumo deve ter esta forma:\n\n${estruturaDoResumo(pauta.perguntas.length > 0)}`
  );
}

/** tipo:"critico", rodada 0 — o agente recebe a pauta inteira. */
export function individualInicio(nome: string, pauta: Pauta): string {
  return (
    `Este é o início de uma reunião individual com ${nome} para discutir o projeto.\n\n` +
    antecedentes(pauta) + corpoDaPauta(pauta) + `\n\n${nome}, por favor dê sua resposta à pauta.`
  );
}

export const critico = (nomeCritico: string, nomeAgente: string) =>
  `${nomeCritico}, critique a resposta mais recente de ${nomeAgente}. Na crítica, sugira melhorias que atendam diretamente à pauta e às perguntas. ` +
  `Priorize soluções simples sobre as desnecessariamente complexas, mas exija mais detalhe onde faltar. ` +
  `Valide se a resposta segue estritamente a pauta e as perguntas, e corrija se não seguir. ` +
  `Só dê feedback; não implemente a resposta você mesmo.`;

export const agenteAposCritica = (nomeCritico: string, nomeAgente: string) =>
  `${nomeAgente}, modifique sua resposta para atender ao feedback mais recente de ${nomeCritico}. ` +
  `Seu objetivo final é melhorar o atendimento à pauta.`;

/* ── acréscimos do Conselho (voto, rodada extra, registro) ─────────────────────────────────── */

export function pedidoDeVoto(nome: string, pauta: Pauta): string {
  const ids = pauta.opcoes?.length ? pauta.opcoes.map((o) => `"${o.id}"`).join(" | ") : null;
  return (
    `${nome}, a discussão terminou. Vote na recomendação do líder, pelos seus critérios de especialista.\n` +
    `Responda SÓ com um JSON: {"valor": "aprova" | "ressalva" | "bloqueia", "justificativa": "1 a 3 frases"` +
    (ids ? `, "opcaoId": ${ids}` : "") + `}.\n` +
    `"bloqueia" é sério: só use com um motivo concreto (o que quebra, para quem). Bloqueio sem motivo vira ressalva.`
  );
}

export function aberturaRodadaExtra(pi: string, bloqueios: { nome: string; justificativa: string }[]): string {
  return (
    `A votação teve bloqueio:\n\n${bloqueios.map((b) => `- ${b.nome}: ${b.justificativa}`).join("\n")}\n\n` +
    `Abrimos UMA rodada extra só para resolver isso. ${pi}, proponha o ajuste mínimo na recomendação que responde ao bloqueio. ` +
    `Depois cada membro diz, na ordem, se o ajuste resolve.`
  );
}

export const membroRodadaExtra = (nome: string) =>
  `${nome}, o ajuste proposto resolve o bloqueio? Diga o que ainda falta, ou "pass" se não tiver nada a acrescentar.`;

export function pedidoDeRegistro(
  pi: string,
  a: { pauta: Pauta; pessoas: { userId: string; nome?: string; situacao?: string }[]; placar: string; escolhida: string | null },
): string {
  const ids = a.pauta.opcoes?.length ? a.pauta.opcoes.map((o) => `"${o.id}"`).join(" | ") : "null";
  return (
    `${pi}, registre a decisão deste nível. Responda SÓ com um JSON:\n` +
    `{"escolhida": ${ids}, "motivo": "por que essa decisão", "consenso": "no que o conselho concordou e onde ficou a ressalva",\n` +
    ` "passos": [{"userId": "...", "passo": "verbo no infinitivo + objeto", "onde": "em que lugar da sala/ferramenta", "prazoDias": 1..14}],\n` +
    ` "hipoteses": ["todo fato dito sem fonte conferida"]}\n\n` +
    `Placar da votação: ${a.placar}.` + (a.escolhida ? ` Opção vencedora: ${a.escolhida} (não mude).` : ` Houve empate ou não houve maioria: você desempata.`) + `\n\n` +
    `Regras do registro:\n` +
    `- EXATAMENTE 1 passo para cada pessoa abaixo. O passo é o que A PESSOA faz (nenhum agente faz a tarefa dela): concreto, pequeno, começando por verbo no infinitivo.\n` +
    `- Opinião de agente não é evidência: o que não tem fonte conferida vai em "hipoteses".\n\n` +
    `Pessoas do estudo:\n${a.pessoas.map((p) => `- userId ${p.userId}${p.nome ? ` (${p.nome})` : ""}${p.situacao ? `: ${p.situacao}` : ""}`).join("\n") || "- (ninguém)"}`
  );
}
