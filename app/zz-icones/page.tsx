"use client";
// PRÉVIA LOCAL dos selos do marketplace (ícones originais no estilo dos marcadores de mapa de jogo de mundo aberto).
import { Nivel, ORDEM_SELOS, SELOS, Selo, type TipoSelo } from "@/components/marketplace/Selos";

const LETRA = "var(--font-space), system-ui, sans-serif";

function Card({ titulo, autor, selos, nivel, preco, fundo }: { titulo: string; autor: string; selos: TipoSelo[]; nivel: number; preco: string; fundo: string }) {
  return (
    <div className="relative w-[230px] overflow-hidden rounded-[14px] border border-white/15" style={{ background: fundo, boxShadow: "0 18px 40px -18px rgba(0,0,0,.8)" }}>
      <div className="h-[150px]" style={{ background: "radial-gradient(120% 90% at 30% 20%, rgba(255,255,255,.22), transparent 60%)" }} />
      <div className="absolute right-2 top-2 flex flex-col gap-1.5">{selos.map((s) => <Selo key={s} tipo={s} tamanho={34} />)}</div>
      <div className="space-y-1.5 bg-black/35 p-3">
        <Nivel n={nivel} tamanho={15} nome="Raridade" />
        <p className="text-[15px] font-semibold leading-tight text-white">{titulo}</p>
        <p className="text-[12px] text-white/60">{autor}</p>
        <p className="pt-1 text-[13px] font-semibold text-white">{preco}</p>
      </div>
    </div>
  );
}

export default function Previa() {
  return (
    <div className="fixed inset-0 z-[2000] overflow-y-auto" style={{ background: "#0d0f16", color: "#fff", fontFamily: LETRA }}>
      <div className="mx-auto max-w-[1100px] px-6 py-10">
        <h1 className="text-[28px] font-semibold">Selos do marketplace</h1>
        <p className="mt-1 max-w-[62ch] text-[14px] text-white/60">Marcadores originais na linguagem dos mapas de jogo de mundo aberto: disco de cor chapada, contorno preto grosso, sombra dura e símbolo branco.</p>

        <section className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {ORDEM_SELOS.map((t) => (
            <div key={t} className="rounded-[12px] border border-white/10 bg-white/[0.03] p-4">
              <Selo tipo={t} tamanho={64} />
              <p className="mt-3 text-[14px] font-semibold">{SELOS[t].nome}</p>
              <p className="mt-0.5 text-[12px] leading-snug text-white/55">{SELOS[t].explica}</p>
            </div>
          ))}
        </section>

        <h2 className="mt-10 text-[18px] font-semibold">Tamanhos</h2>
        <div className="mt-3 space-y-3">
          {[40, 28, 20].map((n) => <div key={n} className="flex items-center gap-2">{ORDEM_SELOS.map((t) => <Selo key={t} tipo={t} tamanho={n} />)}<span className="ml-3 text-[12px] text-white/50">{n} px</span></div>)}
          <div className="flex items-center gap-2 rounded-[10px] p-3" style={{ background: "#eef2f7" }}>{ORDEM_SELOS.map((t) => <Selo key={t} tipo={t} tamanho={28} />)}<span className="ml-3 text-[12px] text-black/50">fundo claro</span></div>
        </div>

        <h2 className="mt-10 text-[18px] font-semibold">Nível (raridade ou dificuldade)</h2>
        <div className="mt-3 flex flex-wrap items-center gap-6">{[1, 2, 3, 4, 5].map((n) => <Nivel key={n} n={n} tamanho={20} />)}</div>

        <h2 className="mt-10 text-[18px] font-semibold">Nos cards</h2>
        <div className="mt-4 flex flex-wrap gap-5 pb-10">
          <Card titulo="Anatomia humana" autor="por Giulia" selos={["professor", "onchain", "pago"]} nivel={4} preco="US$ 14 em SOL" fundo="linear-gradient(160deg,#1d4ed8,#0b1a3a)" />
          <Card titulo="Solana Blockchain Basics" autor="Zaeon" selos={["agentes", "prova", "gratis"]} nivel={2} preco="Grátis" fundo="linear-gradient(160deg,#7c3aed,#1a0b3a)" />
          <Card titulo="Cálculo I: limites" autor="por Don" selos={["em_revisao", "novo", "pago"]} nivel={3} preco="US$ 9 em SOL" fundo="linear-gradient(160deg,#0f766e,#062421)" />
          <Card titulo="Bioquímica das proteínas" autor="por Marina" selos={["agentes", "comprado", "em_alta"]} nivel={5} preco="Você já tem" fundo="linear-gradient(160deg,#c2410c,#2a0e04)" />
        </div>
      </div>
    </div>
  );
}
