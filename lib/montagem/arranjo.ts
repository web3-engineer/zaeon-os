/**
 * lib/montagem/arranjo — onde cada peça fica na bancada e por onde passa cada fio. PURO (o componente mede as peças no
 * navegador e chama isto). A regra é a de uma bancada arrumada: a placa embaixo, no meio; as outras peças em fileiras em
 * cima dela, na ordem dos pinos da placa em que se ligam, para os fios cruzarem pouco.
 */
import { PLACAS, lugarDoPino } from "./catalogo";
import { rotuloDaPeca, type DadosDaMontagem } from "./tipos";

export type Medida = { largura: number; altura: number };
export type Arranjo = { largura: number; altura: number; lugares: Record<string, { x: number; y: number }> };

const VAO = 26, ENTRE_FILEIRAS = 96, MARGEM = 40, /** altura do nome embaixo de cada peça */ NOME = 22, /** largura de uma letra do nome */ LETRA = 6.7;
const POTENCIA = /^(GND|VSS|5V|3\.3V|3V3|VCC|VIN|VDD|V\+)/i;

export function arrumar(d: DadosDaMontagem, medidas: Record<string, Medida>): Arranjo {
  const placas = d.pecas.filter((p) => PLACAS.has(p.tipo)), outras = d.pecas.filter((p) => !PLACAS.has(p.tipo));
  // a vaga de cada peça: a largura dela ou a do nome, a que for maior (os nomes não se cobrem)
  const vaga = new Map(d.pecas.map((p) => [p.id, Math.max(medidas[p.id]!.largura, rotuloDaPeca(p).length * LETRA + 10)]));
  const larguraDe = (ids: readonly string[]) => ids.reduce((s, id) => s + vaga.get(id)!, 0) + VAO * Math.max(0, ids.length - 1);

  // a ordem: pelo pino de SINAL da placa em que a peça se liga; quem só chega à placa por outra peça (o LED, pelo
  // resistor) fica ao lado dela; terra e alimentação só decidem o lugar de quem não tem mais nada
  const naPlaca = new Map<string, number>();
  const xNaPlaca = (ponta: string, potencia: boolean): number | undefined => {
    const [id, pino = ""] = ponta.split(":"), i = placas.findIndex((p) => p.id === id);
    if (i < 0 || POTENCIA.test(pino) !== potencia) return undefined;
    return larguraDe(placas.slice(0, i).map((p) => p.id)) + (i ? VAO : 0) + (lugarDoPino(placas[i]!.tipo, pino)?.x ?? 0);
  };
  const ehPlaca = (id: string) => placas.some((p) => p.id === id);
  for (const passo of ["sinal", "vizinha", "potencia", "vizinha"] as const) for (const l of d.ligacoes) for (const [a, b] of [[l.de, l.para], [l.para, l.de]] as const) {
    const id = a.split(":")[0]!, outra = b.split(":")[0]!;
    if (ehPlaca(id) || naPlaca.has(id)) continue;
    const x = passo === "vizinha" ? (naPlaca.has(outra) ? naPlaca.get(outra)! + 0.5 : undefined) : xNaPlaca(b, passo === "potencia");
    if (x !== undefined) naPlaca.set(id, x);
  }
  const ordem = outras.map((p, i) => ({ id: p.id, x: naPlaca.get(p.id) ?? 1e6 + i })).sort((a, b) => a.x - b.x).map((p) => p.id);

  // fileiras: cabem numa largura de bancada que não passa muito da placa
  const teto = Math.max(larguraDe(placas.map((p) => p.id)) * 1.7, 560);
  const fileiras: string[][] = [];
  for (const id of ordem) {
    const f = fileiras[fileiras.length - 1];
    if (f && larguraDe([...f, id]) <= teto) f.push(id); else fileiras.push([id]);
  }
  const todas = [...fileiras, placas.map((p) => p.id)].filter((f) => f.length);
  const largura = Math.max(...todas.map(larguraDe)) + 2 * MARGEM;
  const lugares: Arranjo["lugares"] = {};
  let y = MARGEM;
  for (const f of todas) {
    // o nome fica em CIMA das peças (os fios saem por baixo) e embaixo da placa (os fios chegam por cima)
    const alto = Math.max(...f.map((id) => medidas[id]!.altura)), topo = ehPlaca(f[0]!) ? 0 : NOME;
    let x = (largura - larguraDe(f)) / 2;
    // as peças da fileira assentam pela base (os pinos, quase sempre embaixo, ficam alinhados), cada uma no meio da vaga
    for (const id of f) { lugares[id] = { x: Math.round(x + (vaga.get(id)! - medidas[id]!.largura) / 2), y: Math.round(y + topo + alto - medidas[id]!.altura) }; x += vaga.get(id)! + VAO; }
    y += alto + NOME + ENTRE_FILEIRAS;
  }
  return { largura: Math.round(largura), altura: Math.round(y - ENTRE_FILEIRAS + MARGEM), lugares };
}

/** o fio entre dois pontos: sai e chega na vertical, com a barriga proporcional à distância; fios vizinhos não se cobrem */
export function fio(a: { x: number; y: number }, b: { x: number; y: number }, i = 0): string {
  const dy = b.y - a.y, s = dy >= 0 ? 1 : -1, puxa = Math.max(34, Math.abs(dy) * 0.45) + (i % 4) * 7;
  // pinos na mesma altura (duas peças da mesma fileira): o fio faz um arco por baixo
  if (Math.abs(dy) < 12) { const fundo = Math.max(a.y, b.y) + 30 + (i % 4) * 8; return `M${a.x} ${a.y}C${a.x} ${fundo} ${b.x} ${fundo} ${b.x} ${b.y}`; }
  return `M${a.x} ${a.y}C${a.x} ${a.y + s * puxa} ${b.x} ${b.y - s * puxa} ${b.x} ${b.y}`;
}
