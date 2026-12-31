/**
 * /travessia: o jogo de moto (Unity, public/travessia) para quem recebe o link, SEM LOGIN. Esta página não lê nada da
 * conta. O card do link é o opengraph-image.jpg desta pasta, tirado do próprio jogo.
 */
import type { Metadata } from "next";
import ConviteTravessia from "@/components/cyber/ConviteTravessia";
import { DESCRICAO_CONVITE, ROTA_TRAVESSIA, TITULO_CONVITE } from "@/lib/cyber/travessiaConvite";

export const metadata: Metadata = {
  title: "Travessia · Zaeon",
  description: DESCRICAO_CONVITE,
  alternates: { canonical: ROTA_TRAVESSIA },
  openGraph: { type: "website", url: ROTA_TRAVESSIA, siteName: "Zaeon", locale: "pt_BR", title: TITULO_CONVITE, description: DESCRICAO_CONVITE },
  twitter: { card: "summary_large_image", title: TITULO_CONVITE, description: DESCRICAO_CONVITE },
};

export default function PaginaTravessia() {
  return <ConviteTravessia />;
}
