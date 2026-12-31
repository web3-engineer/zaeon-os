"use client";
// PRÉVIA LOCAL (sem login nem banco): a bancada de engenharia.
import { ChapaDeCorte, ContaDaViga, InfraEmDiagrama } from "@/components/cad/BancadaDeEngenharia";
import { BracoEmUrdf, LeituraDeTeste } from "@/components/cad/BancadaDeMecanismos";

export default function Pagina() {
  return (<main className="mx-auto flex max-w-4xl flex-col gap-12 px-5 pb-16 pt-28"><ChapaDeCorte /><ContaDaViga /><InfraEmDiagrama /><BracoEmUrdf /><LeituraDeTeste /></main>);
}
