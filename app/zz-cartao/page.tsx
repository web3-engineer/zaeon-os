"use client";
// PRÉVIA LOCAL do CARTÃO DE MISSÃO (fatia 2), sem login nem banco: o fetch do navegador responde de mentira
// (sugestões, gerar em ~6 s, o link de convite, Compartilhar vazio). ?erro=429 / ?erro=503 mostra a recusa do servidor.
// O cartão abre pelo botão "Novo estudo" de verdade (BotaoNovoEstudo); as cores seguem o tema do app (claro/escuro).
import { useEffect, useState } from "react";
import BotaoNovoEstudo from "@/components/estudo/BotaoNovoEstudo";
import CartaoMissao from "@/components/estudo/CartaoMissao";
import { C, CSS, LETRA } from "@/components/estudo/estilo";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

function fetchDeMentira(original: typeof fetch, erro: string | null): typeof fetch {
  return async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("/api/estudo/sugestoes")) return json({ sugestoes: [
      { tema: "Programas Anchor na Solana", porque: "você estudou Solana" },
      { tema: "Tokens SPL do zero", porque: "você estudou Solana" },
      { tema: "Anatomia do crânio", porque: "Popular na Zaeon" },
    ] });
    if (url.startsWith("/api/estudo/gerar")) {
      await new Promise((r) => setTimeout(r, 6_000));
      if (erro === "429") return json({ error: "Você já gerou 2 estudos hoje." }, 429);
      if (erro === "503") return json({ error: "Não deu para gerar o estudo agora. Tente de novo." }, 503);
      const { tema, dominio } = JSON.parse(String(init?.body ?? "{}"));
      return json({ ok: true, id: "previa", dominio, titulo: tema });
    }
    if (url.includes("/pessoas")) return json({ ok: true, pessoas: [], membros: [] });
    if (url.endsWith("/chamada")) {
      await new Promise((r) => setTimeout(r, 500));
      const trocar = JSON.parse(String(init?.body ?? "{}")).trocar === true;
      return json({ url: `/chamada/${"a".repeat(24)}?convite=${trocar ? "linkNovoDeExemplo" : "linkDeExemplo"}.assinatura` });
    }
    return original(input, init);
  };
}

export default function PreviaCartao() {
  const [pronto, setPronto] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [criado, setCriado] = useState<string | null>(null);
  useEffect(() => {
    const original = window.fetch.bind(window);
    window.fetch = fetchDeMentira(original, new URLSearchParams(location.search).get("erro"));
    setPronto(true);
    return () => { window.fetch = original; };
  }, []);
  return (
    <main className="z-tema fixed inset-0 z-[110] grid place-items-center" style={{ background: C.fundo, fontFamily: LETRA, color: C.tinta }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="flex flex-col items-center gap-4 text-center text-[13px]" style={{ color: C.suave }}>
        <p>Prévia · criar um estudo</p>
        <BotaoNovoEstudo onClick={() => { setCriado(null); setAberto(true); }} disabled={aberto} />
        {criado && <p>onCriado(&quot;{criado}&quot;)</p>}
      </div>
      {pronto && aberto && <CartaoMissao onFechar={() => setAberto(false)} onCriado={(id) => { setCriado(id); setAberto(false); }} />}
    </main>
  );
}
