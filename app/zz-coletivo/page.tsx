"use client";
// PRÉVIA LOCAL do ESTUDO COLETIVO (dados de mentira, sem login nem banco) — pra conferir o visual da sala.
import SalaColetiva from "@/components/coletivo/SalaColetiva";
import { ChatPrevia, SALA_EXEMPLO, TurmaPrevia, VIVO_PREVIA, apiPrevia } from "@/components/coletivo/previa";

export default function Previa() {
  return (
    <div className="h-[100dvh] overflow-y-auto lg:overflow-hidden">
      <SalaColetiva sala={SALA_EXEMPLO} api={apiPrevia} vivo={VIVO_PREVIA} onMudou={() => undefined} conversaTurma={<TurmaPrevia />} chat={(foco) => <ChatPrevia tema={foco.title} />} />
    </div>
  );
}
