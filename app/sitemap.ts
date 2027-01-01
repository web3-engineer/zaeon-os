import type { MetadataRoute } from "next";
import { ROTAS_PUBLICAS, SITE } from "@/lib/paridade/vitrine";

export default function sitemap(): MetadataRoute.Sitemap {
  return ROTAS_PUBLICAS.map((r) => ({ url: `${SITE}${r.rota === "/" ? "" : r.rota}`, changeFrequency: r.troca, priority: r.prioridade }));
}
