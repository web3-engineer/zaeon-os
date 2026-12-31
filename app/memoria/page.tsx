/**
 * /memoria — o que os agentes guardaram da pessoa (conversas e estudos), como neurônios, e as obras em que se apoiam.
 * Os livros em si moram em /biblioteca.
 * Ligada por padrão (MEMORIA_OBRAS=0 desliga, e aí a página não existe). Os dados vêm das rotas /api/obras, pela sessão.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BibliotecaViva from "@/components/obras/BibliotecaViva";
import { memoriaObrasOn } from "@/lib/obras/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Memória · Zaeon", robots: { index: false, follow: false } };

export default function Pagina() {
  if (!memoriaObrasOn()) notFound();
  return (
    <main style={{ minHeight: "100vh", background: "radial-gradient(1200px 600px at 50% -10%, rgba(139,92,246,0.16), transparent 60%), #06060e" }}>
      <BibliotecaViva vista="memoria" />
    </main>
  );
}
