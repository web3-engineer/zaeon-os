/**
 * lib/anatomia/recorte — quais peças a LIÇÃO mostra quando a estrutura é o crânio. PURO.
 * No atlas, "skull" traz os dois olhos por dentro e o hioide (que fica no pescoço), e deixa os dentes de fora. Para estudar,
 * o crânio são os 22 ossos com os dentes no lugar. Os lacrimais e as conchas nasais inferiores são ossos que o atlas arquiva
 * noutro sistema (sensorial e respiratório): `sistemaNaLicao` os devolve ao esqueleto, para virem juntos e na cor de osso. As outras estruturas ficam como o atlas as define.
 */
import type { Atlas, Parte } from "@/lib/anatomia/atlas";

export const CRANIO = "FMA46565";

export const sistemaNaLicao = (p: Pick<Parte, "name" | "system">): string =>
  /\b(lacrimal bone|inferior nasal concha)$/i.test(p.name) ? "skeletal" : p.system;

export function pecasDaLicao(atlas: Pick<Atlas, "parts">, conceitoId: string | undefined, elementos: readonly string[]): string[] {
  if (conceitoId !== CRANIO) return [...elementos];
  const doConceito = new Set(elementos);
  return atlas.parts
    .filter((p) => (doConceito.has(p.id) && sistemaNaLicao(p) === "skeletal" && !/hyoid/i.test(p.name)) || (p.system === "skeletal" && /\btooth$/i.test(p.name)))
    .map((p) => p.id);
}
