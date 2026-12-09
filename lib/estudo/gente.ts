/**
 * lib/estudo/gente.ts — QUEM está no estudo (o dono + os membros), para as fotos do cabeçalho da Sala e o chat direto.
 * PURO. O canal de presença do estudo (`presence-estudo-<id>`) diz quem está com o estudo aberto agora; o `user_info`
 * da presença leva só o NOME (a foto inteira em data:image passava do limite do Pusher, #468) — as fotos vêm daqui.
 */
import type { Papel } from "@/lib/cartolina/access";

export type GenteEstudo = { userId: string; nome: string; imagem: string | null; papel: Papel };

export const canalDoEstudo = (estudoId: string) => `presence-estudo-${estudoId}`;

/** `presence-estudo-<id>` → id; qualquer outro nome → null */
export function estudoDoCanal(nome: string): string | null {
  const m = /^presence-estudo-([a-f0-9]{24})$/i.exec(nome ?? "");
  return m ? m[1]! : null;
}

const PAPEIS_DE_MEMBRO = new Set<Papel>(["editor", "leitor"]);

/** o dono primeiro, depois os membros pelo nome; membro com papel que não existe fica de fora */
export function montarGente(
  ownerId: string,
  membros: readonly { userId: string; papel: string }[],
  usuarios: readonly { id: string; name: string | null; image: string | null }[],
): GenteEstudo[] {
  const u = new Map(usuarios.map((x) => [x.id, x]));
  const pessoa = (userId: string, papel: Papel): GenteEstudo => ({ userId, nome: u.get(userId)?.name || "Alguém", imagem: u.get(userId)?.image ?? null, papel });
  const vistos = new Set([ownerId]);
  const outros: GenteEstudo[] = [];
  for (const m of membros) {
    if (vistos.has(m.userId) || !PAPEIS_DE_MEMBRO.has(m.papel as Papel)) continue;
    vistos.add(m.userId);
    outros.push(pessoa(m.userId, m.papel as Papel));
  }
  outros.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return [pessoa(ownerId, "dono"), ...outros];
}
