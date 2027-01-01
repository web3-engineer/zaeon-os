import type { Metadata } from "next";
import { descricaoZaeon, tituloZaeon } from "@/config";
import Abertura from "@/components/main/Abertura";
import { SCRIPT_IDIOMA } from "@/lib/ui/abertura";
import HomeLanding from "./HomeLanding";
import { PILARES } from "@/lib/paridade/diagnostico";
import { dadosEstruturados, jsonParaScript } from "@/lib/paridade/vitrine";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Zaeon",
    locale: "pt_BR",
    title: tituloZaeon,
    description: descricaoZaeon,
  },
  twitter: {
    card: "summary",
    title: tituloZaeon,
    description: descricaoZaeon,
  },
};

export default function Home() {
  return (
    // `data-landing`: em monitor grande a página inteira cresce junto (app/globals.css)
    <div data-landing="">
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_IDIOMA }} />
      {/* dados estruturados (schema.org): o produto e a lista de recursos, vinda dos pilares conferidos por teste */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonParaScript(dadosEstruturados({ pilares: PILARES }, { titulo: tituloZaeon, descricao: descricaoZaeon })) }} />
      <Abertura />
      <HomeLanding />
    </div>
  );
}
