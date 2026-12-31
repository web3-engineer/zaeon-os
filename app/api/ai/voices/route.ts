import { getServerSession } from "next-auth";
import { authOptions } from "@/src/lib/auth";
import { VOZES_LOCAIS, VOZ_PADRAO } from "@/lib/voice/sintetizar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Catálogo de vozes (GET): as vozes do motor da casa (Kokoro em português, no voice-engine). É o mesmo catálogo que
// a síntese (POST /api/ai/voice) usa. Ids antigos guardados no navegador ("leda", "charon"…) continuam valendo:
// a síntese os converte para a feminina/masculina de agora (lib/voice/sintetizar vozDoVoiceEngine).
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return new Response("Unauthorized", { status: 401 });

  return json(
    {
      default: VOZ_PADRAO,
      voices: VOZES_LOCAIS.map((v) => ({
        id: v.id,
        label: v.label,
        gender: v.gender,
        lang: v.lang,
        tier: "free" as const,
      })),
    },
    200,
  );
}
