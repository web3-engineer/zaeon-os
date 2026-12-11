/**
 * lib/conselho/padroes.ts — os PADRÕES da referência (K6; C9): o que um estudo CONCLUÍDO ensina à plataforma.
 * Só nascem quando o DONO do estudo aceita "ensinar a plataforma". São 1 a 3 frases gerais, gravadas no tenant do
 * SISTEMA (env CONSELHO_TENANT_SISTEMA) na ala `ref:<refId>`, sala "padrao" — e todo conselho da mesma referência lê.
 * Cada frase passa pelo filtro de PII em CÓDIGO (./pii): sem nome, e-mail, telefone, link nem o título literal.
 * Não expiram. Uma vez por estudo (a marca fica no registro do último nó decidido).
 */
import { emSerie } from "@/lib/canal/serial";
import type { MemoryAPI } from "@/lib/agent/memory";
import { getMemory } from "@/lib/agent/memory-provider";
import { papelNoEstudo, type EstudoDb } from "@/lib/estudo/server";
import { extrairJson, obj } from "@/lib/reuniao/json";
import { conselhoOn } from "./flag";
import { SALA_PADRAO, tenantDoSistema, wingDaReferencia } from "./memoria";
import { referenciaDaFamilia, referenciaPorId } from "./referencias";
import { opcoesDe, registroDe, type ConselhoDb, type NoRow } from "./server";
import type { ModeloConselho } from "./orquestrador";
import { achadosDePII, type ContextoPII } from "./pii";

export const PADROES_MAX = 3, PADRAO_MIN = 30, PADRAO_MAX = 280;
export const REGRAS_DO_PADRAO = [
  "Você recebe as decisões que um conselho tomou num estudo que terminou. Extraia de 1 a 3 PADRÕES: lições gerais que valem para outros estudos do mesmo tipo.",
  "Cada padrão é UMA frase, em português do Brasil, com o que funcionou (ou não) e em que condição.",
  "PROIBIDO: nome de pessoa, e-mail, telefone, link, nome do projeto ou o título do estudo. Fale do tipo de situação, não deste caso.",
  'Devolva SÓ um JSON: {"padroes": ["…", "…"]}.',
].join("\n");

/** Do que o modelo devolveu ao que pode ser gravado: 1–3 frases, no tamanho, sem repetição e SEM dado pessoal. */
export function filtrarPadroes(bruto: unknown, cx: ContextoPII): { aceitos: string[]; descartados: { texto: string; motivo: string }[] } {
  const lista = Array.isArray(obj(bruto).padroes) ? (obj(bruto).padroes as unknown[]) : [];
  const aceitos: string[] = [], descartados: { texto: string; motivo: string }[] = [];
  for (const x of lista) {
    const texto = typeof x === "string" ? x.replace(/\s+/g, " ").trim() : "";
    if (!texto) continue;
    const pii = achadosDePII(texto, cx);
    if (pii.length) descartados.push({ texto, motivo: pii.join(",") });
    else if (texto.length < PADRAO_MIN || texto.length > PADRAO_MAX) descartados.push({ texto, motivo: "tamanho" });
    else if (aceitos.some((a) => a.toLowerCase() === texto.toLowerCase())) descartados.push({ texto, motivo: "repetido" });
    else if (aceitos.length >= PADROES_MAX) descartados.push({ texto, motivo: "sobrou" });
    else aceitos.push(texto);
  }
  return { aceitos, descartados };
}

/** as decisões do estudo, do jeito que o modelo lê (sem falas, sem passos por pessoa) */
export function materialDoEstudo(nos: NoRow[]): string {
  return nos.filter((n) => n.estado === "decidido" && registroDe(n)).sort((a, b) => a.ciclo - b.ciclo || a.nivel - b.nivel).map((n) => {
    const r = registroDe(n)!, escolhida = opcoesDe(n).find((o) => o.id === r.escolhida);
    return `Nível ${n.nivel}: ${escolhida ? `decidido "${escolhida.titulo}". ` : ""}${r.motivo} Consenso: ${r.consenso}`.slice(0, 700);
  }).join("\n");
}

export type DepsPadroes = {
  db: ConselhoDb; modelo: Pick<ModeloConselho, "json">; agora(): number; env?: Record<string, string | undefined>; memory?: () => MemoryAPI;
};
export type ResultadoEnsinar =
  | { ok: true; gravados: number; descartados: number }
  | { ok: false; motivo: "nao_existe" | "sem_permissao" | "nao_concluido" | "desligado" | "ja" | "indisponivel" };

