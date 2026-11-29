"use client";
// PRÉVIA LOCAL do ESTUDO como artefato (dados de mentira, sem login nem banco) — pra definir o visual.
import SalaEstudo from "@/components/estudo/SalaEstudo";
import { ESTUDO_EXEMPLO } from "@/lib/estudo/exemplo";
export default function Previa() {
  return <div className="dark" style={{ position: "fixed", inset: 0, zIndex: 2000 }}><SalaEstudo estudo={ESTUDO_EXEMPLO} /></div>;
}
