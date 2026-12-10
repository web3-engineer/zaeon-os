"use client";
// PRÉVIA LOCAL do CARTÃO DE MISSÃO (fatia 2), sem login nem banco: o fetch do navegador responde de mentira
// (sugestões, gerar em ~6 s, Compartilhar vazio). ?erro=429 / ?erro=503 mostra a recusa do servidor.
import { useEffect, useState } from "react";
import CartaoMissao from "@/components/estudo/CartaoMissao";
import { C, LETRA } from "@/components/estudo/estilo";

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
    return original(input, init);
  };
}

export default function PreviaCartao() {
  const [pronto, setPronto] = useState(false);
  const [aberto, setAberto] = useState(true);
  const [criado, setCriado] = useState<string | null>(null);
  useEffect(() => {
    const original = window.fetch.bind(window);
    window.fetch = fetchDeMentira(original, new URLSearchParams(location.search).get("erro"));
    setPronto(true);
    return () => { window.fetch = original; };
  }, []);
  return (
    <main className="fixed inset-0 z-[110] grid place-items-center" style={{ background: C.fundo, fontFamily: LETRA, color: C.tinta }}>
      <div className="text-center text-[13px]" style={{ color: C.suave }}>
        <p>Prévia · Cartão de missão</p>
        {criado && <p className="mt-1">onCriado(&quot;{criado}&quot;)</p>}
        {!aberto && <button type="button" onClick={() => { setCriado(null); setAberto(true); }} className="z-foco mt-3 rounded-[4px] border px-3 py-1" style={{ borderColor: C.fio, color: C.traco }}>Abrir o cartão</button>}
      </div>
      {pronto && aberto && <CartaoMissao onFechar={() => setAberto(false)} onCriado={(id) => { setCriado(id); setAberto(false); }} />}
    </main>
  );
}
