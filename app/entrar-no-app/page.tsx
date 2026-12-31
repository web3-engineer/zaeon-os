/**
 * /entrar-no-app?desafio=… — a parada no NAVEGADOR DO SISTEMA da ponte de login do app de computador
 * (lib/auth/appLogin.ts). Sem sessão, manda entrar (Google ou código por e-mail, o login de sempre) e volta para cá.
 * Com APP_LOGIN desligada, esta página não existe.
 */
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/lib/auth";
import { appLoginLigado, desafioValido } from "@/lib/auth/appLogin";
import EntrarNoApp from "@/components/auth/EntrarNoApp";
import PainelDeEntrada, { TEXTO } from "@/components/auth/PainelDeEntrada";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Entrar no app · Zaeon", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: { desafio?: string | string[] } }) {
  if (!appLoginLigado()) notFound();
  const desafio = searchParams?.desafio;
  if (!desafioValido(desafio)) {
    return (
      <PainelDeEntrada titulo="Esse endereço está incompleto">
        <p className={TEXTO}>Volte ao app da Zaeon e toque em Entrar com Google de novo.</p>
      </PainelDeEntrada>
    );
  }
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) redirect(`/login?callbackUrl=${encodeURIComponent(`/entrar-no-app?desafio=${desafio}`)}`);
  return <EntrarNoApp desafio={desafio} nome={session?.user?.name || email} email={email} />;
}
