/**
 * O ciclo das cenas do topo da landing (components/sub/hero-aquario.module.css). As cenas foram desenhadas para
 * 83 s; o ciclo ficou mais curto para a página ser mais dinâmica, e quem lê o relógio em código (o buraco negro, as
 * partículas do DNA, o véu de caracteres) usa estas contas para acompanhar.
 */
export const CICLO_S = 54;
export const CICLO_MS = CICLO_S * 1000;
const ORIGINAL_MS = 83000;
/** quanto mais rápido que o desenho original (>1) */
export const PRESSA = ORIGINAL_MS / CICLO_MS;
/** um instante do roteiro original (ms, de 0 a 83000) no ciclo de hoje */
export const noCiclo = (msOriginal: number): number => msOriginal / PRESSA;
