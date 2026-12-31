/**
 * lib/agent/skills-dir.ts — as skills DA CASA, lidas de um diretório.
 *
 * ────────────────────────── o que já existia, e o que faltava ──────────────────────────
 * O pilar (`lib/agent/skills.ts`) já faz o trabalho duro: parse do SKILL.md fiel ao spec
 * agentskills.io, validação lenient/strict, recusa de path traversal, divulgação progressiva por
 * `activate_skill`, envelope Zaeon em `metadata.zaeon-*`. NADA disso é reimplementado aqui.
 *
 * O que faltava era mais prosaico: alguém que LEIA UM DIRETÓRIO. O único consumidor do pilar era
 * `lib/octa/skills.ts`, com uma lista fixa de três skills vendorizadas em `vendor/skills/`. Para a
 * Zaeon ser a "fábrica de coisas open-source" que o dono descreve — uma skill por app secundário,
 * dezenas delas, cada uma virando card na vitrine — a lista não pode morar no código: o catálogo
 * tem de ser o diretório.
 *
 * ────────────────────────── por que `.claude/skills` ──────────────────────────
 * É onde o Claude Code procura. A mesma skill serve ao Claude (quem abrir este repo nele) e à
 * Zaeon em produção, sem conversão e sem cópia — era o pedido do dono: auto-suficiente E
 * compatível. O preço é aceitar o formato dele, e o formato dele é o do spec que o pilar já segue.
 *
 * ATENÇÃO DE EMPACOTAMENTO: `.dockerignore` tem `*.md`. A linha `!.claude/skills/**` existe lá por
 * causa deste módulo, e `skills-dir.test.ts` a fixa — sem ela, isto funcionaria em dev e em CI e
 * estaria MORTO na imagem, que é a pior forma de quebrar.
 *
 * ────────────────────────── strict, e não lenient ──────────────────────────
 * O Octa usa `lenient` porque as skills dele são de terceiros: vêm como vierem, pinadas por SHA.
 * As da casa passam em `strict`, que promove aviso a erro — então `name` ≠ pasta rejeita aqui,
 * enquanto no Octa só avisa. Skill nossa com nome divergente teria dois nomes para a mesma coisa:
 * um na URL do card, outro no prompt.
 */
import { validateSkill, type SkillManifest } from "@/lib/agent/skills";
import { bloqueioDaSkill } from "@/lib/agent/skillRegras";

export const DIR_SKILLS_CASA = ".claude/skills";
export const ARQUIVO_SKILL = "SKILL.md";

export type SkillDaCasa = { manifest: SkillManifest; corpo: string; pasta: string };
export type SkillRecusada = { nome: string; motivo: string };
export type CatalogoDaCasa = { skills: SkillDaCasa[]; recusadas: SkillRecusada[] };

export type FsDeSkills = {
  /** nomes das subpastas de `dir` */
  listar: (dir: string) => string[];
  /** conteúdo de `<dir>/<pasta>/SKILL.md`, ou `null` se não existir */
  ler: (dir: string, pasta: string) => string | null;
};

/** O corpo é o markdown abaixo do frontmatter — o mesmo recorte que o Octa faz. */
const corpoDe = (md: string): string => md.replace(/^---[\s\S]*?\n---\s*\n?/, "").trim();

/**
 * Carrega o catálogo da casa. NUNCA LANÇA: uma skill quebrada não derruba o turno de quem não
 * pediu nada dela — ela cai em `recusadas` com o motivo, e quem transforma isso em falha é o
 * portão de teste, que é o lugar certo para esse barulho.
 *
 * Ordem alfabética, para o cardápio do prompt ser estável entre deploys.
 */
