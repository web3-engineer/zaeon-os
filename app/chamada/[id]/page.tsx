"use client";
/**
 * /chamada/:id?convite=<token> — a porta do link "Chamar seus amigos pra estudar".
 * 1. Sem sessão → /login e volta pra cá (o /research-lab perde o que vem depois do "?" no login; esta página guarda).
 * 2. Com sessão → PUT /api/estudo/:id/chamada (entra como leitor) e vai para a Sala de Estudos com o estudo aberto.
 * Link vencido ou trocado, ou a Sala desligada → um aviso e o caminho de volta, nunca tela quebrada.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { C, LETRA } from "@/components/estudo/estilo";

export default function PaginaDaChamada() {
  const { id } = useParams<{ id: string }>();
  const convite = useSearchParams().get("convite");
  const router = useRouter();
  const { status } = useSession();
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    if (status === "loading") return;
    if (!convite || !/^[a-f0-9]{24}$/i.test(id)) { setFalhou(true); return; }
    if (status === "unauthenticated") {
      router.replace(`/login?callbackUrl=${encodeURIComponent(`/chamada/${id}?convite=${encodeURIComponent(convite)}`)}`);
      return;
    }
    let vivo = true;
    (async () => {
      const r = await fetch(`/api/estudo/${id}/chamada`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ convite }) }).catch(() => null);
      if (!vivo) return;
      // o convite não vai junto: o endereço da Sala leva só o estudo (quem entrou já é do estudo)
      if (r?.ok) router.replace(`/research-lab?tab=sala-de-estudos&estudo=${id}`);
      else setFalhou(true);
    })();
    return () => { vivo = false; };
  }, [status, id, convite, router]);

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center" style={{ background: C.fundo, color: C.tinta, fontFamily: LETRA }}>
      {falhou ? (
        <>
          <h1 className="text-[22px] font-semibold">Este convite não vale mais</h1>
          <p className="max-w-[440px] text-[15px] leading-relaxed" style={{ color: C.suave }}>O link venceu ou foi trocado. Peça um link novo a quem te chamou.</p>
          <Link href="/research-lab?tab=sala-de-estudos" className="mt-2 underline underline-offset-4" style={{ color: C.traco }}>Ir para a Sala de Estudos</Link>
        </>
      ) : (
        <p role="status" className="text-[17px]" style={{ color: C.suave }}>Entrando no estudo…</p>
      )}
    </main>
  );
}
