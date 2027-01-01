import type { MetadataRoute } from "next";
import { ROTAS_FECHADAS, SITE } from "@/lib/paridade/vitrine";

// Buscadores e agentes leem o que é público; rotas de dados, áreas com conta e prévias internas ficam de fora.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: [...ROTAS_FECHADAS] }], sitemap: `${SITE}/sitemap.xml`, host: SITE };
}
