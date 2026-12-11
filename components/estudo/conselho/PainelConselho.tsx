"use client";
/**
 * PainelConselho — a vista "Conselho" da Sala (C7): quem senta (avatares com o anel no estado, piscando ao falar),
 * "debatendo: nível 4 — Decidir" + o placar ao vivo, a fala corrente, o que ficou decidido, seu padrinho e o galho.
 * PainelConselho = só a tela (a prévia /zz-conselho usa); PainelConselhoAberto = a mesma lendo o servidor e o Pusher.
 * Sem `recursos.conselho` (flag desligada) não renderiza nada.
 */
import { NIVEIS, ROTULO_NIVEL } from "@/lib/conselho/referencias";
import { C, LETRA } from "../estilo";
import type { ReactNode } from "react";
import AvatarConselho, { CSS_CONSELHO, falando } from "./AvatarConselho";
import EspacoDeConstrucao from "./EspacoDeConstrucao";
import { useMaterial } from "./useMaterial";
import GalhoConselho from "./GalhoConselho";
import SeuPadrinho from "./SeuPadrinho";
import { noAtual, placar, useConselho, type Assinar, type EstadoConselho } from "./useConselho";

const rotuloNivel = (n: number) => ROTULO_NIVEL[NIVEIS[n - 1]] ?? `Nível ${n}`;
const MONTANDO = "O conselho está sendo montado: primeiro ele estuda o tema, depois escolhe quem senta.";

/** C9: o nome que a tela dá ao ciclo (do 2 em diante é uma "Temporada") */
export const rotuloCiclo = (ciclo: number) => (ciclo >= 2 ? `Temporada ${ciclo}` : "ciclo 1");

