"use client";
/**
 * useEstudoFlag — o estudo como artefato está ligado? (flag de servidor ESTUDO_ARTEFATO, lida em GET /api/estudo/flag).
 * Pergunta UMA vez por carregamento da página (cache no módulo; quem monta depois já recebe a resposta).
 * `null` = ainda não sei: quem usa não desenha nada novo até saber (a Sala nova nunca pisca com a flag desligada).
 * Sem rede / erro = desligada.
 */
import { useEffect, useState } from "react";

let valor: boolean | null = null;
let pedido: Promise<boolean> | null = null;

function perguntar(): Promise<boolean> {
  pedido ??= fetch("/api/estudo/flag", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { ligado?: unknown } | null) => d?.ligado === true)
    .catch(() => false)
    .then((v) => { valor = v; return v; });
  return pedido;
}

export function useEstudoFlag(): boolean | null {
  const [v, setV] = useState<boolean | null>(valor);
  useEffect(() => {
    if (valor !== null) { setV(valor); return; }
    let vivo = true;
    void perguntar().then((x) => { if (vivo) setV(x); });
    return () => { vivo = false; };
  }, []);
  return v;
}

/** só pros testes: esquece a resposta */
export function _zerarFlagEstudo(): void { valor = null; pedido = null; }
