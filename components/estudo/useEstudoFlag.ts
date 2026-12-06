"use client";
/**
 * useEstudoFlag — o estudo como artefato está ligado? (flag de servidor ESTUDO_ARTEFATO, lida em GET /api/estudo/flag).
 * useEstudoCursoFlag — o estudo revisado vira curso? (ESTUDO_CURSO, o `curso` da MESMA resposta).
 * Pergunta UMA vez por carregamento da página (cache no módulo; quem monta depois já recebe a resposta).
 * `null` = ainda não sei: quem usa não desenha nada novo até saber (a Sala nova nunca pisca com a flag desligada).
 * Sem rede / erro = desligada.
 */
import { useEffect, useState } from "react";

type Flags = { ligado: boolean; curso: boolean };
let valor: Flags | null = null;
let pedido: Promise<Flags> | null = null;

function perguntar(): Promise<Flags> {
  pedido ??= fetch("/api/estudo/flag", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { ligado?: unknown; curso?: unknown } | null) => ({ ligado: d?.ligado === true, curso: d?.curso === true }))
    .catch(() => ({ ligado: false, curso: false }))
    .then((v) => { valor = v; return v; });
  return pedido;
}

function useFlags(): Flags | null {
  const [v, setV] = useState<Flags | null>(valor);
  useEffect(() => {
    if (valor !== null) { setV(valor); return; }
    let vivo = true;
    void perguntar().then((x) => { if (vivo) setV(x); });
    return () => { vivo = false; };
  }, []);
  return v;
}

export function useEstudoFlag(): boolean | null {
  const f = useFlags();
  return f === null ? null : f.ligado;
}

export function useEstudoCursoFlag(): boolean | null {
  const f = useFlags();
  return f === null ? null : f.curso;
}

/** só pros testes: esquece a resposta */
export function _zerarFlagEstudo(): void { valor = null; pedido = null; }
