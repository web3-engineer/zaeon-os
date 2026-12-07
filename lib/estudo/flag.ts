import { mercadoCompleto } from "@/lib/mercado/flags";

/** flag runtime do estudo como artefato: ligada só com ESTUDO_ARTEFATO=1 (servidor) */
export const estudoArtefatoOn = (env: Record<string, string | undefined> = process.env): boolean => env.ESTUDO_ARTEFATO === "1";

/** flag runtime do estudo revisado que vira curso: ESTUDO_CURSO=1 + ESTUDO_ARTEFATO=1 + marketplace completo */
export const estudoCursoOn = (env: Record<string, string | undefined> = process.env): boolean =>
  env.ESTUDO_CURSO === "1" && estudoArtefatoOn(env) && mercadoCompleto();
