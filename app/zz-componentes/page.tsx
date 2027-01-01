// PRÉVIA LOCAL do painel dos componentes, sem login: lê o registro DESTE processo (dado de verdade, não exemplo).
// Em produção a mesma tela fica na aba Componentes do admin, atrás da conta de administrador; aqui ela some.
import { notFound } from "next/navigation";
import PainelDosComponentes from "@/components/inventario/PainelDosComponentes";
import { inventarioDoServidor } from "@/lib/inventario/doServidor";
import { resumoDosAvisos } from "@/lib/agent/avisosDeFora-boot";

export const dynamic = "force-dynamic";

export default function PreviaComponentes() {
  if (process.env.NODE_ENV === "production") notFound();
  const { fichas, resumo } = inventarioDoServidor();
  return (
    <main className="dark" style={{ position: "fixed", inset: 0, zIndex: 110, overflowY: "auto", padding: "28px clamp(14px,4vw,56px) 80px", background: "radial-gradient(1200px 600px at 50% -10%, rgba(139,92,246,0.16), transparent 60%), #06060e" }}>
      <PainelDosComponentes fichas={fichas} resumo={resumo} avisos={resumoDosAvisos()} />
    </main>
  );
}
