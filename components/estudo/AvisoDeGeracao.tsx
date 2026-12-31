"use client";
/**
 * O AVISO DA GERAÇÃO: a pessoa saiu da tela de espera e o estudo continua sendo gerado. Uma pílula no pé da tela diz
 * em que pé está e leva de volta (ou abre o estudo, quando ele já existe). Só uma aparece, mesmo montada em dois lugares.
 */
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { dispensarGeracao, useGeracaoEmCurso } from "./geracaoEmCurso";
import { C, LETRA, tom } from "./estilo";

let dono: symbol | null = null;

export default function AvisoDeGeracao({ onVer, onAbrir, aoCriar }: { onVer: () => void; onAbrir: (id: string) => void; aoCriar?: () => void }) {
  const g = useGeracaoEmCurso();
  const [eu] = useState(() => Symbol("aviso"));
  const [meu, setMeu] = useState(false);
  useEffect(() => {
    if (!dono) { dono = eu; setMeu(true); }
    return () => { if (dono === eu) dono = null; };
  }, [eu]);
  // o estudo nasceu com a pessoa longe do cartão: a lista precisa saber
  const antes = useRef(g?.fase);
  useEffect(() => { if (antes.current === "montando" && g?.fase === "escrevendo") aoCriar?.(); antes.current = g?.fase; }, [g?.fase, aoCriar]);
  if (!g || !meu) return null;
  const nome = `“${g.titulo ?? g.tema}”`;
  const texto = g.fase === "montando" ? `Gerando o estudo ${nome}…`
    : g.fase === "escrevendo" ? (g.total ? `${nome}: ${g.feitas} de ${g.total} lições escritas` : `${nome} foi criado. As lições estão sendo escritas.`)
    : g.fase === "completo" ? `${nome} está pronto.` : `Não deu para gerar ${nome}.`;
  return (
    <div role="status" className="fixed bottom-4 left-1/2 z-40 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2 rounded-full border py-1.5 pl-4 pr-1.5 text-[13px] shadow-lg"
      style={{ borderColor: tom(C.traco, 40), background: C.folha, color: C.tinta, fontFamily: LETRA }}>
      <span className="min-w-0 truncate">{texto}</span>
      {g.id
        ? <button type="button" onClick={() => { const id = g.id!; dispensarGeracao(); onAbrir(id); }} className="z-acao z-alvo shrink-0 rounded-full px-3 py-1 text-[12.5px] font-semibold">Abrir</button>
        : <button type="button" onClick={onVer} className="z-acao z-alvo shrink-0 rounded-full px-3 py-1 text-[12.5px] font-semibold">{g.fase === "erro" ? "Tentar de novo" : "Ver"}</button>}
      {g.fase !== "montando" && <button type="button" onClick={dispensarGeracao} aria-label="Dispensar o aviso" className="z-foco shrink-0 rounded-full p-1" style={{ color: C.apagado }}><X className="h-3.5 w-3.5" /></button>}
    </div>
  );
}
