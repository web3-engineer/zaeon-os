/**
 * POST /api/lounge3d/[id]/zaeon/voz { texto } → { audio_base64, mime: "audio/wav" } — a VOZ da Zaeon no holograma do
 * tutorial (lib/cyber/vozZaeon). É a mesma voz do resto da Zaeon (lib/voice/sintetizar — o motor da casa, Kokoro
 * com o Piper de reserva), mas pelo caminho do CYBERESPAÇO, separado do laboratório (/api/ai/voice):
 *  - limite próprio ("cyber-voz"), pra o tutorial não comer o "ai-heavy" do laboratório;
 *  - sem custo por fala: o motor é local, então não há linha no ledger;
 *  - só a voz da Zaeon (o cliente não escolhe voz): sem voz, o balão sai mudo e a boca mexe sozinha (a conversa
 *    nunca trava);
 *  - as falas FIXAS (iguais pra todo mundo) ficam num cache em memória: depois da 1ª pessoa, saem na hora, sem custo
 *    e sem contar no limite.
 * Membro da sala (IDOR → 404). Em DESENVOLVIMENTO, a sala "dev" dispensa sessão (a prévia /zz-cyber não tem login).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** acima do prazo da voz (PRAZO_MS) com folga, pra a reserva e o 503 terminarem */
export const maxDuration = 30;
import { NextResponse } from "next/server";
import { guard } from "@/src/lib/ratelimit";
import { eu, salaDoMembro } from "@/lib/lounge3d/server";
import { sintetizarVoz } from "@/lib/voice/sintetizar";
import { VOZ_ZAEON, falasEmCacheNoServidor, textoDaVoz } from "@/lib/cyber/vozZaeon";

type Audio = { audio_base64: string; mime: string };
const FIXAS = new Set(falasEmCacheNoServidor());   // (o tutorial + as frases da capela)
/** (no globalThis: o servidor de dev reavalia o módulo da rota — o cache sobrevive, como o do prisma) */
const cacheFixas = ((globalThis as { __cyberVozFixas?: Map<string, Audio> }).__cyberVozFixas ??= new Map<string, Audio>());
/** a síntese EM ANDAMENTO de cada fala fixa: quem pede a mesma fala ao mesmo tempo espera essa, e não paga de novo */
const emVoo = ((globalThis as { __cyberVozEmVoo?: Map<string, Promise<Audio | null>> }).__cyberVozEmVoo ??= new Map<string, Promise<Audio | null>>());
const PRAZO_MS = 12_000;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const dev = process.env.NODE_ENV === "development" && params.id === "dev";
  if (!dev) {
    const me = await eu(); if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const s = await salaDoMembro(params.id, me.id); if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const b = (await req.json().catch(() => ({}))) as { texto?: unknown };
  const texto = textoDaVoz(typeof b.texto === "string" ? b.texto : "");
  if (!texto) return NextResponse.json({ error: "texto vazio" }, { status: 400 });

  // fala fixa já sintetizada: sai do cache (sem custo — nem conta no limite)
  const fixa = FIXAS.has(texto), pronta = fixa ? cacheFixas.get(texto) : undefined;
  if (pronta) return NextResponse.json(pronta);
  const rl = await guard(req, "lounge3d-zaeon-voz", "cyber-voz"); if (!rl.ok) return rl.response;

  // (depois do await do limite: daqui até o emVoo.set não tem await, então só um pedido inicia a síntese)
  const andando = fixa ? emVoo.get(texto) : undefined;
  if (andando) return responder(await andando);
  const jaPronta = fixa ? cacheFixas.get(texto) : undefined;
  if (jaPronta) return NextResponse.json(jaPronta);

  if (!fixa) return responder(await sintetizar(texto));
  const p = sintetizar(texto);
  emVoo.set(texto, p);
  try {
    const out = await p;
    if (out) cacheFixas.set(texto, out);
    return responder(out);
  } finally { emVoo.delete(texto); }
}

const responder = (out: Audio | null) => (out ? NextResponse.json(out) : NextResponse.json({ error: "voz indisponível" }, { status: 503 }));

/** sintetiza pela voz única (o motor da casa: local e de graça, sem linha no ledger); sem voz → null (o balão sai mudo) */
async function sintetizar(texto: string): Promise<Audio | null> {
  try {
    const voz = await sintetizarVoz(texto, VOZ_ZAEON, PRAZO_MS);
    return { audio_base64: voz.audio_base64, mime: voz.mime };
  } catch (e) {
    console.warn("[cyber/zaeon-voz] sem voz:", String((e as Error)?.message ?? e).slice(0, 300));
    return null;
  }
}
