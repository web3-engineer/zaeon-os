/**
 * /api/estudo/[id]/visual3d — o 3D do fim de cada módulo (lib/estudo/gerador/visual3d).
 * GET            → quem participa do estudo: { ligado, visuais: [{ noId, titulo, resumo, endereco }] }.
 * POST { noId }  → quem participa: gera o 3D de um módulo que ainda não tem (estudo antigo, ou a geração falhou) → { visual | null }.
 *                  Só com ESTUDO_VISUAL3D=1; um por módulo (repetir devolve o que já existe); limite de uso pesado.
 *                  Módulo de um estudo ainda sendo escrito: não gera aqui (o gerador faz ao fechar o módulo) → o que já existir, ou null.
 * Sem sessão = 401; outra origem = 403; estudo que não é da pessoa = 404.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { entrarNoEstudo, invalido, mesmaOrigem, naoExiste, semPermissao } from "@/lib/estudo/rota";
import { papelNoEstudo, type EstudoDb } from "@/lib/estudo/server";
import type { NoEstudo } from "@/lib/estudo/tipos";
import type { GenJson } from "@/lib/map/gatekeeper";
import { TEMPO_DA_CENA, criarVisualDoModulo, enderecoDoVisualGerado, visual3dLigado, visuaisDoEstudo, type Visual3DDb } from "@/lib/estudo/gerador/visual3d";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const db = () => prisma as unknown as EstudoDb & Visual3DDb;
const SEM_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const a = await entrarNoEstudo(req, "visual3d-ler"); if ("response" in a) return a.response;
  if (!(await papelNoEstudo(db(), params.id, a.userId))) return naoExiste();
  return NextResponse.json({ ligado: visual3dLigado(), visuais: await visuaisDoEstudo(db(), params.id) }, SEM_CACHE);
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!mesmaOrigem(req)) return semPermissao();
  const a = await entrarNoEstudo(req, "visual3d-gerar", "ai-heavy"); if ("response" in a) return a.response;
  const r = await papelNoEstudo(db(), params.id, a.userId);
  if (!r) return naoExiste();
  if (!visual3dLigado()) return NextResponse.json({ visual: null }, SEM_CACHE);
  const body = await req.json().catch(() => ({}));
  const arvore = (Array.isArray(r.estudo.arvore) ? r.estudo.arvore : []) as NoEstudo[];
  const modulo = typeof body?.noId === "string" ? arvore.find((m) => m.id === body.noId) : undefined;
  const licoes = modulo?.filhos.filter((l) => l.tipo === "licao") ?? [];
  if (!modulo || !licoes.length) return invalido();
  const geracao = (r.estudo as { geracao?: { estado?: string; objetivos?: Record<string, string>; prontas?: string[]; falharam?: string[] } | null }).geracao ?? null;
  // o estudo ainda está sendo escrito e este módulo não fechou: o próprio gerador faz o 3D quando a última lição ficar pronta (a sala relê a lista)
  if (geracao?.estado === "gerando" && !licoes.every((l) => geracao.prontas?.includes(l.id) || geracao.falharam?.includes(l.id))) {
    const ja = (await visuaisDoEstudo(db(), params.id)).find((v) => v.noId === modulo.id) ?? null;
    return NextResponse.json({ visual: ja }, SEM_CACHE);
  }
  const objetivos = (geracao?.objetivos ?? {}) as Record<string, string>;
  const gen: GenJson = async <T,>(system: string, user: string, o?: { temperature?: number; timeoutMs?: number }) =>
    (await import("@/lib/estudo/gerador/modelo")).gerarForte<T>(system, user, { timeoutMs: o?.timeoutMs ?? TEMPO_DA_CENA, userId: r.estudo.ownerId, fase: "visual3d", temperature: o?.temperature, maxOutputTokens: 16_000 });
  const v = await criarVisualDoModulo({ db: db(), gen }, { estudoId: params.id, noId: modulo.id, estudo: r.estudo.titulo, modulo: modulo.titulo, licoes: licoes.map((l) => ({ titulo: l.titulo, objetivo: objetivos[l.id] })) });
  return NextResponse.json({ visual: v ? { noId: v.noId, titulo: v.titulo, resumo: v.resumo, endereco: enderecoDoVisualGerado(v) } : null }, SEM_CACHE);
}