export function carregarSkillsDaCasa(fs: FsDeSkills, dir = DIR_SKILLS_CASA): CatalogoDaCasa {
  const skills: SkillDaCasa[] = [];
  const recusadas: SkillRecusada[] = [];

  let pastas: string[];
  try {
    pastas = fs.listar(dir);
  } catch {
    return { skills, recusadas }; // diretório ausente = nenhuma skill, não um erro
  }

  for (const pasta of [...pastas].sort()) {
    let md: string | null;
    try {
      md = fs.ler(dir, pasta);
    } catch (e: unknown) {
      recusadas.push({ nome: pasta, motivo: `falha ao ler: ${(e as Error)?.message ?? e}` });
      continue;
    }
    if (md === null) {
      recusadas.push({ nome: pasta, motivo: `pasta sem ${ARQUIVO_SKILL}` });
      continue;
    }
    const v = validateSkill(md, { mode: "strict", dir: pasta });
    if (!v.ok || !v.skill) {
      recusadas.push({ nome: pasta, motivo: [...v.errors, ...v.warnings].join("; ") || "inválida" });
      continue;
    }
    // vistoria de segurança (lib/agent/skillRegras): skill com instrução que bloqueia não entra no cardápio do agente
    const bloqueio = bloqueioDaSkill({ [ARQUIVO_SKILL]: md });
    if (bloqueio) {
      recusadas.push({ nome: pasta, motivo: bloqueio });
      continue;
    }
    const corpo = corpoDe(md);
    if (!corpo) {
      recusadas.push({ nome: pasta, motivo: "corpo vazio: sem instruções, a skill não muda nada no turno" });
      continue;
    }
    skills.push({ manifest: v.skill, corpo, pasta });
  }

  return { skills, recusadas };
}

// ───────────────────────────── o card da vitrine ─────────────────────────────

/** O card da skill na vitrine (seção de skills). `null` = skill que não vai pra loja. */
export type CardDaSkill = {
  slug: string;
  titulo: string;
  subtitulo: string;
  /** um dos Modelo3D de `lib/estudos/vitrine` */
  modelo: string;
  tags: string[];
  entrega: string[];
  /** o app open-source secundário que a skill comanda (`null` = skill só de procedimento) */
  app: string | null;
  /**
   * preço FIXO em reais. 0 ou ausente = grátis. A conversão para SOL é ao vivo, na exibição
   * (lib/solana/cotacao) — guardar reais é decisão do dono: o preço não derrete com o mercado.
   */
  precoBRL: number;
  /**
   * a família do card, que decide o que o PORTÃO cobra:
   *   · "procedimento" — a skill da casa comum (anatomia-3d).
   *   · "agentic"      — roda em QUALQUER modelo (Claude, Codex, Octa); o portão prova que os três
   *                      produzem uma saída que satisfaz o mesmo contrato.
   *   · "pago"         — tem preço (pertence ao fundador).
   *   · "device"       — espelho de download + instruções (roda na máquina do aluno).
   *   · "course"       — curso completo autorado (pertence ao fundador).
   */
  familia: "procedimento" | "agentic" | "pago" | "device" | "course";
  /**
   * DEVICE: o que o aluno baixa e roda na MÁQUINA DELE. Preenchido só na família "device".
   * O app roda no dispositivo do aluno, não no nosso servidor — é o que torna seguro oferecer um
   * AGPL (poki, por ex.): a cláusula de rede não nos alcança porque não executamos o código.
   * O card mostra o botão de download (o espelho) e as instruções (o corpo da skill) após o plug.
   */
  device: DeviceInfo | null;
  /**
   * REPOSITÓRIO "owner/name" do projeto OSS que a skill ensina (ex: "astropy/astropy"). É o que
   * liga uma skill-curso de CÓDIGO ao board da Forja (graphify + understand-anything rodam neste
   * repo). `null` quando a skill não tem repo (device app, procedimento sem código). Vem do campo
   * ESTRUTURADO `zaeon-repo` do frontmatter — nunca extraído do corpo, que é frágil.
   */
  repo: string | null;
};

/**
 * Extrai "owner/name" de um campo de repositório. Aceita tanto "owner/name" cru quanto uma URL do
 * GitHub (com ou sem `/tree/...`, `.git`, pontuação à direita) — pega os DOIS primeiros segmentos
 * do caminho. null se não houver um par owner/name válido.
 */
export function repoDe(v: unknown): string | null {
  const s = texto(v).replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/^\/+/, "");
  if (!s) return null;
  const m = /^([\w.-]+)\/([\w.-]+)/.exec(s); // 1º e 2º segmentos; ignora /tree/..., querystring, etc.
  if (!m) return null;
  const name = m[2].replace(/\.git$/i, "").replace(/\.+$/, "");
  return m[1] && name ? `${m[1]}/${name}` : null;
}

/** As plataformas de um card device. */
export const PLATAFORMAS_DEVICE = ["ios", "macos", "android", "windows", "linux"] as const;
export type PlataformaDevice = (typeof PLATAFORMAS_DEVICE)[number];

export type DeviceInfo = {
  plataforma: PlataformaDevice;
  /** o ESPELHO: a URL estável de download (release do GitHub, pacote, imagem) */
  mirror: string;
  /** integridade: o sha256 do que o espelho entrega. `null` = não declarado (o portão avisa). */
  sha256: string | null;
};

