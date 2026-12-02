/**
 * As flags do neon (TRON), num arquivo LEVE. #905: o motoFisica.ts (que a home alcança pela pré-carga do
 * cyberespaço: precarga → audio → somMoto → motoFisica) só precisa de tronOn; importar do neon.ts puxava o
 * three inteiro (~650 kB) para a home. O neon.ts reexporta daqui.
 *
 * TRON_SKIN (runtime, servidor) e NEXT_PUBLIC_TRON (build, bundle do cliente) gateiam as etapas 2–5. A
 * bancada /zz-cyber/tron NÃO depende da flag (é dev). Off por padrão = mundo igual ao de hoje.
 */
export const tronOn = (): boolean => process.env.TRON_SKIN === "1";
export const tronUiOn = (): boolean => process.env.NEXT_PUBLIC_TRON === "1";
