import { NextResponse } from "next/server";
import { novoIdNo } from "@/lib/estudo/arvore";
import { podeEscrever } from "@/lib/cartolina/access";
import { apagarArquivo, criarArquivo, moverArquivo, papelNoEstudo, prismaDb, renomearArquivo } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, invalido, naoExiste, semPermissao } from "@/lib/estudo/rota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CONTEUDO = 200_000;
const MAX_NOME = 120;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "arquivo-criar"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  const nome = typeof body?.nome === "string" ? body.nome.trim() : "";
  if (!nome || nome.length > MAX_NOME || typeof body?.noId !== "string" || !body.noId) return invalido();
  if (body.conteudo !== undefined && (typeof body.conteudo !== "string" || body.conteudo.length > MAX_CONTEUDO)) return invalido();
  const db = await prismaDb();
  const r = await papelNoEstudo(db, params.id, a.userId);
  if (!r) return naoExiste();
  if (!podeEscrever(r.papel)) return semPermissao();
  const c = await criarArquivo(db, {
    estudoId: params.id, noId: body.noId, nome, tipo: "texto", conteudo: body.conteudo,
    origem: "voce", autorId: a.userId, chave: `voce:${novoIdNo()}`,
  });
  return c.ok ? NextResponse.json({ ok: true, id: c.id }) : falhaEstudo(c.motivo);
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "arquivo-editar"); if ("response" in a) return a.response;
  const body = await req.json().catch(() => ({}));
  if (typeof body?.arquivoId !== "string" || !body.arquivoId) return invalido();
  const temNo = body.noId !== undefined, temNome = body.nome !== undefined;
  if ((!temNo && !temNome) || (temNo && typeof body.noId !== "string") || (temNome && (typeof body.nome !== "string" || body.nome.length > MAX_NOME))) return invalido();
  const db = await prismaDb();
  let nome: string | undefined;
  if (temNo) {
    const m = await moverArquivo(db, params.id, a.userId, body.arquivoId, body.noId);
    if (!m.ok) return falhaEstudo(m.motivo);
  }
  if (temNome) {
    const n = await renomearArquivo(db, params.id, a.userId, body.arquivoId, body.nome);
    if (!n.ok) return falhaEstudo(n.motivo);
    nome = n.nome;
  }
  return NextResponse.json({ ok: true, ...(nome ? { nome } : {}) });
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "arquivo-apagar"); if ("response" in a) return a.response;
  const arquivoId = new URL(req.url).searchParams.get("arquivoId") ?? "";
  if (!arquivoId) return invalido();
  const r = await apagarArquivo(await prismaDb(), params.id, a.userId, arquivoId);
  return r.ok ? NextResponse.json({ ok: true }) : falhaEstudo(r.motivo);
}
