/**
 * POST /api/canal/[id]/mensagem { texto } — grava a mensagem humana, publica no Pusher e,
 * pra cada agente-alvo (os @marcados; sem @, o último agente que falou no canal — lib/canal/alvo.ts),
 * dispara UM turno do harness daquele agente (fila/inline).
 * Author gate: quem não pode escrever recebe 403 (IDOR coberto em teste).
 * Fatia 7 (CHORES_QUEUE=1): "@aura resume <url>" é CHORE (pool grátis, 1 mensagem com fonte), não
 * turno — triagem conservadora (lib/chore/triagem.ts): em dúvida, turno como sempre.
 * #438: mensagem que DISPENSA a agente da vez ("pode ir", "é só isso"… — lib/canal/dispensa.ts) não gasta
 * turno: ela se despede (frase fixa) e entra a linha "Zenita saiu da conversa"; sem @, ninguém responde mais.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma, sessaoUsuario, exigirFlag, isObjectId, agentesDoCanal, pessoas } from "@/lib/canal/server";
import { chamadasPeloNome, falaComPessoa, pedeOutraAgente } from "@/lib/canal/chamada";
import { podeEscrever, podeLer } from "@/lib/canal/gate";
import { montarAliases, parseMentions } from "@/lib/canal/mention";
import { resolverAlvos, estaForaDaConversa, agentesPorRecencia } from "@/lib/canal/alvo";
import { humanosNoCanal } from "@/lib/canal/convite";
import { EV_DIGITANDO, EV_MENSAGEM, publicarPusher, type MensagemWire } from "@/lib/canal/realtime";
import { avisarQueChegou } from "@/lib/mensagens/aoVivo.server";
import { MAX_TEXTO_MENSAGEM, previaDaResposta, TEXTO_APAGADA } from "@/lib/mensagens/acoes";
import { dispararTurnos, depsReais } from "@/lib/canal/queue";
import { pedidoDeChore } from "@/lib/chore/triagem";
import { saidasDaMensagem, textoDespedida, textoSaiu, textoVoltou, agentesDepois } from "@/lib/canal/dispensa";
import { atualizarAgentes, type DbAtomico } from "@/lib/canal/atomico";
import { respostaNoDmAgente } from "@/lib/mensagens/dmAgente";
import { publicacaoOn } from "@/lib/publicacao/ligada";
import { exameAberto, responderExame, type DbResponder } from "@/lib/publicacao/responder";
import { falarComoAgente, type DbFala } from "@/lib/canal/falarComoAgente";
import { genReal } from "@/lib/publicacao/exame";
import { aoAprovarExame } from "@/lib/publicacao/aprovar";
import { choresLigadas, criarDoPedido } from "@/lib/chore/criar";
import { coletivoOn } from "@/lib/coletivo/flag";
import { ANEXOS_POR_MENSAGEM, lerAnexos, pessoasMencionadas, textoDosAnexos } from "@/lib/mensagens/extras";
import { liberarAnexos, meusAnexos } from "@/lib/mensagens/anexosServidor";

export const MAX_TEXTO = MAX_TEXTO_MENSAGEM;

/** #978 PR 2: o trecho da mensagem respondida que vai junto com a resposta */
function trechoRespondido(m: { id: string; autorTipo: string; autorId: string; texto: string; apagadaEm?: Date | null }, agentes: { agentKey: string; nome: string }[], gente: { id: string; nome: string }[]) {
  const nome = m.autorTipo === "agente" ? agentes.find((a) => a.agentKey === m.autorId)?.nome ?? m.autorId : gente.find((p) => p.id === m.autorId)?.nome ?? "Alguém";
  return m.apagadaEm ? { id: m.id, autorId: m.autorId, autorNome: nome, texto: TEXTO_APAGADA, apagada: true } : { id: m.id, autorId: m.autorId, autorNome: nome, texto: previaDaResposta(m.texto) };
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const off = exigirFlag(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isObjectId(params.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!podeEscrever(canal, u.id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  // #991 PR 2 (item 13): PDFs que esta pessoa subiu NESTA conversa (POST /anexo). Sem legenda, o texto é "📎 nome.pdf"
  // (o que a lista e a notificação mostram) e nenhum agente responde — antes ia o pedido "Leia o que anexei…", feito
  // para agente, até na conversa com pessoas
  const pedidosAnexo = Array.isArray(body?.anexos) ? [...new Set((body.anexos as unknown[]).filter(isObjectId))].slice(0, ANEXOS_POR_MENSAGEM) : [];
  // #998 (item 3): encaminhar uma mensagem com PDF leva o ARQUIVO junto (antes ia só o texto "📎 nome")
  const encaminhada = body?.encaminhar ? await anexosDaEncaminhada(body.encaminhar, canal.id, u.id) : null;
  if (encaminhada && !encaminhada.length) return NextResponse.json({ error: "O PDF dessa mensagem não está mais disponível." }, { status: 404 });
  const anexos = encaminhada ?? (pedidosAnexo.length ? await meusAnexos(pedidosAnexo, canal.id, u.id) : []);
  if (!encaminhada && pedidosAnexo.length && !anexos.length) return NextResponse.json({ error: "O PDF não foi encontrado. Anexe de novo." }, { status: 400 });
  const legenda = String(body?.texto ?? "").trim();
  const soAnexo = !legenda && anexos.length > 0;
  const texto = legenda || (anexos.length ? textoDosAnexos(anexos.map((a) => a.nome)) : "");
  if (!texto) return NextResponse.json({ error: "Mensagem vazia." }, { status: 400 });
  if (texto.length > MAX_TEXTO) return NextResponse.json({ error: `Máximo de ${MAX_TEXTO} caracteres.` }, { status: 413 });

  const agentes = await agentesDoCanal(u.id, canal.agentes);
  const mencoes = parseMentions(texto, montarAliases(agentes.map((a) => ({ agentKey: a.agentKey, nome: a.nome }))));
  // #466: sem @, o NOME usado pra chamar também chama ("sim continue aura…") — nunca o nome de uma pessoa da conversa
  const gente = await pessoasDaConversa(canal);
  const chamadas = mencoes.length ? mencoes : chamadasPeloNome(texto, agentes, gente.map((p) => p.nome));
  // #991 PR 2 (item 8): as PESSOAS marcadas com @ (só quem é da conversa e com o @Nome no texto)
  const mencionados = pessoasMencionadas(texto, body?.mencionados, gente, u.id);

  // Quem responde: @menção manda; sem @, continua o último agente que falou no canal (ou a Aura,
  // no primeiro oi). Lê o histórico ANTES de gravar a mensagem atual. Ver lib/canal/alvo.ts.
  // #440: o histórico vem sempre (com @ também): é por ele que se sabe se a agente chamada tinha saído (→ "voltou")
  const recentes = await prisma.canalMensagem.findMany({
    where: { canalId: canal.id }, orderBy: { createdAt: "desc" }, take: 100, select: { autorTipo: true, autorId: true, texto: true },
  });
  const historico = [...recentes].reverse();
  const resolvido = resolverAlvos({
    mencoes: chamadas,
    historico,
    remetenteId: u.id,
    disponiveis: agentes.map((a) => a.agentKey),
    // conversa privada conta as duas pessoas → a IA não responde sozinha numa conversa de duas pessoas
    humanos: humanosNoCanal(canal),
  });
  const humanos = humanosNoCanal(canal);
  // #551: conversa com outras pessoas e a mensagem fala COM uma delas ("tchau martinez, até amanhã") → sem @ nem
  // nome de agente, a agente da vez fica quieta (antes respondia o que era pra pessoa) e não é dispensada
  const comPessoa = resolvido.implicito && humanos > 1 && falaComPessoa(texto, gente.filter((p) => p.id !== u.id).map((p) => p.nome));
  const disponiveis = agentes.map((a) => a.agentKey);
  // #560: da agente que falou por último pra trás, só quem não saiu ("vocês duas", "explica você")
  const recencia = agentesPorRecencia(historico, disponiveis).filter((k) => !estaForaDaConversa(historico, k));
  let alvos = comPessoa || soAnexo ? [] : resolvido.alvos;
  // #560: "teo explicou mal, explica você" com o Téo da vez → responde a OUTRA agente da conversa (a última que falou)
  const daVez = resolvido.implicito && alvos.length === 1 ? agentes.find((a) => a.agentKey === alvos[0]) : undefined;
  const outra = daVez && pedeOutraAgente(texto, daVez) ? recencia.find((k) => k !== daVez.agentKey) : undefined;
  if (outra) alvos = [outra];

  // #438: a mensagem dispensa a agente da vez? (decide antes de gravar, pra barra já sair certa)
  // #443: só sai a agente PRA QUEM foi a despedida ("a zenita pode sair, aura continua comigo" → só a Zenita)
  // #551: entre TODAS da conversa ("vocês duas podem ir"); despedida de quem nem estava é ignorada
  const naConversa = comPessoa ? [] : [...new Set([...(canal.agentes ?? []), ...(resolvido.implicito ? alvos : [])])]
    .filter((k) => disponiveis.includes(k) && !estaForaDaConversa(historico, k));
  const saidas = saidasDaMensagem(texto, { alvos, naConversa, agentes, humanos, recencia });
  // #440: chamada com @ depois de ter saído → entra a linha "Zenita voltou para a conversa"
  const base = { ...saidas, voltando: chamadas.filter((k) => saidas.respondem.includes(k) && estaForaDaConversa(historico, k)) };
  // Mensagens (P1): na conversa 1:1 com um agente, só ele responde — sem dispensa, sem @ de outro (lib/mensagens/dmAgente)
  const dmAgente = canal.dmAgente ?? null;
  const { dispensadas, respondem, chamados, voltando } = dmAgente && !soAnexo ? respostaNoDmAgente(dmAgente, disponiveis) : base;

  // #978 PR 2 (item 7): resposta a uma mensagem — só desta conversa (id de outra conversa é ignorado)
  const respondida = isObjectId(body?.respondeA)
    ? await prisma.canalMensagem.findFirst({ where: { id: body.respondeA, canalId: canal.id } }).catch(() => null)
    : null;
  const row = await prisma.canalMensagem.create({ data: { canalId: canal.id, autorTipo: "humano", autorId: u.id, texto, mencoes, ...(respondida ? { respondeA: respondida.id } : {}),
    ...(mencionados.length ? { mencionados } : {}), ...(anexos.length ? { anexos } : {}) } });
  // agente convocado passa a "estar" no canal (aparece na barra pra todo mundo); #440: a dispensada SAI da barra
  // #443: grava SEM apagar o que outra mensagem gravou ao mesmo tempo (lib/canal/atomico)
  const agentesNoCanal = (await atualizarAgentes(prisma as unknown as DbAtomico, canal.id, chamados, dispensadas).catch(() => null))
    ?? agentesDepois(canal.agentes, chamados, dispensadas);
  await prisma.canal.updateMany({ where: { id: canal.id }, data: { updatedAt: new Date() } }).catch(() => undefined);

  const wire: MensagemWire = {
    id: row.id, canalId: row.canalId, autorTipo: "humano", autorId: u.id, texto, mencoes,
    createdAt: row.createdAt.toISOString(), autorNome: u.name || "Alguém", autorAvatar: u.image ?? null,
    ...(respondida ? { respondeA: trechoRespondido(respondida, agentes, gente) } : {}),
    ...(mencionados.length ? { mencionados } : {}), ...(anexos.length ? { anexos } : {}),
  };
  await publicarPusher(canal.id, EV_MENSAGEM, wire);
  // #978 PR 2 (item 13): a lista e o selo de quem está na conversa (com ela fechada) ficam sabendo na hora
  await avisarQueChegou(canal, u.id);

  // ESTUDO COLETIVO: canal da turma de uma sala com teste coletivo aberto → a mensagem pode ser o "pronto" ou a resposta
  // da vez (lib/coletivo/coletivo). Atendida lá = nenhum agente roda turno (a IA não atropela o teste).
  if (canal.salaColetivaId && coletivoOn()) {
    const [{ mensagemNoCanalDaSala }, { dbColetivo, depsColetivoReais }] = await Promise.all([import("@/lib/coletivo/coletivo"), import("@/lib/coletivo/reais")]);
    const r = await mensagemNoCanalDaSala(dbColetivo(), { canalId: canal.id, userId: u.id, texto }, depsColetivoReais(canal.id)).catch(() => ({ tratada: false }));
    if (r.tratada) return NextResponse.json({ ok: true, mensagem: wire, turnos: [], agentesNoCanal }, { status: 201 });
  }

  // P4: exame do Examiner aberto nesta conversa → a mensagem é a RESPOSTA da pergunta da vez (lib/publicacao/responder):
  // vai pro corretor, não pro harness. Sem exame, o caminho normal do P1.
  if (dmAgente === "examiner" && publicacaoOn()) {
    const exame = await exameAberto(prisma as unknown as DbResponder, canal.id, u.id);
    if (exame) {
      const falar = (t: string) => falarComoAgente(prisma as unknown as DbFala, publicarPusher, { canalId: canal.id, agentKey: "examiner", nome: "Examiner", avatar: null, texto: t });
      await responderExame(prisma as unknown as DbResponder, { exame, texto }, { gen: genReal, falar, aoAprovar: aoAprovarExame });
      return NextResponse.json({ ok: true, mensagem: wire, turnos: [], agentesNoCanal }, { status: 201 });
    }
  }

  // #440/#443: chamada com @ depois de ter saído → "Zenita voltou para a conversa". ANTES da chore: o pedido de
  // tarefa ("@zenita resume <link>") retorna logo abaixo e ficava sem a linha.
  for (const k of voltando) {
    const ag = agentes.find((a) => a.agentKey === k);
    const voltou = await prisma.canalMensagem.create({ data: { canalId: canal.id, autorTipo: "sistema", autorId: k, texto: textoVoltou(ag?.nome ?? k), mencoes: [] } });
    await publicarPusher(canal.id, EV_MENSAGEM, {
      id: voltou.id, canalId: canal.id, autorTipo: "sistema", autorId: k, texto: voltou.texto, mencoes: [],
      createdAt: voltou.createdAt.toISOString(), autorNome: ag?.nome ?? k, autorAvatar: null,
    } satisfies MensagemWire);
  }

  // Chore em vez de turno: 1 por mensagem, do 1º agente mencionado, na thread desta mensagem.
  const pedido = mencoes.length && choresLigadas() && !dmAgente ? pedidoDeChore(texto) : null;
  if (pedido) {
    const { dispararChore } = await import("@/lib/queue/chores");
    const r = await criarDoPedido(prisma as any, { tipo: pedido.tipo, alvo: { url: pedido.url }, agentKey: mencoes[0], canalId: canal.id, parentId: row.id, requesterId: u.id });
    if (!("erro" in r)) {
      const via = r.row.status === "queued" ? await dispararChore(r.row) : "existente";
      return NextResponse.json({
        ok: true, mensagem: wire, turnos: [], chore: { id: r.row.id, tipo: r.row.tipo, agentKey: r.row.agentKey, via }, agentesNoCanal,
        ...(voltando.length ? { voltaram: voltando } : {}),
      }, { status: 201 });
    }
  }

  // #438: dispensou a agente da vez → despedida + "saiu da conversa", sem turno (não gasta IA)
  for (const k of dispensadas) {
    const ag = agentes.find((a) => a.agentKey === k);
    const nome = ag?.nome ?? k;
    const tchau = await prisma.canalMensagem.create({ data: { canalId: canal.id, autorTipo: "agente", autorId: k, texto: textoDespedida(k), mencoes: [] } });
    await publicarPusher(canal.id, EV_MENSAGEM, {
      id: tchau.id, canalId: canal.id, autorTipo: "agente", autorId: k, texto: tchau.texto, mencoes: [],
      createdAt: tchau.createdAt.toISOString(), autorNome: nome, autorAvatar: ag?.avatarUrl ?? null,
    } satisfies MensagemWire);
    const saiu = await prisma.canalMensagem.create({ data: { canalId: canal.id, autorTipo: "sistema", autorId: k, texto: textoSaiu(nome), mencoes: [] } });
    await publicarPusher(canal.id, EV_MENSAGEM, {
      id: saiu.id, canalId: canal.id, autorTipo: "sistema", autorId: k, texto: saiu.texto, mencoes: [],
      createdAt: saiu.createdAt.toISOString(), autorNome: nome, autorAvatar: null,
    } satisfies MensagemWire);
    // #645: se ela ainda estava escrevendo (a resposta que vai ser descartada), o balão some na hora pra todo mundo
    await publicarPusher(canal.id, EV_DIGITANDO, { agentKey: k, estado: "ocioso", parou: true });
  }

  const vias = await dispararTurnos(
    respondem.map((agentKey) => ({ canalId: canal.id, agentKey, userId: u.id, mensagemId: row.id })),
    depsReais,
  );
  return NextResponse.json({
    ok: true, mensagem: wire, turnos: respondem.map((agentKey, i) => ({ agentKey, via: vias[i] })), agentesNoCanal,
    ...(dispensadas.length ? { dispensadas } : {}), ...(voltando.length ? { voltaram: voltando } : {}),
  }, { status: 201 });
}

/**
 * #998 (item 3): os PDFs da mensagem que está sendo encaminhada, já liberados na conversa de destino. Só se quem
 * encaminha LÊ a conversa de origem e a mensagem ainda aparece para ela (não apagada, nem antes do "apagar conversa").
 */
async function anexosDaEncaminhada(pedido: unknown, destino: string, eu: string) {
  const { canalId, mensagemId } = (pedido ?? {}) as { canalId?: unknown; mensagemId?: unknown };
  if (!isObjectId(canalId) || !isObjectId(mensagemId)) return [];
  const origem = await prisma.canal.findUnique({ where: { id: canalId } });
  if (!origem || !podeLer(origem, eu)) return [];
  const [m, minha] = await Promise.all([
    prisma.canalMensagem.findFirst({ where: { id: mensagemId, canalId: origem.id } }),
    prisma.canalLeitura.findUnique({ where: { canalId_userId: { canalId: origem.id, userId: eu } }, select: { apagadaAte: true } }),
  ]);
  if (!m || m.apagadaEm || (m.apagadaPara ?? []).includes(eu) || (minha?.apagadaAte && m.createdAt <= minha.apagadaAte)) return [];
  return liberarAnexos(lerAnexos(m.anexos).map((a) => a.id), origem.id, destino);
}

/**
 * #466: as pessoas do canal (quem tem nome de agente não chama a agente); #551: com o id, pra saber quando a
 * mensagem fala com OUTRA pessoa. Falhou → nenhuma.
 */
async function pessoasDaConversa(canal: { ownerId: string; membros: string[]; dmCom?: string | null }): Promise<{ id: string; nome: string }[]> {
  try {
    const gente = await pessoas([canal.ownerId, ...(canal.membros ?? []), ...(canal.dmCom ? [canal.dmCom] : [])]);
    return [...gente.entries()].map(([id, p]) => ({ id, nome: p.nome ?? "" })).filter((p) => p.nome);
  } catch {
    return [];
  }
}
