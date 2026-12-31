/**
 * O CAMINHO DA PESQUISA (PURO): o que a pesquisa tentou, o que seguiu e onde bateu num beco, em forma de árvore.
 * É montado do que o motor já sabe ao terminar (as buscas planejadas, o que cada catálogo devolveu, o que o filtro
 * tirou, o que foi lido inteiro e quantas citações caíram na conferência) e guardado junto da sessão, em
 * `thread.caminho`. Não chama modelo: é o registro das decisões, não uma opinião sobre elas.
 */
export type Estado = "seguiu" | "parcial" | "beco";
export type No = { titulo: string; detalhe?: string; estado: Estado; filhos?: No[] };

export type DadosDoCaminho = {
  pergunta: string;
  buscas: string[];
  area?: string | null;
  catalogos: { source: string; count: number; status: string }[];
  achados: number;
  /** títulos que o filtro de relevância tirou */
  foraDoAssunto: string[];
  /** quantos ficaram além do limite de leitura */
  semLeitura: number;
  limiteDeLeitura: number;
  lidos: { titulo: string; texto: "inteiro" | "resumo" | "nada" }[];
  /** quando as bases não deram nada e a resposta veio de outro lugar */
  semFontes?: string | null;
  citacoes?: { tentadas: number; confirmadas: number; caidas: number };
};

const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
const corta = (t: string, max = 110) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);

export function montarCaminho(d: DadosDoCaminho): No {
  const catalogos: No[] = d.catalogos.map((c) => ({
    titulo: c.source,
    detalhe: c.status === "ok" ? (c.count ? n(c.count, "trabalho", "trabalhos") : "Respondeu, mas sem nada para esta busca")
      : c.status === "rate_limited" ? "Recusou por excesso de pedidos" : "Fora do ar na hora da busca",
    estado: c.status === "ok" && c.count ? "seguiu" : "beco",
  }));
  const filhos: No[] = [
    { titulo: "Buscas planejadas", detalhe: `${d.buscas.map((b) => `“${corta(b, 70)}”`).join("; ")}${d.area ? `. Área: ${d.area}` : ""}`, estado: d.buscas.length ? "seguiu" : "beco" },
    { titulo: "Catálogos consultados", detalhe: `${n(d.achados, "trabalho achado", "trabalhos achados")} ao todo`, estado: catalogos.some((c) => c.estado === "seguiu") ? (catalogos.every((c) => c.estado === "seguiu") ? "seguiu" : "parcial") : "beco", filhos: catalogos },
  ];
  if (d.foraDoAssunto.length) filhos.push({
    titulo: "Tirados por não falarem do assunto", detalhe: `${n(d.foraDoAssunto.length, "trabalho", "trabalhos")} sem nenhuma palavra da pergunta no título, no resumo ou nas palavras-chave`, estado: "beco",
    filhos: d.foraDoAssunto.slice(0, 12).map((t) => ({ titulo: corta(t), estado: "beco" as const })),
  });
  if (d.lidos.length) {
    const inteiros = d.lidos.filter((l) => l.texto === "inteiro").length;
    filhos.push({
      titulo: "Leitura", detalhe: `${n(inteiros, "lido inteiro", "lidos inteiros")} de ${d.lidos.length}${d.semLeitura > 0 ? `. ${n(d.semLeitura, "ficou", "ficaram")} sem leitura: o limite desta pesquisa é ${d.limiteDeLeitura}` : ""}`,
      estado: inteiros === d.lidos.length ? "seguiu" : inteiros || d.lidos.some((l) => l.texto === "resumo") ? "parcial" : "beco",
      filhos: d.lidos.map((l) => ({ titulo: corta(l.titulo), detalhe: l.texto === "inteiro" ? "Texto inteiro" : l.texto === "resumo" ? "Só o resumo: o texto não é aberto" : "Sem texto nem resumo", estado: l.texto === "inteiro" ? "seguiu" as const : l.texto === "resumo" ? "parcial" as const : "beco" as const })),
    });
  }
  if (d.semFontes) filhos.push({ titulo: "Sem trabalhos para ler", detalhe: d.semFontes === "web" ? "A resposta veio de uma busca na internet, não de artigo indexado" : "A resposta veio do que o modelo já sabia, sem fonte para conferir", estado: "beco" });
  if (d.citacoes) filhos.push({
    titulo: "Conferência das citações",
    detalhe: `${n(d.citacoes.confirmadas, "trecho achado", "trechos achados")} no texto de ${d.citacoes.tentadas}${d.citacoes.caidas ? `. ${n(d.citacoes.caidas, "caiu", "caíram")}: o trecho citado não estava na fonte` : ""}`,
    estado: !d.citacoes.tentadas || !d.citacoes.confirmadas ? "beco" : d.citacoes.caidas ? "parcial" : "seguiu",
  });
  const becos = contar({ titulo: "", estado: "seguiu", filhos }).becos;
  return { titulo: corta(d.pergunta, 160), detalhe: becos ? n(becos, "beco no caminho", "becos no caminho") : "Nenhum beco no caminho", estado: filhos.some((f) => f.estado !== "seguiu") ? "parcial" : "seguiu", filhos };
}

/** quantas folhas seguiram e quantas deram em beco (os nós com filhos não contam: quem conta são os filhos) */
export function contar(no: No): { seguiram: number; becos: number } {
  if (!no.filhos?.length) return { seguiram: no.estado === "beco" ? 0 : 1, becos: no.estado === "beco" ? 1 : 0 };
  return no.filhos.map(contar).reduce((a, b) => ({ seguiram: a.seguiram + b.seguiram, becos: a.becos + b.becos }), { seguiram: 0, becos: 0 });
}

/** o que vem do banco pode não ser um caminho: só aceita a forma certa, até 4 níveis */
export function lerCaminho(v: unknown, nivel = 0): No | null {
  if (!v || typeof v !== "object" || nivel > 4) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.titulo !== "string" || !["seguiu", "parcial", "beco"].includes(o.estado as string)) return null;
  const filhos = Array.isArray(o.filhos) ? o.filhos.map((f) => lerCaminho(f, nivel + 1)).filter((f): f is No => !!f).slice(0, 60) : undefined;
  return { titulo: o.titulo.slice(0, 300), detalhe: typeof o.detalhe === "string" ? o.detalhe.slice(0, 600) : undefined, estado: o.estado as Estado, ...(filhos?.length ? { filhos } : {}) };
}
