"use client";
// PRÉVIA LOCAL da Biblioteca (o cérebro da memória + a estante), sem login nem banco: dados de exemplo de
// lib/obras/exemplo, pelas mesmas funções da vida real. Mover e tirar da estante mexem só nesta tela.
import { useEffect, useMemo, useState } from "react";
import Biblioteca from "@/components/obras/Biblioteca";
import Leitura from "@/components/obras/Leitura";
import { exemploDeBiblioteca } from "@/lib/obras/exemplo";
import type { Prateleira } from "@/lib/obras/tipos";

export default function PreviaBiblioteca() {
  const base = useMemo(() => exemploDeBiblioteca(), []);
  const [livros, setLivros] = useState(base.livros);
  const [grafo, setGrafo] = useState(base.grafo);
  // ?ler=<id da obra>: a tela de leitura com os trechos do exemplo (o PDF pede login, então aqui ele não carrega)
  const [ler, setLer] = useState<string | null>(null);
  useEffect(() => setLer(new URLSearchParams(window.location.search).get("ler")), []);
  const obra = ler ? base.obras.find((o) => o.id === ler) : null;
  return (
    <main style={{ position: "fixed", inset: 0, zIndex: 110, overflowY: "auto", background: "radial-gradient(1200px 600px at 50% -10%, rgba(139,92,246,0.16), transparent 60%), #06060e" }}>
      <p style={{ margin: 0, padding: "8px 16px", fontSize: 12, color: "#a3a3c2", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>Prévia com dados de exemplo. Nada aqui é de uma pessoa de verdade.</p>
      {obra ? <Leitura obraId={obra.id!} dados={{ obra, apoios: base.ligacoes.filter((l) => l.obraId === obra.id) }} /> :
      <Biblioteca grafo={grafo} livros={livros}
        aoEsquecer={(id) => setGrafo((g) => ({ ...g, neuronios: g.neuronios.filter((n) => n.id !== id), sinapses: g.sinapses.filter((x) => x.de !== id && x.para !== id) }))}
        aoDesligar={(id, o) => setGrafo((g) => ({ ...g, sinapses: g.sinapses.filter((x) => !(x.tipo === "apoio" && x.de === id && x.para === o)) }))}
        aoMover={(id, p: Prateleira) => setLivros((l) => l.map((x) => (x.id === id ? { ...x, prateleira: p } : x)))}
        aoTirar={(id) => setLivros((l) => l.filter((x) => x.id !== id))} />}
    </main>
  );
}
