"use client";

/**
 * /login/app?codigo=… — a VOLTA da ponte de login, dentro da janela do app de computador (lib/auth/appLogin.ts).
 * A casca traz a janela para cá quando recebe zaeon://entrar?codigo=…; esta página junta o código com o segredo que a
 * janela guardou e troca os dois pela sessão. O código vale uma tentativa — por isso a troca roda uma vez só.
 */
import { Suspense, useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import PainelDeEntrada, { BOTAO, TEXTO } from "@/components/auth/PainelDeEntrada";
import { lerPedido, limparPedido } from "@/lib/auth/appLoginCliente";

function Volta() {
  const params = useSearchParams();
  const [falhou, setFalhou] = useState(false);
  const rodou = useRef(false);

  useEffect(() => {
    if (rodou.current) return;
    rodou.current = true;
    const codigo = params.get("codigo") ?? "";
    const pedido = lerPedido();
    limparPedido();
    if (!codigo || !pedido) { setFalhou(true); return; }
    void signIn("app", { codigo, segredo: pedido.segredo, redirect: false })
      .then((r) => { if (r?.ok && !r.error) window.location.replace(pedido.destino); else setFalhou(true); })
      .catch(() => setFalhou(true));
  }, [params]);

  if (!falhou) {
    return (
      <PainelDeEntrada titulo="Entrando na sua conta">
        <p className={TEXTO} role="status">Só um instante.</p>
      </PainelDeEntrada>
    );
  }
  return (
    <PainelDeEntrada titulo="Essa entrada venceu">
      <p className={TEXTO}>O pedido vale por um minuto e uma vez só. Toque em Entrar com Google de novo.</p>
      <a href="/login" className={`${BOTAO} inline-flex items-center justify-center`}>Voltar para a entrada</a>
    </PainelDeEntrada>
  );
}

export default function Page() {
  // useSearchParams exige Suspense no App Router
  return (
    <Suspense fallback={<div className="min-h-screen bg-white dark:bg-[#030014]" />}>
      <Volta />
    </Suspense>
  );
}
