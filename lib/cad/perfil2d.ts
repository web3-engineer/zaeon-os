/** PERFIL DE CORTE 2D (PURO): uma chapa com furos e rasgos vira DXF (para laser ou jato d'água) e uma folha de desenho em SVG
 *  com cotas e legenda. Medidas em milímetros. O DXF é o formato R12 em texto, que todo programa de corte abre. */
export type Ponto = [number, number];
export type Forma =
  | { tipo: "retangulo"; x: number; y: number; largura: number; altura: number; raio?: number }
  | { tipo: "circulo"; cx: number; cy: number; diametro: number }
  | { tipo: "poligono"; pontos: Ponto[] };
export type Perfil = { nome: string; espessura?: number; material?: string; contorno: Forma; cortes: Forma[] };

/** chapa retangular com furos: o caso mais comum */
export function chapaComFuros(o: { nome: string; largura: number; altura: number; raio?: number; espessura?: number; material?: string; furos?: { x: number; y: number; diametro: number }[] }): Perfil {
  return { nome: o.nome, espessura: o.espessura, material: o.material, contorno: { tipo: "retangulo", x: 0, y: 0, largura: o.largura, altura: o.altura, raio: o.raio }, cortes: (o.furos ?? []).map((f) => ({ tipo: "circulo" as const, cx: f.x, cy: f.y, diametro: f.diametro })) };
}
export type Caixa = { x0: number; y0: number; x1: number; y1: number };
export function caixaDa(f: Forma): Caixa {
  if (f.tipo === "retangulo") return { x0: f.x, y0: f.y, x1: f.x + f.largura, y1: f.y + f.altura };
  if (f.tipo === "circulo") return { x0: f.cx - f.diametro / 2, y0: f.cy - f.diametro / 2, x1: f.cx + f.diametro / 2, y1: f.cy + f.diametro / 2 };
  const xs = f.pontos.map((p) => p[0]), ys = f.pontos.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
const ok = (n: number) => Number.isFinite(n);
/** o que impede o corte: medida inválida, furo fora da chapa ou perto demais da borda (menos que a espessura) */
export function conferirPerfil(p: Perfil): string[] {
  const erros: string[] = [], c = caixaDa(p.contorno);
  const valida = (f: Forma) => f.tipo === "retangulo" ? ok(f.x) && ok(f.y) && f.largura > 0 && f.altura > 0 && (f.raio ?? 0) >= 0 && (f.raio ?? 0) * 2 <= Math.min(f.largura, f.altura) : f.tipo === "circulo" ? ok(f.cx) && ok(f.cy) && f.diametro > 0 : f.pontos.length >= 3 && f.pontos.every((q) => ok(q[0]) && ok(q[1]));
  if (!valida(p.contorno)) erros.push("O contorno tem medida inválida.");
  p.cortes.forEach((f, i) => {
    if (!valida(f)) { erros.push(`O corte ${i + 1} tem medida inválida.`); return; }
    const b = caixaDa(f), folga = Math.min(b.x0 - c.x0, b.y0 - c.y0, c.x1 - b.x1, c.y1 - b.y1);
    if (folga < 0) erros.push(`O corte ${i + 1} sai da chapa.`);
    else if (p.espessura && folga < p.espessura) erros.push(`O corte ${i + 1} fica a ${Number(folga.toFixed(2))} mm da borda, menos que a espessura (${p.espessura} mm).`);
  });
  return erros;
}
const n = (v: number) => String(Number(v.toFixed(4)));
function entidades(f: Forma, camada: string): string[] {
  const linha = (a: Ponto, b: Ponto) => ["0", "LINE", "8", camada, "10", n(a[0]), "20", n(a[1]), "11", n(b[0]), "21", n(b[1])];
  const arco = (cx: number, cy: number, r: number, de: number, ate: number) => ["0", "ARC", "8", camada, "10", n(cx), "20", n(cy), "40", n(r), "50", n(de), "51", n(ate)];
  if (f.tipo === "circulo") return ["0", "CIRCLE", "8", camada, "10", n(f.cx), "20", n(f.cy), "40", n(f.diametro / 2)];
  if (f.tipo === "poligono") return f.pontos.flatMap((p, i) => linha(p, f.pontos[(i + 1) % f.pontos.length]));
  const { x, y, largura: w, altura: h } = f, r = f.raio ?? 0;
  if (!r) return [linha([x, y], [x + w, y]), linha([x + w, y], [x + w, y + h]), linha([x + w, y + h], [x, y + h]), linha([x, y + h], [x, y])].flat();
  return [linha([x + r, y], [x + w - r, y]), arco(x + w - r, y + r, r, 270, 360), linha([x + w, y + r], [x + w, y + h - r]), arco(x + w - r, y + h - r, r, 0, 90), linha([x + w - r, y + h], [x + r, y + h]), arco(x + r, y + h - r, r, 90, 180), linha([x, y + h - r], [x, y + r]), arco(x + r, y + r, r, 180, 270)].flat();
}
/** DXF R12 com duas camadas: CONTORNO (corte de fora) e CORTES (furos e rasgos) */
export function perfilEmDxf(p: Perfil): string {
  return ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...entidades(p.contorno, "CONTORNO"), ...p.cortes.flatMap((c) => entidades(c, "CORTES")), "0", "ENDSEC", "0", "EOF", ""].join("\n");
}
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
function caminho(f: Forma, vy: (y: number) => number): string {
  if (f.tipo === "circulo") return `<circle cx="${n(f.cx)}" cy="${n(vy(f.cy))}" r="${n(f.diametro / 2)}"/>`;
  if (f.tipo === "poligono") return `<polygon points="${f.pontos.map((q) => `${n(q[0])},${n(vy(q[1]))}`).join(" ")}"/>`;
  return `<rect x="${n(f.x)}" y="${n(vy(f.y + f.altura))}" width="${n(f.largura)}" height="${n(f.altura)}"${f.raio ? ` rx="${n(f.raio)}"` : ""}/>`;
}
/** FOLHA DE DESENHO em SVG (A4 deitado, 297 × 210 mm): a vista de cima em escala, cotas gerais, lista de furos e legenda */
export function folhaDeDesenho(p: Perfil, o: { autor?: string; data?: string } = {}): string {
  const c = caixaDa(p.contorno), w = c.x1 - c.x0, h = c.y1 - c.y0;
  const escala = [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02].find((e) => w * e <= 200 && h * e <= 120) ?? 0.01;
  const ox = 30 + (200 - w * escala) / 2, oy = 25 + (120 - h * escala) / 2;
  const vy = (y: number) => c.y1 - (y - c.y0) + 0; // SVG cresce para baixo
  const furos = p.cortes.filter((f): f is Extract<Forma, { tipo: "circulo" }> => f.tipo === "circulo");
  const porDiametro = new Map<number, number>(); for (const f of furos) porDiametro.set(f.diametro, (porDiametro.get(f.diametro) ?? 0) + 1);
  const nota = [...porDiametro].sort((a, b) => a[0] - b[0]).map(([d, q]) => `${q}× Ø${n(d)}`).join("   ");
  const escTxt = escala >= 1 ? `${escala}:1` : `1:${Math.round(1 / escala)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 297 210" width="297mm" height="210mm" font-family="Helvetica,Arial,sans-serif" font-size="3.2" fill="none" stroke="#111" stroke-width="0.25">
<rect x="5" y="5" width="287" height="200" stroke-width="0.5"/>
<g transform="translate(${n(ox)} ${n(oy)}) scale(${escala}) translate(${n(-c.x0)} ${n(-c.y0)})" stroke-width="${n(0.5 / escala)}">${caminho(p.contorno, vy)}<g stroke-width="${n(0.35 / escala)}">${p.cortes.map((f) => caminho(f, vy)).join("")}</g></g>
<g stroke-width="0.18"><path d="M${n(ox)} ${n(oy + h * escala + 8)}H${n(ox + w * escala)}M${n(ox)} ${n(oy + h * escala + 2)}v8M${n(ox + w * escala)} ${n(oy + h * escala + 2)}v8"/><path d="M${n(ox - 8)} ${n(oy)}V${n(oy + h * escala)}M${n(ox - 10)} ${n(oy)}h8M${n(ox - 10)} ${n(oy + h * escala)}h8"/></g>
<g fill="#111" stroke="none"><text x="${n(ox + (w * escala) / 2)}" y="${n(oy + h * escala + 7)}" text-anchor="middle">${n(w)}</text><text x="${n(ox - 9.5)}" y="${n(oy + (h * escala) / 2)}" text-anchor="middle" transform="rotate(-90 ${n(ox - 9.5)} ${n(oy + (h * escala) / 2)})">${n(h)}</text>${nota ? `<text x="30" y="160">Furos: ${esc(nota)}</text>` : ""}<text x="30" y="166">Medidas em milímetros. Vista de cima.</text></g>
<g><rect x="172" y="170" width="120" height="35"/><path d="M172 182h120M172 194h120M232 182v23"/></g>
<g fill="#111" stroke="none"><text x="175" y="178" font-size="5" font-weight="700">${esc(p.nome)}</text><text x="175" y="190">Material: ${esc(p.material ?? "a definir")}</text><text x="235" y="190">Espessura: ${p.espessura ? `${n(p.espessura)} mm` : "a definir"}</text><text x="175" y="201">Escala ${escTxt}${o.autor ? `   ${esc(o.autor)}` : ""}</text><text x="235" y="201">${esc(o.data ?? "")}</text></g>
</svg>
`;
}
