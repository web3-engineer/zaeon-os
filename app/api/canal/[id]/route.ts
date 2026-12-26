/**
 * /api/canal/[id] — GET: canal + últimas mensagens + agentes convocáveis + pessoas (author gate).
 * PATCH (só dono): titulo | acesso | agentes | cartolinaId | adicionarEmail | removerMembro.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, exigirFlag, isObjectId, agentesDoCanal, pessoas, paraWire, agentesPublicos, comRespostas } from "@/lib/canal/server";
import { comSalva } from "@/lib/mensagens/extras";
import { cursorDe, MAIS_NOVA_PRIMEIRO, PAGINA } from "@/lib/mensagens/historico";
import { podeLer, podeGerir, normalizarAcesso } from "@/lib/canal/gate";
import { isAgentKey } from "@/lib/agents/roster";
import { anunciarEntrada } from "@/lib/canal/presenca";
import { entrarComoMembro, sairComoMembro, type DbAtomico } from "@/lib/canal/atomico";
import { EV_MENSAGEM, EV_REMOVIDO, publicarPusher } from "@/lib/canal/realtime";
import { semFotoEmbutida } from "@/lib/canal/aviso";
import { fixadaDoCanal } from "@/lib/mensagens/fixadaServidor";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const off = exigirFlag(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isObjectId(params.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!podeLer(canal, u.id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // #645: `?desde=<ISO>` → só o que chegou depois (a tela não baixa as 60 mensagens de novo a cada aviso); as pessoas,
  // só quem escreveu essas mensagens (as outras a tela já tem)
  const desde = new Date(new URL(req.url).searchParams.get("desde") ?? "");
  const parcial = !Number.isNaN(+desde);
  // #978 PR 2 (item 10): "apagar conversa" só para mim — não vejo nada até `apagadaAte`
  const minha = await prisma.canalLeitura.findUnique({ where: { canalId_userId: { canalId: canal.id, userId: u.id } }, select: { apagadaAte: true } }).catch(() => null);
  const corte = [parcial ? desde : null, minha?.apagadaAte ?? null].filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
  const [desc, agentes] = await Promise.all([
    prisma.canalMensagem.findMany({ where: { canalId: canal.id, ...(corte ? { createdAt: { gt: corte } } : {}) }, orderBy: MAIS_NOVA_PRIMEIRO, take: PAGINA }),
    agentesDoCanal(u.id, canal.agentes),
  ]);
  // #978 PR 2 (item 9): "apagar para mim" — some só da minha tela
  const msgs = [...desc].reverse().filter((m) => !(m.apagadaPara ?? []).includes(u.id));
  const autores = msgs.filter((m) => m.autorTipo !== "agente").map((m) => m.autorId); // humano e o aviso "fulano entrou" (#423)
  const gente = await pessoas(parcial ? autores : [canal.ownerId, ...canal.membros, ...(canal.dmCom ? [canal.dmCom] : []), ...autores]);
  // #998 PR 2 (item 11): a mensagem fixada no topo
  const fixada = await fixadaDoCanal(canal, u.id, minha?.apagadaAte ?? null).catch(() => null);
  return NextResponse.json({
    canal: { ...canal, souDono: canal.ownerId === u.id },
    fixada,
    eu: { id: u.id, nome: u.name || "Você", avatar: u.image ?? null },
    // #645: a foto guardada inteira vai uma vez só (em `pessoas`/`eu`), não em cada mensagem
    // #978 PR 2 (item 7): cada resposta leva o trecho da mensagem respondida
    // #991 PR 2 (item 7): e as que EU salvei vêm marcadas (só para mim)
    mensagens: comSalva(msgs, (await comRespostas(msgs, msgs.map((m) => paraWire(m, gente, agentes)), gente, agentes)).map(semFotoEmbutida), u.id),
    agentes: agentesPublicos(agentes),
    pessoas: [...gente.values()],
    // #998 (item 2): há mais antigas que estas — de onde a tela continua (GET …/antigas?antes=)
    ...(parcial ? { parcial: true } : { antigas: desc.length === PAGINA ? cursorDe(desc[desc.length - 1]!) : null }),
  });
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const off = exigirFlag(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isObjectId(params.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!podeGerir(canal, u.id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  // #396: a conversa privada é só entre as duas pessoas — não muda de acesso nem recebe gente.
  if (canal.dmCom && (body?.acesso !== undefined || body?.adicionarEmail !== undefined || body?.adicionarMembro !== undefined || body?.removerMembro !== undefined)) {
    return NextResponse.json({ error: "Conversa privada é só entre vocês dois: não muda de acesso nem recebe outras pessoas." }, { status: 400 });
  }
  // Mensagens (P1): a conversa 1:1 com um agente é só da pessoa com ELE — não abre, não recebe gente nem outros agentes.
  if (canal.dmAgente && (body?.acesso !== undefined || body?.adicionarEmail !== undefined || body?.adicionarMembro !== undefined || body?.removerMembro !== undefined || body?.agentes !== undefined)) {
    return NextResponse.json({ error: "Esta conversa é só sua com este agente: não muda de acesso nem recebe outras pessoas ou agentes." }, { status: 400 });
  }
  const data: Record<string, unknown> = {};
  if (typeof body?.titulo === "string" && body.titulo.trim()) data.titulo = body.titulo.trim().slice(0, 80);
  if (body?.acesso !== undefined) data.acesso = normalizarAcesso(body.acesso);
  if (Array.isArray(body?.agentes)) data.agentes = ([...new Set(body.agentes.filter(isAgentKey))] as string[]).slice(0, 12);
  if (body?.cartolinaId === null) data.cartolinaId = null;
  else if (isObjectId(body?.cartolinaId)) data.cartolinaId = body.cartolinaId;
  // #466: entrar/sair do escritório não regrava a lista inteira (lib/canal/atomico) — senão quem entrou no mesmo
  // instante sumia. Os outros campos (título, acesso, agentes, cartolina) seguem no update normal.
  let entra: string | null = null;
  let sai: string | null = null;
  // Adicionar pessoa (por e-mail ou pelo id de um contato). #396: só quem JÁ ACEITOU o convite do dono
  // (botão +) entra — ninguém é colocado num escritório sem ter concordado.
  if (typeof body?.adicionarEmail === "string" || isObjectId(body?.adicionarMembro)) {
    const alvo = typeof body?.adicionarEmail === "string"
      ? await prisma.user.findUnique({ where: { email: body.adicionarEmail.trim().toLowerCase() }, select: { id: true } })
      : await prisma.user.findUnique({ where: { id: body.adicionarMembro }, select: { id: true } });
    if (!alvo) return NextResponse.json({ error: "Ninguém com esse e-mail na Zaeon." }, { status: 404 });
    if (alvo.id !== canal.ownerId) {
      const aceito = await prisma.canalConvite.findFirst({
        where: { status: "aceito", OR: [{ deId: canal.ownerId, paraId: alvo.id }, { deId: alvo.id, paraId: canal.ownerId }] },
        select: { id: true },
      });
      if (!aceito) return NextResponse.json({ error: "Essa pessoa ainda não aceitou um convite seu. Convide pelo botão + primeiro." }, { status: 409 });
      entra = alvo.id;
    }
  }
  if (isObjectId(body?.removerMembro)) sai = body.removerMembro;
  if (!Object.keys(data).length && !entra && !sai) return NextResponse.json({ error: "Nada pra alterar." }, { status: 400 });
  if (Object.keys(data).length) await prisma.canal.update({ where: { id: canal.id }, data });
  const db = prisma as unknown as DbAtomico;
  const entrou = entra ? (await entrarComoMembro(db, canal.id, entra)) === "entrou" : false;
  // #468: o canal é privado, mas quem já estava ouvindo continua até recarregar — avisa a tela dela pra parar agora
  if (sai && (await sairComoMembro(db, canal.id, sai)) === "saiu") {
    // #560: fica a linha "fulano não está mais no escritório" no chat (antes ninguém via que a pessoa saiu)
    const quem = (await pessoas([sai]).catch(() => new Map())).get(sai);
    await anunciarEntrada({ criar: (d) => prisma.canalMensagem.create({ data: d }), publicar: publicarPusher, evento: EV_MENSAGEM },
      canal.id, { id: sai, nome: quem?.nome ?? null, avatar: quem?.avatar ?? null }, { removido: true });
    await publicarPusher(canal.id, EV_REMOVIDO, { userId: sai });
  }
  const upd = (await prisma.canal.findUnique({ where: { id: canal.id } })) ?? canal;
  // #423: quem foi ADICIONADO agora ganha a linha "fulano entrou no escritório" no chat (best-effort; #466: só se entrou agora)
  const novos = entrou && entra ? [entra] : [];
  if (novos.length) {
    const gente = await pessoas(novos);
    for (const id of novos) {
      await anunciarEntrada({ criar: (d) => prisma.canalMensagem.create({ data: d }), publicar: publicarPusher, evento: EV_MENSAGEM },
        canal.id, { id, nome: gente.get(id)?.nome ?? null, avatar: gente.get(id)?.avatar ?? null });
    }
  }
  return NextResponse.json({ canal: { ...upd, souDono: true } });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const off = exigirFlag(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isObjectId(params.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!podeGerir(canal, u.id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  await prisma.canalMensagem.deleteMany({ where: { canalId: canal.id } });
  await prisma.canal.delete({ where: { id: canal.id } });
  return NextResponse.json({ ok: true });
}
