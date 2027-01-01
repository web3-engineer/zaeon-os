/**
 * lib/agent/toolBancada.ts — UMA ferramenta (`bancada`) que dá ao agente as conferências da Bancada que ainda só
 * existiam como tela. São treze peças atrás de uma linha só do cardápio: cada ferramenta nova custa letras no prompt de
 * ação (teto de 10 mil em teste), e treze linhas não cabiam. A peça é escolhida pelo campo `peca`; pedir uma peça que
 * não existe devolve a lista. Puras: sem rede, sem modelo, o texto vem do pedido e não é guardado.
 */
import type { Finding, ToolDef, ToolResult } from "@/lib/agent/runtime";
import { mapaDoCodigo, mapaEmTexto } from "@/lib/agent/mapaDoCodigo";
import { triagemEmMarkdown, triar } from "@/lib/agent/triagemDeIssues";
import { lerDiff, resumoDoDiff, sinaisDoDiff } from "@/lib/codigo/diffParaRevisao";
import { conferenciaEmMarkdown, conferirExperimento } from "@/lib/scholar/conferirExperimento";
import { leituraEmTexto, lerCorrida } from "@/lib/scholar/sinaisDaCorrida";
import { lerTentativas, passoEmTexto, proximoPasso } from "@/lib/scholar/proximoPasso";
import { limparRegistro, resumoDaLimpeza } from "@/lib/agent/limparRegistro";
import { cadernoEmMarkdown, lerCaderno } from "@/lib/docs/cadernoDaPesquisa";
import { analisarTrilha, lerTrilha, resumoDaTrilha } from "@/lib/agent/lerTrilha";
import { terraformEmMermaid } from "@/lib/docs/infraDiagrama";
import { lerTranscricao, relogio, trechos } from "@/lib/estudo/transcricaoDeVideo";
import { lerSaidaDeTeste } from "@/lib/octa/tdd";
import { relatorioDaVarredura, varrerConfig } from "@/lib/agent/varreduraDeConfig";

export const MAX_ENTRADA_DA_BANCADA = 200_000, MAX_RELATORIO_DA_BANCADA = 6000;
type Peca = { faz: string; limite: string; rodar: (texto: string) => string | null };
const linhas = (xs: readonly string[]) => xs.filter(Boolean).join("\n");

