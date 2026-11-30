/**
 * lib/estudo/propor — a árvore (módulos → lições) que a Aura propõe pra um tema. Papel "curto"; falhou/lixo → padrão.
 * O `gen` é injetável: os testes nunca chamam modelo.
 */
import type { GenJson } from "@/lib/map/gatekeeper";
import { validarArvore } from "./arvore";
import type { NoEstudo } from "./tipos";

const SYSTEM = "Você monta o ÍNDICE de um estudo. Dado o tema, proponha de 3 a 6 módulos, cada um com de 2 a 5 lições (títulos curtos, em português, sem numeração). " +
  "Responda SOMENTE JSON: {\"modulos\":[{\"titulo\":\"...\",\"licoes\":[\"...\"]}]}";

const lic = (titulo: string): NoEstudo => ({ id: "", tipo: "licao", titulo, filhos: [] });
const PADRAO = (): NoEstudo[] => validarArvore([
  { id: "", tipo: "modulo", titulo: "Fundamentos", filhos: [lic("Visão geral"), lic("Conceitos-chave")] },
  { id: "", tipo: "modulo", titulo: "Aprofundando", filhos: [lic("Detalhes importantes"), lic("Casos e exemplos")] },
  { id: "", tipo: "modulo", titulo: "Aplicações", filhos: [lic("Na prática"), lic("Revisão e exercícios")] },
]);

async function genPadrao(): Promise<GenJson> {
  const { gerarPapelJson } = await import("@/lib/llm/papeis");
  return async <T,>(system: string, user: string, opts?: { temperature?: number; timeoutMs?: number }) =>
    (await gerarPapelJson<T>("curto", { system, user, temperature: opts?.temperature, timeoutMs: opts?.timeoutMs ?? 12_000, ctx: { agentKey: "aura", surface: "estudos", userId: "estudo", phase: "estudo-propor" } })).valor;
}

export async function proporArvore(tema: string, gen?: GenJson): Promise<NoEstudo[]> {
  try {
    const g = gen ?? (await genPadrao());
    const raw = await g<{ modulos?: unknown }>(SYSTEM, `Tema: ${tema.slice(0, 200)}`, { temperature: 0.4, timeoutMs: 12_000 });
    const mods = Array.isArray(raw?.modulos) ? raw.modulos : [];
    const modulos: NoEstudo[] = [];
    for (const m of mods as { titulo?: unknown; licoes?: unknown }[]) {
      const titulo = typeof m?.titulo === "string" ? m.titulo.trim() : "";
      const licoes = (Array.isArray(m?.licoes) ? m.licoes : []).filter((l): l is string => typeof l === "string" && l.trim().length > 0).slice(0, 5);
      if (!titulo || licoes.length < 2) continue;
      modulos.push({ id: "", tipo: "modulo", titulo, filhos: licoes.map((l) => lic(l.trim())) });
      if (modulos.length === 6) break;
    }
    if (modulos.length < 3) return PADRAO();
    const v = validarArvore(modulos);
    return v.length >= 3 ? v : PADRAO();
  } catch { return PADRAO(); }
}
