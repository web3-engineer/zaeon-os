/**
 * CITAR UM ARQUIVO COM @ (PURO): enquanto a pessoa digita "@art" no fim da mensagem, acha os arquivos da biblioteca
 * dela cujo título combina; escolher um tira o "@art" do texto e o arquivo é anexado pelo caminho que já existia.
 * Vale para a biblioteca guardada neste aparelho; não é caminho de arquivo do computador nem busca no servidor.
 */
export type ArquivoCitavel = { id: string; title: string };
export const MAX_SUGESTOES_DE_ARQUIVO = 6, MAX_TERMO = 40;

const plano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** a menção aberta no fim do texto: "@" no começo ou depois de espaço (não pega e-mail), seguido do que já foi digitado */
export function mencaoNoFim(texto: string): { termo: string; inicio: number } | null {
  const m = /(^|\s)@([^\s@]*)$/.exec(texto);
  if (!m || m[2].length > MAX_TERMO) return null;
  return { termo: m[2], inicio: m.index + m[1].length };
}

/** os arquivos que combinam: primeiro os que começam pelo termo, depois os que o contêm; termo vazio mostra os mais recentes */
export function sugerirArquivos(termo: string, arquivos: readonly ArquivoCitavel[], max = MAX_SUGESTOES_DE_ARQUIVO): ArquivoCitavel[] {
  const t = plano(termo.trim()), vistos = new Set<string>(), validos = arquivos.filter((a) => a.id && a.title?.trim() && !vistos.has(a.id) && vistos.add(a.id));
  if (!t) return validos.slice(0, max);
  const comeca: ArquivoCitavel[] = [], contem: ArquivoCitavel[] = [];
  for (const a of validos) { const n = plano(a.title); if (n.startsWith(t) || n.split(/\s+/).some((p) => p.startsWith(t))) comeca.push(a); else if (n.includes(t)) contem.push(a); }
  return [...comeca, ...contem].slice(0, max);
}

/** o texto sem a menção aberta (o arquivo vira anexo, não fica escrito) */
export function semMencao(texto: string): string {
  const m = mencaoNoFim(texto);
  return m ? texto.slice(0, m.inicio).replace(/[ \t]+$/, (s) => (s ? " " : "")) : texto;
}
