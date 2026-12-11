"use client";
// PRÉVIA LOCAL do painel "Grupo" do estudo do grupo (fatia 3; dados de mentira, sem login nem banco): placar, tarefas
// em cada estado, recusa do Fiscal, entrega esperando o dono. Troque o papel em cima pra ver o que cada um enxerga.
// As ações só mexem na tela (não há servidor): "Entregar" com link de rede interna mostra o erro que a rota daria.
import { useState } from "react";
import PainelGrupo, { type AcaoTarefa } from "@/components/estudo/grupo/PainelGrupo";
import { EU_EXEMPLO, PLACAR_EXEMPLO, TAREFAS_EXEMPLO } from "@/components/estudo/grupo/exemplo";
import { C, LETRA } from "@/components/estudo/estilo";
import type { Papel } from "@/lib/cartolina/access";
import { validarProva } from "@/lib/estudo/tarefas/regras";
import type { TarefaPublica } from "@/lib/estudo/tarefas/server";

const PAPEIS: { papel: Papel; rotulo: string }[] = [{ papel: "dono", rotulo: "Dono do estudo" }, { papel: "editor", rotulo: "Editor" }, { papel: "leitor", rotulo: "Leitor" }];

export default function PreviaGrupo() {
  const [papel, setPapel] = useState<Papel>("dono");
  const [tarefas, setTarefas] = useState<TarefaPublica[]>(TAREFAS_EXEMPLO);
  const mudar = (id: string, o: Partial<TarefaPublica>) => setTarefas((ts) => ts.map((t) => (t.id === id ? { ...t, ...o } : t)));
  const onAcao = async (a: AcaoTarefa): Promise<string | null> => {
    if (a.acao === "pegar") mudar(a.tarefaId, { estado: "pega", donoId: EU_EXEMPLO, recusada: false, veredito: undefined });
    else if (a.acao === "largar") mudar(a.tarefaId, { estado: "aberta", donoId: undefined, recusada: false, veredito: undefined, prova: undefined });
    else if (a.acao === "entregar") {
      const prova = validarProva(a.prova);
      if (!prova) return "Prova inválida: até 3 links públicos (http ou https) e um texto; sem link, escreva ao menos 20 caracteres.";
      mudar(a.tarefaId, { estado: "entregue", donoId: EU_EXEMPLO, prova, recusada: false, veredito: undefined });
    } else if (a.acao === "julgar") {
      const provada = a.decisao === "provada";
      mudar(a.tarefaId, { estado: provada ? "provada" : "pega", recusada: !provada, veredito: { decisao: a.decisao, motivo: a.motivo || "Aprovada pelo dono do estudo.", por: "dono", em: Date.now() } });
    }
    return null;
  };
  return (
    <main className="fixed inset-0 z-[110] flex flex-col" style={{ background: C.fundo, fontFamily: LETRA, color: C.tinta }}>
      <nav className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-[13px]" style={{ borderColor: C.linha }} aria-label="Ver como">
        <span style={{ color: C.apagado }}>Prévia · Painel do grupo · ver como</span>
        {PAPEIS.map((p) => (
          <button key={p.papel} type="button" aria-pressed={p.papel === papel} onClick={() => setPapel(p.papel)} className="z-foco rounded-full border px-3 py-0.5"
            style={{ borderColor: p.papel === papel ? C.ambar : C.fio, color: p.papel === papel ? C.ambar : C.suave }}>{p.rotulo}</button>
        ))}
        <button type="button" onClick={() => setTarefas(TAREFAS_EXEMPLO)} className="z-foco ml-auto text-[12px] underline" style={{ color: C.apagado }}>recomeçar</button>
      </nav>
      <div className="min-h-0 flex-1">
        <PainelGrupo tarefas={tarefas} placar={PLACAR_EXEMPLO} papel={papel} eu={EU_EXEMPLO} onAcao={onAcao} />
      </div>
    </main>
  );
}
