"use client";
/**
 * BotaoNovoEstudo — o "Novo estudo" da lista grande (dez/2026): vidro com o traço da sala (segue o tema e a skin, no
 * lugar do âmbar), o "+" numa pastilha cheia e uma linha dizendo para que serve. O nome para leitor de tela e para os
 * testes continua "Novo estudo" (a linha de baixo é só visual). As classes moram em estilo.ts (.z-novo).
 */
import { Plus } from "lucide-react";
import { C } from "./estilo";

export default function BotaoNovoEstudo({ onClick, disabled = false }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="z-novo z-alvo">
      <span className="z-novo-mais"><Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden /></span>
      <span className="flex flex-col">
        <span className="text-[15px] font-semibold leading-tight">Novo estudo</span>
        <span aria-hidden className="text-[12.5px] leading-tight" style={{ color: C.suave }}>Sozinho ou com os amigos</span>
      </span>
    </button>
  );
}
