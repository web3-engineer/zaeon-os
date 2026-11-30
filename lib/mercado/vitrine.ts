/** lib/mercado/vitrine.ts — o curso de AUTOR e o curso de ESTUDO revisado, publicados, como cards da vitrine (PURO). */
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

export type CursoEstudoCard = { slug: string; titulo: string; resumo: string; precoUsd: number; arvore: unknown; autorId: string };

/** as lições da árvore congelada (sem confiar no JSON) */
function contarLicoes(x: unknown): number {
  if (!Array.isArray(x)) return 0;
  return x.reduce((s: number, n) => {
    if (!n || typeof n !== "object") return s;
    const no = n as { tipo?: unknown; filhos?: unknown };
    return s + (no.tipo === "licao" ? 1 : 0) + contarLicoes(no.filhos);
  }, 0);
}

/** o curso que nasceu de um estudo revisado pelos agentes (lib/estudo/publicarCurso) */
export function cursoEstudoParaUI(c: CursoEstudoCard, autorNome: string): ItemVitrine {
  return {
    id: `curso-estudo-${c.slug}`, skin: skinDaVitrine({ tipo: "curso", titulo: c.titulo }), titulo: c.titulo,
    subtitulo: c.resumo || `Curso de ${autorNome}, revisado pelos agentes`,
    tipo: "curso", execucao: "dyom", modelo: "livro", autor: autorNome, raridade: "rara", profundidade: 50,
    preco: 0, precoUsd: c.precoUsd, fracoes: { total: 1, vendidas: 0 },
    selos: { supervisionado: false, linksOk: true, codigoPrivado: false, revisadoPorAgentes: true },
    entrega: [`${contarLicoes(c.arvore)} lições revisadas por agentes, com prova`, "credencial de conclusão na Solana"],
    tags: ["curso", "devnet", "revisado por agentes"],
    cursoEstudo: { slug: c.slug },
  };
}

/**
 * O card MÍNIMO do curso de estudo que saiu da vitrine (retirado ou estudo apagado), só pra quem comprou: título, slug,
 * o selo dos agentes e a marca "retirado". Abre o mesmo leitor (CursoDoEstudo), que continua servindo quem comprou.
 */
export function cursoEstudoRetiradoParaUI(c: CursoEstudoCard, autorNome: string): ItemVitrine {
  return {
    ...cursoEstudoParaUI(c, autorNome),
    subtitulo: "Saiu da vitrine. Você comprou e continua lendo.",
    tags: ["curso", "revisado por agentes", "retirado"],
    cursoEstudo: { slug: c.slug, retirado: true },
  };
}
