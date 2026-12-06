"use client";
// PRÉVIA LOCAL do FÓRUM DE ESTUDOS (dados de mentira, sem login nem banco) — pra conferir o visual do feed, dos
// comentários e do modal de vídeo. As chamadas /api/estudos/board/... são respondidas aqui mesmo.
import { useMemo, useState } from "react";
import ForumEstudos from "@/components/estudos/ForumEstudos";
import type { CardEstudo } from "@/lib/estudos/board";

const CARDS: CardEstudo[] = [
  { id: "t1", tipo: "estudo", x: 0, y: 0, w: 380, num: 1, em: 1, autor: "giu", titulo: "Fotossíntese", corpo: "Como as plantas transformam luz em energia química — e por que isso importa pro clima." },
  { id: "s1", tipo: "nota", x: 0, y: 0, w: 260, num: 1, em: 2, pai: "t1", autor: "eu", titulo: "Fase clara", corpo: "Acontece nos tilacoides; a luz quebra a água e libera O₂." },
  { id: "s2", tipo: "pergunta", x: 0, y: 0, w: 260, num: 1, em: 3, pai: "s1", autor: "eu", titulo: "Por que a folha é verde?", corpo: "Porque a clorofila absorve sobretudo o azul e o vermelho e reflete o verde. É por isso que vemos as folhas verdes." },
  { id: "v1", tipo: "video", x: 0, y: 0, w: 300, num: 1, em: 4, pai: "t1", autor: "giu", titulo: "Fotossíntese em 8 minutos", video: { id: "UPBMG5EYydo", titulo: "Fotossíntese em 8 minutos", canal: "Biologia Total" } },
  { id: "t2", tipo: "pergunta", x: 0, y: 0, w: 260, num: 2, em: 10, autor: "giu", titulo: "Alguém entendeu o ciclo de Calvin?", corpo: "Travei na parte do RuBisCO." },
];
const PRESENTES = [{ id: "eu", nome: "Don", imagem: null, cor: "#7fd8ff" }, { id: "giu", nome: "Giulia", imagem: null, cor: "#ff9ec7" }];

// as respostas de mentira entram ANTES de qualquer efeito (os efeitos dos filhos rodam antes dos do pai)
let falso = false;
function instalarFetchFalso() {
  if (falso || typeof window === "undefined") return;
  falso = true;
  {
    const original = window.fetch;
    let n = 0;
    window.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      if (!u.startsWith("/api/estudos/board/")) return original(url, init);
      await new Promise((r) => setTimeout(r, 300));
      if (u.includes("contagem=1")) return new Response(JSON.stringify({ contagem: { t1: 2, t2: 1 } }));
      if (u.includes("/comentarios?cardId")) return new Response(JSON.stringify({ comentarios: [
        { id: "c1", cardId: "t1", userId: "giu", nome: "Giulia", imagem: null, texto: "Achei esse vídeo ótimo pra revisar antes da prova.", parentId: null, em: "2026-12-06T10:00:00Z" },
        { id: "c2", cardId: "t1", userId: "eu", nome: "Don", imagem: null, texto: "Também! Vou pedir um mais curto.", parentId: "c1", em: "2026-12-06T10:05:00Z" },
      ] }));
      if (u.includes("/videos?cardId")) return new Response(JSON.stringify({ videos: [] }));
      if (u.includes("/videos")) { n++; return new Response(JSON.stringify({ video: { vid: `v${n}`, id: n % 2 ? "UPBMG5EYydo" : "sQK3Yr4Sc_k", titulo: n % 2 ? "Fotossíntese — aula completa" : "Fotossíntese resumida", canal: "Canal de exemplo", duracao: n % 2 ? "12:40" : "4:05", status: "sugerido", em: new Date().toISOString() } }), { status: 201 }); }
      return new Response("{}");
    }) as typeof fetch;
  }
}

export default function PreviaForum() {
  instalarFetchFalso();
  const [cards, setCards] = useState(CARDS);
  const B = useMemo(() => ({
    board: { id: "previa", titulo: "Estudos com a Giulia", cards, papel: "dono" as const, rev: 1, donoId: "eu" }, forum: true,
    compartilhados: [], presentes: PRESENTES, cursores: {}, gerando: {}, progresso: {}, erro: null, salvando: false, pendente: false, erroSalvar: null,
    mudar: (up: CardEstudo[], rm: string[] = []) => setCards((cs) => [...cs.filter((c) => !rm.includes(c.id) && !up.some((u) => u.id === c.id)), ...up]),
    gerar: async () => null, conversar: async () => null, checarSelos: async () => null, moverCursor: () => {}, abrir: async () => {}, convidar: async () => null,
    renomear: () => {}, tentarSalvar: async () => true, ouvir: () => () => {}, receber: () => {},
  }), [cards]);
  const fala = { aoVivo: true, falas: [], erroHistorico: false, recarregarHistorico: () => {}, baloes: { giu: { texto: "Olha o vídeo que fixei!", em: Date.now() } }, voz: { naVoz: ["giu"], mic: ["giu"] }, euNaVoz: false, meuMic: false, soOuvindo: false, entrandoNoAudio: false, erroVoz: null, audios: {}, falar: async () => true, entrarAudio: async () => {}, sairAudio: () => {}, alternarMic: async () => {} };
  return (
    <div className="h-[100dvh]">
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <ForumEstudos B={B as any} fala={fala as any} euId="eu" onVerBoard={() => alert("canvas")} onAbrirBoard={() => {}} />
    </div>
  );
}
