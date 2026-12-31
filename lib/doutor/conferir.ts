/** DOUTOR: confere se a instalação está de pé. Aqui só o juízo (puro); quem colhe os fatos é scripts/doutor.ts.
 *  Das variáveis de ambiente entra só o NOME e se existe, nunca o valor. */
export type Fatos = {
  node: string;
  /** pacotes que precisam estar instalados → versão achada, ou null */
  pacotes: Record<string, string | null>;
  /** nome da variável → existe e não está vazia */
  env: Record<string, boolean>;
  prismaGerado: boolean;
  /** endereço conferido → respondeu? (só os que foram testados) */
  servicos?: Record<string, { ok: boolean; ms?: number; detalhe?: string }>;
  discoLivreGb?: number | null;
};
export type Gravidade = "ok" | "aviso" | "erro";
export type Achado = { item: string; gravidade: Gravidade; texto: string; conserto?: string };

export const NODE_MINIMO = 20;
export const ENV_OBRIGATORIAS = ["DATABASE_URL", "NEXTAUTH_SECRET"] as const;
export const ENV_RECOMENDADAS = ["ANTHROPIC_API_KEY", "NEXTAUTH_URL", "GATEWAY_URL"] as const;
export const PACOTES = ["next", "react", "@prisma/client", "mongodb", "vitest", "typescript"] as const;

export function conferir(f: Fatos): Achado[] {
  const out: Achado[] = [];
  const maior = Number(/^v?(\d+)/.exec(f.node)?.[1] ?? 0);
  out.push(maior >= NODE_MINIMO ? { item: "Node", gravidade: "ok", texto: `Node ${f.node}` } : { item: "Node", gravidade: "erro", texto: `Node ${f.node} é antigo demais`, conserto: `instale o Node ${NODE_MINIMO} ou mais novo` });
  for (const p of PACOTES) out.push(f.pacotes[p] ? { item: p, gravidade: "ok", texto: `${p} ${f.pacotes[p]}` } : { item: p, gravidade: "erro", texto: `${p} não está instalado`, conserto: "rode npm ci na raiz" });
  out.push(f.prismaGerado ? { item: "Prisma", gravidade: "ok", texto: "cliente do Prisma gerado" } : { item: "Prisma", gravidade: "erro", texto: "cliente do Prisma não foi gerado", conserto: "rode npx prisma generate" });
  for (const n of ENV_OBRIGATORIAS) out.push(f.env[n] ? { item: n, gravidade: "ok", texto: `${n} definida` } : { item: n, gravidade: "erro", texto: `${n} está faltando`, conserto: "defina no arquivo .env (veja .env.example)" });
  for (const n of ENV_RECOMENDADAS) if (!f.env[n]) out.push({ item: n, gravidade: "aviso", texto: `${n} não definida: o que depende dela fica desligado` });
  for (const [nome, s] of Object.entries(f.servicos ?? {})) out.push(s.ok ? { item: nome, gravidade: "ok", texto: `${nome} respondeu${s.ms != null ? ` em ${s.ms} ms` : ""}` } : { item: nome, gravidade: "aviso", texto: `${nome} não respondeu${s.detalhe ? ` (${s.detalhe})` : ""}` });
  if (f.discoLivreGb != null) out.push(f.discoLivreGb < 2 ? { item: "Disco", gravidade: "erro", texto: `só ${f.discoLivreGb.toFixed(1)} GB livres`, conserto: "libere espaço antes de compilar" } : f.discoLivreGb < 8 ? { item: "Disco", gravidade: "aviso", texto: `${f.discoLivreGb.toFixed(1)} GB livres: a compilação pode não caber` } : { item: "Disco", gravidade: "ok", texto: `${f.discoLivreGb.toFixed(0)} GB livres` });
  return out;
}
export const veredito = (as: readonly Achado[]): Gravidade => as.some((a) => a.gravidade === "erro") ? "erro" : as.some((a) => a.gravidade === "aviso") ? "aviso" : "ok";
const MARCA: Record<Gravidade, string> = { ok: "ok   ", aviso: "aviso", erro: "ERRO " };
export function relatorio(as: readonly Achado[]): string {
  const v = veredito(as), n = (g: Gravidade) => as.filter((a) => a.gravidade === g).length;
  return [...as.map((a) => `[${MARCA[a.gravidade]}] ${a.texto}${a.conserto ? `\n        → ${a.conserto}` : ""}`), "", v === "ok" ? "Tudo certo." : `${n("erro")} erro(s), ${n("aviso")} aviso(s).`].join("\n");
}
