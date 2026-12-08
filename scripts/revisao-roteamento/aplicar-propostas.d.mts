type Proposta = { intent: string; exemplo: string; cue?: string; confianca?: string; intentAntes?: string };
type Arquivo = { casos?: Array<Record<string, unknown>>; [k: string]: unknown };
export function aplicar(aprendidos: unknown, propostas: unknown, data: string): { json: any; entraram: number; novas: Proposta[] };
export function aplicarCasos(arquivo: Arquivo, novas: Proposta[], data: string): Arquivo & { casos: Array<Record<string, any>> };
export function formatarCasos(arquivo: Arquivo): string;
