/**
 * lib/agent/toolExecutarCodigo.ts — `executar_codigo`: A AGENTE RODA PYTHON E LÊ A SAÍDA.
 * O código roda no sandbox (services/sandbox-codigo): sem internet, sem credencial, sem os arquivos da casa, com
 * teto de tempo e de memória, e tudo apagado no fim. O que volta é só o que o código imprimiu.
 * A tool só entra no cardápio com o sandbox configurado (`registrarExecutarCodigo`): anunciar "eu rodo código" com o
 * serviço desligado seria prometer o que não acontece.
 */
import type { ToolDef, ToolResult } from "@/lib/agent/runtime";
import { MAX_CODIGO, MAX_ENTRADA, RECADO_DA_FALHA, relatorioDaRodada, rodarNoSandbox, sandboxLigado } from "@/lib/agent/sandboxCodigo";

type Opcoes = Parameters<typeof rodarNoSandbox>[1];
const err = (error: string, code: string): ToolResult => ({ ok: false, error, code, provenance: {} });
/** tira a cerca de markdown quando o modelo manda o código dentro de um bloco */
export const semCerca = (c: string): string => { const m = /^\s*```[a-zA-Z0-9_-]*\n([\s\S]*?)\n?```\s*$/.exec(c); return m ? m[1] : c; };

export async function executarCodigo(args: Record<string, unknown>, o: Opcoes = {}): Promise<ToolResult> {
  const codigo = typeof args.codigo === "string" ? semCerca(args.codigo) : "", entrada = typeof args.entrada === "string" ? args.entrada : "";
  if (!codigo.trim()) return err("Faltou o código a rodar (argumento `codigo`).", "sem_codigo");
  if (codigo.length > MAX_CODIGO) return err(`O código passa de ${MAX_CODIGO} letras.`, "codigo_grande");
  if (entrada.length > MAX_ENTRADA) return err(`A entrada passa de ${MAX_ENTRADA} letras.`, "entrada_grande");
  const r = await rodarNoSandbox({ codigo, entrada }, o);
  if (!r.ok) return err(RECADO_DA_FALHA[r.motivo], `sandbox_${r.motivo}`);
  const at = new Date().toISOString();
  return { ok: true, findings: [{ claim: relatorioDaRodada(r.rodada), confidence: r.rodada.ok ? "alta" : "média" }], ...(r.rodada.figuras.length ? { figuras: r.rodada.figuras } : {}), provenance: { toolsUsed: ["executar_codigo"], at } };
}

export const executarCodigoDef: ToolDef = {
  runtime: "ts", risk: "read", minPlan: "free", timeoutMs: 60_000, name: "executar_codigo",
  schema: {
    name: "executar_codigo",
    description: "Roda um script Python 3 num ambiente isolado e devolve o que ele imprimiu. Use para conta pesada, estatística, simulação, análise de tabela colada e para conferir um código antes de entregar. Tem numpy, pandas, matplotlib, sympy e scipy. NÃO tem internet nem os arquivos da pessoa: dado entra colado no próprio código ou em `entrada` (lido por sys.stdin). Limite de 20 segundos. Só vale o que o script imprimir com print(). Para gráfico, grave em PNG com plt.savefig('nome.png'): a figura entra sozinha no fim da resposta, não escreva link nem bloco para ela.",
    parameters: { type: "OBJECT" as any, properties: { codigo: { type: "STRING" as any, description: "o script Python completo, que imprime o resultado com print()" }, entrada: { type: "STRING" as any, description: "opcional: texto entregue ao script pela entrada padrão (sys.stdin), como uma tabela CSV colada pela pessoa" } }, required: ["codigo"] },
  },
  async run(args) { return executarCodigo((args ?? {}) as Record<string, unknown>); },
};

/** a tool só entra no registro com o sandbox ligado (endereço e, fora da rede interna, token): lib/agent/runtime */
export const podeRodarCodigo = sandboxLigado;
