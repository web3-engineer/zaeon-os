/**
 * lib/mercado/catalogoServidor.ts — o catálogo COMPLETO do lado do servidor, pra cobrar o preço certo de um item
 * (o navegador só manda o id): o embutido (lib/estudos/vitrine), as trilhas, as skills da casa e os cards do admin.
 * Só servidor.
 */
import type { ItemVitrine } from "@/lib/estudos/vitrine";
import { itemPagoDe } from "./catalogoPago";

async function itensDoServidor(): Promise<ItemVitrine[]> {
  const [{ QUESTS_ESQUELETOS, itemVitrineDaQuest }, { itensDasSkillsDoDisco }] = await Promise.all([
    import("@/lib/forja/catalogoQuests"), import("@/lib/estudos/vitrineSkills"),
  ]);
  const admin = await (async () => {
    try {
      const [{ prisma }, { paraUI }] = await Promise.all([import("@/src/lib/prisma"), import("@/lib/estudos/vitrineAdmin")]);
      return (await prisma.itemVitrine.findMany({ where: { ativo: true } })).map(paraUI);
    } catch {
      return [];
    }
  })();
  return [...admin, ...QUESTS_ESQUELETOS.map(itemVitrineDaQuest), ...itensDasSkillsDoDisco()];
}

export async function itemPagoNoServidor(id: string) {
  return itemPagoDe(id, await itensDoServidor());
}
