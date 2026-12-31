/**
 * lib/visual3d/cena — a DESCRIÇÃO de uma cena 3D que o gerador de estudos escreve para o fim de cada módulo.
 *
 * O modelo não escreve código: ele descreve o objeto em formas simples (esfera, caixa, cilindro, cápsula, anel, torno,
 * placa, tubo), agrupadas em PARTES com nome e explicação, em uma a três VISTAS (de fora para dentro). Um visor único,
 * montado uma vez com o motor (tools/visual3d/cenas/visor.tsx → public/visual3d/cenas/visor), desenha qualquer descrição.
 * Assim nada do que o modelo escreve roda como programa no navegador de quem abre o link, e o servidor não compila nada.
 *
 * Aqui ficam o vocabulário e o parser FECHADO: o que não é reconhecido sai, número torto vira motivo de recusa, e o que
 * passa é reescrito campo a campo (nada do objeto original segue adiante).
 */

export type V3 = [number, number, number];
export const TIPOS_DE_FORMA = ["esfera", "caixa", "cilindro", "capsula", "anel", "torno", "placa", "tubo"] as const;
export type TipoDeForma = (typeof TIPOS_DE_FORMA)[number];

export type Forma = {
  tipo: TipoDeForma;
  /** o centro da forma (x = direita, y = cima, z = para quem olha) */
  em: V3;
  /** giro em graus, em torno de x, y e z */
  gira: V3;
  /** as medidas, conforme o tipo (ver GUIA_DAS_FORMAS) */
  tam: number[];
  /** torno: [raio, altura]… · placa: [x, y]… · tubo: [x, y, z]… */
  pontos: number[][];
  cor: string;
  /** 0 = fosco, 1 = metal polido */
  brilho: number;
  /** repete a forma espelhada do outro lado (z negativo): olhos, rodas, pulmões, asas */
  espelha: boolean;
};
export type ParteDaCena = { id: string; nome: string; texto: string; vista: string; formas: Forma[] };
export type VistaDaCena = { id: string; nome: string };
export type Cena3D = { titulo: string; resumo: string; vistas: VistaDaCena[]; partes: ParteDaCena[] };

export const LIMITES = { vistas: 3, partes: 24, partesMin: 3, formasPorParte: 14, formas: 140, pontos: 40, coordenada: 60, titulo: 80, resumo: 220, nome: 60, texto: 340 } as const;

/** o que cada tipo espera em `tam` (quantos números) e em `pontos` (quantos números por ponto; 0 = não usa) */
const MOLDE: Record<TipoDeForma, { tam: number; ponto: number; pontosMin: number }> = {
  esfera: { tam: 3, ponto: 0, pontosMin: 0 },
  caixa: { tam: 3, ponto: 0, pontosMin: 0 },
  cilindro: { tam: 3, ponto: 0, pontosMin: 0 },
  capsula: { tam: 2, ponto: 0, pontosMin: 0 },
  anel: { tam: 2, ponto: 0, pontosMin: 0 },
  torno: { tam: 0, ponto: 2, pontosMin: 2 },
  placa: { tam: 1, ponto: 2, pontosMin: 3 },
  tubo: { tam: 1, ponto: 3, pontosMin: 2 },
};

/** o guia que vai no pedido ao modelo (uma linha por forma) */
export const GUIA_DAS_FORMAS = [
  `esfera   tam [raio x, raio y, raio z]            bola ou elipsoide (órgão, fruto, cabeça, gota)`,
  `caixa    tam [largura x, altura y, fundo z]      bloco (chip, placa, tijolo, gabinete)`,
  `cilindro tam [raio de cima, raio de baixo, altura]  em pé no eixo y; raio de cima 0 = cone (eixo, tronco, pino, funil)`,
  `capsula  tam [raio, comprimento do meio]         em pé no eixo y, pontas redondas (osso, bactéria, dedo, comprimido)`,
  `anel     tam [raio do anel, grossura]            deitado no plano xy (roda, rolamento, órbita, válvula)`,
  `torno    pontos [[raio, altura], …] de baixo para cima; o perfil gira em torno do eixo y (vaso, garrafa, sino, célula, corpo de peixe)`,
  `placa    pontos [[x, y], …] o contorno fechado, no plano xy; tam [grossura] (folha, asa, nadadeira, engrenagem, lâmina)`,
  `tubo     pontos [[x, y, z], …] o caminho; tam [raio] (vaso sanguíneo, fio, intestino, raiz, cano, mola)`,
].join("\n");

const ehObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const limpo = (x: unknown, max: number): string => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const ID = /^[a-z][a-z0-9-]{0,31}$/;
const COR = /^#[0-9a-f]{6}$/i;
const numero = (x: unknown, max: number = LIMITES.coordenada): number | null => (typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= max ? Math.round(x * 1000) / 1000 : null);
const trio = (x: unknown, padrao: V3, max?: number): V3 | null => {
  if (x === undefined || x === null) return padrao;
  if (!Array.isArray(x) || x.length !== 3) return null;
  const n = x.map((v) => numero(v, max));
  return n.every((v) => v !== null) ? (n as V3) : null;
};

function validarForma(bruta: unknown, onde: string, motivos: string[]): Forma | null {
  if (!ehObjeto(bruta)) { motivos.push(`${onde}: a forma não é um objeto`); return null; }
  const tipo = bruta.tipo as TipoDeForma;
  if (!TIPOS_DE_FORMA.includes(tipo)) { motivos.push(`${onde}: tipo de forma desconhecido (${limpo(bruta.tipo, 20) || "vazio"}); use ${TIPOS_DE_FORMA.join(", ")}`); return null; }
  const molde = MOLDE[tipo];
  // o giro é em graus (até duas voltas para cada lado); a posição respeita o limite de coordenada
  const em = trio(bruta.em, [0, 0, 0]), gira = trio(bruta.gira, [0, 0, 0], 720);
  if (!em) { motivos.push(`${onde}: "em" são três números, cada um entre -${LIMITES.coordenada} e ${LIMITES.coordenada}`); return null; }
  if (!gira) { motivos.push(`${onde}: "gira" são três números em graus`); return null; }
  const tamBruto = Array.isArray(bruta.tam) ? bruta.tam.map((v) => numero(v)) : [];
  if (tamBruto.length !== molde.tam || tamBruto.some((v) => v === null || v < 0)) { motivos.push(`${onde} (${tipo}): "tam" pede ${molde.tam} número(s), nenhum negativo`); return null; }
  const tam = tamBruto as number[];
  // medida zero só no raio de cima do cilindro (o cone)
  if (tam.some((v, i) => v === 0 && !(tipo === "cilindro" && i === 0))) { motivos.push(`${onde} (${tipo}): medida zero em "tam"`); return null; }
  let pontos: number[][] = [];
  if (molde.ponto) {
    const brutos = Array.isArray(bruta.pontos) ? bruta.pontos : [];
    if (brutos.length < molde.pontosMin || brutos.length > LIMITES.pontos) { motivos.push(`${onde} (${tipo}): "pontos" pede de ${molde.pontosMin} a ${LIMITES.pontos} pontos`); return null; }
    for (const p of brutos) {
      const n = Array.isArray(p) && p.length === molde.ponto ? p.map((v) => numero(v)) : null;
      if (!n || n.some((v) => v === null)) { motivos.push(`${onde} (${tipo}): cada ponto tem ${molde.ponto} números`); return null; }
      pontos.push(n as number[]);
    }
    if (tipo === "torno") {
      if (pontos.some((p) => p[0]! < 0)) { motivos.push(`${onde} (torno): raio negativo no perfil`); return null; }
      if (!pontos.some((p) => p[0]! > 0)) { motivos.push(`${onde} (torno): o perfil não tem raio`); return null; }
    }
    // pontos repetidos em seguida quebram a curva
    pontos = pontos.filter((p, i) => i === 0 || p.some((v, k) => v !== pontos[i - 1]![k]));
    if (pontos.length < molde.pontosMin) { motivos.push(`${onde} (${tipo}): pontos repetidos`); return null; }
  }
  const cor = typeof bruta.cor === "string" && COR.test(bruta.cor) ? bruta.cor.toLowerCase() : null;
  if (!cor) { motivos.push(`${onde}: "cor" é #rrggbb`); return null; }
  const brilho = typeof bruta.brilho === "number" && Number.isFinite(bruta.brilho) ? Math.min(1, Math.max(0, bruta.brilho)) : 0;
  return { tipo, em, gira, tam, pontos, cor, brilho, espelha: bruta.espelha === true };
}

