/**
 * POST /api/canal/[id]/mensagem/[mid]/voto { opcao } — #991 PR 2 (item 9): votar numa enquete, trocar o voto ou tirar
 * (`opcao: null`). Um voto por pessoa. Grava só o MEU voto ($set / $unset em `enquete.votos.<eu>`): duas pessoas votando
 * ao mesmo tempo não apagam o voto uma da outra. Vai ao vivo (mensagem-mudou): todos veem o resultado mudar.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma } from "@/lib/canal/server";
import { lerEnquete } from "@/lib/mensagens/extras";
import { acharMensagem, jsonSemCache, publicarMudanca } from "@/lib/mensagens/acoesServidor";

export async function POST(req: Request, { params }: { params: { id: string; mid: string } }) {
  const a = await acharMensagem(req, params, true);
  if (a instanceof Response) return a;
  const e = lerEnquete(a.m.enquete);
  if (!e || a.m.apagadaEm) return jsonSemCache({ error: "Esta mensagem não é uma enquete." }, 400);
  const body = await req.json().catch(() => ({}));
  const opcao = body?.opcao;
  if (opcao !== null && !(Number.isInteger(opcao) && opcao >= 0 && opcao < e.opcoes.length)) return jsonSemCache({ error: "Opção inválida." }, 400);
  const campo = `enquete.votos.${a.u.id}`; // u.id é um ObjectId (só letras e números): seguro como nome de campo
  await prisma.$runCommandRaw({
    update: "canal_mensagens",
    updates: [{ q: { _id: { $oid: a.m.id } }, u: opcao === null ? { $unset: { [campo]: "" } } : { $set: { [campo]: opcao } } }],
  });
  const m = await prisma.canalMensagem.findUnique({ where: { id: a.m.id } });
  if (!m) return jsonSemCache({ error: "Not found" }, 404);
  return jsonSemCache({ mensagem: await publicarMudanca(a.canal, m) });
}
