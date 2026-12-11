import { NextResponse } from "next/server";
import { entrarNoEstudo, falhaEstudo, invalido, mesmaOrigem, naoExiste, semPermissao } from "@/lib/estudo/rota";
import { conselhoOn } from "@/lib/conselho/flag";
import { decidirComoDono, lerConselho, prismaConselho, vetar } from "@/lib/conselho/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID = /^[a-f0-9]{24}$/i;

/** GET /api/estudo/[id]/conselho — o conselho do estudo (Ficha, quem senta, os nós). Flag desligada = 404. */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (!conselhoOn()) return naoExiste();
  const a = await entrarNoEstudo(req, "conselho-ler"); if ("response" in a) return a.response;
  const visto = await lerConselho(await prismaConselho(), params.id, a.userId);
  if (!visto) return naoExiste();
  // nós que ficaram para trás (teto do dia, processo caiu): quem abre o painel retoma, sem esperar
  void import("@/lib/conselho/deps.server")
    .then(async ({ depsReais }) => (await import("@/lib/conselho/orquestrador")).retomarPendentes(await depsReais(), params.id))
    .catch((e) => console.warn("[conselho] retomada falhou:", params.id, (e as Error)?.message));
  const { rosterBase } = await import("@/lib/agents/roster");
  const roster = new Map(rosterBase().map((x) => [x.agentKey, x]));
  const { ESPECIALISTAS } = await import("@/lib/conselho/especialistas");
  const rosto = (agentKey: string) => ({ agentKey, nome: roster.get(agentKey)?.nome ?? agentKey, avatar: roster.get(agentKey)?.avatarPadrao ?? null });
  // "seu padrinho" (C7): o da pessoa logada, com o último recado que ELA recebeu
  const db = await prismaConselho();
  const { padrinhoDe } = await import("@/lib/conselho/acompanhar/ciclo");
  const meu = await padrinhoDe(db as never, params.id, a.userId).catch(() => null);
  const papelDoPadrinho = meu ? visto.conselho?.membros.find((m) => m.agentKey === meu.agentKey)?.papel : undefined;
  return NextResponse.json({
    eu: a.userId,
    padrinho: meu ? { ...rosto(meu.agentKey), rotulo: papelDoPadrinho ? ESPECIALISTAS[papelDoPadrinho]?.rotulo ?? null : meu.agentKey === "zaeon" ? "Conduz a reunião" : null, silenciado: meu.silenciado, ultimoRecado: meu.ultimoRecado } : null,
    papel: visto.papel,
    conselho: visto.conselho && {
      ...visto.conselho,
      pi: rosto("zaeon"),
      membros: visto.conselho.membros.map((m) => ({ ...rosto(m.agentKey), papel: m.papel, rotulo: ESPECIALISTAS[m.papel]?.rotulo ?? m.papel })),
    },
    nos: visto.nos,
  });
}

/** POST { veto: { noId, motivo } } | { decidir: { noId, opcaoId?, motivo } } | { avancar: true } — só o dono do estudo. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!conselhoOn()) return naoExiste();
  const a = await entrarNoEstudo(req, "conselho-decidir"); if ("response" in a) return a.response;
  if (!mesmaOrigem(req)) return semPermissao();
  const body = await req.json().catch(() => ({}));
  const db = await prismaConselho();
  // A4: { silenciar: boolean } — a própria pessoa para (ou volta a receber) os recados DESTE estudo, sem depender do WhatsApp
  if (typeof body?.silenciar === "boolean") {
    const { papelNoEstudo } = await import("@/lib/estudo/server");
    if (!(await papelNoEstudo(db as never, params.id, a.userId))) return naoExiste();
    const r = await (db as unknown as { conselhoPadrinho: { updateMany(a: unknown): Promise<{ count: number }> } }).conselhoPadrinho.updateMany({ where: { estudoId: params.id, userId: a.userId }, data: { silenciado: body.silenciar } });
    return NextResponse.json({ ok: true, silenciado: body.silenciar, mudou: r.count > 0 });
  }
  // C9: { avancar: true } — o dono pede o próximo nível (do ciclo 2 em diante é o único jeito: os gatilhos da Sala já passaram)
  if (body?.avancar === true) {
    const [{ depsReais }, orq, { avancarPeloDono }, { papelNoEstudo }] = await Promise.all([import("@/lib/conselho/deps.server"), import("@/lib/conselho/orquestrador"), import("@/lib/conselho/ciclo"), import("@/lib/estudo/server")]);
    const r = await papelNoEstudo(db as never, params.id, a.userId);
    if (!r) return naoExiste();
    if (r.papel !== "dono") return semPermissao();
    const deps = await depsReais();
    const aberto = await avancarPeloDono((id, g) => orq.avancarArvore(deps, id, g), params.id, { concluido: !!(r.estudo as { concluidoEm?: unknown }).concluidoEm });
    return NextResponse.json({ ok: true, ...aberto });
  }
  const acao = body?.veto ? "veto" : body?.decidir ? "decidir" : null;
  const alvo = acao ? body[acao] : null;
  if (!acao || !alvo || typeof alvo !== "object" || typeof alvo.noId !== "string" || !ID.test(alvo.noId) || typeof alvo.motivo !== "string") return invalido();
  const r = acao === "veto"
    ? await vetar(db, params.id, a.userId, alvo.noId, alvo.motivo, Date.now())
    : await decidirComoDono(db, params.id, a.userId, alvo.noId, { opcaoId: typeof alvo.opcaoId === "string" ? alvo.opcaoId : undefined, motivo: alvo.motivo }, Date.now());
  if (!r.ok) return falhaEstudo(r.motivo);
  // o veto reabre o MESMO nível; a decisão do dono destrava os níveis seguintes
  void (async () => {
    const [{ depsReais }, orq] = await Promise.all([import("@/lib/conselho/deps.server"), import("@/lib/conselho/orquestrador")]);
    const deps = await depsReais();
    if (acao === "veto") await orq.avancarArvore(deps, params.id, "veto", { nivel: r.nivel });
    else await orq.aposDecisaoDoDono(deps, params.id, alvo.noId); // Livro + próximo nível + gatilhos que esperavam
  })().catch((e) => console.warn("[conselho] não reabriu:", params.id, (e as Error)?.message));
  return NextResponse.json({ ok: true, ciclo: r.ciclo, nivel: r.nivel });
}
