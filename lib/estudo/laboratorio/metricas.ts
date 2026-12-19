/** As MÉTRICAS de uma lição gerada (PURO) — o que o relatório compara entre o gerador de prod e o novo. */
export type Metricas = {
  palavras: number; secoes: number; esquemas: number; tabelas: number; formulas: number; blocosCodigo: number;
  citacoes: number; referencias: number; exercicios: number; links: number;
};

const semCodigo = (md: string) => md.replace(/```[\s\S]*?```/g, " ");

export function metricas(md: string): Metricas {
  const texto = md ?? "";
  const corpo = semCodigo(texto);
  const blocos = [...texto.matchAll(/```(\w*)/g)].filter((_, i) => i % 2 === 0).map((m) => m[1]);
  const refs = /^##\s+Refer[êe]ncias\s*$([\s\S]*?)(?=^##\s|$(?![\s\S]))/im.exec(texto)?.[1] ?? "";
  const pratique = /^##\s+Pratique\b[^\n]*$([\s\S]*?)(?=^##\s|$(?![\s\S]))/im.exec(texto)?.[1] ?? "";
  const citadas = new Set<number>();
  for (const m of corpo.replace(/^##\s+(Refer[êe]ncias|Para ir além)[\s\S]*/im, "").matchAll(/\[(\d+(?:\s*[-–,]\s*\d+)*)\]/g)) {
    for (const p of m[1]!.split(/\s*,\s*/)) {
      const [a, b] = p.split(/\s*[-–]\s*/).map(Number);
      for (let n = a!; n <= (b ?? a!) && n - a! < 50; n++) citadas.add(n);
    }
  }
  return {
    palavras: corpo.replace(/[#>*_`|\-]/g, " ").split(/\s+/).filter((w) => /\p{L}/u.test(w)).length,
    secoes: (texto.match(/^##\s/gm) ?? []).length,
    esquemas: blocos.filter((l) => l === "mermaid").length,
    tabelas: (corpo.match(/^\s*\|?\s*:?-{3,}/gm) ?? []).length,
    formulas: (corpo.match(/\$\$[\s\S]+?\$\$/g) ?? []).length + (corpo.replace(/\$\$[\s\S]+?\$\$/g, "").match(/\$[^$\n]+\$/g) ?? []).length,
    blocosCodigo: blocos.filter((l) => l !== "mermaid").length,
    citacoes: citadas.size,
    referencias: (refs.match(/^\s*(\d+\.|\[\d+\]|-)\s/gm) ?? []).length,
    exercicios: Math.max((pratique.match(/<details>/g) ?? []).length, (pratique.match(/^\s*\d+[.)]\s/gm) ?? []).length),
    links: (texto.match(/\]\(https?:\/\//g) ?? []).length,
  };
}

export function somar(ms: Metricas[]): Metricas {
  const z: Metricas = { palavras: 0, secoes: 0, esquemas: 0, tabelas: 0, formulas: 0, blocosCodigo: 0, citacoes: 0, referencias: 0, exercicios: 0, links: 0 };
  for (const m of ms) for (const k of Object.keys(z) as (keyof Metricas)[]) z[k] += m[k];
  return z;
}
