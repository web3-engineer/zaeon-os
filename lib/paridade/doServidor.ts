/** lib/paridade/doServidor.ts — a vitrine com o inventário deste servidor: só ferramentas NO AR, nome e uma frase. */
import { inventarioDoServidor } from "@/lib/inventario/doServidor";
import { PILARES } from "./diagnostico";
import type { Vitrine } from "./vitrine";

export function vitrineDoServidor(): Vitrine {
  try {
    const { fichas, resumo } = inventarioDoServidor();
    const ferramentas = fichas.filter((f) => f.tipo === "ferramenta" && f.estado === "chamavel" && f.origem === "casa" && f.faz).map((f) => ({ nome: f.nome, faz: f.faz })).sort((a, b) => a.nome.localeCompare(b.nome));
    return { pilares: PILARES, ferramentas, skills: fichas.filter((f) => f.tipo === "skill" && f.estado === "chamavel").length || resumo.skills };
  } catch { return { pilares: PILARES, ferramentas: [], skills: 0 }; } // sem o registro, a vitrine cai para o que é conferido por teste
}
