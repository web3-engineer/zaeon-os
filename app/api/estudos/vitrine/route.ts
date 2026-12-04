/**
 * /api/estudos/vitrine (público) — os cards da vitrine cadastrados no admin (só ativo=true) e as PESQUISAS publicadas
 * (cards-pasta, lib/estudos/pesquisas), no formato ItemVitrine. Com o marketplace: os cursos de autor e (ESTUDO_CURSO)
 * os cursos de estudo revisado pelos agentes.
 * A UI (components/estudos/VitrineEstudos) junta estes com o catálogo embutido (lib/estudos/vitrine). Sem banco → [].
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { QUESTS_ESQUELETOS, itemVitrineDaQuest } from "@/lib/forja/catalogoQuests";
import { questOn } from "@/lib/quest/ligada";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { paraUI } from "@/lib/estudos/vitrineAdmin";
import { itensDasSkillsDoDisco } from "@/lib/estudos/vitrineSkills";
import { pesquisaParaUI } from "@/lib/estudos/pesquisas";
import { comContas } from "@/lib/estudos/pesquisasDb";
import { mercadoCompleto } from "@/lib/mercado/flags";
import { estudoCursoOn } from "@/lib/estudo/flag";

/** a CURADORIA do dono (lib/estudos/curadoria): os ajustes por card — a tela aplica por cima de tudo, inclusive do
 *  catálogo embutido que só ela conhece. Falha aqui = vitrine sem curadoria, não vitrine fora do ar. */
async function ajustesDaCuradoria() {
    try {
        return await prisma.vitrineAjuste.findMany({ select: { itemId: true, titulo: true, subtitulo: true, tags: true, imagem: true, raridade: true, ordem: true, oculto: true } });
    } catch {
        return [];
    }
}

/** as PESQUISAS publicadas, como cards-pasta (lib/estudos/pesquisas). Falha aqui não derruba o resto da vitrine. */
async function pesquisasPublicadas() {
    try {
        const linhas = await prisma.pesquisaVitrine.findMany({ where: { status: "publicada" }, orderBy: [{ ordem: "asc" }, { criadoEm: "desc" }], take: 200 });
        return (await comContas(linhas)).map(pesquisaParaUI);
    } catch {
        return [];
    }
}

/** marketplace na devnet · os cursos de AUTOR publicados (só com MARKETPLACE_DEVNET + trilhas + selo ligados) */
async function cursosDeAutor() {
    if (!mercadoCompleto()) return [];
    try {
        const { cursoAutorParaUI } = await import("@/lib/mercado/vitrine");
        const linhas = await prisma.cursoAutor.findMany({ where: { status: "publicado" }, orderBy: { criadoEm: "desc" }, take: 100 });
        const autores = await prisma.user.findMany({ where: { id: { in: [...new Set(linhas.map((l) => l.autorId))] } }, select: { id: true, name: true } });
        const nome = new Map(autores.map((a) => [a.id, a.name?.trim() || "Autor verificado"]));
        return linhas.map((l) => cursoAutorParaUI(l, nome.get(l.autorId) ?? "Autor verificado"));
    } catch {
        return [];
    }
}

/** estudo revisado vira curso · os cursos de ESTUDO publicados (só com ESTUDO_CURSO + estudo como artefato + marketplace) */
async function cursosDeEstudo() {
    if (!estudoCursoOn()) return [];
    try {
        const { cursoEstudoParaUI } = await import("@/lib/mercado/vitrine");
        const linhas = await prisma.cursoEstudo.findMany({ where: { status: "publicado" }, orderBy: { criadoEm: "desc" }, take: 100 });
        const autores = await prisma.user.findMany({ where: { id: { in: [...new Set(linhas.map((l) => l.autorId))] } }, select: { id: true, name: true } });
        const nome = new Map(autores.map((a) => [a.id, a.name?.trim() || "Autor"]));
        return linhas.map((l) => cursoEstudoParaUI(l, nome.get(l.autorId) ?? "Autor"));
    } catch {
        return [];
    }
}

/** P3 · os cursos-trilha (lib/forja/catalogoQuests) só entram na vitrine com QUEST_PROVA ligada. */
const trilhas = () => (questOn() ? QUESTS_ESQUELETOS.map(itemVitrineDaQuest) : []);

export async function GET() {
    // As SKILLS DA CASA vêm do diretório `.claude/skills`, não do banco: o catálogo é o diretório
    // (ver lib/agent/skills-dir). Fora do try do Prisma de propósito — vitrine sem banco ainda
    // mostra as skills, e banco fora não some com elas.
    const skills = itensDasSkillsDoDisco();
    try {
        const [rows, pesquisas, ajustes, cursos, cursosEstudo] = await Promise.all([
            prisma.itemVitrine.findMany({ where: { ativo: true }, orderBy: [{ ordem: "asc" }, { criadoEm: "desc" }] }),
            pesquisasPublicadas(),
            ajustesDaCuradoria(),
            cursosDeAutor(),
            cursosDeEstudo(),
        ]);
        return NextResponse.json({ itens: [...skills, ...trilhas(), ...cursos, ...cursosEstudo, ...rows.map(paraUI), ...pesquisas], ajustes, mercado: mercadoCompleto() });
    } catch {
        return NextResponse.json({ itens: [...skills, ...trilhas()], ajustes: [], mercado: mercadoCompleto() });
    }
}
