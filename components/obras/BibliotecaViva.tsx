"use client";
/** A Biblioteca (os livros) e a Memória (o cérebro) com os dados da pessoa, pelas rotas /api/obras. Mostra o que deu errado em vez de uma tela vazia. */
import { useCallback, useEffect, useState } from "react";
import type { GrafoDaMemoria } from "@/lib/obras/grafo";
import type { LivroNaEstante, Prateleira } from "@/lib/obras/tipos";
import Estantes from "./Estantes";
import Memoria from "./Memoria";
import { T } from "./estilo";

type Estado = { fase: "carregando" } | { fase: "erro"; recado: string } | { fase: "pronto"; grafo: GrafoDaMemoria; livros: LivroNaEstante[] };

export default function BibliotecaViva({ vista = "livros" }: { vista?: "livros" | "memoria" }) {
  const [e, setE] = useState<Estado>({ fase: "carregando" });
  const ler = useCallback(async () => {
    try {
      const [g, s] = await Promise.all([fetch("/api/obras/grafo"), fetch("/api/obras/estante")]);
      if (g.status === 401 || s.status === 401) return setE({ fase: "erro", recado: "Entre na sua conta para ver a sua biblioteca." });
      if (!g.ok || !s.ok) return setE({ fase: "erro", recado: "A biblioteca não respondeu agora. Tente de novo em instantes." });
      const [{ grafo }, { livros }] = await Promise.all([g.json(), s.json()]);
      setE({ fase: "pronto", grafo, livros });
    } catch { setE({ fase: "erro", recado: "Sem conexão. Confira a internet e tente de novo." }); }
  }, []);
  useEffect(() => { void ler(); }, [ler]);

  const mover = useCallback(async (obraId: string, prateleira: Prateleira) => {
    setE((x) => (x.fase === "pronto" ? { ...x, livros: x.livros.map((l) => (l.id === obraId ? { ...l, prateleira, aMao: true } : l)) } : x));
    await fetch("/api/obras/estante", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ obraId, prateleira }) }).catch(() => null);
    void ler();
  }, [ler]);
  const tirar = useCallback(async (obraId: string) => {
    setE((x) => (x.fase === "pronto" ? { ...x, livros: x.livros.filter((l) => l.id !== obraId) } : x));
    await fetch(`/api/obras/estante?obraId=${obraId}`, { method: "DELETE" }).catch(() => null);
    void ler();
  }, [ler]);

  // esquecer e desligar: pede ao servidor e lê de novo (o grafo é montado lá)
  const esquecer = useCallback(async (memoriaId: string) => {
    await fetch(`/api/obras/memoria?id=${encodeURIComponent(memoriaId)}`, { method: "DELETE" }).catch(() => null);
    void ler();
  }, [ler]);
  const desligar = useCallback(async (memoriaId: string, obraId: string) => {
    await fetch(`/api/obras/memoria?id=${encodeURIComponent(memoriaId)}&obraId=${obraId}`, { method: "DELETE" }).catch(() => null);
    void ler();
  }, [ler]);

  const corrigir = useCallback(async (memoriaId: string, texto: string): Promise<string | null> => {
    const r = await fetch("/api/obras/memoria", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: memoriaId, texto }) }).catch(() => null);
    if (!r) return "Sem conexão. Confira a internet e tente de novo.";
    if (!r.ok) return (await r.json().catch(() => null))?.error ?? "Não deu para corrigir a memória agora.";
    void ler();
    return null;
  }, [ler]);

  const destilar = useCallback(async () => {
    const r = await fetch("/api/obras/memoria/destilar").catch(() => null);
    if (!r?.ok) return "A destilação não respondeu agora. Tente de novo em instantes.";
    return ((await r.json().catch(() => null))?.propostas ?? []) as import("@/lib/obras/destilar").Proposta[];
  }, []);
  const aprovar = useCallback(async (p: import("@/lib/obras/destilar").Proposta): Promise<string | null> => {
    const r = await fetch("/api/obras/memoria/destilar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ crenca: p.crenca, memorias: p.memorias.map((m) => m.id) }) }).catch(() => null);
    if (!r?.ok) return (await r?.json().catch(() => null))?.error ?? "Não deu para juntar as memórias agora.";
    void ler();
    return null;
  }, [ler]);

  if (e.fase === "pronto") {
    return vista === "memoria"
      ? <Memoria grafo={e.grafo} livros={e.livros} aoMover={mover} aoTirar={tirar} aoEsquecer={esquecer} aoDesligar={desligar} aoCorrigir={corrigir} aoDestilar={destilar} aoAprovar={aprovar} />
      : <Estantes livros={e.livros} aoMover={mover} aoTirar={tirar} />;
  }
  return (
    <div role="status" style={{ minHeight: "60vh", display: "grid", placeItems: "center", color: T.suave, fontSize: 15, padding: 24, textAlign: "center" }}>
      {e.fase === "carregando" ? (vista === "memoria" ? "Abrindo a sua memória…" : "Abrindo a sua biblioteca…") : (
        <div>
          <p style={{ margin: 0 }}>{e.recado}</p>
          <button type="button" onClick={() => { setE({ fase: "carregando" }); void ler(); }} style={{ marginTop: 12, background: "none", border: 0, color: T.tinta, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer", fontSize: 14 }}>Tentar de novo</button>
        </div>
      )}
    </div>
  );
}
