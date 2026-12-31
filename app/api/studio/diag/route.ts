/**
 * /api/studio/diag — diagnóstico do Studio (logado). Testa o que o Studio precisa para falar e montar mídia e devolve
 * o ERRO REAL, em vez do 502 genérico: a voz (o motor da casa, lib/voice/sintetizar) e o ffmpeg.
 * A geração de imagem está desligada (lib/studio/imagen) — o diagnóstico só diz isso.
 *
 * Não vaza segredo: só o endereço interno do motor de voz e trechos de mensagem de erro.
 */
import { NextResponse } from "next/server";
import { spawn } from "child_process";
import { studioUid } from "@/lib/studio/auth";
import { IMAGEM_DESLIGADA, imagenAvailable } from "@/lib/studio/imagen";
import { sintetizarVoz, VOZES_LOCAIS } from "@/lib/voice/sintetizar";

export const runtime = "nodejs";
export const maxDuration = 120;

type Probe = { ok: boolean; detail: string };

/** Uma frase curta em cada voz do motor: diz se respondeu e em quanto tempo. */
async function probeVoz(voz: string): Promise<Probe> {
  const t0 = Date.now();
  try {
    const r = await sintetizarVoz("Teste de voz da Zaeon.", voz, 40_000);
    const kb = Math.round((r.audio_base64.length * 3) / 4 / 1024);
    return { ok: true, detail: `ok (${kb} KB em ${((Date.now() - t0) / 1000).toFixed(1)} s)` };
  } catch (e) {
    return { ok: false, detail: String((e as Error)?.message || e).slice(0, 300) };
  }
}

function checkFfmpeg(): Promise<Probe> {
  return new Promise((resolve) => {
    try {
      const p = spawn(process.env.FFMPEG_PATH || "ffmpeg", ["-version"]);
      let out = "";
      p.stdout?.on("data", (d) => { out += d.toString(); });
      p.on("error", (e) => resolve({ ok: false, detail: String(e.message) }));
      p.on("close", (c) => resolve({ ok: c === 0, detail: (out.split("\n")[0] || `exit ${c}`).slice(0, 200) }));
    } catch (e: any) {
      resolve({ ok: false, detail: String(e?.message || e) });
    }
  });
}

export async function GET() {
  const userId = await studioUid();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // uma voz por vez: o motor roda em CPU, e dois pedidos juntos só dobram a espera
  const voz: Record<string, Probe> = {};
  for (const v of VOZES_LOCAIS) voz[v.id] = await probeVoz(v.id);
  const ffmpeg = await checkFfmpeg();

  return NextResponse.json({
    env: {
      VOICE_ENGINE_URL: process.env.VOICE_ENGINE_URL || "(não definido → http://localhost:8004)",
      voz_via: "motor da casa (voice-engine: Kokoro, com o Piper de reserva)",
      imagem_via: imagenAvailable() ? "gerador da casa" : "desligada",
    },
    imagem: { ok: false, detail: IMAGEM_DESLIGADA },
    voz,
    ffmpeg,
  });
}
