// /llms.txt: o resumo da Zaeon para agentes, gerado do código (pilares conferidos por teste + ferramentas no ar aqui).
import { vitrineDoServidor } from "@/lib/paridade/doServidor";
import { textoParaAgentes } from "@/lib/paridade/vitrine";

export const dynamic = "force-dynamic";
export function GET() {
  return new Response(textoParaAgentes(vitrineDoServidor()), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
