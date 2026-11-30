/**
 * lib/pedidos/flags.ts — a flag dos PEDIDOS DE ESTUDO (P2). RUNTIME, lida no servidor (como MENSAGENS): sem
 * NEXT_PUBLIC_* nem build-arg. Desligada por padrão: a ferramenta `pedir_estudo` nem é registrada, as rotas
 * /api/estudos/pedidos* dão 404 e o Marketplace não mostra a aba Pedidos.
 */
import { NextResponse } from "next/server";

const on = (v: string | undefined) => v === "1" || v === "true";

export const pedidosOn = (): boolean => on(process.env.PEDIDOS_ESTUDO);

export function exigirPedidos(): NextResponse | null {
  return pedidosOn() ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
