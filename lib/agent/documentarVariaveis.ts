/**
 * DOCUMENTO DAS VARIÁVEIS DE AMBIENTE (PURO): lê o modelo `.env.example` e monta `docs/VARIAVEIS_DE_AMBIENTE.md`,
 * seção por seção, com o comentário que acompanha cada variável. O teste ao lado compara o documento gravado com o
 * que o modelo gera hoje: mexeu no modelo e não regerou (`npm run docs:env`), o teste quebra.
 * Valor só entra quando é claramente inofensivo (um liga/desliga, um número, uma palavra curta) e o nome não parece
 * de segredo nem de endereço; o resto aparece como “tem exemplo no modelo” ou “vazia”.
 */
export type VariavelDoc = { nome: string; secao: string; comentada: boolean; obrigatoria: boolean; padrao: string | null; temValor: boolean; nota: string; grupoDe: string | null };

const SENSIVEL = /KEY|SECRET|TOKEN|PASS|PWD|URI|URL|DSN|CREDENTIAL|PRIVATE|SALT|WEBHOOK|HOST|EMAIL|ID$/;
const limpa = (s: string) => s.replace(/\s+/g, " ").trim();
export function lerModeloParaDoc(texto: string): VariavelDoc[] {
  const out: VariavelDoc[] = [], vistos = new Set<string>(); let secao = "Geral", secaoObrig = false, bloco: string[] = [], herdada = "", herdadaObrig = false;
  for (const bruta of String(texto ?? "").slice(0, 500_000).split(/\r?\n/)) {
    const l = bruta.trim(); if (!l) { bloco = []; herdada = ""; herdadaObrig = false; continue; }
    const t = l.match(/^#\s*[─=-]{2,}\s*([^─=].*?)\s*[─=-]*�?\s*$/); if (t && /[A-Za-zÀ-ú]/.test(t[1]) && !/^[A-Z][A-Z0-9_]+=/.test(t[1])) { secao = limpa(t[1]).slice(0, 90); secaoObrig = /OBRIGAT[ÓO]RI/i.test(secao); bloco = []; herdada = ""; herdadaObrig = false; continue; }
    const m = l.match(/^(#\s*)?([A-Z][A-Z0-9_]{1,80})=(.*)$/);
    if (m && !(m[1] && /\s/.test(m[3].split("#")[0].trim()) && !/^["']/.test(m[3]))) {
      const valor = m[3].replace(/\s+#.*$/, "").trim().replace(/^(["'])(.*)\1$/, "$2");
      const propria = bloco.length ? limpa(bloco.join(" ")).slice(0, 420) : "", obrig: boolean = (bloco.length ? bloco.some((c) => /OBRIGAT[ÓO]RI/i.test(c)) : herdadaObrig) || (secaoObrig && !m[1]);
      if (!vistos.has(m[2])) { vistos.add(m[2]); out.push({ nome: m[2], secao, comentada: !!m[1], obrigatoria: !m[1] && obrig, temValor: !!valor, padrao: valor && !SENSIVEL.test(m[2]) && /^[\w.-]{1,24}$/.test(valor) ? valor : null, nota: propria, grupoDe: propria ? null : herdada || null }); }
      if (propria) herdada = m[2]; if (!m[1]) secaoObrig = false; herdadaObrig = obrig && !!(propria || herdada); bloco = []; continue;
    }
    if (l.startsWith("#")) { const c = l.replace(/^#+\s*/, ""); if (c && !/^[─=�-]+$/.test(c)) bloco.push(c); }
  }
  return out;
}
const cel = (s: string) => s.replace(/\|/g, "\\|").replace(/</g, "&lt;");
const estado = (v: VariavelDoc) => (v.obrigatoria ? "**obrigatória**" : v.comentada ? "opcional (vem comentada)" : v.padrao !== null ? `padrão \`${v.padrao}\`` : v.temValor ? "tem exemplo no modelo" : "vazia no modelo");
export function variaveisEmMarkdown(vars: VariavelDoc[]): string {
  const secoes: string[] = []; for (const v of vars) if (!secoes.includes(v.secao)) secoes.push(v.secao);
  const obrig = vars.filter((v) => v.obrigatoria);
  const l = ["# Variáveis de ambiente", "", "Gerado de `.env.example` por `npm run docs:env`. Não edite à mão: mude o modelo e gere de novo (um teste compara os dois).", "",
    `São ${vars.length} variáveis em ${secoes.length} ${secoes.length === 1 ? "seção" : "seções"}. Para instalar: copie \`.env.example\` para \`.env\`, preencha e nunca envie o arquivo preenchido ao repositório.`, ""];
  if (obrig.length) l.push(`Marcadas como obrigatórias no modelo: ${obrig.map((v) => `\`${v.nome}\``).join(", ")}. As demais ligam uma parte do produto; o comentário diz qual.`, "");
  for (const s of secoes) {
    l.push(`## ${s}`, "", "| Variável | No modelo | Para que serve |", "|---|---|---|");
    for (const v of vars.filter((x) => x.secao === s)) l.push(`| \`${v.nome}\` | ${estado(v)} | ${cel(v.nota) || (v.grupoDe ? `Mesmo grupo de \`${v.grupoDe}\`.` : "(sem comentário no modelo)")} |`);
    l.push("");
  }
  return l.join("\n");
}
