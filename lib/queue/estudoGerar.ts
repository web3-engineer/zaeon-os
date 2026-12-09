/**
 * lib/queue/estudoGerar — fila `estudo-gerar` (conteúdo das lições do estudo gerado). A tarefa 5 da fatia 2 a completa.
 */
export async function enfileirarGeracao(_estudoId: string, _ordem: string[]): Promise<"fila" | "inline"> {
  return "inline";
}
