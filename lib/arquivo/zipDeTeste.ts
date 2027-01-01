/** Só para os testes: monta os bytes de um ZIP (só a lista e o registro do fim; o conteúdo é enchimento). */
export type ItemDeTeste = { nome: string | Uint8Array; tam?: number; comp?: number; marcas?: number; data?: number; hora?: number; extra?: Uint8Array };
const le = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => Math.floor(n / 2 ** (8 * i)) % 256);
export function zipDeTeste(itens: ItemDeTeste[], o: { comentario?: string; enchimento?: number; declarar?: number } = {}): Uint8Array {
  const antes = new Array<number>(o.enchimento ?? 10).fill(7), lista: number[] = [];
  for (const it of itens) {
    const nome = typeof it.nome === "string" ? new TextEncoder().encode(it.nome) : it.nome, extra = it.extra ?? new Uint8Array(0);
    lista.push(...le(0x02014b50, 4), ...le(20, 2), ...le(20, 2), ...le(it.marcas ?? 0x800, 2), ...le(8, 2), ...le(it.hora ?? ((14 << 11) | (30 << 5)), 2), ...le(it.data ?? (((2026 - 1980) << 9) | (12 << 5) | 31), 2),
      ...le(0, 4), ...le(it.comp ?? 5, 4), ...le(it.tam ?? 10, 4), ...le(nome.length, 2), ...le(extra.length, 2), ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(0, 4), ...nome, ...extra);
  }
  const com = new TextEncoder().encode(o.comentario ?? "");
  const fim = [...le(0x06054b50, 4), ...le(0, 2), ...le(0, 2), ...le(o.declarar ?? itens.length, 2), ...le(o.declarar ?? itens.length, 2), ...le(lista.length, 4), ...le(antes.length, 4), ...le(com.length, 2), ...com];
  return new Uint8Array([...antes, ...lista, ...fim]);
}
export const leitorDe = (b: Uint8Array) => async (a: number, z: number) => b.slice(Math.max(0, a), Math.min(b.length, z));
