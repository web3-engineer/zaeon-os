/**
 * /api/mensagens — a lista das Mensagens (lib/mensagens/lista): "Seus agentes" + "Conversas" (privadas e grupos),
 * cada uma com a última mensagem e as não lidas (lib/mensagens/leitura).
 *   GET            → { agentes: ItemLista[], conversas: ItemLista[], removidos? } (removidos: #1026 PR 2, lib/mensagens/removido)
 *   GET ?resumo=2  → { naoLidas } (o selo da sidebar — e é por esta resposta que o cliente sabe se a flag está ligada)
 * Flag MENSAGENS (404 desligada). #936: o ?resumo=2 desligado responde 200 { ligado: false } — o 404 aparecia como erro
 * vermelho no console de toda tela do Laboratório. O ?resumo=1 (aba aberta com o bundle de antes do deploy) continua 404:
 * aquele cliente lê qualquer 200 como "ligada". O resto da rota continua 404. Até 50 canais; por canal, última + contagem em paralelo (índice [canalId, createdAt]);
 * o resumo só conta (não busca a última). Conversa de agente duplicada (corrida entre abas) não entra (semDuplicadas).
 * PRIMEIRA VEZ (a pessoa não tem cursor nenhum): os cursores nascem "agora" — o histórico do Escritório não vira 99+.
 * #978 PR 2 (item 14): a lista e o resumo levavam ~1 s em produção. As não lidas agora saem numa consulta só (groupBy por
 * canal, em vez de uma contagem por conversa), o que não depende um do outro roda junto, e a resposta traz um
 * `Server-Timing` com o tempo de cada parte (dá para ver no navegador, aba Rede → Tempo).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, agentesDoCanal, pessoas } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { filtroNaoLidas } from "@/lib/mensagens/leitura";
import { montarLista, membrosDaFoto, semDuplicadas, type UltimaLinha } from "@/lib/mensagens/lista";
import { escondidaNaLista, TEXTO_APAGADA } from "@/lib/mensagens/acoes";
import { baterPresenca, vistosDe, type PresencaDb } from "@/lib/mensagens/presenca";
import { removidosDe, type Removido } from "@/lib/mensagens/removido";

export const MAX_CONVERSAS = 50;
const json = (b: unknown, status = 200, tempos?: Tempos) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store", ...(tempos ? { "Server-Timing": tempos.cabecalho() } : {}) } });

/** #978 PR 2: o tempo de cada parte da rota, no cabeçalho Server-Timing ("sessao;dur=120, canais;dur=80, …") */
type Tempos = { marcar(nome: string): void; cabecalho(): string };
function cronometro(): Tempos {
  const partes: [string, number][] = [];
  let antes = performance.now();
  return {
    marcar(nome) { const agora = performance.now(); partes.push([nome, agora - antes]); antes = agora; },
    cabecalho: () => partes.map(([n, d]) => `${n};dur=${d.toFixed(0)}`).join(", "),
  };
}

/** #978 PR 2: as não lidas de todas as conversas numa consulta só (antes: uma contagem por conversa, em paralelo) */
// #991 PR 2 (item 8): `soMencoes` conta só as que me marcam com @ (a silenciada conta essas no selo)
async function naoLidasPorCanal(ids: string[], eu: string, lidoAte: Map<string, Date>, soMencoes = false): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const linhas = await prisma.canalMensagem.groupBy({
    by: ["canalId"],
    where: { OR: ids.map((id) => ({ ...filtroNaoLidas(id, eu, lidoAte.get(id) ?? null), ...(soMencoes ? { mencionados: { has: eu } } : {}) })) },
    _count: { _all: true },
  });
  return new Map(linhas.map((l) => [l.canalId, l._count._all]));
}

