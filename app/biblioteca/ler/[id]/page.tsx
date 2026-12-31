/**
 * /biblioteca/ler/[id] — a obra aberta dentro da Zaeon, nos trechos em que a pessoa se apoia (components/obras/Leitura).
 * Ligada por padrão (MEMORIA_OBRAS=0 desliga, e aí a página não existe). Os dados vêm de /api/obras/[id], pela sessão.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Leitura from "@/components/obras/Leitura";
import { ID_OBRA } from "@/lib/obras/route-auth";
import { memoriaObrasOn } from "@/lib/obras/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Leitura · Zaeon", robots: { index: false, follow: false } };

export default function Pagina({ params }: { params: { id: string } }) {
  if (!memoriaObrasOn() || !ID_OBRA.test(params.id)) notFound();
  return (
    <main style={{ minHeight: "100vh", background: "radial-gradient(1200px 600px at 50% -10%, rgba(139,92,246,0.16), transparent 60%), #06060e" }}>
      <Leitura obraId={params.id} />
    </main>
  );
}
