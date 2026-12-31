/**
 * /visual/e/<id>-<chave> — a página viva do 3D que o gerador de estudos escreveu para o fim de um módulo.
 * Pública para quem tem o link (a chave ao acaso faz parte do endereço); não mostra de quem é o estudo nem qual estudo.
 * A descrição guardada passa pelo parser de novo aqui, e quem desenha é o visor único (public/visual3d/cenas/visor).
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/src/lib/prisma";
import PaginaVisual from "@/components/visual3d/PaginaVisual";
import { visualGeradoDoEndereco, type Visual3DDb } from "@/lib/estudo/gerador/visual3d";
import { visualDaCena } from "@/lib/visual3d/acervo";

export const dynamic = "force-dynamic";
const achar = (endereco: string) => visualGeradoDoEndereco(prisma as unknown as Visual3DDb, endereco);

export async function generateMetadata({ params }: { params: { endereco: string } }): Promise<Metadata> {
  const v = await achar(params.endereco);
  if (!v) return { title: "Visual 3D · Zaeon", robots: { index: false, follow: false } };
  const titulo = `${v.cena.titulo} em 3D · Zaeon`;
  // conteúdo escrito por modelo, sem revisão de gente: fica fora dos buscadores
  return { title: titulo, description: v.cena.resumo, robots: { index: false, follow: false }, openGraph: { title: titulo, description: v.cena.resumo, type: "website" } };
}

export default async function Pagina({ params }: { params: { endereco: string } }) {
  const v = await achar(params.endereco);
  if (!v) notFound();
  return <PaginaVisual visual={visualDaCena(v.cena, v.endereco)} cena={v.cena} />;
}