export default function PainelConselho({ estado, onFalarComPadrinho, onVerArquivos, onAvancar, onApagarCaderno, espaco }: {
  /** "Seu espaço": onde a pessoa junta arquivos e links (fica na área de trabalho, nunca junto dos agentes) */
  espaco?: ReactNode;
  /** a pessoa apaga o que o padrinho guardou das conversas dela neste estudo; devolve o erro, ou null */
  onApagarCaderno?: () => Promise<string | null>;
  estado: EstadoConselho; onFalarComPadrinho?: (agentKey: string) => Promise<string | null>; onVerArquivos?: () => void;
  /** C9: o dono pede o próximo nível (do ciclo 2 em diante o conselho só anda quando ele pede) */
  onAvancar?: () => void;
}) {
  const { conselho, nos, agentes, fala, votos, padrinho } = estado;
  if (!estado.carregado) return <div className="p-6 text-[13.5px]" style={{ fontFamily: LETRA, color: C.apagado }}>Abrindo o conselho…</div>;
  if (!conselho) return <div className="p-6 text-[13.5px]" style={{ fontFamily: LETRA, color: C.suave }}>{MONTANDO}</div>;
  const no = noAtual(estado), debatendo = no?.estado === "debatendo";
  const p = placar(no ? votos[no.id] : undefined), votaram = p.aprova + p.ressalva + p.bloqueia;
  const todos = [{ ...conselho.pi, rotulo: "Conduz a reunião" }, ...conselho.membros];
  const nomeDe = (k: string) => todos.find((m) => m.agentKey === k)?.nome ?? k;
  const decididos = nos.filter((n) => n.ciclo === conselho.ciclo && n.estado === "decidido" && n.registro);
  const ultimo = decididos[decididos.length - 1];
  const meuPasso = ultimo?.registro?.passos.find((x) => x.userId === estado.eu);
  const esperaDono = nos.find((n) => n.ciclo === conselho.ciclo && n.estado === "humano");
  const doCiclo = nos.filter((n) => n.ciclo === conselho.ciclo);
  const parado = doCiclo.length > 0 && doCiclo.every((n) => n.estado === "decidido" || n.estado === "vetado");
  const fechou = doCiclo.some((n) => n.nivel === 7 && n.estado === "decidido");
  const podeAvancar = !!onAvancar && estado.papel === "dono" && conselho.ciclo >= 2 && parado;
  return (
    <div data-painel-conselho className="flex h-full flex-col md:flex-row" style={{ fontFamily: LETRA, color: C.tinta }}>
      <style dangerouslySetInnerHTML={{ __html: CSS_CONSELHO }} />
      {/* os AGENTES: coluna fixa, sempre à vista, separada de onde a pessoa cria */}
      <aside aria-label="Conselho de especialistas" data-agentes-fixos className="flex max-h-[42%] flex-none flex-col gap-3 overflow-auto border-b p-3 md:h-full md:max-h-none md:w-[264px] md:border-b-0 md:border-r" style={{ borderColor: C.linha, background: C.fundo }}>
        <header>
          <h2 className="m-0 text-[15px] font-semibold">Conselho de especialistas</h2>
          <p className="m-0 mt-0.5 text-[12px] leading-snug" style={{ color: C.suave }}>Eles debatem o rumo e dizem o próximo passo. Quem faz o trabalho é você.</p>
        </header>
        <SeuPadrinho padrinho={padrinho} onFalar={onFalarComPadrinho} onApagarCaderno={onApagarCaderno} />
        <ul aria-label="Quem senta no conselho" className="m-0 flex list-none gap-2 overflow-x-auto p-0 md:flex-col md:overflow-visible">
          {todos.map((m, i) => (
            <li key={m.agentKey + i} data-cartao-agente className="flex min-w-[190px] flex-none items-center gap-2.5 rounded-[8px] border p-2 md:min-w-0" style={{ borderColor: falando(agentes[m.agentKey]?.estado) ? C.ambar : C.linha, background: C.folha }}>
              <AvatarConselho nome={m.nome} avatar={m.avatar} estado={agentes[m.agentKey]?.estado} rotuloPapel={m.rotulo} conduz={i === 0} tamanho={38} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{m.nome}</span>
                <span className="line-clamp-2 text-[11.5px] leading-tight" style={{ color: i === 0 ? C.ambar : C.apagado }}>{m.rotulo}</span>
              </span>
            </li>
          ))}
        </ul>
      </aside>

      <div data-area-de-trabalho className="min-h-0 min-w-0 flex-1 overflow-auto px-4 pb-8 pt-4">
      <div className="mx-auto grid max-w-[820px] gap-4" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
        {espaco}

        <section aria-label="Debate" aria-live="polite" className="rounded-[6px] border p-3" style={{ borderColor: debatendo ? C.ambar : C.fio, background: C.folha }}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <strong data-debate className="text-[14px]" style={{ color: debatendo ? C.ambar : C.tinta }}>
              {no ? `${debatendo ? "Debatendo" : no.estado === "decidido" ? "Decidido" : no.estado === "humano" ? "Esperando o dono do estudo" : "Na fila"}: nível ${no.nivel} — ${rotuloNivel(no.nivel)}` : "Nenhum debate ainda"}
            </strong>
            {no && (
              <span data-placar className="text-[12.5px]" style={{ color: C.suave }}>
                <span style={{ color: C.verde }}>{p.aprova} {p.aprova === 1 ? "aprova" : "aprovam"}</span> · <span style={{ color: C.ambar }}>{p.ressalva} com ressalva</span> · <span style={{ color: C.coral }}>{p.bloqueia} {p.bloqueia === 1 ? "bloqueia" : "bloqueiam"}</span>
                {debatendo && votaram < conselho.membros.length ? ` · ${votaram} de ${conselho.membros.length} votaram` : ""}
              </span>
            )}
          </div>
          {no?.titulo && <p className="m-0 mt-1 text-[13px]" style={{ color: C.suave }}>{no.titulo}</p>}
          {fala && (!no || fala.noId === no.id) && (
            <blockquote data-fala className="m-0 mt-3 border-l-2 pl-3" style={{ borderColor: C.traco }}>
              <div className="text-[12px] font-semibold" style={{ color: C.traco }}>{nomeDe(fala.quem)} · rodada {fala.rodada}</div>
              <p className="m-0 mt-1 whitespace-pre-wrap text-[13.5px] leading-snug">{fala.texto}</p>
            </blockquote>
          )}
          {esperaDono && (
            <p role="status" className="m-0 mt-3 text-[13px]" style={{ color: C.coral }}>
              O conselho não fechou o nível {esperaDono.nivel} ({rotuloNivel(esperaDono.nivel)}). {estado.papel === "dono" ? "A decisão é sua." : "A decisão está com o dono do estudo."}
            </p>
          )}
        </section>

        {ultimo?.registro && (
          <section aria-label="O que ficou decidido" className="rounded-[6px] border p-3" style={{ borderColor: C.fio, background: C.folha }}>
            <div className="text-[11.5px] uppercase tracking-wider" style={{ color: C.apagado }}>Decidido no nível {ultimo.nivel} — {rotuloNivel(ultimo.nivel)}</div>
            <p className="m-0 mt-1 text-[14px] font-semibold" style={{ color: C.verde }}>{ultimo.opcoes.find((o) => o.id === ultimo.registro!.escolhida)?.titulo ?? ultimo.registro.consenso}</p>
            {ultimo.registro.motivo && <p className="m-0 mt-1 text-[13px]" style={{ color: C.suave }}>{ultimo.registro.motivo}</p>}
            {meuPasso && <p data-meu-passo className="m-0 mt-2 text-[13.5px]"><span style={{ color: C.ambar }}>Seu próximo passo:</span> {meuPasso.passo}</p>}
            {ultimo.ataArquivoId && (
              <p className="m-0 mt-2 text-[12.5px]" style={{ color: C.apagado }}>
                A ata está nos arquivos do estudo, na pasta “Conselho · Atas”.
                {onVerArquivos && <button type="button" onClick={onVerArquivos} className="z-foco ml-2 rounded-[3px] px-1 underline" style={{ color: C.traco }}>Ver os arquivos</button>}
              </p>
            )}
          </section>
        )}

        <section aria-label="Os sete níveis" className="rounded-[6px] border p-3" style={{ borderColor: C.fio, background: C.folha }}>
          <div className="mb-2 text-[11.5px] uppercase tracking-wider" style={{ color: C.apagado }}>Os sete níveis · {rotuloCiclo(conselho.ciclo)}</div>
          <GalhoConselho nos={nos} ciclo={conselho.ciclo} />
          {podeAvancar && (
            <button type="button" onClick={onAvancar} className="mt-3 rounded-[6px] border px-3 py-1.5 text-[13px] font-semibold" style={{ borderColor: C.fio, background: C.fundo, color: C.tinta }}>
              {fechou ? `Abrir a Temporada ${conselho.ciclo + 1}` : "Chamar o conselho para o próximo nível"}
            </button>
          )}
        </section>
      </div>
      </div>
    </div>
  );
}

