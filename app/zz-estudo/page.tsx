"use client";
// PRÉVIA LOCAL do ESTUDO como artefato (dados de mentira, sem login nem banco) — pra definir o visual.
// Duas versões, dentro de uma sidebar do laboratório simulada:
//   A = a árvore é a coluna da sala;  B = a árvore mora na sidebar principal, embaixo do estudo aberto.
import { useEffect, useState } from "react";
import SalaEstudo from "@/components/estudo/SalaEstudo";
import SidebarLabSimulada, { SIDEBAR_ABERTA, SIDEBAR_FECHADA } from "@/components/estudo/SidebarLabSimulada";
import { ESTUDO_EXEMPLO } from "@/lib/estudo/exemplo";
import type { ChatDaSala } from "@/components/estudo/useChatDaSala";
import { abrirJanela, alternarJanela, fecharJanela, minimizarJanela, type Janela } from "@/lib/estudo/janelas";

// o chat direto com gente de mentira (a conversa em si precisa de login: aqui a janela mostra a moldura)
const GENTE = [
  { userId: "b".repeat(24), nome: "Giulia", imagem: null, papel: "editor" as const },
  { userId: "c".repeat(24), nome: "Bia Souza", imagem: null, papel: "leitor" as const },
  { userId: "d".repeat(24), nome: "Caio", imagem: null, papel: "leitor" as const },
];
const naoFaz = () => undefined;
function useChatDeMentira(): ChatDaSala {
  const [janelas, setJanelas] = useState<Janela[]>([{ userId: GENTE[1].userId, aberta: false }]);
  const [naoLidas, setNaoLidas] = useState<Record<string, number>>({ [GENTE[1].userId]: 2 });
  return {
    gente: GENTE, eu: "a".repeat(24), online: new Set([GENTE[0].userId, GENTE[1].userId]), ligado: true, naoLidas, janelas, itens: {}, erro: null,
    abrir: async (u) => setJanelas((js) => abrirJanela(js, u)),
    alternar: (u) => { setJanelas((js) => alternarJanela(js, u)); setNaoLidas((n) => ({ ...n, [u]: 0 })); },
    minimizar: (u) => setJanelas((js) => minimizarJanela(js, u)),
    fechar: (u) => setJanelas((js) => fecharJanela(js, u)),
    lida: (u) => setNaoLidas((n) => ({ ...n, [u]: 0 })),
    naTela: naoFaz,
  };
}

const OUTROS = [
  { id: "e2", titulo: "Solana Blockchain Basics", quando: "Hoje" },
  { id: "e3", titulo: "Cálculo I: limites", quando: "Esta semana" },
  { id: "e4", titulo: "Bioquímica das proteínas", quando: "Esta semana" },
];

export default function Previa() {
  const [v, setV] = useState<"a" | "b">("a");
  const [presa, setPresa] = useState(false);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const chat = useChatDeMentira();
  useEffect(() => { if (new URLSearchParams(location.search).get("v") === "b") setV("b"); }, []);
  const escolher = (x: "a" | "b") => { setV(x); history.replaceState(null, "", x === "b" ? "?v=b" : location.pathname); };
  const recuo = (presa ? SIDEBAR_ABERTA : SIDEBAR_FECHADA) + 26 + 16;

  return (
    <div className="dark" style={{ position: "fixed", inset: 0, zIndex: 2000, background: "#05060c" }}>
      <SidebarLabSimulada presa={presa} onPresa={setPresa} onSlot={setSlot} />
      <div className="absolute inset-y-4 right-4 overflow-hidden rounded-[20px] border border-white/10" style={{ left: recuo, transition: "left .22s" }}>
        <SalaEstudo key={v} estudo={ESTUDO_EXEMPLO} outros={OUTROS} slotSidebar={slot} arvoreNaSidebar={v === "b"} chatPrevia={chat} />
      </div>
      <div role="radiogroup" aria-label="Versão" className="fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 gap-1 rounded-full border border-white/15 p-1 text-[13px] backdrop-blur-xl" style={{ background: "rgba(16,20,34,.85)", fontFamily: "var(--font-space), sans-serif" }}>
        {([["a", "A: árvore na coluna da sala"], ["b", "B: árvore na sidebar"]] as const).map(([id, nome]) => (
          <button key={id} type="button" role="radio" aria-checked={v === id} onClick={() => escolher(id)}
            className="rounded-full px-3.5 py-1.5" style={{ background: v === id ? "#ffd36b" : "transparent", color: v === id ? "#0a2540" : "rgba(255,255,255,.75)", fontWeight: v === id ? 600 : 400 }}>{nome}</button>
        ))}
      </div>
    </div>
  );
}
