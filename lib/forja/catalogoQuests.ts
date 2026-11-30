/**
 * lib/forja/catalogoQuests.ts — os CURSOS-TRILHA (P3): cursos autorais SEM repositório, cujas provas são corrigidas
 * no servidor (lib/quest) e cuja conclusão é a prova de conhecimento que o Examiner (P4) lê. Lista própria pra não
 * misturar com os INICIANTES (todos de repo, com teste que exige "owner/name"). Só existem com QUEST_PROVA ligada
 * (esqueletoPorId em lib/forja/cursoRepo). O conteúdo está em lib/forja/cursos/<id>.json (CATALOGO_CURSOS).
 */
import type { EsqueletoRepo } from "./tipos";
import type { ItemVitrine } from "@/lib/estudos/vitrine";

export const QUESTS_ESQUELETOS: readonly EsqueletoRepo[] = [
  {
    id: "solana-basico",
    repo: "",
    titulo: "Solana Blockchain Basics",
    resumo: "Do zero ao primeiro programa na devnet: contas, transações, programas, tokens e segurança — com provas corrigidas pelo servidor.",
    modo: "curso",
    quest: true,
  },
];

/** O card do curso-trilha na vitrine (a rota /api/estudos/vitrine o acrescenta só com QUEST_PROVA ligada). */
export function itemVitrineDaQuest(e: EsqueletoRepo): ItemVitrine {
  return {
    id: `forja:${e.id}`, skin: "tecnologia", titulo: e.titulo, subtitulo: e.resumo,
    tipo: "curso", execucao: "dyom", modelo: "chip",
    autor: "Zaeon", raridade: "rara", profundidade: 40,
    preco: 0, fracoes: { total: 1, vendidas: 0 },
    selos: { supervisionado: false, linksOk: true, codigoPrivado: false },
    entrega: ["Trilha verificada: provas corrigidas no servidor"],
    tags: ["solana", "blockchain", "trilha"],
  };
}
