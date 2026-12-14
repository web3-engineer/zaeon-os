/**
 * /api/mensagens — a lista das Mensagens (lib/mensagens/lista): "Seus agentes" + "Conversas" (privadas e grupos),
 * cada uma com a última mensagem e as não lidas (lib/mensagens/leitura).
 *   GET            → { agentes: ItemLista[], conversas: ItemLista[] }
 *   GET ?resumo=2  → { naoLidas } (o selo da sidebar — e é por esta resposta que o cliente sabe se a flag está ligada)
 * Flag MENSAGENS (404 desligada). #936: o ?resumo=2 desligado responde 200 { ligado: false } — o 404 aparecia como erro
 * vermelho no console de toda tela do Laboratório. O ?resumo=1 (aba aberta com o bundle de antes do deploy) continua 404:
 * aquele cliente lê qualquer 200 como "ligada". O resto da rota continua 404. Até 50 canais; por canal, última + contagem em paralelo (índice [canalId, createdAt]);
 * o resumo só conta (não busca a última). Conversa de agente duplicada (corrida entre abas) não entra (semDuplicadas).
 * PRIMEIRA VEZ (a pessoa não tem cursor nenhum): os cursores nascem "agora" — o histórico do Escritório não vira 99+.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, agentesDoCanal, pessoas } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { filtroNaoLidas } from "@/lib/mensagens/leitura";
import { montarLista, membrosDaFoto, semDuplicadas, type UltimaLinha } from "@/lib/mensagens/lista";
import { baterPresenca, vistosDe, type PresencaDb } from "@/lib/mensagens/presenca";

export const MAX_CONVERSAS = 50;
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request) {
  const off = exigirMensagens();
  if (off) return new URL(req.url).searchParams.get("resumo") === "2" ? json({ ligado: false }) : off;
  const u = await sessaoUsuario();
  if (!u) return json({ error: "Unauthorized" }, 401);
  // #963: cada pergunta (o selo, a cada minuto, em toda tela do Laboratório; a lista) diz "estou aqui"
  const pdb = prisma as unknown as PresencaDb;
  // espera (no servidor da Vercel, o que fica solto depois da resposta pode não rodar); a batida nunca lança erro.
  // ?fundo=1: a aba está escondida (o selo continua perguntando) — isso não é "estou aqui"
  if (new URL(req.url).searchParams.get("fundo") !== "1") await baterPresenca(pdb, u.id);

  const canais = semDuplicadas((await prisma.canal.findMany({
    where: { OR: [{ ownerId: u.id }, { membros: { has: u.id } }, { dmCom: u.id }] },
    orderBy: { updatedAt: "desc" },
    take: MAX_CONVERSAS,
  })).filter((c) => podeLer(c, u.id)));
  const ids = canais.map((c) => c.id);
  const primeiraVez = ids.length > 0 && (await prisma.canalLeitura.count({ where: { userId: u.id } })) === 0;
  if (primeiraVez) {
    const agora = new Date();
    await prisma.canalLeitura.createMany({ data: ids.map((canalId) => ({ canalId, userId: u.id, lidoAte: agora })) }).catch(() => undefined);
  }
  const leituras = ids.length ? await prisma.canalLeitura.findMany({ where: { userId: u.id, canalId: { in: ids } } }) : [];
  const lidoAte = new Map(leituras.map((l) => [l.canalId, l.lidoAte]));
  // #963: silenciada = fora do selo; na lista ela continua, com o número apagado
  const silenciadas = new Set(leituras.filter((l) => (l as { silenciada?: boolean | null }).silenciada).map((l) => l.canalId));
  // #968: fixada = no topo de "Conversas"
  const fixadas = new Set(leituras.filter((l) => (l as { fixada?: boolean | null }).fixada).map((l) => l.canalId));
  const contar = (canalId: string) => prisma.canalMensagem.count({ where: filtroNaoLidas(canalId, u.id, lidoAte.get(canalId) ?? null) });

  if (new URL(req.url).searchParams.get("resumo")) {
    const n = await Promise.all(ids.filter((id) => !silenciadas.has(id)).map(contar));
    return json({ naoLidas: n.reduce((s, x) => s + x, 0) });
  }

  const porCanal = await Promise.all(canais.map(async (c) => {
    const [ultima, naoLidas] = await Promise.all([
      prisma.canalMensagem.findFirst({ where: { canalId: c.id }, orderBy: { createdAt: "desc" }, select: { autorTipo: true, autorId: true, texto: true, createdAt: true } }),
      contar(c.id),
    ]);
    return { id: c.id, ultima, naoLidas };
  }));

  const ultimas = new Map<string, UltimaLinha>();
  for (const p of porCanal) if (p.ultima) ultimas.set(p.id, p.ultima);
  const outros = canais.flatMap((c) => (c.dmCom ? [c.ownerId === u.id ? c.dmCom : c.ownerId] : []));
  const autores = [...ultimas.values()].filter((m) => m.autorTipo !== "agente").map((m) => m.autorId);
  // #968: a foto do grupo — até 2 membros de cada grupo
  const daFoto = canais.flatMap((c) => (c.dmCom || c.dmAgente ? [] : membrosDaFoto(c, u.id)));
  const [agentes, gente, vistos] = await Promise.all([agentesDoCanal(u.id), pessoas([...outros, ...autores, ...daFoto]), vistosDe(pdb, outros)]);

  const lista = montarLista({
    eu: u.id,
    canais: canais.map((c) => ({ id: c.id, ownerId: c.ownerId, titulo: c.titulo, dmCom: c.dmCom ?? null, dmAgente: c.dmAgente ?? null, createdAt: c.createdAt, updatedAt: c.updatedAt, membros: c.membros ?? [], agentes: c.agentes ?? [] })),
    ultimas,
    naoLidas: new Map(porCanal.map((p) => [p.id, p.naoLidas])),
    agentes,
    pessoas: gente,
  });
  // #963: o "visto por último" só de quem tem conversa privada comigo; o silêncio (e, #968, o fixar), de qualquer conversa
  for (const c of lista.conversas) if (c.tipo === "pessoa") c.vistoEm = vistos.get(c.chave) ?? null;
  for (const c of [...lista.agentes, ...lista.conversas]) {
    if (c.id && silenciadas.has(c.id)) c.silenciada = true;
    if (c.id && fixadas.has(c.id)) c.fixada = true;
  }
  return json(lista);
}
