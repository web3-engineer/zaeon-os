/**
 * lib/conselho/memoria.ts — a memória do Conselho (K6). Nesta fatia (C3) só o CONTRATO que o orquestrador
 * consome; a implementação sobre a memória L3 entra na C4. Sem memória configurada tudo funciona.
 */
import type { Fala } from "@/lib/reuniao/tipos";
import type { Registro } from "@/lib/reuniao/registro";

export type MemoriaConselho = {
  /** Livro do Estudo + Padrões da referência, como texto para o system ("O que este conselho já decidiu"). */
  lerLivro(a: { estudoId: string; donoId: string; refId: string }): Promise<string>;
  /** O caderno de UM especialista neste estudo (o que ele já defendeu). */
  lerCaderno(a: { estudoId: string; donoId: string; agentKey: string }): Promise<string>;
  /** Nó decidido: grava o Livro e o caderno de cada especialista que falou. */
  aoDecidir(a: { estudoId: string; donoId: string; nivel: number; ciclo: number; resumo: string; falas: Fala[]; registro: Registro }): Promise<void>;
};
