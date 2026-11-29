"use client";
/**
 * BotaoCursoDoEstudo — no estudo com selo, o AUTOR vê "Transformar em curso" (ou "Editar curso" se já fez).
 * Marketplace desligado (404) ou quem não é o autor: nada aparece.
 */
import { useEffect, useState } from "react";
import EditorCurso from "./EditorCurso";
import "./mercado.css";

export default function BotaoCursoDoEstudo({ pesquisaSlug }: { pesquisaSlug: string }) {
  const [estado, setEstado] = useState<{ podeCriar: boolean; curso: { slug: string; status: string } | null } | null>(null);
  const [editando, setEditando] = useState(false);
  useEffect(() => {
    void fetch(`/api/mercado/cursos?pesquisa=${encodeURIComponent(pesquisaSlug)}`).then(async (r) => { if (r.ok) setEstado(await r.json()); }).catch(() => undefined);
  }, [pesquisaSlug]);
  if (!estado || (!estado.podeCriar && !estado.curso)) return null;
  return (
    <>
      <button type="button" className="vt-abrir-pasta" onClick={() => setEditando(true)}>
        {estado.curso ? (estado.curso.status === "publicado" ? "✎ editar curso à venda" : "✎ continuar o curso") : "⇢ transformar em curso"}
      </button>
      {editando && <EditorCurso pesquisaSlug={pesquisaSlug} slugInicial={estado.curso?.slug} onFechar={() => setEditando(false)} />}
    </>
  );
}
