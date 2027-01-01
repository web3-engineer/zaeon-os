/**
 * lib/inventario/doServidor.ts — junta o que ESTE processo tem de verdade (registro de ferramentas, listas de permissão,
 * skills lidas do disco) e devolve as fichas de lib/inventario/componentes. Só leitura; não toca banco nem rede.
 */
import { menuDeTools, toolVisivel, toolsDoMenu } from "@/lib/agent/acao";
import "@/lib/agent/aura-harness"; // o harness é quem registra activate_skill e as ferramentas do chat
import { listTools } from "@/lib/agent/runtime";
import { CAPACIDADES as AGENTES, TOOLS_BASE, TOOLS_POR_HABILIDADE } from "@/lib/agents/capacidades";
import { CAPACIDADES as FRASES } from "@/lib/agent/capacidades";
import { TOOLS_DE_INTERNET } from "@/lib/agent/preferenciasDoTurno";
import { catalogoDaCasa, skillsForaDoAr } from "@/lib/agent/skills-boot";
import { estaDesligada, ferramentasDesligadas } from "@/lib/agent/desligadas";
import { cardDaSkill } from "@/lib/agent/skills-dir";
import { fichasDasFerramentas, fichasDasSkills, resumoDoInventario, type Ficha, type ResumoDoInventario } from "./componentes";

export function inventarioDoServidor(): { fichas: Ficha[]; resumo: ResumoDoInventario } {
  const ferramentas = fichasDasFerramentas({
    registradas: listTools().map((t) => ({ nome: t.name, risco: t.risk, origem: t.runtime, descricao: t.schema?.description, pesoNoCardapio: toolsDoMenu([t]).length ? menuDeTools([toolVisivel(t)]).length : 0 })),
    base: TOOLS_BASE, porHabilidade: TOOLS_POR_HABILIDADE, agentes: AGENTES as Record<string, { habilidades: readonly string[] }>,
    deInternet: TOOLS_DE_INTERNET, desligadas: ferramentasDesligadas(), frases: new Map(FRASES.map((c) => [c.tool, c.faz])),
  });
  const c = catalogoDaCasa();
  const txt = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
  const lida = (s: (typeof c.skills)[number]) => { const m = (s.manifest.metadata ?? {}) as Record<string, unknown>, card = cardDaSkill(s); return { nome: s.manifest.name, descricao: s.manifest.description, letras: s.corpo.length, familia: card?.familia ?? txt(m["zaeon-familia"]), agente: txt(m["zaeon-agente"]), tags: s.manifest.courseTags ?? [], naLoja: !!card }; };
  const skills = fichasDasSkills({
    skills: c.skills.map(lida), desligadas: skillsForaDoAr().map(lida), ativadorDesligado: estaDesligada("activate_skill", ferramentasDesligadas()),
    recusadas: c.recusadas, ativadorChamavel: ferramentas.some((f) => f.nome === "activate_skill" && f.estado === "chamavel"),
  });
  const fichas: Ficha[] = [...ferramentas, ...skills];
  return { fichas, resumo: resumoDoInventario(fichas) };
}