/** confere a descrição que o modelo escreveu; o que passa sai reescrito e pronto para o visor */
export function validarCena3D(bruta: unknown): { ok: true; cena: Cena3D } | { ok: false; motivos: string[] } {
  const motivos: string[] = [];
  if (!ehObjeto(bruta)) return { ok: false, motivos: ["a resposta não é um objeto JSON"] };
  const titulo = limpo(bruta.titulo, LIMITES.titulo), resumo = limpo(bruta.resumo, LIMITES.resumo);
  if (!titulo) motivos.push(`falta "titulo"`);
  if (!resumo) motivos.push(`falta "resumo"`);

  const vistas: VistaDaCena[] = [];
  for (const v of Array.isArray(bruta.vistas) ? bruta.vistas.slice(0, LIMITES.vistas + 1) : []) {
    const id = ehObjeto(v) && typeof v.id === "string" && ID.test(v.id) ? v.id : "", nome = ehObjeto(v) ? limpo(v.nome, 24) : "";
    if (!id || !nome) motivos.push(`vista sem "id" (letras minúsculas, números e hífen) ou sem "nome"`);
    else if (vistas.some((x) => x.id === id)) motivos.push(`vista repetida: ${id}`);
    else vistas.push({ id, nome });
  }
  if (!vistas.length) motivos.push(`falta "vistas" (de 1 a ${LIMITES.vistas})`);
  if (vistas.length > LIMITES.vistas) motivos.push(`vistas demais (no máximo ${LIMITES.vistas})`);

  const partes: ParteDaCena[] = [];
  const brutas = Array.isArray(bruta.partes) ? bruta.partes : [];
  if (brutas.length > LIMITES.partes) motivos.push(`partes demais (no máximo ${LIMITES.partes})`);
  let total = 0;
  for (const [i, p] of brutas.slice(0, LIMITES.partes).entries()) {
    if (!ehObjeto(p)) { motivos.push(`parte ${i + 1}: não é um objeto`); continue; }
    const id = typeof p.id === "string" && ID.test(p.id) ? p.id : "", onde = `parte "${id || i + 1}"`;
    const nome = limpo(p.nome, LIMITES.nome), texto = limpo(p.texto, LIMITES.texto);
    if (!id) { motivos.push(`${onde}: "id" em letras minúsculas, números e hífen`); continue; }
    if (partes.some((x) => x.id === id)) { motivos.push(`${onde}: id repetido`); continue; }
    if (!nome || !texto) { motivos.push(`${onde}: falta "nome" ou "texto"`); continue; }
    if (!vistas.some((v) => v.id === p.vista)) { motivos.push(`${onde}: a vista "${limpo(p.vista, 32)}" não existe`); continue; }
    const fb = Array.isArray(p.formas) ? p.formas : [];
    if (!fb.length || fb.length > LIMITES.formasPorParte) { motivos.push(`${onde}: de 1 a ${LIMITES.formasPorParte} formas`); continue; }
    const formas = fb.map((f, k) => validarForma(f, `${onde}, forma ${k + 1}`, motivos)).filter((f): f is Forma => !!f);
    if (formas.length !== fb.length) continue;
    total += formas.reduce((n, f) => n + (f.espelha ? 2 : 1), 0);
    partes.push({ id, nome, texto, vista: p.vista as string, formas });
  }
  if (partes.length < LIMITES.partesMin && !motivos.length) motivos.push(`poucas partes (no mínimo ${LIMITES.partesMin})`);
  if (total > LIMITES.formas) motivos.push(`formas demais no total (${total}; no máximo ${LIMITES.formas})`);
  for (const v of vistas) if (!partes.some((p) => p.vista === v.id) && !motivos.length) motivos.push(`a vista "${v.id}" ficou sem partes`);
  if (motivos.length) return { ok: false, motivos: [...new Set(motivos)].slice(0, 12) };
  return { ok: true, cena: { titulo, resumo, vistas, partes } };
}