/** as peças, na ordem em que aparecem na lista; `rodar` devolve null quando não achou o que ler no texto */
export const PECAS: Record<string, Peca> = {
  mapa_do_codigo: { faz: "mapa de um repositório pela lista de arquivos colada (pastas, linguagens, onde estão os testes)", limite: "lê só os caminhos, não o conteúdo dos arquivos", rodar: (t) => { const m = mapaDoCodigo(t); return m.arquivos ? mapaEmTexto(m) : null; } },
  triagem_de_issues: { faz: "triagem de uma lista de issues colada: tipo de cada uma e as que parecem duplicadas", limite: "agrupa por palavras em comum: confira antes de fechar uma como duplicada", rodar: (t) => { const r = triar(t); return r.issues.length ? triagemEmMarkdown(r) : null; } },
  revisar_diff: { faz: "leitura de um diff colado: arquivos tocados e sinais de risco (teste removido, segredo, migração)", limite: "aponta sinais pelo texto do diff, não revisa a lógica", rodar: (t) => { const a = lerDiff(t); return a.length ? linhas([resumoDoDiff(a, sinaisDoDiff(a)), ...sinaisDoDiff(a).map((s) => `- ${s.grave ? "GRAVE: " : ""}${s.texto}${s.onde.length ? ` (${s.onde.slice(0, 4).join(", ")})` : ""}`)]) : null; } },
  conferir_experimento: { faz: "confere se o código de um experimento mede de verdade (métrica escrita à mão, resultado fixo, ajuste nos dados de teste)", limite: "lê padrões no código, não o executa", rodar: (t) => (t.trim().length >= 20 ? conferenciaEmMarkdown(conferirExperimento(t)) : null) },
  ler_corrida: { faz: "lê o registro de um treino ou corrida e aponta NaN, perda que explode, platô e quando parar", limite: "lê pares nome=valor do registro colado", rodar: (t) => { const l = lerCorrida(t); return l.series.length ? leituraEmTexto(l) : null; } },
  proximo_passo: { faz: "pela lista de tentativas com nota (uma por linha), diz se continua, muda de rumo ou para", limite: "decide só pelas notas coladas", rodar: (t) => { const { tentativas } = lerTentativas(t), p = tentativas.length ? proximoPasso(tentativas) : null; return p ? passoEmTexto(p) : null; } },
  limpar_registro: { faz: "tira de um registro colado chaves, senhas, e-mails, telefones, CPF e IP antes de compartilhar", limite: "troca o que reconhece por padrão: releia antes de publicar", rodar: (t) => { const l = limparRegistro(t); return linhas([resumoDaLimpeza(l), "", l.texto]); } },
  caderno_da_pesquisa: { faz: "organiza notas de pesquisa coladas (pergunta, leitura, decisão, experimento, achado, revisão) e aponta a que ficou sem apoio", limite: "lê as marcas das notas como a pessoa escreveu", rodar: (t) => { const c = lerCaderno(t); return c.notas.length ? cadernoEmMarkdown(c) : null; } },
  ler_trilha: { faz: "lê a trilha de execução exportada de um agente: onde o tempo foi gasto, passos lentos e onde parou", limite: "lê a trilha colada como foi exportada", rodar: (t) => { const r = lerTrilha(t); return !("passos" in r) ? null : linhas([resumoDaTrilha(analisarTrilha(r)), ...analisarTrilha(r).avisos.map((a) => `- ${a}`)]); } },
  terraform_em_diagrama: { faz: "transforma Terraform colado num diagrama Mermaid dos recursos e das ligações", limite: "lê recursos e referências do texto, não consulta a nuvem", rodar: (t) => { const r = terraformEmMermaid(t); return "erro" in r ? null : `${r.recursos} recursos, ${r.ligacoes} ligações.\n\n\`\`\`mermaid\n${r.mermaid}\n\`\`\``; } },
  ler_transcricao: { faz: "organiza a legenda ou transcrição colada de um vídeo em trechos de um minuto com o tempo", limite: "só organiza o texto colado, não assiste ao vídeo", rodar: (t) => { const f = lerTranscricao(t); return f.length ? trechos(f).map((x) => `[${relogio(x.de)}] ${x.texto}`).join("\n") : null; } },
  saida_de_teste: { faz: "lê a saída colada de uma rodada de testes e diz quantos passaram, quantos falharam e a cobertura", limite: "lê o resumo impresso pelo executor de testes", rodar: (t) => { const r = lerSaidaDeTeste(t); return r ? `${r.passaram} passaram, ${r.falharam} falharam${r.cobertura != null ? `, cobertura de ${r.cobertura}%` : ""}. ${r.falharam ? "A rodada está vermelha." : "A rodada está verde."}` : null; } },
  varrer_instrucoes: { faz: "varre um arquivo de instruções de agente colado (CLAUDE.md, AGENTS.md) atrás de permissão larga demais e segredo", limite: "regras fixas sobre o texto: nota A a F, não prova que a configuração é segura", rodar: (t) => relatorioDaVarredura(varrerConfig({ instrucoes: t })) },
};
export const NOMES_DAS_PECAS = Object.keys(PECAS);
export const listaDasPecas = (): string => NOMES_DAS_PECAS.map((n) => `- ${n}: ${PECAS[n].faz}`).join("\n");

const falha = (error: string): ToolResult => ({ ok: false, error, code: "bad_args", provenance: {} });
export function rodarBancada(args: Record<string, unknown>): ToolResult {
  const nome = typeof args?.peca === "string" ? args.peca.trim().toLowerCase().replace(/[\s-]+/g, "_") : "";
  const peca = Object.prototype.hasOwnProperty.call(PECAS, nome) ? PECAS[nome] : null;
  if (!peca) return falha(`passe em \`peca\` uma destas e em \`texto\` o material colado:\n${listaDasPecas()}`);
  const texto = typeof args?.texto === "string" ? args.texto.slice(0, MAX_ENTRADA_DA_BANCADA) : "";
  if (!texto.trim()) return falha(`passe em \`texto\` o material para ${nome}: ${peca.faz}`);
  let saida: string | null;
  try { saida = peca.rodar(texto); } catch { return falha(`não consegui ler o material para ${nome}: confira o formato`); }
  if (!saida || !saida.trim()) return falha(`não achei o que ler em \`texto\` para ${nome}: ${peca.faz}`);
  const claim = saida.length > MAX_RELATORIO_DA_BANCADA ? `${saida.slice(0, MAX_RELATORIO_DA_BANCADA)}\n(relatório cortado: peça por partes)` : saida.trim();
  return { ok: true, findings: [{ claim, source: { title: `${nome} (${peca.limite})` }, confidence: "alta" } as Finding], provenance: { at: new Date().toISOString() } };
}

export const bancadaDef: ToolDef = {
  runtime: "ts", risk: "read", minPlan: "free", timeoutMs: 5_000, name: "bancada",
  schema: {
    name: "bancada", description: "Conferências de código e pesquisa sobre material colado. Use quando a pessoa colar lista de arquivos, issues, diff, código de experimento, registro de treino, tentativas, log a limpar, notas, trilha, Terraform, legenda de vídeo ou saída de teste.",
    parameters: { type: "OBJECT" as any, properties: { peca: { type: "STRING" as any, description: `uma de: ${NOMES_DAS_PECAS.join(", ")}` }, texto: { type: "STRING" as any, description: "o material colado" } }, required: ["peca", "texto"] },
  },
  async run(args) { return rodarBancada(args ?? {}); },
};
