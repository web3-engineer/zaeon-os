/**
 * /api/obras/estante — a biblioteca da PESSOA. Ligada por padrão (MEMORIA_OBRAS=0 desliga); tudo pela sessão.
 *   GET    → { livros: LivroNaEstante[] }
 *   POST   { livro }                         → põe na estante um livro achado pela busca de livros (lib/livros/busca)
 *   PATCH  { obraId, prateleira?, progresso? } → muda de prateleira ou marca o quanto leu
 *   DELETE ?obraId=                          → tira da estante (as memórias que se apoiam nela continuam)
 */
import { NextResponse } from "next/server";
import { entrar, erro, ID_OBRA } from "@/lib/obras/route-auth";
import { obrasDb } from "@/lib/obras/server";
import { obraDoLivro } from "@/lib/obras/chave";
import { PRATELEIRAS, type Prateleira } from "@/lib/obras/tipos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FONTES = new Set(["openstax", "gutenberg", "openlibrary", "google_books"]);
const prateleiraDe = (v: unknown): Prateleira | undefined => (PRATELEIRAS.includes(v as Prateleira) ? (v as Prateleira) : undefined);

export async function GET(req: Request) {
  const a = await entrar(req, "obras-estante");
  if ("response" in a) return a.response;
  try {
    const { store } = await obrasDb();
    return NextResponse.json({ livros: await store.estanteDaPessoa(a.userId) });
  } catch { return erro(503, "A estante não respondeu agora. Tente de novo em instantes."); }
}

export async function POST(req: Request) {
  const a = await entrar(req, "obras-estante-por");
  if ("response" in a) return a.response;
  const corpo = await req.json().catch(() => null);
  const l = corpo?.livro;
  if (!l || typeof l.titulo !== "string" || !FONTES.has(l.fonte)) return erro(400, "Livro inválido.");
  const obra = obraDoLivro({ ...l, autores: Array.isArray(l.autores) ? l.autores : [], idiomas: Array.isArray(l.idiomas) ? l.idiomas : [] });
  if (!obra) return erro(400, "Não deu para identificar este livro.");
  try {
    const { store } = await obrasDb();
    const guardada = await store.guardarObra(obra);
    await store.porNaEstante({ userId: a.userId, obraId: guardada.id!, prateleira: prateleiraDe(corpo.prateleira) ?? "para_ler", aMao: true });
    return NextResponse.json({ ok: true, obraId: guardada.id });
  } catch { return erro(503, "Não deu para guardar agora. Tente de novo em instantes."); }
}

export async function PATCH(req: Request) {
  const a = await entrar(req, "obras-estante-mudar");
  if ("response" in a) return a.response;
  const corpo = await req.json().catch(() => null);
  if (!corpo || !ID_OBRA.test(String(corpo.obraId))) return erro(400, "Inválido.");
  const progresso = typeof corpo.progresso === "number" && Number.isFinite(corpo.progresso) ? corpo.progresso : undefined;
  try {
    const { store } = await obrasDb();
    if (!(await store.lerObra(corpo.obraId))) return erro(404, "Obra não encontrada.");
    await store.porNaEstante({ userId: a.userId, obraId: corpo.obraId, prateleira: prateleiraDe(corpo.prateleira), progresso, aMao: true });
    return NextResponse.json({ ok: true });
  } catch { return erro(503, "Não deu para guardar agora. Tente de novo em instantes."); }
}

export async function DELETE(req: Request) {
  const a = await entrar(req, "obras-estante-tirar");
  if ("response" in a) return a.response;
  const obraId = new URL(req.url).searchParams.get("obraId") ?? "";
  if (!ID_OBRA.test(obraId)) return erro(400, "Inválido.");
  try {
    const { store } = await obrasDb();
    return NextResponse.json({ ok: await store.tirarDaEstante(a.userId, obraId) });
  } catch { return erro(503, "Não deu para tirar agora. Tente de novo em instantes."); }
}
