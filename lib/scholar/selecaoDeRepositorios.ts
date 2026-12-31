/**
 * SELEÇÃO DE REPOSITÓRIOS (PURO): lê a saída de `gh search repos … --json …` e ordena os candidatos (código, conjuntos
 * de dados, linhas de base) por quatro notas que somam 100: manutenção (último envio), uso (estrelas, em escala de log),
 * completude (descrição, licença, página ou wiki, issues abertas ao público, não ser cópia) e relevância (quantos termos
 * do assunto aparecem no nome e na descrição). Tira da lista, dizendo por quê, o que está arquivado, desativado, é cópia
 * ou está parado há muito tempo. Só usa os números que a busca devolve: não abre o repositório, não roda o código e não
 * confere se ele reproduz o que promete.
 */
export const CAMPOS = "fullName,description,stargazersCount,forksCount,pushedAt,license,isArchived,isDisabled,isFork,homepage,hasWiki,hasIssues,language,url";
export const comando = (termos: string): string => `gh search repos ${JSON.stringify(termos.replace(/[\u0000-\u001f"\\$`]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "assunto")} --limit 50 --json ${CAMPOS}`;
export const MAX_ENTRADA = 2_000_000, MAX_REPOS = 300, ANOS_PARADO = 4;
export type Repo = { nome: string; descricao: string; estrelas: number; copias: number; enviadoEm: string; licenca: string; arquivado: boolean; desativado: boolean; ehCopia: boolean; pagina: boolean; wiki: boolean; issues: boolean; linguagem: string; url: string };
export type Notas = { manutencao: number; uso: number; completude: number; relevancia: number };
export type Avaliado = Repo & { notas: Notas; total: number; diasParado: number | null; avisos: string[] };
export type Selecao = { ficam: Avaliado[]; saem: { repo: Repo; motivo: string }[]; termos: string[]; lidos: number; cortado: boolean };

const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, max) : ""), num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
export function lerRepos(texto: string): { repos: Repo[]; cortado: boolean } {
  const bruto = String(texto ?? ""), t = bruto.slice(0, MAX_ENTRADA).trim(); let j: unknown; try { j = JSON.parse(t); } catch { return { repos: [], cortado: bruto.length > MAX_ENTRADA }; }
  if (!Array.isArray(j)) return { repos: [], cortado: false };
  const vistos = new Set<string>(), repos = j.filter((x): x is Record<string, unknown> => !!x && typeof x === "object").map((x): Repo => {
    const lic = x.license && typeof x.license === "object" ? (x.license as Record<string, unknown>) : null, nome = txt(x.fullName, 140), url = txt(x.url, 300);
    return { nome, descricao: txt(x.description, 400), estrelas: num(x.stargazersCount), copias: num(x.forksCount), enviadoEm: /^\d{4}-\d{2}-\d{2}/.test(txt(x.pushedAt, 40)) ? txt(x.pushedAt, 40) : "", licenca: lic ? txt(lic.key, 40) || txt(lic.name, 80) : "", arquivado: x.isArchived === true, desativado: x.isDisabled === true, ehCopia: x.isFork === true, pagina: !!txt(x.homepage, 300), wiki: x.hasWiki === true, issues: x.hasIssues !== false, linguagem: txt(x.language, 40), url: /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(url) ? url : "" };
  }).filter((r) => /^[\w.-]+\/[\w.-]+$/.test(r.nome) && !vistos.has(r.nome.toLowerCase()) && vistos.add(r.nome.toLowerCase()));
  return { repos: repos.slice(0, MAX_REPOS), cortado: bruto.length > MAX_ENTRADA || repos.length > MAX_REPOS };
}

const VAZIAS = new Set("a o as os um uma de do da dos das em no na e ou que com por para the an of in on to for and or with".split(" "));
const limpo = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const termosDe = (assunto: string): string[] => [...new Set(limpo(String(assunto ?? "")).split(/[^a-z0-9+#]+/).filter((p) => p.length > 1 && !VAZIAS.has(p)))].slice(0, 12);

export function selecionar(texto: string, o: { assunto?: string; agora?: Date; exigirLicenca?: boolean } = {}): Selecao {
  const { repos, cortado } = lerRepos(texto), termos = termosDe(o.assunto ?? ""), agora = (o.agora ?? new Date()).getTime(), ficam: Avaliado[] = [], saem: Selecao["saem"] = [];
  for (const r of repos) {
    const t = r.enviadoEm ? Date.parse(r.enviadoEm) : NaN, dias = Number.isFinite(t) ? Math.max(0, Math.floor((agora - t) / 86_400_000)) : null;
    const motivo = r.arquivado ? "Está arquivado: o dono não aceita mais mudanças." : r.desativado ? "Está desativado." : r.ehCopia ? "É cópia (fork) de outro repositório; procure o original." : dias !== null && dias > ANOS_PARADO * 365 ? `Está parado há mais de ${ANOS_PARADO} anos.` : o.exigirLicenca && !r.licenca ? "Não declara licença." : "";
    if (motivo) { saem.push({ repo: r, motivo }); continue; }
    const onde = limpo(`${r.nome} ${r.descricao}`), achados = termos.filter((p) => onde.includes(p)).length;
    const notas: Notas = { manutencao: dias === null ? 0 : dias <= 90 ? 30 : dias <= 365 ? 20 : dias <= 730 ? 10 : 0, uso: Math.min(25, Math.round((Math.log10(r.estrelas + 1) / 4) * 25)),
      completude: (r.descricao ? 5 : 0) + (r.licenca ? 8 : 0) + (r.pagina || r.wiki ? 3 : 0) + (r.issues ? 2 : 0) + 2, relevancia: termos.length ? Math.round((achados / termos.length) * 25) : 0 };
    const avisos = [...(r.licenca ? [] : ["Não declara licença: confira antes de reaproveitar qualquer coisa."]), ...(dias === null ? ["A busca não trouxe a data do último envio."] : dias > 730 ? ["Sem envio há mais de dois anos."] : []), ...(r.descricao ? [] : ["Sem descrição."]), ...(termos.length && !achados ? ["Nenhum termo do assunto aparece no nome nem na descrição."] : [])];
    ficam.push({ ...r, notas, total: notas.manutencao + notas.uso + notas.completude + notas.relevancia, diasParado: dias, avisos });
  }
  ficam.sort((a, b) => b.total - a.total || b.estrelas - a.estrelas || a.nome.localeCompare(b.nome));
  return { ficam, saem, termos, lidos: repos.length, cortado };
}

const md = (s: string) => s.replace(/[\u0000-\u001f]+/g, " ").replace(/([\\`*_[\]<>|#])/g, "\\$1");
export const haQuanto = (dias: number | null): string => (dias === null ? "data desconhecida" : dias <= 1 ? "esta semana" : dias < 60 ? `há ${dias} dias` : dias < 730 ? `há ${Math.round(dias / 30)} meses` : `há ${Math.floor(dias / 365)} anos`);
export function selecaoEmMarkdown(s: Selecao, o: { agora?: Date } = {}): string {
  if (!s.lidos) return "";
  const l = ["# Seleção de repositórios", "", `Feita em ${(o.agora ?? new Date()).toISOString().slice(0, 10)}, na Zaeon, sobre ${s.lidos} ${s.lidos === 1 ? "resultado" : "resultados"} da busca${s.termos.length ? `; assunto: ${md(s.termos.join(", "))}` : ""}. As notas vêm só dos números da busca: nenhum repositório foi aberto nem rodado.`, ""];
  if (s.ficam.length) { l.push("## Ficam", "", "| Repositório | Total | Manutenção (30) | Uso (25) | Completude (20) | Relevância (25) | Último envio | Licença |", "|---|---|---|---|---|---|---|---|");
    for (const r of s.ficam) l.push(`| ${r.url ? `[${md(r.nome)}](${r.url})` : md(r.nome)} | ${r.total} | ${r.notas.manutencao} | ${r.notas.uso} | ${r.notas.completude} | ${r.notas.relevancia} | ${haQuanto(r.diasParado)} | ${md(r.licenca) || "não declara"} |`); l.push(""); }
  if (s.saem.length) { l.push("## Saem", ""); for (const x of s.saem) l.push(`- ${md(x.repo.nome)}: ${x.motivo}`); l.push(""); }
  return l.join("\n");
}
