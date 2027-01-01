/**
 * lib/paridade/diagnostico.ts — O DIAGNÓSTICO REPETÍVEL da paridade (PURO: recebe a lista de arquivos e um leitor).
 * A pergunta "a Zaeon tem o que os melhores projetos abertos de pesquisa têm?" só vale se outra pessoa, ou outro
 * agente, puder refazer a conta no código. Este módulo confere três coisas que NÃO dependem de opinião:
 *   1. PILARES: cada capacidade de vitrine aponta para arquivos; o pilar só conta se todos existem e há teste ao lado.
 *   2. PROVAS DO PLANO: todo caminho citado em docs/PLANO_PARIDADE.md existe? tem teste? alguém que não é teste o usa?
 *   3. INVENTÁRIO: quantas ferramentas e skills o agente pode chamar de verdade (lib/inventario).
 * O que ele NÃO mede: qualidade, profundidade, nem se o recurso está ligado em produção. A classificação
 * inteiro/metade/falta de cada linha do catálogo continua sendo leitura humana, e o relatório diz isso.
 */
export type Pilar = { id: string; area: string; afirmacao: string; equivaleA: string[]; arquivos: string[] };

/** Capacidades de vitrine, cada uma com os arquivos que a sustentam. Caminho de pasta conta a pasta inteira. */
export const PILARES: readonly Pilar[] = [
  { id: "busca-academica", area: "Pesquisa", afirmacao: "Busca em oito bases acadêmicas (OpenAlex, Crossref, Semantic Scholar, arXiv, PubMed, Europe PMC, CORE, Unpaywall) com remoção de duplicatas e escolha de base pelo assunto", equivaleA: ["gpt-researcher", "local-deep-research", "paper-qa"], arquivos: ["lib/scholar/retrieve.ts", "lib/scholar/sources", "lib/scholar/dedup.ts", "lib/scholar/selecaoDeBases.ts"] },
  { id: "verificacao-de-citacao", area: "Pesquisa", afirmacao: "Verificação de citações e rigor: artigo retratado fica de fora, preprint é marcado, frase que afirma mais do que o estudo sustenta é apontada", equivaleA: ["paper-qa", "AutoResearchClaw", "hyperresearch"], arquivos: ["lib/scholar/verify.ts", "lib/scholar/rigor.ts", "lib/scholar/rigorDosResultados.ts", "lib/tcc/rigor.ts"] },
  { id: "escrita-academica", area: "Pesquisa", afirmacao: "Escrita de trabalho acadêmico por orquestra de agentes, com formatação ABNT e correção por sugestões com fonte", equivaleA: ["AI-Researcher", "AutoSci", "claude-prism"], arquivos: ["lib/paper-orquestra", "lib/abntFormat.ts", "lib/tcc"] },
  { id: "conferencias-de-ciencia", area: "Pesquisa", afirmacao: "Conferências de ciência por regra fixa: estatística dos resultados, validação de método, reprodutibilidade, números contra a fonte, nota das fontes", equivaleA: ["scientific-agent-skills", "open-science", "ToolUniverse"], arquivos: ["lib/agent/toolsRigor.ts", "lib/agent/toolsCiencia.ts", "lib/docs/analiseDeResultados.ts", "lib/docs/validacaoDeMetodo.ts", "lib/scholar/reprodutibilidade.ts", "lib/scholar/conferirNumeros.ts", "lib/scholar/notaDasFontes.ts"] },
  { id: "nucleo-do-agente", area: "Agente", afirmacao: "Laço agêntico próprio (observar, agir, observar) com portão de permissão por agente, crítica que pede evidência e preferências por turno", equivaleA: ["deer-flow", "deepagents", "hermes-agent"], arquivos: ["lib/agent/aura-harness.ts", "lib/agent/runtime.ts", "lib/agent/acao.ts", "lib/agents/capacidades.ts", "lib/agent/preferenciasDoTurno.ts"] },
  { id: "skills", area: "Agente", afirmacao: "Skills em arquivo (SKILL.md) lidas do disco, com cardápio e ativação sob demanda", equivaleA: ["ECC", "scientific-agent-skills", "learnharness"], arquivos: ["lib/agent/skills-dir.ts", "lib/agent/skills-boot.ts", ".claude/skills"] },
  { id: "mcp", area: "Agente", afirmacao: "Conectores MCP com auditoria de chamadas e recarga sem reiniciar", equivaleA: ["CowAgent", "deer-flow", "ToolUniverse"], arquivos: ["lib/agent/mcp.ts", "lib/agent/mcp-boot.ts", "lib/agent/mcpAuditoria.ts"] },
  { id: "memoria", area: "Memória", afirmacao: "Memória de longo prazo por pessoa com busca vetorial, ligada às obras de onde cada lembrança veio", equivaleA: ["hindsight", "OpenViking", "khoj"], arquivos: ["lib/agent/memory.ts", "lib/obras", "lib/rag"] },
  { id: "biblioteca", area: "Memória", afirmacao: "Biblioteca com leitor de obra inteira, dividida em capítulos, e formas de estudar a mesma obra (ouvir, podcast, vídeo)", equivaleA: ["open-notebook", "SurfSense", "Code2Video"], arquivos: ["lib/livros", "lib/leitor", "lib/videodoc", "app/biblioteca"] },
  { id: "estudo-gerado", area: "Ensino", afirmacao: "Estudo gerado por IA em lições com verificação dos fatos por um conselho de modelos antes de chegar ao aluno", equivaleA: ["DeepTutor", "OpenMAIC", "whiteboard-ai-tutor"], arquivos: ["lib/estudo", "lib/estudo/verificar", "lib/conselho"] },
  { id: "estudo-visual", area: "Ensino", afirmacao: "Toda lição mostra: cena 3D descrita em dados, ilustração em camadas, montagem de eletrônica, diagramas e matemática desenhada", equivaleA: ["OpenMAIC", "next-ai-draw-io", "PaperBanana"], arquivos: ["lib/visual3d", "lib/ilustracao", "lib/montagem", "lib/diagrama", "lib/matematica"] },
  { id: "estudo-em-grupo", area: "Ensino", afirmacao: "Estudo coletivo em sala, árvore de habilidades e cursos", equivaleA: ["DeepTutor", "OpenMAIC"], arquivos: ["lib/coletivo", "lib/skilltree", "lib/curso"] },
  { id: "engenharia", area: "Engenharia", afirmacao: "Bancada de engenharia e código: CAD por texto, fabricabilidade, conta de viga, diagramas de infraestrutura, triagem de segurança e engenharia reversa", equivaleA: ["text-to-cad", "DeepCode", "OpenHands"], arquivos: ["lib/cad", "components/cad/PaginaDaBancada.tsx", "lib/codigo/revisaoDeSeguranca.ts", "lib/rea", "lib/octa"] },
  { id: "transparencia", area: "Operação", afirmacao: "Inventário do que o agente pode chamar, com as três portas à vista, peso no cardápio, chave de emergência e métricas", equivaleA: ["hermes-agent", "Agentero", "qm"], arquivos: ["lib/inventario/componentes.ts", "lib/inventario/doServidor.ts", "lib/agent/desligadas.ts", "lib/metrics", "components/inventario/PainelDosComponentes.tsx"] },
  { id: "seguranca-da-rede", area: "Operação", afirmacao: "Leitura da web só por um leitor intermediário, com bloqueio de endereço interno e lista de domínios proibidos", equivaleA: ["local-deep-research", "khoj"], arquivos: ["lib/leitor/cliente.ts", "lib/scholar/ssrf.ts", "lib/scholar/buscaSegura.ts"] },
  { id: "credencial-verificavel", area: "Plataforma", afirmacao: "Credencial acadêmica verificável em rede pública (Solana), coisa que nenhum dos projetos de referência tem", equivaleA: [], arquivos: ["lib/solana"] },
];

