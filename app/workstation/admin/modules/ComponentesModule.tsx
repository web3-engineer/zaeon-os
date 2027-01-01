"use client";
// Aba Componentes do admin: o inventário do que a agente pode chamar neste servidor (GET /api/admin/componentes).
import { useEffect, useState } from "react";
import PainelDosComponentes from "@/components/inventario/PainelDosComponentes";
import type { Ficha, ResumoDoInventario } from "@/lib/inventario/componentes";

export default function ComponentesModule({ glassPanel }: { glassPanel: string }) {
  const [dados, setDados] = useState<{ fichas: Ficha[]; resumo: ResumoDoInventario } | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    let vivo = true;
    fetch("/api/admin/componentes").then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((j) => { if (vivo) setDados(j); }).catch(() => { if (vivo) setErro("Não consegui ler o inventário deste servidor. Recarregue a página; se continuar, confira se a sua conta é de administrador."); });
    return () => { vivo = false; };
  }, []);
  return (
    <div className={`${glassPanel} flex-1 overflow-y-auto p-6`}>
      {erro ? <p role="alert" className="text-sm text-rose-300">{erro}</p> : dados ? <PainelDosComponentes fichas={dados.fichas} resumo={dados.resumo} /> : <p className="text-sm text-slate-400">Lendo o que este servidor tem registrado…</p>}
    </div>
  );
}
