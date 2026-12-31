/** As buscas na web feitas há pouco (lib/agent/cacheDeRede). O resultado de uma busca é público: a chave é só a consulta. */
import type { ToolResult } from "@/lib/agent/runtime";
import { VALIDADE_BUSCA_MS, criarDeposito } from "@/lib/agent/cacheDeRede";

export const buscasGuardadas = criarDeposito<ToolResult>({ validadeMs: VALIDADE_BUSCA_MS, maxEntradas: 300, maxLetras: 2_000_000 });
