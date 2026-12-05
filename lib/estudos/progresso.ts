/**
 * #919 (itens 9 e 14): o PROGRESSO da Resposta certeira. A rota `gerar` manda uma linha JSON por etapa
 * (`application/x-ndjson`) enquanto trabalha, e o card mostra as etapas de verdade — nada de etapa "de mentira"
 * por tempo. A última linha é o fim (`board` e `criados`) ou o erro (a mensagem e a etapa que quebrou).
 */

/** as etapas que o aluno vê, na ordem */
export const ETAPAS_PROGRESSO = ["planejar", "buscar", "ler", "escrever"] as const;
export type EtapaProgresso = (typeof ETAPAS_PROGRESSO)[number];

/** o aviso que o servidor manda ao COMEÇAR uma etapa (em "ler", quantos artigos estão sendo abertos) */
export type Progresso = { etapa: EtapaProgresso; artigos?: number };

/** uma linha da resposta em partes */
export type LinhaGerar =
  | { tipo: "etapa"; etapa: EtapaProgresso; artigos?: number }
  | { tipo: "fim"; board: unknown; criados: number }
  | { tipo: "erro"; error: string; etapa: string | null };

/** o tipo de conteúdo da resposta em partes; o navegador pede com `Accept` */
export const NDJSON = "application/x-ndjson";

/** o nome da etapa no card: no passo atual ("lendo 4 artigos") e depois de feito ("4 artigos lidos" vira ✓) */
export function nomeDaEtapa(p: Progresso): string {
  switch (p.etapa) {
    case "planejar": return "planejando a busca";
    case "buscar": return "buscando artigos";
    case "ler": return p.artigos ? `lendo ${p.artigos} ${p.artigos === 1 ? "artigo" : "artigos"}` : "lendo os artigos";
    case "escrever": return "escrevendo a resposta";
  }
}

/** o que o card mostra: as etapas já feitas (✓) e a atual; as que não vieram (busca fora do ar, sem artigo) não aparecem */
export function etapasDoCard(vistas: readonly Progresso[]): { nome: string; feita: boolean }[] {
  return vistas.map((p, i) => ({ nome: nomeDaEtapa(p), feita: i < vistas.length - 1 }));
}

/** uma linha recebida → o tipo certo, ou null se não for uma linha que a gente conhece */
export function lerLinha(linha: string): LinhaGerar | null {
  const t = linha.trim(); if (!t) return null;
  let o: unknown;
  try { o = JSON.parse(t); } catch { return null; }
  if (!o || typeof o !== "object") return null;
  const r = o as Record<string, unknown>;
  if (r.tipo === "etapa" && (ETAPAS_PROGRESSO as readonly string[]).includes(r.etapa as string)) {
    const n = typeof r.artigos === "number" && Number.isFinite(r.artigos) && r.artigos > 0 ? Math.floor(r.artigos) : undefined;
    return { tipo: "etapa", etapa: r.etapa as EtapaProgresso, ...(n ? { artigos: n } : {}) };
  }
  if (r.tipo === "fim" && r.board && typeof r.board === "object") return { tipo: "fim", board: r.board, criados: typeof r.criados === "number" ? r.criados : 0 };
  if (r.tipo === "erro") return { tipo: "erro", error: typeof r.error === "string" && r.error ? r.error : "Não deu agora — tente de novo.", etapa: typeof r.etapa === "string" ? r.etapa : null };
  return null;
}

/** lê a resposta em partes linha a linha; chama `aoLer` para cada linha conhecida, na ordem em que chegam */
export async function lerEmPartes(corpo: ReadableStream<Uint8Array>, aoLer: (l: LinhaGerar) => void): Promise<void> {
  const leitor = corpo.getReader();
  const dec = new TextDecoder();
  let resto = "";
  for (;;) {
    const { value, done } = await leitor.read();
    if (value) resto += dec.decode(value, { stream: !done });
    const linhas = resto.split("\n");
    resto = done ? "" : linhas.pop() ?? "";
    for (const l of linhas) { const x = lerLinha(l); if (x) aoLer(x); }
    if (done) { const x = lerLinha(resto); if (x) aoLer(x); return; }
  }
}
