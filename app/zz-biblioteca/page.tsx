"use client";
// PRÉVIA LOCAL da Biblioteca (o cérebro da memória + a estante), sem login nem banco: dados de exemplo de
// lib/obras/exemplo, pelas mesmas funções da vida real. Mover e tirar da estante mexem só nesta tela.
import { useMemo, useState } from "react";
import Biblioteca from "@/components/obras/Biblioteca";
import { exemploDeBiblioteca } from "@/lib/obras/exemplo";
import type { Prateleira } from "@/lib/obras/tipos";

export default function PreviaBiblioteca() {
  const base = useMemo(() => exemploDeBiblioteca(), []);
  const [livros, setLivros] = useState(base.livros);
  return (
    <main style={{ position: "fixed", inset: 0, zIndex: 110, overflowY: "auto", background: "radial-gradient(1200px 600px at 50% -10%, rgba(139,92,246,0.16), transparent 60%), #06060e" }}>
      <p style={{ margin: 0, padding: "8px 16px", fontSize: 12, color: "#a3a3c2", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>Prévia com dados de exemplo. Nada aqui é de uma pessoa de verdade.</p>
      <Biblioteca grafo={base.grafo} livros={livros}
        aoMover={(id, p: Prateleira) => setLivros((l) => l.map((x) => (x.id === id ? { ...x, prateleira: p } : x)))}
        aoTirar={(id) => setLivros((l) => l.filter((x) => x.id !== id))} />
    </main>
  );
}