export async function GET(req: Request) {
  const off = exigirMensagens();
  if (off) return new URL(req.url).searchParams.get("resumo") === "2" ? json({ ligado: false }) : off;
  const tempos = cronometro();
  const u = await sessaoUsuario();
  if (!u) return json({ error: "Unauthorized" }, 401);
  tempos.marcar("sessao");
  // #963: cada pergunta (o selo, a cada minuto, em toda tela do Laboratório; a lista) diz "estou aqui"
  const pdb = prisma as unknown as PresencaDb;
  // espera (no servidor da Vercel, o que fica solto depois da resposta pode não rodar); a batida nunca lança erro.
  // ?fundo=1: a aba está escondida ou parada há 5 min (#1026, lib/mensagens/estouAqui) — isso não é "estou aqui"
  // #978 PR 2: a batida e a busca das conversas não dependem uma da outra — vão juntas
  const [, achados] = await Promise.all([
    new URL(req.url).searchParams.get("fundo") !== "1" ? baterPresenca(pdb, u.id) : Promise.resolve(),
    prisma.canal.findMany({
      where: { OR: [{ ownerId: u.id }, { membros: { has: u.id } }, { dmCom: u.id }] },
      orderBy: { updatedAt: "desc" },
      take: MAX_CONVERSAS,
    }),
  ]);
  const canais = semDuplicadas(achados.filter((c) => podeLer(c, u.id)));
  const ids = canais.map((c) => c.id);
  tempos.marcar("canais");
  // #978 PR 2: "é a primeira vez?" e os cursores destas conversas também vão juntos
  const [quantosCursores, achadas] = await Promise.all([
    ids.length ? prisma.canalLeitura.count({ where: { userId: u.id } }) : Promise.resolve(1),
    ids.length ? prisma.canalLeitura.findMany({ where: { userId: u.id, canalId: { in: ids } } }) : Promise.resolve([]),
  ]);
  let leituras = achadas;
  if (quantosCursores === 0) {
    const agora = new Date();
    await prisma.canalLeitura.createMany({ data: ids.map((canalId) => ({ canalId, userId: u.id, lidoAte: agora })) }).catch(() => undefined);
    leituras = await prisma.canalLeitura.findMany({ where: { userId: u.id, canalId: { in: ids } } });
  }
  tempos.marcar("leituras");
  const lidoAte = new Map(leituras.map((l) => [l.canalId, l.lidoAte]));
  // #963: silenciada = fora do selo; na lista ela continua, com o número apagado
  const silenciadas = new Set(leituras.filter((l) => (l as { silenciada?: boolean | null }).silenciada).map((l) => l.canalId));
  // #968: fixada = no topo de "Conversas"
  const fixadas = new Set(leituras.filter((l) => (l as { fixada?: boolean | null }).fixada).map((l) => l.canalId));
  // #978 PR 2 (item 10): arquivada e "apagada para mim"
  const arquivadas = new Set(leituras.filter((l) => l.arquivada).map((l) => l.canalId));
  const apagadaAte = new Map(leituras.flatMap((l) => (l.apagadaAte ? [[l.canalId, l.apagadaAte] as const] : [])));

  if (new URL(req.url).searchParams.get("resumo")) {
    // #991 PR 2 (item 8): da silenciada, só as que me marcam com @ entram no selo
    const [n, m] = await Promise.all([
      naoLidasPorCanal(ids.filter((id) => !silenciadas.has(id)), u.id, lidoAte),
      naoLidasPorCanal(ids.filter((id) => silenciadas.has(id)), u.id, lidoAte, true),
    ]);
    tempos.marcar("contagem");
    // #978 PR 2 (item 13): `eu` = o id de quem pergunta, para o selo entrar no canal ao vivo dele (private-mensagens-<id>)
    return json({ naoLidas: [...n.values(), ...m.values()].reduce((s, x) => s + x, 0), eu: u.id }, 200, tempos);
  }

  const [ultimasAchadas, naoLidas, mencoes, removidos] = await Promise.all([
    Promise.all(canais.map((c) => prisma.canalMensagem.findFirst({ where: { canalId: c.id }, orderBy: { createdAt: "desc" }, select: { autorTipo: true, autorId: true, texto: true, createdAt: true, apagadaEm: true, apagadaPara: true } }))),
    naoLidasPorCanal(ids, u.id, lidoAte),
    naoLidasPorCanal(ids, u.id, lidoAte, true),
    // a lista não pode deixar de abrir por causa do aviso
    removidosDe(u.id, ids).catch((): Removido[] => []),
  ]);
  // #978 PR 2: a última de antes do "apagar conversa" não aparece; a apagada vira "Mensagem apagada"
  const porCanal = canais.map((c, i) => {
    const m = ultimasAchadas[i];
    const corte = apagadaAte.get(c.id);
    const ultima = !m || (corte && m.createdAt.getTime() <= corte.getTime()) ? null
      : m.apagadaEm || (m.apagadaPara ?? []).includes(u.id) ? { autorTipo: m.autorTipo, autorId: m.autorId, texto: TEXTO_APAGADA, createdAt: m.createdAt }
      : { autorTipo: m.autorTipo, autorId: m.autorId, texto: m.texto, createdAt: m.createdAt };
    return { id: c.id, ultima, ultimaEm: m?.createdAt ?? null, naoLidas: naoLidas.get(c.id) ?? 0 };
  });
  tempos.marcar("ultimas");

  const ultimas = new Map<string, UltimaLinha>();
  for (const p of porCanal) if (p.ultima) ultimas.set(p.id, p.ultima);
  const outros = canais.flatMap((c) => (c.dmCom ? [c.ownerId === u.id ? c.dmCom : c.ownerId] : []));
  const autores = [...ultimas.values()].filter((m) => m.autorTipo !== "agente").map((m) => m.autorId);
  // #968: a foto do grupo — até 2 membros de cada grupo
  const daFoto = canais.flatMap((c) => (c.dmCom || c.dmAgente ? [] : membrosDaFoto(c, u.id)));
  const [agentes, gente, vistos] = await Promise.all([agentesDoCanal(u.id), pessoas([...outros, ...autores, ...daFoto]), vistosDe(pdb, outros)]);
  tempos.marcar("nomes");

  const lista = montarLista({
    eu: u.id,
    canais: canais.map((c) => ({ id: c.id, ownerId: c.ownerId, titulo: c.titulo, dmCom: c.dmCom ?? null, dmAgente: c.dmAgente ?? null, createdAt: c.createdAt, updatedAt: c.updatedAt, membros: c.membros ?? [], agentes: c.agentes ?? [] })),
    ultimas,
    naoLidas: new Map(porCanal.map((p) => [p.id, p.naoLidas])),
    agentes,
    pessoas: gente,
  });
  // #963: o "visto por último" só de quem tem conversa privada comigo; o silêncio (e, #968, o fixar), de qualquer conversa
  for (const c of lista.conversas) if (c.tipo === "pessoa") Object.assign(c, vistos.get(c.chave) ?? { vistoEm: null, saiuEm: null });
  for (const c of [...lista.agentes, ...lista.conversas]) {
    if (c.id && silenciadas.has(c.id)) c.silenciada = true;
    if (c.id && fixadas.has(c.id)) c.fixada = true;
    if (c.id && arquivadas.has(c.id)) c.arquivada = true;
    if (c.id && (mencoes.get(c.id) ?? 0) > 0) c.mencionado = true;
  }
  // #978 PR 2 (item 10): a conversa apagada para mim some até chegar mensagem nova; a arquivada vai para "Arquivadas"
  // (volta sozinha com mensagem nova). Conversa com agente nunca some da fileira "Seus agentes": só fica sem prévia.
  const ultimaEm = new Map(porCanal.map((p) => [p.id, p.ultimaEm]));
  const some = (c: { id: string | null; naoLidas: number; arquivada?: boolean }) => !!c.id && escondidaNaLista({ arquivada: c.arquivada, naoLidas: c.naoLidas, apagadaAte: apagadaAte.get(c.id) ?? null, ultimaEm: ultimaEm.get(c.id) ?? null });
  const conversas = lista.conversas.filter((c) => !some(c));
  const arquivadasNaLista = [...lista.conversas, ...lista.agentes].filter((c) => c.arquivada && some(c) && !apagadaAte.has(c.id!));
  return json({ ...lista, conversas, arquivadas: arquivadasNaLista, ...(removidos.length ? { removidos } : {}) }, 200, tempos);
}