/** "Ensinar a plataforma": só o dono, só com o estudo concluído, uma vez. */
export function ensinarPlataforma(d: DepsPadroes, estudoId: string, userId: string): Promise<ResultadoEnsinar> {
  // um pedido por vez por estudo: dois cliques seguidos não gravam os padrões duas vezes
  return emSerie(`conselho:ensinar:${estudoId}`, () => ensinar(d, estudoId, userId));
}
async function ensinar(d: DepsPadroes, estudoId: string, userId: string): Promise<ResultadoEnsinar> {
  const env = d.env ?? process.env;
  if (!conselhoOn(env)) return { ok: false, motivo: "nao_existe" };
  const r = await papelNoEstudo(d.db as unknown as EstudoDb, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (r.papel !== "dono") return { ok: false, motivo: "sem_permissao" };
  const sistema = tenantDoSistema(env);
  if (!sistema) return { ok: false, motivo: "desligado" };
  const [c, estudo, nos] = await Promise.all([
    d.db.conselhoEstudo.findUnique({ where: { estudoId } }), d.db.estudo.findUnique({ where: { id: estudoId } }), d.db.conselhoNo.findMany({ where: { estudoId } }),
  ]);
  if (!c || !estudo) return { ok: false, motivo: "nao_existe" };
  if (!(estudo as unknown as { concluidoEm?: unknown }).concluidoEm) return { ok: false, motivo: "nao_concluido" };
  const decididos = nos.filter((n) => n.estado === "decidido" && registroDe(n)).sort((a, b) => a.ciclo - b.ciclo || a.nivel - b.nivel);
  const ultimo = decididos[decididos.length - 1];
  if (!ultimo) return { ok: false, motivo: "nao_concluido" };
  if (decididos.some((n) => (registroDe(n) as { ensinado?: unknown } | null)?.ensinado)) return { ok: false, motivo: "ja" };

  // os nomes que o filtro precisa conhecer: quem é do estudo e quem JÁ FOI (tem linha de padrinho). Se a busca falha,
  // o filtro ficaria cego: não ensina (nunca "passa tudo").
  let cx: ContextoPII;
  try {
    const db = d.db as unknown as {
      estudoMembro: { findMany(a: unknown): Promise<{ userId: string }[]> }; conselhoPadrinho: { findMany(a: unknown): Promise<{ userId: string }[]> };
      user: { findMany(a: unknown): Promise<{ name?: string | null }[]> };
    };
    const [gente, antigos] = await Promise.all([db.estudoMembro.findMany({ where: { estudoId } }), db.conselhoPadrinho.findMany({ where: { estudoId } })]);
    const ids = [...new Set([String(estudo.ownerId), ...gente.map((g) => g.userId), ...antigos.map((g) => g.userId)])];
    const users = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
    cx = { nomes: users.map((u) => u.name), titulo: estudo.titulo };
  } catch { return { ok: false, motivo: "indisponivel" }; }

  let bruto: unknown = null;
  try { bruto = await d.modelo.json({ tier: "barato", system: REGRAS_DO_PADRAO, user: materialDoEstudo(nos), agentKey: "zaeon", userId, fase: "conselho-padrao" }); } catch { bruto = null; }
  const { aceitos, descartados } = filtrarPadroes(typeof bruto === "string" ? extrairJson(bruto) : bruto, cx);
  if (!aceitos.length) return { ok: true, gravados: 0, descartados: descartados.length }; // nada é gravado nem marcado: dá para tentar de novo

  const ref = referenciaPorId(c.refIds?.[0] ?? "") ?? referenciaDaFamilia("geral");
  const agora = d.agora(), mem = d.memory ? d.memory() : getMemory();
  // sem sourceRef e sem userId de gente: o padrão não aponta de volta para o estudo nem para quem o fez
  // a marca vai ANTES da gravação (um segundo pedido já encontra "ja"); se a gravação falhar, a marca sai e dá para tentar de novo
  const antes = registroDe(ultimo)!;
  await d.db.conselhoNo.update({ where: { id: ultimo.id }, data: { registro: { ...antes, ensinado: { por: userId, em: agora, n: aceitos.length } } } });
  try {
    await mem.write(aceitos.map((text) => ({ userId: sistema, wing: wingDaReferencia(ref.id), room: SALA_PADRAO, kind: "nota" as const, text, at: new Date(agora).toISOString(), meta: { origem: "conselho", tipo: "padrao" } })));
  } catch (e) {
    await d.db.conselhoNo.update({ where: { id: ultimo.id }, data: { registro: antes } }).catch(() => undefined);
    throw e;
  }
  return { ok: true, gravados: aceitos.length, descartados: descartados.length };
}
