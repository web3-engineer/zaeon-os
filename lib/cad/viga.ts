/** ESFORÇO NUMA VIGA (PURO): tensão máxima, flecha e coeficiente de segurança pelas fórmulas fechadas da resistência dos materiais.
 *  NÃO é elementos finitos: vale para viga reta, seção constante, material elástico e carga pequena. Para peça de forma livre, o
 *  resultado é só uma primeira estimativa. Unidades: mm, N, MPa (N/mm²). */
export type Secao = { tipo: "retangular"; largura: number; altura: number } | { tipo: "circular"; diametro: number } | { tipo: "tubo"; externo: number; interno: number };
export type Apoio = "engastada" | "biapoiada";
export type Carga = { tipo: "pontual"; forca: number } | { tipo: "distribuida"; /** N por mm */ porMm: number };
export type Material = { nome: string; /** módulo de elasticidade, MPa */ e: number; /** limite de escoamento, MPa */ escoamento: number };
export const MATERIAIS: Record<string, Material> = {
  aco: { nome: "aço carbono (A36)", e: 200_000, escoamento: 250 }, inox: { nome: "aço inox 304", e: 193_000, escoamento: 215 },
  aluminio: { nome: "alumínio 6061-T6", e: 69_000, escoamento: 276 }, pla: { nome: "PLA impresso", e: 3_500, escoamento: 50 },
  abs: { nome: "ABS", e: 2_300, escoamento: 40 }, madeira: { nome: "pinho (ao longo das fibras)", e: 9_000, escoamento: 40 },
};
/** momento de inércia (mm⁴) e distância da fibra mais afastada (mm) */
export function propriedades(s: Secao): { inercia: number; c: number; area: number } | null {
  if (s.tipo === "retangular") return s.largura > 0 && s.altura > 0 ? { inercia: s.largura * s.altura ** 3 / 12, c: s.altura / 2, area: s.largura * s.altura } : null;
  if (s.tipo === "circular") return s.diametro > 0 ? { inercia: Math.PI * s.diametro ** 4 / 64, c: s.diametro / 2, area: Math.PI * s.diametro ** 2 / 4 } : null;
  return s.externo > s.interno && s.interno >= 0 ? { inercia: Math.PI * (s.externo ** 4 - s.interno ** 4) / 64, c: s.externo / 2, area: Math.PI * (s.externo ** 2 - s.interno ** 2) / 4 } : null;
}
export type Resultado = { momento: number; tensao: number; flecha: number; seguranca: number; onde: string; leitura: string };
/** carga pontual: na ponta (engastada) ou no meio do vão (biapoiada). Distribuída: no vão inteiro. */
export function calcularViga(o: { apoio: Apoio; vao: number; secao: Secao; carga: Carga; material: Material }): Resultado | { erro: string } {
  const p = propriedades(o.secao); if (!p) return { erro: "seção inválida" };
  if (!(o.vao > 0)) return { erro: "vão inválido" };
  const L = o.vao, EI = o.material.e * p.inercia; let M: number, f: number;
  if (o.carga.tipo === "pontual") { const F = Math.abs(o.carga.forca); if (!F) return { erro: "carga zero" }; [M, f] = o.apoio === "engastada" ? [F * L, F * L ** 3 / (3 * EI)] : [F * L / 4, F * L ** 3 / (48 * EI)]; }
  else { const w = Math.abs(o.carga.porMm); if (!w) return { erro: "carga zero" }; [M, f] = o.apoio === "engastada" ? [w * L ** 2 / 2, w * L ** 4 / (8 * EI)] : [w * L ** 2 / 8, 5 * w * L ** 4 / (384 * EI)]; }
  const tensao = M * p.c / p.inercia, seguranca = o.material.escoamento / tensao;
  const juizo = seguranca < 1 ? "A peça escoa (deforma de vez) com esta carga." : seguranca < 1.5 ? "Passa raspando: margem pequena demais para uso real." : seguranca < 3 ? "Aguenta, com margem comum para carga parada e bem conhecida." : "Aguenta com folga.";
  const flechaRel = L / f;
  return { momento: M, tensao, flecha: f, seguranca, onde: o.apoio === "engastada" ? "no engaste" : "no meio do vão",
    leitura: `${juizo} A flecha é ${flechaRel < 250 ? "grande" : "pequena"} para o vão (vão/${Math.round(flechaRel)}). Conta de viga reta, não é análise por elementos finitos.` };
}
