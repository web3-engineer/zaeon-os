/** flag runtime do estudo como artefato: ligada só com ESTUDO_ARTEFATO=1 (servidor) */
export const estudoArtefatoOn = (env: Record<string, string | undefined> = process.env): boolean => env.ESTUDO_ARTEFATO === "1";
