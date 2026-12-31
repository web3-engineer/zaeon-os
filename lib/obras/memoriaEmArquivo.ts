/**
 * A MEMÓRIA EM ARQUIVO ABERTO (PURO): o que os agentes guardaram da pessoa vira um Markdown que ela abre, lê e guarda
 * em qualquer lugar. Sai do grafo que a tela já tem (nada novo é buscado), agrupado por assunto, com a obra em que
 * cada memória se apoia, o estado da conferência e o trecho. É só leitura: editar o arquivo não muda a memória.
 */
import { NOME_ORIGEM, ROTULO_SUSTENTO, type GrafoDaMemoria, type Neuronio } from "./grafo";

export const TIPO_MD = "text/markdown;charset=utf-8";
/** texto de terceiros dentro do Markdown: uma linha só, sem abrir título, lista, citação nem link */
const linha = (v: unknown, max = 2000): string => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max).replace(/([\\`*_[\]<>|#])/g, "\\$1");
const dia = (iso?: string): string => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : ""; };
const NOME_ESTADO = { conferida: "conferida na obra", citada: "citada, sem conferência", contestada: "contestada" } as const;

export function memoriaEmMarkdown(grafo: GrafoDaMemoria, o: { agora?: Date } = {}): string {
  const livro = new Map(grafo.livros.map((l) => [l.id, l]));
  // o assunto guardado é um código ("evolucao"); o nome que a pessoa lê é o do lobo
  const nomeDoLobo = new Map(grafo.lobos.map((l) => [l.id, l.nome]));
  const porAssunto = new Map<string, Neuronio[]>();
  for (const n of grafo.neuronios) { const a = nomeDoLobo.get(n.assunto)?.trim() || n.assunto?.trim() || "Sem assunto"; porAssunto.set(a, [...(porAssunto.get(a) ?? []), n]); }
  const c = grafo.contagem, total = grafo.neuronios.length;
  const s: string[] = ["# Memória na Zaeon", "", `Baixado em ${dia((o.agora ?? new Date()).toISOString())}. ${total} ${total === 1 ? "memória" : "memórias"}: ${c.conferida} conferidas na obra, ${c.citada} que citam uma obra sem conferência, ${c.contestada} contestadas e ${c.solta} sem obra.`, "", "Este arquivo é uma cópia para leitura. Mudar o texto aqui não muda o que os agentes guardam; para corrigir ou esquecer uma memória, use a tela Memória.", ""];
  for (const [assunto, ns] of [...porAssunto].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))) {
    s.push(`## ${linha(assunto, 200)}`, "");
    for (const n of ns) {
      s.push(`- ${linha(n.texto)}`);
      s.push(`  - ${[NOME_ORIGEM[n.origem], dia(n.em), ROTULO_SUSTENTO[n.sustento], n.aposentado ? "substituída por outra mais nova" : ""].filter(Boolean).join("; ")}`);
      for (const x of grafo.sinapses) {
        if (x.tipo !== "apoio" || x.de !== n.id) continue;
        const l = livro.get(x.para);
        const onde = x.localizador ? [x.localizador.secao ? linha(x.localizador.secao, 120) : "", x.localizador.pagina ? `p. ${x.localizador.pagina}` : "", x.localizador.paragrafo ? `parágrafo ${x.localizador.paragrafo}` : ""].filter(Boolean).join(", ") : "";
        s.push(`  - Obra: ${l ? `${linha(l.titulo, 300)}${l.autoria ? `, ${linha(l.autoria, 200)}` : ""}` : "obra que não está mais na estante"} (${NOME_ESTADO[x.estado]}${onde ? `; ${onde}` : ""})`);
        if (x.trecho?.trim()) s.push(`    - Trecho: “${linha(x.trecho, 1200)}”`);
      }
    }
    s.push("");
  }
  if (!total) s.push("Ainda não há nenhuma memória guardada.", "");
  return s.join("\n");
}
export const nomeDoArquivoDaMemoria = (agora: Date = new Date()): string => `memoria-zaeon-${dia(agora.toISOString())}.md`;
