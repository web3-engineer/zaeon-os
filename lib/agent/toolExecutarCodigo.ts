/**
 * lib/agent/toolExecutarCodigo.ts — `executar_codigo`: A AGENTE RODA PYTHON E LÊ A SAÍDA.
 * O código roda no sandbox (services/sandbox-codigo): sem internet, sem credencial, sem os arquivos da casa, com
 * teto de tempo e de memória, e tudo apagado no fim. O que volta é só o que o código imprimiu.
 * A tool só entra no cardápio com o sandbox configurado (`registrarExecutarCodigo`): anunciar "eu rodo código" com o
 * serviço desligado seria prometer o que não acontece.
 */
import type { ToolDef, ToolResult } from "@/lib/agent/runtime";
import { MAX_CODIGO, MAX_ENTRADA, MAX_PACOTES, PACOTE_VALIDO, RECADO_DA_FALHA, relatorioDaRodada, rodarNoSandbox, sandboxLigado } from "@/lib/agent/sandboxCodigo";
import { sessaoDoSandbox } from "@/lib/agent/arquivosDoCodigo-server";

type Opcoes = NonNullable<Parameters<typeof rodarNoSandbox>[1]> & { userId?: string };
/** os pacotes pedidos: lista ou texto separado por vírgula/espaço; devolve null se algum não é nome de pacote */
export function lerPacotes(v: unknown): string[] | null {
  const bruto = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\s,;]+/) : [];
  const nomes = [...new Set(bruto.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean))];
  return nomes.every((n) => PACOTE_VALIDO.test(n)) ? nomes : null;
}
const err = (error: string, code: string): ToolResult => ({ ok: false, error, code, provenance: {} });
/** tira a cerca de markdown quando o modelo manda o código dentro de um bloco */
export const semCerca = (c: string): string => { const m = /^\s*```[a-zA-Z0-9_-]*\n([\s\S]*?)\n?```\s*$/.exec(c); return m ? m[1] : c; };

export async function executarCodigo(args: Record<string, unknown>, o: Opcoes = {}): Promise<ToolResult> {
  const codigo = typeof args.codigo === "string" ? semCerca(args.codigo) : "", entrada = typeof args.entrada === "string" ? args.entrada : "";
  if (!codigo.trim()) return err("Faltou o código a rodar (argumento `codigo`).", "sem_codigo");
  if (codigo.length > MAX_CODIGO) return err(`O código passa de ${MAX_CODIGO} letras.`, "codigo_grande");
  if (entrada.length > MAX_ENTRADA) return err(`A entrada passa de ${MAX_ENTRADA} letras.`, "entrada_grande");
  const pacotes = lerPacotes(args.pacotes);
  if (!pacotes) return err("`pacotes` aceita só nomes de pacote do PyPI (com `==versão` opcional).", "pacote_invalido");
  if (pacotes.length > MAX_PACOTES) return err(`No máximo ${MAX_PACOTES} pacotes por rodada.`, "pacotes_demais");
  // o caderno é da PESSOA (um por pessoa, apagado depois de 10 minutos parado); sem dono, cada rodada nasce e morre
  const sessao = sessaoDoSandbox(o.userId, o.env ?? process.env);
  const r = await rodarNoSandbox({ codigo, entrada, sessao, reiniciar: args.reiniciar === true, pacotes }, o);
  if (!r.ok) return err(RECADO_DA_FALHA[r.motivo], `sandbox_${r.motivo}`);
  const at = new Date().toISOString();
  return { ok: true, findings: [{ claim: relatorioDaRodada(r.rodada), confidence: r.rodada.ok ? "alta" : "média" }], ...(r.rodada.figuras.length ? { figuras: r.rodada.figuras } : {}), ...(r.rodada.baixaveis.length ? { arquivos: r.rodada.baixaveis } : {}), provenance: { toolsUsed: ["executar_codigo"], at } };
}

export const executarCodigoDef: ToolDef = {
  runtime: "ts", risk: "read", minPlan: "free", timeoutMs: 160_000, name: "executar_codigo",
  schema: {
    name: "executar_codigo",
    description: "Roda um script Python 3 num ambiente isolado e devolve o que ele imprimiu. Use para conta pesada, estatística, simulação, análise de tabela colada e para conferir um código antes de entregar. Tem numpy, pandas, matplotlib, seaborn, sympy, scipy, scikit-learn, statsmodels, networkx, openpyxl e python-docx; outro pacote do PyPI entra por `pacotes` (só pacote pronto; fica instalado no caderno). FUNCIONA COMO UM CADERNO: as variáveis, os imports e os arquivos de uma rodada continuam na seguinte, por uns 10 minutos sem uso; o relatório diz se o caderno continuou ou começou do zero. NÃO tem internet nem os arquivos da pessoa: dado entra colado no próprio código ou em `entrada` (lido por sys.stdin). Limite de 20 segundos por rodada. Vale o que o script imprimir com print() e o valor da última expressão. Para gráfico, grave em PNG com plt.savefig('nome.png'). Para entregar um arquivo à pessoa (planilha .xlsx, Word .docx, .csv, .pdf, .txt, .md, .json, .tex), grave-o na pasta atual. Figura e arquivo entram sozinhos no fim da resposta: não escreva link nem bloco para eles.",
    parameters: { type: "OBJECT" as any, properties: { codigo: { type: "STRING" as any, description: "o script Python completo, que imprime o resultado com print()" }, entrada: { type: "STRING" as any, description: "opcional: texto entregue ao script pela entrada padrão (sys.stdin), como uma tabela CSV colada pela pessoa" }, pacotes: { type: "ARRAY" as any, items: { type: "STRING" as any }, description: "opcional: até 3 pacotes do PyPI a instalar antes de rodar, quando o import falhou por falta deles (ex.: [\"xgboost\"])" }, reiniciar: { type: "BOOLEAN" as any, description: "opcional: true apaga o caderno e começa do zero" } }, required: ["codigo"] },
  },
  async run(args, ctx) { return executarCodigo((args ?? {}) as Record<string, unknown>, { userId: ctx?.userId }); },
};

/** a tool só entra no registro com o sandbox ligado (endereço e, fora da rede interna, token): lib/agent/runtime */
export const podeRodarCodigo = sandboxLigado;
