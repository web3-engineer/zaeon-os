"use client";
// PRÉVIA LOCAL da Biblioteca (os livros) e do leitor, sem login nem banco: dados de exemplo de lib/obras/exemplo.
// ?ler=<id da obra> abre o leitor (o PDF pede login, então aqui ele não carrega). A Memória fica em /zz-memoria.
import { useEffect, useMemo, useState } from "react";
import Estantes from "@/components/obras/Estantes";
import Leitura from "@/components/obras/Leitura";
import { exemploDeBiblioteca } from "@/lib/obras/exemplo";
import type { Prateleira } from "@/lib/obras/tipos";

const FUNDO = "radial-gradient(1200px 600px at 50% -10%, rgba(139,92,246,0.16), transparent 60%), #06060e";

export default function PreviaBiblioteca() {
  const base = useMemo(() => exemploDeBiblioteca(), []);
  const [livros, setLivros] = useState(base.livros);
  const [ler, setLer] = useState<string | null>(null);
  useEffect(() => setLer(new URLSearchParams(window.location.search).get("ler")), []);
  const obra = ler ? base.obras.find((o) => o.id === ler) : null;
  return (
    <main style={{ position: "fixed", inset: 0, zIndex: 110, overflowY: "auto", background: obra ? undefined : FUNDO }}>
      {obra ? <Leitura obraId={obra.id!} hrefVoltar="/zz-biblioteca" dados={{ obra, apoios: base.ligacoes.filter((l) => l.obraId === obra.id) }}
        textoDeExemplo={base.ligacoes.filter((l) => l.obraId === obra.id).map((l) => l.trecho ? `${l.afirmacao} ${l.trecho}` : l.afirmacao)} /> : (
        <>
          <p style={{ margin: 0, padding: "8px 16px", fontSize: 12, color: "#a3a3c2", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>Prévia com dados de exemplo. Nada aqui é de uma pessoa de verdade.</p>
          <Estantes livros={livros} hrefMemoria="/zz-memoria" hrefLer={(id) => `/zz-biblioteca?ler=${id}`}
            aoMover={(id, p: Prateleira) => setLivros((l) => l.map((x) => (x.id === id ? { ...x, prateleira: p } : x)))}
            aoTirar={(id) => setLivros((l) => l.filter((x) => x.id !== id))} />
        </>
      )}
    </main>
  );
}
