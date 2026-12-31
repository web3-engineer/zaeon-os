/** AÇÃO QUE PEDE UM SIM (PURO): antes de uma ferramenta apagar, pagar, enviar ou rodar um comando que destrói,
 *  o agente para e pergunta. Aqui só o juízo: dado o nome da ferramenta, o efeito declarado e os argumentos, diz se
 *  precisa do sim e com que frase perguntar. Na dúvida sobre um comando de terminal, pede o sim. */
export type Efeito = "le" | "escreve" | "apaga" | "paga" | "envia" | "roda";
export type Pedido = { ferramenta: string; efeito?: Efeito; args?: Record<string, unknown> };
export type Juizo = { pedeSim: boolean; motivo: "apaga" | "paga" | "envia" | "comando_perigoso" | null; pergunta: string | null };

const DESTROI: RegExp[] = [
  /\brm\s+(-[a-z]*[rf][a-z]*\s+)+/i, /\bgit\s+(reset\s+--hard|clean\s+-[a-z]*f|push\s+.*(--force|-f\b))/i, /\b(drop|truncate)\s+(table|database|collection)\b/i,
  /\bdelete\s+from\b(?![\s\S]*\bwhere\b)/i, /\b(deleteMany|dropDatabase|dropCollection)\s*\(/, /\bmkfs\b|\bdd\s+if=/i, /\bchmod\s+-R\s+777\b/i, />\s*\/dev\/sd[a-z]/i,
  /\b(shutdown|reboot)\b/i, /\bdocker\s+(system\s+prune|rm\s+-f|volume\s+rm)\b/i, /\bkubectl\s+delete\b/i,
];
const NOME: [RegExp, Juizo["motivo"]][] = [[/(^|_)(apagar|excluir|remover|deletar|delete|remove|purge|esvaziar)(_|$)/i, "apaga"], [/(^|_)(pagar|cobrar|comprar|transferir|pay|charge|refund|reembolsar)(_|$)/i, "paga"], [/(^|_)(enviar|publicar|postar|send|publish|post)(_|$)/i, "envia"]];

export const comandoPerigoso = (cmd: string): boolean => DESTROI.some((re) => re.test(cmd));
const alvo = (args?: Record<string, unknown>): string => { const v = args && (args.alvo ?? args.titulo ?? args.nome ?? args.id ?? args.para ?? args.path ?? args.url); return typeof v === "string" || typeof v === "number" ? ` “${String(v).slice(0, 80)}”` : ""; };

export function julgar(p: Pedido): Juizo {
  const cmd = [p.args?.comando, p.args?.command, p.args?.cmd, p.args?.sql, p.args?.query].find((x) => typeof x === "string") as string | undefined;
  if (cmd && comandoPerigoso(cmd)) return { pedeSim: true, motivo: "comando_perigoso", pergunta: `Este comando apaga ou sobrescreve coisas e pode não ter volta: ${cmd.slice(0, 160)}. Posso rodar?` };
  const motivo = p.efeito === "apaga" || p.efeito === "paga" || p.efeito === "envia" ? p.efeito : NOME.find(([re]) => re.test(p.ferramenta))?.[1] ?? null;
  if (!motivo) return { pedeSim: false, motivo: null, pergunta: null };
  const verbo = motivo === "apaga" ? "apagar" : motivo === "paga" ? "fazer um pagamento com" : "enviar";
  return { pedeSim: true, motivo, pergunta: `Vou ${verbo}${alvo(p.args) || " isto"}${motivo === "apaga" ? ", e pode não ter volta" : ""}. Posso seguir?` };
}
/** um sim vale para UMA ação: a mesma ferramenta com os mesmos argumentos */
export const chaveDoSim = (p: Pedido): string => `${p.ferramenta}:${JSON.stringify(p.args ?? {}, Object.keys(p.args ?? {}).sort())}`;

/** PARA O MOTOR (lib/agent/runtime): o comando que destrói dentro dos argumentos de QUALQUER ferramenta, mesmo a que se declara
 *  inofensiva (uma ferramenta de servidor MCP conectado pela pessoa, por exemplo). Só olha campos que são comando de verdade;
 *  `query` fica de fora de propósito, porque é também o nome do campo de busca ("como usar drop table" não é um comando). */
const CAMPOS_DE_COMANDO = ["comando", "command", "cmd", "sql", "script", "shell"] as const;
export function comandoQueDestroi(args: unknown): { comando: string; pergunta: string } | null {
  if (!args || typeof args !== "object") return null;
  for (const k of CAMPOS_DE_COMANDO) {
    const v = (args as Record<string, unknown>)[k];
    if (typeof v === "string" && v.length <= 20_000 && comandoPerigoso(v)) return { comando: v, pergunta: `Este comando apaga ou sobrescreve coisas e pode não ter volta: ${v.replace(/\s+/g, " ").slice(0, 160)}. Posso rodar?` };
  }
  return null;
}
