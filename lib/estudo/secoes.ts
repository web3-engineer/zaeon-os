/**
 * dez/2026: as partes de uma lição em markdown, cortadas nos títulos "## " (fora dos blocos de código). Cada parte
 * ganha, no Visor, o botãozinho de dúvida logo depois dela, para a dúvida sair de dentro do assunto.
 * Sem nenhum "## ", a lição é uma parte só (titulo null). O texto antes do 1º "## " vira uma parte sem título.
 */
export type Secao = { titulo: string | null; texto: string };

export function secoesDoMarkdown(md: string): Secao[] {
  const linhas = md.split("\n");
  const out: Secao[] = [];
  let atual: Secao = { titulo: null, texto: "" };
  let cerca: string | null = null;
  const fechar = () => { if (atual.texto.trim()) out.push({ titulo: atual.titulo, texto: atual.texto.replace(/\n+$/, "") }); };
  for (const l of linhas) {
    const c = l.match(/^\s*(```+|~~~+)/);
    if (c) cerca = cerca === null ? c[1]![0]! : cerca === c[1]![0] ? null : cerca;
    const h = cerca === null && !c ? l.match(/^##\s+(.+?)\s*#*\s*$/) : null;
    if (h) { fechar(); atual = { titulo: h[1]!.replace(/[*_`]/g, "").trim(), texto: `${l}\n` }; continue; }
    atual.texto += `${l}\n`;
  }
  fechar();
  return out;
}
