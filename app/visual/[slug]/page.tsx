/**
 * /visual/<slug>[?parte=<id>] — a página viva de um visual 3D da Zaeon. Aberta (sem login) e compartilhável:
 * o endereço leva só o nome do visual e, no máximo, a parte escolhida. Nada do estudo nem de quem estuda.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PaginaVisual from "@/components/visual3d/PaginaVisual";
import { capaDoVisual, enderecoDoVisual, VISUAIS, visualDoSlug } from "@/lib/visual3d/acervo";

type Props = { params: { slug: string } };

export const dynamicParams = false;
export const generateStaticParams = () => VISUAIS.map((v) => ({ slug: v.slug }));

export function generateMetadata({ params }: Props): Metadata {
  const v = visualDoSlug(params.slug);
  if (!v) return {};
  const titulo = `${v.titulo} em 3D · Zaeon`;
  const capa = capaDoVisual(v);
  return {
    title: titulo,
    description: v.resumo,
    alternates: { canonical: enderecoDoVisual(v) },
    openGraph: { title: titulo, description: v.resumo, url: enderecoDoVisual(v), type: "website", ...(capa ? { images: [{ url: capa, width: 1600, height: 1000, alt: v.titulo }] } : {}) },
    twitter: { card: capa ? "summary_large_image" : "summary", title: titulo, description: v.resumo, ...(capa ? { images: [capa] } : {}) },
  };
}

export default function Pagina({ params }: Props) {
  const v = visualDoSlug(params.slug);
  if (!v) notFound();
  return <PaginaVisual visual={v} />;
}
