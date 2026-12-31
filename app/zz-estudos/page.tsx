"use client";
// PRÉVIA LOCAL de "Meus estudos" (as pastas ligadas por um fio), sem login nem banco: o fetch do navegador responde
// de mentira com quatro estudos de exemplo. Abrir uma pasta não leva a lugar nenhum aqui.
import { useEffect, useState } from "react";
import SalaEstudos from "@/components/estudo/SalaEstudos";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const dia = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const ESTUDOS = [
  { id: "e1", titulo: "Como o rim filtra o sangue", ownerId: "eu", papel: "dono", updatedAt: dia(0), autores: ["Giulia", "Caio"], pessoas: 3, modulos: ["O néfron", "Filtração glomerular", "Reabsorção e secreção", "Concentração da urina", "Hormônios do rim"], progresso: { licoes: 12, feitas: 5, em: Date.now(), passo: 6, passoNome: "A alça de Henle" } },
  { id: "e2", titulo: "Estação meteorológica com ESP32", ownerId: "u2", donoNome: "Ana", papel: "editor", updatedAt: dia(1), autores: ["Ana", "Bruno"], pessoas: 4, modulos: ["Sensores", "Montagem", "Código"], progresso: { licoes: 9, feitas: 0, passo: 1, passoNome: "O que é um ESP32" } },
  { id: "e3", titulo: "Seleção natural", ownerId: "eu", papel: "dono", updatedAt: dia(3), autores: [], pessoas: 1, modulos: ["Variação", "Herança", "Especiação"], progresso: { licoes: 8, feitas: 8, em: Date.now() } },
  { id: "e4", titulo: "Leis de Newton aplicadas a planos inclinados e sistemas com polias", ownerId: "eu", papel: "dono", updatedAt: dia(6), autores: ["Téo"], pessoas: 2, modulos: [], progresso: { licoes: 0, feitas: 0 } },
];

export default function PreviaEstudos() {
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === "/api/estudo" && (!init?.method || init.method === "GET")) return json({ estudos: ESTUDOS });
      if (url.startsWith("/api/")) return json({});
      return original(input, init);
    };
    setPronto(true);
    return () => { window.fetch = original; };
  }, []);
  return <main className="fixed inset-0 z-[110]">{pronto && <SalaEstudos />}</main>;
}
