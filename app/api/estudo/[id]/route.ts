import { NextResponse } from "next/server";
import { semNulosDoGerador } from "@/lib/estudo/gerador/campos";
import { apagarEstudo, lerEstudo, ligarConversa, prismaDb, renomearEstudo, salvarArvore, type LigarDb } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, invalido, naoExiste } from "@/lib/estudo/rota";
import { estudoCursoOn } from "@/lib/estudo/flag";
import { conselhoOn } from "@/lib/conselho/flag";
import { estadoDoEstudo, type RevisaoDb } from "@/lib/estudo/revisaoServer";
import { validarArvore } from "@/lib/estudo/arvore";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { feitasNoEstudo, lerMapa, resultadosNoEstudo, type ProgressoDb } from "@/lib/estudo/progressoAlunoServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SCOPE = /^[\w:.-]{1,200}$/;
const NO = /^[\w-]{1,64}$/;

/** o sal do link de convite (Estudo.conviteSalt) é assunto do servidor: nunca vai na resposta */
function semSal<T extends object>(estudo: T): T {
  const { conviteSalt: _sal, ...resto } = estudo as T & { conviteSalt?: unknown };
  return resto as T;
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "ler"); if ("response" in a) return a.response;
  const db = await prismaDb();
  const lido = await lerEstudo(db, params.id, a.userId);
  if (!lido) return naoExiste();
  const r = { ...lido, estudo: semNulosDoGerador(lido.estudo) };
  // fatia 2: estudo gerado ainda "gerando": se parou (o processo caiu no meio), quem abre retoma — sem esperar
  const geracao = (lido.estudo as { geracao?: { estado?: unknown } | null }).geracao;
  if (geracao?.estado === "gerando") {
    void import("@/lib/estudo/gerador/licao")
      .then(({ retomarSeParada }) => retomarSeParada(db as never, params.id, geracao))
      .catch((e) => console.warn("[estudo-gerar] retomada falhou:", params.id, (e as Error)?.message));
  }
  // #926: as lições que EU já fiz neste estudo
  const mapa = await lerMapa(db as unknown as ProgressoDb, a.userId);
  const feitas = feitasNoEstudo(mapa, params.id, r.estudo.arvore), resultados = resultadosNoEstudo(mapa, params.id, r.estudo.arvore);
  // a tela descobre o Conselho por aqui (zero NEXT_PUBLIC_*); flag desligada = o campo nem existe
  const recursos = conselhoOn() ? { recursos: { conselho: true } } : {};
  // peça 2: com ESTUDO_CURSO, cada lição leva a revisão derivada (hash do que está agora) e o corpo diz se é acadêmico e se há curso
  if (estudoCursoOn()) {
    const rv = await estadoDoEstudo(db as unknown as RevisaoDb, params.id, a.userId);
    if (rv) {
      let arvore: NoEstudo[] = [];
      try { arvore = validarArvore(r.estudo.arvore); } catch { /* árvore inválida: segue vazia */ }
      const marcar = (ns: NoEstudo[]): NoEstudo[] => ns.map((n) => {
        const { revisao: _r, problemas: _p, ...resto } = n;
        const filhos = marcar(n.filhos);
        return n.tipo === "licao" ? { ...resto, filhos, ...(rv.estados.get(n.id) ?? { revisao: "pendente" as const }) } : { ...resto, filhos };
      });
      return NextResponse.json({ estudo: { ...semSal(r.estudo), arvore: marcar(arvore) }, arquivos: r.arquivos, papel: r.papel, eu: a.userId, feitas, resultados, academico: rv.academico, curso: rv.curso, ...recursos });
    }
  }
  // eu = quem pede (da sessão): a sala mostra o nome do autor só nos arquivos dos outros
  return NextResponse.json({ estudo: semSal(r.estudo), arquivos: r.arquivos, papel: r.papel, eu: a.userId, feitas, resultados, ...recursos });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "salvar"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  // { titulo } = renomear o estudo (dono ou editor); exclusivo com { arvore, rev } e { conversa }
  if (body?.titulo !== undefined) {
    if (body.arvore !== undefined || body.rev !== undefined || body.conversa !== undefined) return invalido();
    if (typeof body.titulo !== "string" || !body.titulo.trim() || body.titulo.trim().length > 120) return invalido();
    const t = await renomearEstudo(await prismaDb(), params.id, a.userId, body.titulo);
    return t.ok ? NextResponse.json({ ok: true, titulo: t.titulo }) : falhaEstudo(t.motivo);
  }
  // { conversa: { scopeId, noId } } = ligar a MINHA conversa a uma lição; exclusivo com { arvore, rev }
  if (body?.conversa !== undefined) {
    const c = body.conversa;
    if (body.arvore !== undefined || body.rev !== undefined || !c || typeof c !== "object") return invalido();
    if (typeof c.scopeId !== "string" || !SCOPE.test(c.scopeId) || typeof c.noId !== "string" || !NO.test(c.noId)) return invalido();
    const l = await ligarConversa((await prismaDb()) as LigarDb, params.id, a.userId, c.scopeId, c.noId);
    return l.ok ? NextResponse.json({ ok: true }) : falhaEstudo(l.motivo);
  }
  if (!Number.isInteger(body?.rev) || body?.arvore === undefined) return invalido();
  const r = await salvarArvore(await prismaDb(), params.id, a.userId, { arvore: body.arvore, rev: body.rev });
  if (r.ok) return NextResponse.json({ ok: true, rev: r.rev });
  return falhaEstudo(r.motivo, r.motivo === "conflito" ? { atual: r.atual } : undefined);
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "apagar"); if ("response" in a) return a.response;
  const r = await apagarEstudo(await prismaDb(), params.id, a.userId);
  return r.ok ? NextResponse.json({ ok: true }) : falhaEstudo(r.motivo);
}
