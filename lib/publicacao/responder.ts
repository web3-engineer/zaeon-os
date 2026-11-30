/**
 * lib/publicacao/responder.ts — cada mensagem da pessoa no chat do Examiner, com um EXAME aberto, é a resposta da
 * pergunta da vez (P4). O Examiner dá a nota (rubrica 0–2, lib/publicacao/exame) e faz a próxima; na 4ª, o resultado.
 *   - "cancelar" encerra sem gastar o modelo;
 *   - o modelo falhou → pede a resposta de novo (nada gravado, a tentativa não conta);
 *   - a gravação é CONDICIONAL (as notas de antes têm que ser as mesmas): duas mensagens seguidas não corrigem a
 *     mesma pergunta duas vezes;
 *   - exame aberto há mais de 24 h vira "expirado" e o chat volta ao normal.
 */
import { textoDoTrabalho, avaliarResposta, resultadoExame, pedeCancelar, hashDoTexto, N_PERGUNTAS, NOTA_MAX, APROVA_COM, type Gen } from "./exame";
import { tituloDaTrilha } from "./server";

const DIA_MS = 24 * 3600_000;

export type ExameRow = {
  id: string; userId: string; workId: string; pedidoId: string | null; cursoId: string; canalId: string; status: string;
  perguntas: string[]; respostas: string[]; notas: number[]; comentarios: string[]; createdAt: Date;
  /** o hash do texto examinado, e o resumo/nicho do modal (vão pra pesquisa) */
  textoHash?: string; resumo?: string; nicho?: string;
};

export type DbResponder = {
  researchWork: { findFirst(a: { where: { id: string; userId: string } }): Promise<{ title: string | null; content: string | null; secoes: unknown } | null> };
  exameAutor: {
    findFirst(a: { where: Record<string, unknown>; orderBy?: Record<string, "asc" | "desc"> }): Promise<ExameRow | null>;
    updateMany(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  };
};

export const linkDaPesquisa = (slug: string) => `/research-lab?tab=sala-de-estudos&aba=marketplace&pesquisa=${slug}`;

export async function exameAberto(db: DbResponder, canalId: string, userId: string, agora = new Date()): Promise<ExameRow | null> {
  const x = await db.exameAutor.findFirst({ where: { canalId, userId, status: "em_andamento" }, orderBy: { createdAt: "desc" } });
  if (!x) return null;
  if (agora.getTime() - new Date(x.createdAt).getTime() > DIA_MS) {
    await db.exameAutor.updateMany({ where: { id: x.id, status: "em_andamento" }, data: { status: "expirado" } });
    return null;
  }
  return x;
}

export type Desfecho = "cancelado" | "proxima" | "repetir" | "aprovado" | "reprovado";

export async function responderExame(
  db: DbResponder,
  e: { exame: ExameRow; texto: string },
  deps: { gen: Gen; falar: (texto: string) => Promise<unknown>; aoAprovar: (exame: ExameRow) => Promise<{ slug: string; pendente?: true } | null> },
): Promise<Desfecho> {
  const x = e.exame;
  if (pedeCancelar(e.texto)) {
    await db.exameAutor.updateMany({ where: { id: x.id, status: "em_andamento" }, data: { status: "cancelado" } });
    await deps.falar("Exame cancelado. Quando quiser, comece de novo pelo botão Publicar com selo.");
    return "cancelado";
  }
  const idx = x.notas.length;
  const pergunta = x.perguntas[idx];
  if (!pergunta) return "repetir";
  const w = await db.researchWork.findFirst({ where: { id: x.workId, userId: x.userId } });
  const textoAgora = w ? textoDoTrabalho(w) : "";
  // o selo vale para o texto EXAMINADO: se o trabalho mudou (ou sumiu) no meio, o exame não segue
  if (x.textoHash && (!w || hashDoTexto(textoAgora) !== x.textoHash)) {
    await db.exameAutor.updateMany({ where: { id: x.id, status: "em_andamento" }, data: { status: "cancelado" } });
    await deps.falar("O texto do trabalho mudou depois que o exame começou. Para o selo valer para o texto novo, comece um exame novo.");
    return "cancelado";
  }
  const av = await avaliarResposta({ pergunta, resposta: e.texto, texto: textoAgora, trilha: tituloDaTrilha(x.cursoId) }, deps.gen);
  if (!av) {
    await deps.falar("Não consegui avaliar agora — mande a resposta de novo, por favor.");
    return "repetir";
  }
  const depois = { respostas: [...x.respostas, e.texto.slice(0, 1_500)], notas: [...x.notas, av.nota], comentarios: [...x.comentarios, av.comentario] };
  const gravou = await db.exameAutor.updateMany({ where: { id: x.id, status: "em_andamento", notas: { equals: x.notas } }, data: depois });
  if (!gravou.count) return "repetir";   // outra mensagem respondeu esta pergunta primeiro
  await deps.falar(`${av.comentario || "Anotado."} (nota ${av.nota}/${NOTA_MAX})`);

  if (depois.notas.length < N_PERGUNTAS) {
    await deps.falar(`Pergunta ${depois.notas.length + 1} de ${N_PERGUNTAS}: ${x.perguntas[depois.notas.length]}`);
    return "proxima";
  }
  const { soma, aprovado } = resultadoExame(depois.notas);
  const total = N_PERGUNTAS * NOTA_MAX;
  if (!aprovado) {
    await db.exameAutor.updateMany({ where: { id: x.id }, data: { status: "reprovado" } });
    await deps.falar(`Foi ${soma}/${total} — precisa de ${APROVA_COM} para o selo. Revise o texto e tente de novo (até 3 exames por dia). Se preferir, publique sem selo pela curadoria.`);
    return "reprovado";
  }
  await db.exameAutor.updateMany({ where: { id: x.id }, data: { status: "aprovado" } });
  const pub = await deps.aoAprovar({ ...x, ...depois, status: "aprovado" });
  await deps.falar(!pub
    ? `Aprovado com ${soma}/${total}! Não consegui publicar agora — tente "Publicar com selo" de novo em instantes.`
    : pub.pendente
      ? `Aprovado com ${soma}/${total}! Como a curadoria já tinha recusado este trabalho, ele volta pra fila dela — já com o selo de autor verificado.`
      : `Aprovado com ${soma}/${total}! Seu estudo foi publicado com selo de autor verificado: ${linkDaPesquisa(pub.slug)}`);
  return "aprovado";
}
