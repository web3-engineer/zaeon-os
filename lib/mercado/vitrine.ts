/** lib/mercado/vitrine.ts — o curso de AUTOR publicado como card da vitrine (PURO). */
import type { ItemVitrine } from "@/lib/estudos/vitrine";
import { skinDaVitrine } from "@/lib/estudos/skinVitrine";
import { nomeDaTrilha } from "@/lib/estudos/pesquisas";
import { validarModulos } from "./cursoAutor";

export type CursoAutorCard = { id: string; slug: string; titulo: string; resumo: string; cursoId: string; precoUsd: number; modulos: unknown; autorId: string };

export function cursoAutorParaUI(c: CursoAutorCard, autorNome: string): ItemVitrine {
  const v = validarModulos(c.modulos);
  const n = v.ok ? v.modulos.length : 0;
  const trilha = nomeDaTrilha(c.cursoId);
  return {
    id: `curso-autor-${c.slug}`, skin: skinDaVitrine({ tipo: "curso", titulo: c.titulo }), titulo: c.titulo,
    subtitulo: c.resumo || `Curso de ${autorNome}, autor verificado em ${trilha}`,
    tipo: "curso", execucao: "dyom", modelo: "livro", autor: autorNome, raridade: "rara", profundidade: 50,
    preco: 0, precoUsd: c.precoUsd, fracoes: { total: 1, vendidas: 0 },
    selos: { supervisionado: false, linksOk: true, codigoPrivado: false, autorVerificado: trilha },
    entrega: [`${n} módulos com prova`, "credencial de conclusão na Solana"],
    tags: ["curso", "devnet", "autor verificado"],
    cursoAutor: { slug: c.slug },
  };
}
