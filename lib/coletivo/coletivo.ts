/**
 * lib/coletivo/coletivo.ts — o TESTE COLETIVO acontece no canal da turma (o mesmo canal do Escritório, ao vivo).
 * A rota POST /api/canal/[id]/mensagem chama `mensagemNoCanalDaSala` antes do caminho normal; `tratada: true` = a
 * mensagem já foi atendida aqui e NENHUM agente roda turno (a IA não atropela o teste).
 *   aguardando:   "pronto" de cada participante; todos prontos → o Examiner gera as perguntas e começa.
 *   em_andamento: a mensagem de quem é a vez é a RESPOSTA (rubrica 0–2); dos outros, conversa sem IA.
 *                 Na última, o resultado POR PESSOA: validou → AURA node_validated; não → o tema fica pra revisar.
 * Mensagem com @ (chamando um agente) sempre segue o caminho normal. Teste aberto há > 24 h → expira.
 * Quem saiu da sala sai do teste; sobrou uma pessoa → cancela.
 */
import { normalize } from "@/lib/aulas/normalize";
import type { SkillNodeState } from "@/lib/skilltree/types";
import { NOTA_MAX as NOTA_MAX_COLETIVO, avaliarRespostaTema, gerarPerguntasTema, perguntasPorPessoa, POR_PESSOA_COLETIVO, resultadoColetivo, type Gen } from "./teste";
import { participantesDa, type DbColetivo, type Pergunta, type SalaRow, type TesteRow } from "./server";

const DIA_MS = 24 * 3600_000;

export type DepsColetivo = {
  gen: Gen;
  falar: (texto: string) => Promise<void>;
  /** AURA de tema validado no coletivo (idempotente por sala+tema) */
  conceder: (userId: string, salaId: string, nodeId: string, motivo: string) => Promise<void>;
  progresso: (userId: string, topicSlug: string) => Promise<{ states: SkillNodeState[] }>;
  pessoas?: (ids: string[]) => Promise<Map<string, { nome: string | null }>>;
  agora?: () => Date;
};

/** a mensagem INTEIRA é "pronto" ("pronta", "estou pronto!", "tô pronta") */
export const ehPronto = (texto: string): boolean => /^(estou |to |tou )?pront[oa]s?$/.test(normalize(texto).replace(/[!.]/g, "").trim());

const perguntasDe = (t: TesteRow): Pergunta[] => (Array.isArray(t.perguntas) ? (t.perguntas as Pergunta[]) : []);

