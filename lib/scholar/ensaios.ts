/**
 * REGISTRO DE ENSAIOS CLÍNICOS como fonte citável: ClinicalTrials.gov (API v2, pública, sem chave). Um ensaio
 * registrado NÃO é artigo revisado: é o protocolo declarado pelo patrocinador (o que se pretende medir, em quem, e em
 * que pé está). Por isso cada achado diz a fase, a situação e se há resultados publicados no registro, e quem cita
 * precisa dizer que é registro. Nunca lança.
 */
type Fetch = typeof fetch;
export type Ensaio = { nct: string; titulo: string; situacao: string; fase: string; inicio?: string; fim?: string; patrocinador?: string; participantes?: number; condicoes: string[]; intervencoes: string[]; resumo: string; temResultados: boolean; url: string };
export type BuscaDeEnsaios = { status: "ok"; total: number | null; ensaios: Ensaio[] } | { status: "vazio" | "erro"; motivo: string };

export const ENSAIOS_MAX = 8;
const CAMPOS = "NCTId,BriefTitle,OverallStatus,Phase,StartDate,PrimaryCompletionDate,LeadSponsorName,EnrollmentCount,BriefSummary,Condition,InterventionName,HasResults";
const SITUACAO: Record<string, string> = { COMPLETED: "concluído", RECRUITING: "recrutando", NOT_YET_RECRUITING: "ainda não recruta", ACTIVE_NOT_RECRUITING: "em andamento, sem recrutar", TERMINATED: "encerrado antes do fim", WITHDRAWN: "retirado antes de começar", SUSPENDED: "suspenso", ENROLLING_BY_INVITATION: "recruta por convite", UNKNOWN: "situação desconhecida" };
const FASE: Record<string, string> = { EARLY_PHASE1: "fase 1 inicial", PHASE1: "fase 1", PHASE2: "fase 2", PHASE3: "fase 3", PHASE4: "fase 4", NA: "sem fase (não é medicamento)" };
const texto = (v: unknown, max: number): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const lista = (v: unknown, max = 5): string[] => (Array.isArray(v) ? v : []).map((x) => texto(typeof x === "object" && x ? (x as { name?: unknown }).name : x, 80)).filter(Boolean).slice(0, max);

export function lerEnsaios(j: any, max = ENSAIOS_MAX): Ensaio[] {
  const saida: Ensaio[] = [];
  for (const s of Array.isArray(j?.studies) ? j.studies : []) {
    const p = s?.protocolSection ?? {}, nct = texto(p.identificationModule?.nctId, 20);
    // sem número de registro válido não há o que citar
    if (!/^NCT\d{8}$/.test(nct)) continue;
    const fases: string[] = (Array.isArray(p.designModule?.phases) ? p.designModule.phases : []).map((f: unknown) => FASE[String(f)] ?? texto(f, 20).toLowerCase());
    const n = Number(p.designModule?.enrollmentInfo?.count);
    saida.push({
      nct, titulo: texto(p.identificationModule?.briefTitle, 240) || nct,
      situacao: SITUACAO[String(p.statusModule?.overallStatus)] ?? (texto(p.statusModule?.overallStatus, 40).toLowerCase().replace(/_/g, " ") || "situação não informada"),
      fase: fases.join(" / ") || "fase não informada",
      ...(texto(p.statusModule?.startDateStruct?.date, 10) ? { inicio: texto(p.statusModule.startDateStruct.date, 10) } : {}),
      ...(texto(p.statusModule?.primaryCompletionDateStruct?.date, 10) ? { fim: texto(p.statusModule.primaryCompletionDateStruct.date, 10) } : {}),
      ...(texto(p.sponsorCollaboratorsModule?.leadSponsor?.name, 100) ? { patrocinador: texto(p.sponsorCollaboratorsModule.leadSponsor.name, 100) } : {}),
      ...(Number.isFinite(n) && n > 0 ? { participantes: n } : {}),
      condicoes: lista(p.conditionsModule?.conditions), intervencoes: lista(p.armsInterventionsModule?.interventions),
      resumo: texto(p.descriptionModule?.briefSummary, 420), temResultados: s?.hasResults === true,
      url: `https://clinicaltrials.gov/study/${nct}`,
    });
    if (saida.length >= max) break;
  }
  return saida;
}

/** a frase que vai para o agente: deixa claro que é REGISTRO, com fase, situação e se há resultados */
export function ensaioEmFrase(e: Ensaio): string {
  return [
    `Ensaio clínico registrado ${e.nct} (registro, não artigo revisado): ${e.titulo}.`,
    `${e.fase[0].toUpperCase()}${e.fase.slice(1)}, ${e.situacao}${e.participantes ? `, ${e.participantes} participantes${e.situacao === "concluído" ? "" : " previstos"}` : ""}${e.inicio ? `, início ${e.inicio}` : ""}${e.fim ? `, conclusão primária ${e.fim}` : ""}.`,
    e.patrocinador ? `Patrocinador: ${e.patrocinador}.` : "",
    e.condicoes.length ? `Condições: ${e.condicoes.join("; ")}.` : "", e.intervencoes.length ? `Intervenções: ${e.intervencoes.join("; ")}.` : "",
    e.temResultados ? "Há resultados publicados no próprio registro." : "Sem resultados publicados no registro: não afirme eficácia a partir dele.",
    e.resumo,
  ].filter(Boolean).join(" ");
}

export async function buscarEnsaios(consulta: string, o: { fetchImpl?: Fetch; max?: number; timeoutMs?: number } = {}): Promise<BuscaDeEnsaios> {
  const q = texto(consulta, 200);
  if (!q) return { status: "vazio", motivo: "consulta vazia" };
  const max = Math.max(1, Math.min(ENSAIOS_MAX, o.max ?? ENSAIOS_MAX));
  const params = new URLSearchParams({ "query.term": q, pageSize: String(max), countTotal: "true", fields: CAMPOS });
  try {
    const r = await (o.fetchImpl ?? fetch)(`https://clinicaltrials.gov/api/v2/studies?${params}`, { signal: AbortSignal.timeout(o.timeoutMs ?? 12_000), headers: { Accept: "application/json" } });
    if (!r.ok) return { status: "erro", motivo: `o registro de ensaios respondeu HTTP ${r.status}` };
    const j: any = await r.json();
    const ensaios = lerEnsaios(j, max);
    return ensaios.length ? { status: "ok", total: Number.isFinite(Number(j?.totalCount)) ? Number(j.totalCount) : null, ensaios } : { status: "vazio", motivo: "nenhum ensaio registrado para essa busca" };
  } catch (e) { return { status: "erro", motivo: `a busca no registro de ensaios falhou: ${String((e as Error)?.message ?? e).slice(0, 120)}` }; }
}