const EH_TESTE = /\.test\.tsx?$/;
const RAIZES = "(?:lib|app|components|scripts|services|docs|infra|prisma|\\.claude)";
/** os caminhos de arquivo citados entre crases num texto (sem repetição, em ordem) */
export function caminhosCitados(md: string): string[] {
  const fora = new Set<string>();
  for (const m of md.matchAll(new RegExp("`(" + RAIZES + "/[\\w@./\\[\\]-]+)`", "g"))) fora.add(m[1].replace(/[.,;:]+$/, "").replace(/\/$/, ""));
  return [...fora];
}

export type Prova = { citado: string; arquivo: string | null; pasta: boolean; temTeste: boolean | null; temQuemUse: boolean | null };
export type Repo = { arquivos: readonly string[]; ler: (caminho: string) => string };

/** resolve um caminho citado para um arquivo de verdade (o plano cita muitos sem a extensão) */
export function resolver(citado: string, arquivos: ReadonlySet<string>, pastas: ReadonlySet<string>): { arquivo: string | null; pasta: boolean } {
  if (arquivos.has(citado)) return { arquivo: citado, pasta: false };
  for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx", "/page.tsx", "/route.ts", ".md", ".py"]) if (arquivos.has(citado + ext)) return { arquivo: citado + ext, pasta: false };
  return pastas.has(citado) ? { arquivo: citado, pasta: true } : { arquivo: null, pasta: false };
}
const semExt = (p: string) => p.replace(/\.(tsx?|mjs|js)$/, "").replace(/\/index$/, "");

