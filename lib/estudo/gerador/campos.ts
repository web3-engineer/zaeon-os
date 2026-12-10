/**
 * lib/estudo/gerador/campos — os campos do estudo GERADO nas respostas de leitura (a sala e o mapa). PURO e fora de
 * lib/estudo/server, pra rota usar sem o teste dela precisar imitar mais um pedaço do repositório.
 */
const CAMPOS = ["coletivo", "dominio", "geracao", "mapa"] as const;
type ComCampos = { coletivo?: unknown; dominio?: unknown; geracao?: unknown; mapa?: unknown };

/** os que existirem (estudo antigo ou feito à mão: objeto vazio — nem as chaves) */
export function camposDoGerador(e: ComCampos): Partial<Record<(typeof CAMPOS)[number], unknown>> {
  const out: Partial<Record<(typeof CAMPOS)[number], unknown>> = {};
  for (const k of CAMPOS) if (e[k] !== null && e[k] !== undefined) out[k] = e[k];
  return out;
}

/** o estudo inteiro, sem os campos do gerador que vieram null (o Prisma devolve null pra campo que o documento não tem) */
export function semNulosDoGerador<T extends ComCampos>(e: T): T {
  const resto = { ...e };
  for (const k of CAMPOS) delete resto[k];
  return { ...resto, ...camposDoGerador(e) } as T;
}
