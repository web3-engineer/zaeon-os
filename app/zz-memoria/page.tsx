"use client";
// PRÉVIA LOCAL da Memória (o cérebro de neurônios), sem login nem banco: dados de exemplo de lib/obras/exemplo.
// Esquecer e desligar mexem só nesta tela. Os livros ficam em /zz-biblioteca.
import { useMemo, useState } from "react";
import Memoria from "@/components/obras/Memoria";
import { exemploDeBiblioteca } from "@/lib/obras/exemplo";

import { gruposParaDestilar } from "@/lib/obras/destilar";
export default function PreviaMemoria() {
  const base = useMemo(() => exemploDeBiblioteca(), []);
  const [grafo, setGrafo] = useState(base.grafo);
  return (
    <main style={{ position: "fixed", inset: 0, zIndex: 110, overflowY: "auto", background: "radial-gradient(1200px 600px at 50% -10%, rgba(139,92,246,0.16), transparent 60%), #06060e" }}>
      <p style={{ margin: 0, padding: "8px 16px", fontSize: 12, color: "#a3a3c2", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>Prévia com dados de exemplo. Nada aqui é de uma pessoa de verdade.</p>
      <Memoria grafo={grafo} livros={base.livros} hrefBiblioteca="/zz-biblioteca" hrefLer={(id) => `/zz-biblioteca?ler=${id}`}
        aoEsquecer={(id) => setGrafo((g) => ({ ...g, neuronios: g.neuronios.filter((n) => n.id !== id), sinapses: g.sinapses.filter((x) => x.de !== id && x.para !== id) }))}
        aoCorrigir={async (id, texto) => { if (texto.trim().length < 40) return "Escreva a memória corrigida com pelo menos 40 letras."; setGrafo((g) => ({ ...g, neuronios: g.neuronios.map((n) => (n.id === id ? { ...n, texto: texto.trim() } : n)) })); return null; }}
        aoDestilar={async () => gruposParaDestilar(grafo).map((gr) => ({ crenca: `(frase de exemplo) ${gr.memorias[0].texto}`, assunto: gr.assunto, memorias: gr.memorias, provas: gr.provas }))}
        aoDesligar={(id, o) => setGrafo((g) => ({ ...g, sinapses: g.sinapses.filter((x) => !(x.tipo === "apoio" && x.de === id && x.para === o)) }))} />
    </main>
  );
}