/** DELETE do próprio Caderno (o que a pessoa contou ao padrinho neste estudo) */
export async function apagarCaderno(estudoId: string): Promise<string | null> {
  const r = await fetch(`/api/estudo/${encodeURIComponent(estudoId)}/conselho/caderno`, { method: "DELETE" }).catch(() => null);
  return r?.ok ? null : "Não deu para apagar agora. Tente de novo.";
}
function EspacoAberto({ estudoId, onVerArquivos }: { estudoId: string; onVerArquivos?: () => void }) {
  return <EspacoDeConstrucao material={useMaterial(estudoId)} onVerArquivos={onVerArquivos} />;
}

/** a mesma tela ligada ao servidor; `ligado` = `recursos.conselho` do GET do estudo (sem ele, nada) */
export function PainelConselhoAberto({ estudoId, ligado, assinar, onVerArquivos }: { estudoId: string; ligado: boolean; assinar?: Assinar; onVerArquivos?: () => void }) {
  const { estado, recarregar } = useConselho(estudoId, { ligado, assinar });
  if (!ligado) return null;
  const avancar = () => { void fetch(`/api/estudo/${estudoId}/conselho`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ avancar: true }) }).then(() => recarregar()).catch(() => {}); };
  return <PainelConselho estado={estado} onVerArquivos={onVerArquivos} onAvancar={avancar} onApagarCaderno={() => apagarCaderno(estudoId)} espaco={<EspacoAberto estudoId={estudoId} onVerArquivos={onVerArquivos} />} />;
}

/** o galho compacto, para o topo do Mapa vivo */
export function GalhoConselhoAberto({ estudoId, ligado, assinar }: { estudoId: string; ligado: boolean; assinar?: Assinar }) {
  const { estado } = useConselho(estudoId, { ligado, assinar });
  if (!ligado || !estado.conselho) return null;
  return (
    <div className="flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2" style={{ borderColor: C.linha, background: C.fundo, fontFamily: LETRA }}>
      <style dangerouslySetInnerHTML={{ __html: CSS_CONSELHO }} />
      <span className="text-[11.5px] uppercase tracking-wider" style={{ color: C.apagado }}>Conselho</span>
      <GalhoConselho nos={estado.nos} ciclo={estado.conselho.ciclo} compacto />
    </div>
  );
}