const lista = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String).map((s) => s.trim()).filter(Boolean)
    : typeof v === "string" ? v.split(/[,;]/).map((s) => s.trim()).filter(Boolean)
      : [];

const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/**
 * Monta o card a partir do envelope `metadata.zaeon-*`. É tudo-ou-nada pelo título: card pela
 * metade na vitrine é pior do que skill sem card, e skill sem card é um caso legítimo — não todo
 * procedimento da casa precisa virar produto na loja.
 *
 * `entrega` é exigida junto com o título porque é o que diz ao aluno o que ele ganha ao plugar.
 * Sem ela o card seria um nome bonito e nada mais.
 */
export function cardDaSkill(s: SkillDaCasa): CardDaSkill | null {
  const m = (s.manifest.metadata ?? {}) as Record<string, unknown>;
  const titulo = texto(m["zaeon-titulo"]);
  if (!titulo) return null;
  const subtitulo = texto(m["zaeon-subtitulo"]);
  const entrega = lista(m["zaeon-entrega"]);
  if (!subtitulo || !entrega.length) return null;

  // preço: número >= 0, ou 0 quando ausente/torto. Preço negativo vira 0 (grátis) em vez de
  // virar um crédito ao aluno; quem valida que um `pago` tem preço > 0 é o portão.
  const precoBRL = Math.max(0, Number(texto(m["zaeon-preco-brl"])) || 0);
  const fam = texto(m["zaeon-familia"]) as CardDaSkill["familia"];
  const familia: CardDaSkill["familia"] =
    (["procedimento", "agentic", "pago", "device", "course"] as const).includes(fam) ? fam : "procedimento";

  return {
    slug: s.manifest.name,
    titulo,
    subtitulo,
    modelo: texto(m["zaeon-modelo"]) || "livro",
    tags: lista(m["zaeon-tags"]),
    entrega,
    app: texto(m["zaeon-app"]) || null,
    precoBRL,
    familia,
    device: familia === "device" ? deviceInfo(m) : null,
    // o repo do curso de código: campo dedicado `zaeon-repo` (owner/name), ou a URL `zaeon-curso-fonte`
    // que os cursos autorais já declaram. É o que alimenta o board da Forja (graphify roda nesse repo).
    repo: repoDe(m["zaeon-repo"] ?? m["zaeon-curso-fonte"]),
  };
}

/**
 * Lê o bloco DEVICE do envelope. Devolve o objeto mesmo INCOMPLETO (mirror vazio, plataforma
 * desconhecida) — a completude é o portão que cobra, não aqui: um device pela metade tem de
 * aparecer como device quebrado no teste, não sumir como se não fosse device.
 */
function deviceInfo(m: Record<string, unknown>): DeviceInfo {
  const p = texto(m["zaeon-device-plataforma"]).toLowerCase() as PlataformaDevice;
  const plataforma = (PLATAFORMAS_DEVICE as readonly string[]).includes(p) ? p : ("" as PlataformaDevice);
  const sha = texto(m["zaeon-device-sha256"]).toLowerCase();
  return {
    plataforma,
    mirror: texto(m["zaeon-device-mirror"]),
    sha256: /^[0-9a-f]{64}$/.test(sha) ? sha : null,
  };
}

/** Os cards de todas as skills que têm card, na ordem do catálogo. */
export const cardsDasSkills = (c: CatalogoDaCasa): CardDaSkill[] =>
  c.skills.map(cardDaSkill).filter((x): x is CardDaSkill => !!x);

/** Os apps secundários que o catálogo comanda, sem repetição. */
export const appsDoCatalogo = (c: CatalogoDaCasa): string[] =>
  [...new Set(c.skills
    .map((s) => texto(((s.manifest.metadata ?? {}) as Record<string, unknown>)["zaeon-app"]))
    .filter(Boolean))];

// ───────────────────────────── o fs de verdade ─────────────────────────────

/** Isolado aqui para o resto do módulo seguir testável sem disco. Só servidor e teste chamam. */
export function fsDeDisco(): FsDeSkills {
  const nodeFs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  return {
    listar: (dir) =>
      nodeFs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name),
    ler: (dir, pasta) => {
      const p = path.join(dir, pasta, ARQUIVO_SKILL);
      return nodeFs.existsSync(p) ? nodeFs.readFileSync(p, "utf8") : null;
    },
  };
}
