"use client";

/**
 * A tela do NAVEGADOR DO SISTEMA na ponte de login do app de computador (lib/auth/appLogin.ts): a pessoa já está dentro
 * da conta aqui e confirma que quer levar essa conta para o app. Ao confirmar, pede o código de uso único e entrega ao
 * app pelo endereço zaeon://. O clique é obrigatório: navegador nenhum abre outro programa sem um gesto da pessoa.
 */
import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import PainelDeEntrada, { ALERTA, BOTAO, BOTAO_LEVE, TEXTO, TEXTO_MENOR } from "./PainelDeEntrada";

/** o código vale 60 s no servidor; a tela para de oferecer um pouco antes */
const PRAZO_S = 55;

type Fase = { nome: "pronto" } | { nome: "pedindo" } | { nome: "enviado"; link: string } | { nome: "vencido" } | { nome: "erro"; texto: string };

export default function EntrarNoApp({ desafio, nome, email }: { desafio: string; nome: string; email: string }) {
  const [fase, setFase] = useState<Fase>({ nome: "pronto" });

  useEffect(() => {
    if (fase.nome !== "enviado") return;
    const t = setTimeout(() => setFase({ nome: "vencido" }), PRAZO_S * 1000);
    return () => clearTimeout(t);
  }, [fase]);

  const continuar = async () => {
    setFase({ nome: "pedindo" });
    try {
      const r = await fetch("/api/auth/app/codigo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ desafio }) });
      const j = await r.json().catch(() => null);
      if (r.status === 429) return setFase({ nome: "erro", texto: "Muitos pedidos seguidos. Espere um minuto e tente de novo." });
      if (r.status === 401) return setFase({ nome: "erro", texto: "Sua sessão acabou. Atualize esta página e entre de novo." });
      if (!r.ok || !j?.codigo) return setFase({ nome: "erro", texto: "Não consegui preparar a entrada no app. Tente de novo." });
      const link = `zaeon://entrar?codigo=${j.codigo}`;
      setFase({ nome: "enviado", link });
      window.location.href = link;
    } catch {
      setFase({ nome: "erro", texto: "Sem conexão com a Zaeon. Confira a internet e tente de novo." });
    }
  };

  const outraConta = () => signOut({ callbackUrl: `/login?callbackUrl=${encodeURIComponent(`/entrar-no-app?desafio=${desafio}`)}` });

  if (fase.nome === "enviado") {
    return (
      <PainelDeEntrada titulo="Volte para o app da Zaeon">
        <p className={TEXTO} role="status">Pronto. O app continua sozinho, já dentro da sua conta. Pode fechar esta aba.</p>
        <a href={fase.link} className={`${BOTAO_LEVE} inline-flex items-center justify-center`}>O app não abriu? Abrir o app</a>
      </PainelDeEntrada>
    );
  }
  if (fase.nome === "vencido") {
    return (
      <PainelDeEntrada titulo="Esse pedido venceu">
        <p className={TEXTO}>Ele vale por um minuto. Se o app ainda não entrou, volte a ele e toque em Entrar com Google de novo.</p>
      </PainelDeEntrada>
    );
  }
  return (
    <PainelDeEntrada titulo="Entrar no app da Zaeon">
      <p className={TEXTO}>Você vai entrar no app como <b>{nome}</b>{nome !== email && <> ({email})</>}.</p>
      {fase.nome === "erro" && <p role="alert" className={ALERTA}>{fase.texto}</p>}
      <button type="button" onClick={continuar} disabled={fase.nome === "pedindo"} className={BOTAO}>
        {fase.nome === "pedindo" ? "Preparando…" : "Continuar no app"}
      </button>
      <button type="button" onClick={outraConta} disabled={fase.nome === "pedindo"} className={BOTAO_LEVE}>Usar outra conta</button>
      <p className={TEXTO_MENOR}>Só continue se você acabou de tocar em Entrar com Google no app da Zaeon, neste computador. Se chegou aqui por um link, feche esta página.</p>
    </PainelDeEntrada>
  );
}
