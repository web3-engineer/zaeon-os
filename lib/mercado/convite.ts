/**
 * lib/mercado/convite.ts — o P5 ENXUTO (marketplace na devnet): quem conclui uma trilha da Zaeon recebe UM convite do
 * Examiner, no chat dele: publicar um estudo com selo e depois transformá-lo em curso à venda. Só nas trilhas da Zaeon
 * (não nos cursos de autor nem nos do estudo revisado) e só com o marketplace ligado. Uma vez por curso, porque só é chamado na conclusão.
 */
import { mercadoCompleto } from "./flags";
import { CURSO_AUTOR_PREFIXO } from "./cursoAutor";
import { CURSO_ESTUDO_PREFIXO } from "./cursoEstudo";
import { nomeDaTrilha } from "@/lib/estudos/pesquisas";

/** curso de autor / do estudo: não é trilha da Zaeon (o nome dela não existe e o convite não faz sentido) */
const naoETrilha = (cursoId: string) => cursoId.startsWith(CURSO_AUTOR_PREFIXO) || cursoId.startsWith(CURSO_ESTUDO_PREFIXO);

export async function convidarAposTrilha(
  userId: string,
  cursoId: string,
  deps: { falar: (canalId: string, texto: string) => Promise<unknown>; abrirDm: (userId: string) => Promise<{ canalId: string }> },
): Promise<void> {
  if (!mercadoCompleto() || naoETrilha(cursoId)) return;
  const { canalId } = await deps.abrirDm(userId);
  await deps.falar(canalId,
    `Você concluiu ${nomeDaTrilha(cursoId)} 🎉 Agora você pode publicar um estudo com selo de autor verificado (Publicar → Publicar com selo) e depois transformá-lo em um curso à venda no Marketplace — pago em SOL na devnet.`);
}

/** os efeitos de verdade (Examiner: abrir o DM e falar como agente) — import tardio, só servidor */
export async function convidarAposTrilhaReal(userId: string, cursoId: string): Promise<void> {
  if (!mercadoCompleto() || naoETrilha(cursoId)) return;   // desligado: nem carrega o banco e o chat
  const [{ prisma }, { abrirDmAgente }, { falarComoAgente }, { publicarPusher }, { EXAMINER }] = await Promise.all([
    import("@/src/lib/prisma"), import("@/lib/mensagens/abrirDmAgente"), import("@/lib/canal/falarComoAgente"), import("@/lib/canal/realtime"), import("@/lib/publicacao/server"),
  ]);
  const db = prisma as never;
  await convidarAposTrilha(userId, cursoId, {
    abrirDm: (u) => abrirDmAgente(db, u, EXAMINER.agentKey, EXAMINER.nome),
    falar: (canalId, texto) => falarComoAgente(db, publicarPusher, { canalId, agentKey: EXAMINER.agentKey, nome: EXAMINER.nome, avatar: null, texto }),
  });
}
