/**
 * lib/paridade/vitrine.ts — O QUE A ZAEON DIZ DE SI PARA BUSCADORES E AGENTES (PURO).
 * Regra: nada aqui é texto de propaganda solto. As capacidades vêm de PILARES (cada uma com arquivos conferidos por
 * teste) e as ferramentas vêm do inventário do servidor que está respondendo. Assim a página pública, o /llms.txt e
 * os dados estruturados dizem a mesma coisa que o código, e quem quiser conferir tem o caminho do arquivo.
 */
import { PILARES, type Pilar } from "./diagnostico";

export const SITE = "https://zaeon.com.br", REPOSITORIO = "https://github.com/web3-engineer/zaeon-os";
export const RESUMO_DA_ZAEON = "Zaeon é uma plataforma aberta de estudo e pesquisa com agentes de IA: busca em bases acadêmicas com verificação de citações, escrita de trabalho com rigor e ABNT, estudo gerado com lições visuais, biblioteca com leitor, memória por pessoa e uma bancada de engenharia.";
/** páginas públicas que podem ser indexadas (o resto pede conta ou é prévia interna) */
export const ROTAS_PUBLICAS: readonly { rota: string; prioridade: number; troca: "weekly" | "monthly" }[] = [
  { rota: "/", prioridade: 1, troca: "weekly" }, { rota: "/capacidades", prioridade: 0.9, troca: "weekly" }, { rota: "/about", prioridade: 0.7, troca: "monthly" },
  { rota: "/about/about-us", prioridade: 0.6, troca: "monthly" }, { rota: "/travessia", prioridade: 0.5, troca: "monthly" },
  { rota: "/privacidade", prioridade: 0.2, troca: "monthly" }, { rota: "/termos", prioridade: 0.2, troca: "monthly" },
];
/** o que buscador e agente não devem varrer: rotas de dados, áreas com conta e prévias internas */
export const ROTAS_FECHADAS: readonly string[] = ["/api/", "/workstation/", "/zz-", "/login", "/onboard", "/entrar-no-app", "/offline", "/memoria", "/convite/", "/chamada/", "/join/"];

export type FerramentaPublica = { nome: string; faz: string };
export type Vitrine = { pilares: readonly Pilar[]; ferramentas: readonly FerramentaPublica[]; skills: number };
const umaLinha = (s: string, max = 220) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
export const linkDoArquivo = (caminho: string) => `${REPOSITORIO}/tree/main/${caminho}`;

/** pilares agrupados por área, na ordem em que aparecem */
export function porArea(pilares: readonly Pilar[] = PILARES): { area: string; pilares: Pilar[] }[] {
  const fora: { area: string; pilares: Pilar[] }[] = [];
  for (const p of pilares) (fora.find((g) => g.area === p.area) ?? fora[fora.push({ area: p.area, pilares: [] }) - 1]).pilares.push(p);
  return fora;
}

/** o /llms.txt: Markdown curto, no formato que agentes leem (título, resumo, seções com links) */
export function textoParaAgentes(v: Vitrine): string {
  const l: string[] = ["# Zaeon", "", `> ${RESUMO_DA_ZAEON}`, ""];
  l.push("Código aberto e conferível. Cada capacidade abaixo aponta para os arquivos que a sustentam; a conferência se repete com `npx tsx scripts/paridade-diagnostico.ts --conferir` no repositório.", "");
  for (const g of porArea(v.pilares)) {
    l.push(`## ${g.area}`, "");
    for (const p of g.pilares) l.push(`- ${p.afirmacao}. Código: ${p.arquivos.map((a) => `[${a}](${linkDoArquivo(a)})`).join(", ")}.${p.equivaleA.length ? ` Comparável a: ${p.equivaleA.join(", ")}.` : ""}`);
    l.push("");
  }
  if (v.ferramentas.length) {
    l.push(`## Ferramentas que o agente chama neste servidor (${v.ferramentas.length}, mais ${v.skills} skills)`, "");
    for (const f of v.ferramentas) l.push(`- \`${f.nome}\`: ${umaLinha(f.faz)}`);
    l.push("");
  }
  l.push("## Limites", "", "- A lista diz o que existe e tem teste, não a qualidade nem a profundidade de cada recurso.", "- A comparação linha a linha com 36 projetos abertos, com o que está inteiro, pela metade e faltando, está em docs/PLANO_PARIDADE.md.", "", "## Links", "", `- [Site](${SITE})`, `- [Capacidades, com os arquivos](${SITE}/capacidades)`, `- [Repositório](${REPOSITORIO})`, `- [Plano de paridade](${linkDoArquivo("docs/PLANO_PARIDADE.md")})`, `- [Diagnóstico gerado](${linkDoArquivo("docs/DIAGNOSTICO_PARIDADE.md")})`, "");
  return l.join("\n");
}

/** dados estruturados (schema.org) da página inicial: o produto, quem o mantém e a lista de recursos */
export function dadosEstruturados(v: Pick<Vitrine, "pilares">, o: { titulo: string; descricao: string }): Record<string, unknown> {
  return {
    "@context": "https://schema.org", "@graph": [
      { "@type": "Organization", "@id": `${SITE}/#org`, name: "Zaeon", url: SITE, logo: `${SITE}/icons/icon-512.png`, sameAs: [REPOSITORIO] },
      { "@type": "WebSite", "@id": `${SITE}/#site`, url: SITE, name: "Zaeon", description: o.descricao, inLanguage: "pt-BR", publisher: { "@id": `${SITE}/#org` } },
      { "@type": "SoftwareApplication", "@id": `${SITE}/#app`, name: "Zaeon", headline: o.titulo, description: RESUMO_DA_ZAEON, url: SITE, applicationCategory: "EducationalApplication", operatingSystem: "Web, Windows, Android", inLanguage: "pt-BR", isAccessibleForFree: true, codeRepository: REPOSITORIO, publisher: { "@id": `${SITE}/#org` }, featureList: v.pilares.map((p) => p.afirmacao) },
    ],
  };
}
/** JSON para dentro de <script>: sem "</script" nem "<!--" que fechem a etiqueta */
export const jsonParaScript = (o: unknown): string => JSON.stringify(o).replace(/</g, "\\u003c");
