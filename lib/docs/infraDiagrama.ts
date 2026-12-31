/** INFRAESTRUTURA COMO CÓDIGO → DIAGRAMA (PURO): lê Terraform (HCL) e devolve um diagrama Mermaid com os recursos e
 *  quem depende de quem. Só lê texto; não roda terraform nem resolve módulos de fora. */
export type Recurso = { id: string; tipo: string; nome: string; classe: "resource" | "data" | "module"; corpo: string };
export type Ligacao = { de: string; para: string };

const GRUPOS: [RegExp, string][] = [
  [/vpc|subnet|route|gateway|network|security_group|firewall|lb|load_balancer|dns|route53|cloudfront|cdn/, "Rede"],
  [/instance|ecs|eks|lambda|function|container|cluster|autoscaling|app_service|cloud_run|droplet|compute/, "Computação"],
  [/db|rds|dynamodb|sql|redis|elasticache|mongodb|bigquery|firestore/, "Dados"],
  [/s3|bucket|storage|efs|disk|volume/, "Armazenamento"],
  [/iam|role|policy|kms|secret|certificate|acm/, "Acesso e segredos"],
  [/sqs|sns|queue|topic|pubsub|eventbridge|kinesis/, "Mensagens"],
];
export const grupoDe = (tipo: string): string => GRUPOS.find(([re]) => re.test(tipo))?.[1] ?? "Outros";

/** acha o fim do bloco que abre em `ini` (a posição da chave), pulando textos entre aspas e comentários */
function fimDoBloco(s: string, ini: number): number {
  let fundo = 0;
  for (let i = ini; i < s.length; i++) {
    const c = s[i];
    if (c === '"') { for (i++; i < s.length && s[i] !== '"'; i++) if (s[i] === "\\") i++; }
    else if (c === "#" || (c === "/" && s[i + 1] === "/")) { while (i < s.length && s[i] !== "\n") i++; }
    else if (c === "/" && s[i + 1] === "*") { i = s.indexOf("*/", i + 2); if (i < 0) return s.length; i++; }
    else if (c === "{") fundo++;
    else if (c === "}" && --fundo === 0) return i;
  }
  return s.length;
}
export function lerTerraform(hcl: string): { recursos: Recurso[]; ligacoes: Ligacao[] } {
  const recursos: Recurso[] = [], re = /^[ \t]*(resource|data)\s+"([^"]+)"\s+"([^"]+)"\s*\{|^[ \t]*(module)\s+"([^"]+)"\s*\{/gm;
  for (let m = re.exec(hcl); m; m = re.exec(hcl)) {
    const abre = m.index + m[0].length - 1, fim = fimDoBloco(hcl, abre), classe = (m[1] ?? m[4]) as Recurso["classe"];
    const tipo = m[2] ?? "module", nome = m[3] ?? m[5];
    recursos.push({ classe, tipo, nome, id: classe === "module" ? `module.${nome}` : classe === "data" ? `data.${tipo}.${nome}` : `${tipo}.${nome}`, corpo: hcl.slice(abre + 1, fim) });
    re.lastIndex = fim;
  }
  const ids = new Set(recursos.map((r) => r.id)), ligacoes: Ligacao[] = [], vistas = new Set<string>();
  for (const r of recursos) {
    const semTexto = r.corpo.replace(/#.*$|\/\/.*$/gm, "");
    for (const m of semTexto.matchAll(/\b(module\.[A-Za-z0-9_-]+|data\.[A-Za-z0-9_]+\.[A-Za-z0-9_-]+|[a-z][a-z0-9]*_[a-z0-9_]+\.[A-Za-z0-9_-]+)\b/g)) {
      const alvo = m[1], k = `${r.id}>${alvo}`;
      if (alvo !== r.id && ids.has(alvo) && !vistas.has(k)) { vistas.add(k); ligacoes.push({ de: r.id, para: alvo }); }
    }
  }
  return { recursos, ligacoes };
}
const idMermaid = (id: string) => id.replace(/[^A-Za-z0-9_]/g, "_");
const rotulo = (t: string) => t.replace(/["\[\]{}<>|]/g, " ");
/** flowchart Mermaid, com os recursos agrupados por função; a seta vai de quem usa para quem é usado */
export function terraformEmMermaid(hcl: string): { mermaid: string; recursos: number; ligacoes: number } | { erro: string } {
  const { recursos, ligacoes } = lerTerraform(hcl);
  if (!recursos.length) return { erro: "Não achei nenhum bloco resource, data ou module neste texto." };
  const grupos = new Map<string, Recurso[]>();
  for (const r of recursos) { const g = r.classe === "module" ? "Módulos" : grupoDe(r.tipo); grupos.set(g, [...(grupos.get(g) ?? []), r]); }
  const linhas = ["flowchart LR"];
  for (const [g, rs] of grupos) { linhas.push(`  subgraph ${idMermaid(g)}["${g}"]`); for (const r of rs) linhas.push(`    ${idMermaid(r.id)}${r.classe === "data" ? `(["${rotulo(r.nome)}<br/>${rotulo(r.tipo)} (leitura)"])` : `["${rotulo(r.nome)}<br/>${rotulo(r.tipo)}"]`}`); linhas.push("  end"); }
  for (const l of ligacoes) linhas.push(`  ${idMermaid(l.de)} --> ${idMermaid(l.para)}`);
  return { mermaid: linhas.join("\n"), recursos: recursos.length, ligacoes: ligacoes.length };
}
