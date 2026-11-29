/** lib/mercado/ligada.ts — as flags do MARKETPLACE na devnet, PURAS (sem next/server). Runtime, lidas no servidor. */
const on = (v: string | undefined) => v === "1" || v === "true";
/** comprar e criar cursos na devnet */
export const mercadoOn = (): boolean => on(process.env.MARKETPLACE_DEVNET);
/** o checkout privado com a Cloak (mainnet, dinheiro real) */
export const cloakOn = (): boolean => on(process.env.CLOAK_CHECKOUT);