export async function mensagemNoCanalDaSala(
  db: DbColetivo, e: { canalId: string; userId: string; texto: string }, deps: DepsColetivo,
): Promise<{ tratada: boolean }> {
  const sala = (await db.salaColetiva.findFirst({ where: { canalId: e.canalId } })) as SalaRow | null;
  if (!sala) return { tratada: false };
  const t = await db.testeSala.findFirst({
    where: { salaId: sala.id, tipo: "coletivo", status: { in: ["aguardando", "em_andamento"] } }, orderBy: { createdAt: "asc" },
  });
  if (!t) return { tratada: false };
  const agora = deps.agora ? deps.agora() : new Date();
  if (agora.getTime() - new Date(t.createdAt).getTime() > DIA_MS) {
    await db.testeSala.updateMany({ where: { id: t.id, status: t.status }, data: { status: "expirado", encerradoEm: agora } });
    return { tratada: false };
  }
  if (/@\w/.test(e.texto)) return { tratada: false };   // chamou um agente: caminho normal

  const naSala = new Set(participantesDa(sala));
  const ativos = t.participantes.filter((p) => naSala.has(p));
  if (ativos.length < 2) {
    await db.testeSala.updateMany({ where: { id: t.id, status: t.status }, data: { status: "cancelado", encerradoEm: agora } });
    await deps.falar("O teste coletivo foi cancelado: ficou só uma pessoa. Ele volta quando outra pessoa dominar o tema.");
    return { tratada: false };
  }
  const gente = deps.pessoas ? await deps.pessoas(ativos).catch(() => new Map()) : new Map();
  const nome = (id: string) => gente.get(id)?.nome || "Alguém";
  const { states } = await deps.progresso(ativos[0], sala.topicSlug).catch(() => ({ states: [] as SkillNodeState[] }));
  const no = states.find((s) => s.id === t.nodeId);
  const tema = { topico: sala.topico, tema: no?.title ?? "o tema", resumo: no?.summary ?? "" };

  if (t.status === "aguardando") {
    if (!ativos.includes(e.userId) || !ehPronto(e.texto)) return { tratada: false };
    await db.testeSala.updateMany({ where: { id: t.id, status: "aguardando", NOT: { prontos: { has: e.userId } } }, data: { prontos: { push: e.userId } } });
    const prontos = new Set([...(t.prontos ?? []), e.userId]);
    const faltam = ativos.filter((p) => !prontos.has(p));
    if (faltam.length) {
      await deps.falar(`Anotado, ${nome(e.userId)}. Falta ${faltam.map(nome).join(" e ")} escrever **pronto**.`);
      return { tratada: true };
    }
    const ps = await gerarPerguntasTema({ ...tema, contexto: "" }, POR_PESSOA_COLETIVO * ativos.length, deps.gen);
    if (!ps) {
      await deps.falar("Não consegui preparar as perguntas agora. Escrevam **pronto** de novo daqui a pouco.");
      await db.testeSala.updateMany({ where: { id: t.id, status: "aguardando" }, data: { prontos: [] } });
      return { tratada: true };
    }
    const perguntas = perguntasPorPessoa(ativos, ps);
    const comecou = await db.testeSala.updateMany({ where: { id: t.id, status: "aguardando" }, data: { status: "em_andamento", participantes: ativos, perguntas } });
    if (!comecou.count) return { tratada: true };   // outra mensagem começou primeiro
    await deps.falar(`Todos prontos! ${perguntas.length} perguntas sobre **${tema.tema}**, cada uma para uma pessoa. ` +
      `Só quem foi chamado responde; os outros podem acompanhar.\n\n${enunciado(perguntas, 0, nome)}`);
    return { tratada: true };
  }

  // em andamento
  const perguntas = perguntasDe(t);
  const i = t.notas.length;
  const daVez = perguntas[i];
  if (!daVez) return { tratada: true };
  if (e.userId !== daVez.paraId || !ativos.includes(daVez.paraId)) return { tratada: true };   // conversa, sem IA
  const av = await avaliarRespostaTema({ ...tema, pergunta: daVez.texto, resposta: e.texto }, deps.gen);
  if (!av) {
    await deps.falar(`Não consegui corrigir agora, ${nome(e.userId)}. Mande a resposta de novo, por favor.`);
    return { tratada: true };
  }
  const notas = [...t.notas, av.nota];
  const fim = notas.length >= perguntas.length;
  const resultado = fim ? resultadoColetivo(perguntas, notas) : null;
  const data: Record<string, unknown> = { notas, respostas: [...t.respostas, e.texto.slice(0, 1_500)], comentarios: [...t.comentarios, av.comentario] };
  if (resultado) Object.assign(data, { status: "encerrado", resultado, encerradoEm: agora });
  const gravou = await db.testeSala.updateMany({ where: { id: t.id, status: "em_andamento", notas: { equals: t.notas } }, data });
  if (!gravou.count) return { tratada: true };
  await deps.falar(`${av.comentario || "Anotado."} (nota ${av.nota}/${NOTA_MAX_COLETIVO})${resultado ? "" : `\n\n${enunciado(perguntas, i + 1, nome)}`}`);
  if (resultado) {
    const linhas = Object.entries(resultado).map(([id, r]) =>
      `- ${nome(id)}: ${r.soma}/${POR_PESSOA_COLETIVO * NOTA_MAX_COLETIVO} — ${r.aprovado ? "tema validado ✓" : "vale revisar no seu chat"}`);
    await deps.falar(`Fim do teste coletivo de **${tema.tema}**.\n${linhas.join("\n")}`);
    await Promise.all(Object.entries(resultado).filter(([, r]) => r.aprovado)
      .map(([id]) => deps.conceder(id, sala.id, t.nodeId, `Tema validado em grupo: ${tema.tema}`).catch(() => undefined)));
  }
  return { tratada: true };
}

function enunciado(perguntas: Pergunta[], i: number, nome: (id: string) => string): string {
  const p = perguntas[i];
  return `**${nome(p.paraId)}**, pergunta ${i + 1} de ${perguntas.length}: ${p.texto}`;
}