/** resolve um import relativo contra a pasta de quem importa: ("lib/a/b.ts", "../c/d") → "lib/c/d" */
function juntar(de: string, rel: string): string {
  const p = de.split("/").slice(0, -1);
  for (const parte of rel.split("/")) { if (parte === "..") p.pop(); else if (parte !== "." && parte) p.push(parte); }
  return p.join("/");
}
/** o índice de quem importa o quê: caminho importado (do repositório, sem extensão) → arquivos não de teste que o importam */
export function indiceDeUso(repo: Repo): Map<string, Set<string>> {
  const idx = new Map<string, Set<string>>();
  for (const a of repo.arquivos) {
    if (!/\.(tsx?|mjs)$/.test(a) || EH_TESTE.test(a)) continue;
    for (const m of repo.ler(a).matchAll(/(?:from\s+|import\s*\(\s*|require\(\s*|import\s+)["']([^"']+)["']/g)) {
      const alvo = m[1]; if (!/^(\.|@\/)/.test(alvo)) continue;
      const chave = semExt(alvo.startsWith("@/") ? alvo.slice(2) : juntar(a, alvo));
      (idx.get(chave) ?? idx.set(chave, new Set()).get(chave)!).add(a);
    }
  }
  return idx;
}

export function conferirProvas(citados: readonly string[], repo: Repo, uso = indiceDeUso(repo)): Prova[] {
  const arquivos = new Set(repo.arquivos), pastas = new Set<string>();
  for (const a of repo.arquivos) { const p = a.split("/"); for (let i = 1; i < p.length; i++) pastas.add(p.slice(0, i).join("/")); }
  return citados.map((citado): Prova => {
    const { arquivo, pasta } = resolver(citado, arquivos, pastas);
    if (!arquivo) return { citado, arquivo: null, pasta: false, temTeste: null, temQuemUse: null };
    if (pasta) return { citado, arquivo, pasta, temTeste: repo.arquivos.some((a) => a.startsWith(arquivo + "/") && EH_TESTE.test(a)), temQuemUse: null };
    const codigo = /\.(tsx?)$/.test(arquivo) && !EH_TESTE.test(arquivo) && /^(lib|components)\//.test(arquivo);
    if (!codigo) return { citado, arquivo, pasta, temTeste: null, temQuemUse: null }; // página, rota, script e documento são ponta: não se mede uso
    const base = semExt(arquivo), chave = base;
    const temTeste = arquivos.has(`${base}.test.ts`) || arquivos.has(`${base}.test.tsx`);
    const temQuemUse = [...(uso.get(chave) ?? [])].some((a) => a !== arquivo);
    return { citado, arquivo, pasta, temTeste, temQuemUse };
  });
}

export type PilarConferido = Pilar & { provas: Prova[]; existe: boolean; comTeste: boolean };
export function conferirPilares(repo: Repo, uso = indiceDeUso(repo), pilares: readonly Pilar[] = PILARES): PilarConferido[] {
  return pilares.map((p) => {
    const provas = conferirProvas(p.arquivos, repo, uso);
    return { ...p, provas, existe: provas.every((x) => x.arquivo), comTeste: provas.some((x) => x.temTeste === true) };
  });
}

export type Inventario = { ferramentas: number; skills: number; noAr: number; dependemDoServidor: number; desligadas: number; presas: string[]; letrasDoCardapio: number };
export type Diagnostico = {
  commit: string; data: string; arquivos: number; testes: number;
  pilares: PilarConferido[]; provas: Prova[]; inventario: Inventario | null;
  resumo: { pilares: number; pilaresDePe: number; citados: number; ausentes: string[]; semTeste: string[]; semUso: string[] };
};
export function diagnosticar(e: { plano: string; repo: Repo; commit?: string; data?: string; inventario?: Inventario | null }): Diagnostico {
  const uso = indiceDeUso(e.repo), pilares = conferirPilares(e.repo, uso), provas = conferirProvas(caminhosCitados(e.plano), e.repo, uso);
  return {
    commit: e.commit ?? "", data: e.data ?? "", arquivos: e.repo.arquivos.length, testes: e.repo.arquivos.filter((a) => EH_TESTE.test(a)).length,
    pilares, provas, inventario: e.inventario ?? null,
    resumo: {
      pilares: pilares.length, pilaresDePe: pilares.filter((p) => p.existe && p.comTeste).length, citados: provas.length,
      ausentes: provas.filter((p) => !p.arquivo).map((p) => p.citado), semTeste: provas.filter((p) => p.temTeste === false && !p.pasta).map((p) => p.citado), semUso: provas.filter((p) => p.temQuemUse === false).map((p) => p.citado),
    },
  };
}

const lista = (xs: readonly string[], max = 40) => (xs.length ? xs.slice(0, max).map((x) => `\`${x}\``).join(", ") + (xs.length > max ? ` e mais ${xs.length - max}` : "") : "nenhum");
export function diagnosticoEmMarkdown(d: Diagnostico): string {
  const r = d.resumo, i = d.inventario, l: string[] = [];
  l.push("# Diagnóstico de paridade (gerado)", "", `Gerado por \`scripts/paridade-diagnostico.ts\`${d.data ? ` em ${d.data}` : ""}${d.commit ? `, no commit \`${d.commit}\`` : ""}. Não edite à mão: rode o script de novo.`, "");
  l.push("## Como repetir", "", "```bash", "npx tsx scripts/paridade-diagnostico.ts            # escreve este arquivo", "npx tsx scripts/paridade-diagnostico.ts --conferir # só confere; sai com erro se um pilar cair ou um caminho citado sumir", "npx vitest run lib/paridade lib/inventario          # a mesma conferência, como teste", "```", "");
  l.push("## O que este diagnóstico mede e o que não mede", "", "- Mede: se os arquivos que sustentam cada capacidade existem, se têm teste ao lado, se alguém que não é teste os usa, e quantas ferramentas e skills o agente pode chamar de verdade.", "- Lê só o que está versionado no git (`git ls-files`): um arquivo novo ainda sem commit aparece como ausente.", "- Não mede: qualidade, profundidade, nem se o recurso está ligado em produção. A comparação linha a linha com os 36 projetos (inteiro, metade, falta) está em `docs/PLANO_PARIDADE.md` e é leitura humana.", "");
  l.push("## Resumo", "", `- Pilares de pé (arquivos existem e há teste): **${r.pilaresDePe} de ${r.pilares}**.`, `- Caminhos citados no plano: ${r.citados}. Ausentes: ${r.ausentes.length}. Código sem teste de mesmo nome ao lado: ${r.semTeste.length} (pode estar coberto por outro teste). Código que nenhum arquivo fora de teste usa: ${r.semUso.length}.`, `- Arquivos no repositório: ${d.arquivos}, dos quais ${d.testes} são de teste.`);
  if (i) l.push(`- O agente pode chamar: ${i.ferramentas} ferramentas e ${i.skills} skills registradas; ${i.noAr} no ar neste ambiente, ${i.dependemDoServidor} dependem de configuração do servidor, ${i.desligadas} desligadas, ${i.presas.length} presas (existem e não podem ser chamadas). Cardápio de ferramentas: ${i.letrasDoCardapio} letras.`);
  l.push("", "## Pilares", "", "| Capacidade | Área | Equivale a | De pé | Arquivos |", "|---|---|---|---|---|");
  for (const p of d.pilares) l.push(`| ${p.afirmacao} | ${p.area} | ${p.equivaleA.join(", ") || "sem equivalente na lista"} | ${p.existe && p.comTeste ? "sim" : p.existe ? "sem teste" : "NÃO"} | ${p.provas.map((x) => `\`${x.citado}\`${x.arquivo ? "" : " (ausente)"}`).join(", ")} |`);
  l.push("", "## Provas citadas no plano", "", `- Ausentes (${r.ausentes.length}): ${lista(r.ausentes)}.`, `- Código sem teste de mesmo nome ao lado (${r.semTeste.length}; pode estar coberto por outro teste): ${lista(r.semTeste)}.`, `- Código que nenhum arquivo fora de teste usa (${r.semUso.length}): ${lista(r.semUso)}.`, "", "“Uso” é medido pelos imports estáticos (`from`, `import()`, `require`) com caminho relativo ou `@/`: um arquivo carregado por nome montado em tempo de execução aparece aqui como sem uso.", "");
  return l.join("\n");
}
