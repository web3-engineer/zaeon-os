"use client";
/**
 * PAINEL DOS COMPONENTES DO AGENTE: cada ferramenta e cada skill como uma ficha, com as TRÊS PORTAS que ela precisa
 * atravessar para chegar ao turno de um aluno. A trilha de portas é o centro da tela: mostra onde a peça parou.
 * Só desenha o que recebe (lib/inventario/componentes); não busca nada.
 */
import { useMemo, useState } from "react";
import { GLASS_STYLES } from "@/components/ui/GlassPanel";
import { NOME_DO_ESTADO, type EstadoDaPeca, type Ficha, type ResumoDoInventario } from "@/lib/inventario/componentes";

const COR: Record<EstadoDaPeca, string> = { chamavel: "#22d3ee", depende_do_servidor: "#fbbf24", desligada: "#a78bfa", sem_permissao: "#fb7185", recusada: "#fb7185" };
const ESTADOS: EstadoDaPeca[] = ["chamavel", "depende_do_servidor", "desligada", "sem_permissao", "recusada"];
const RISCO: Record<string, string> = { read: "Só lê", write: "Cria ou altera", destructive: "Apaga", desconhecido: "Risco não declarado" };

/** as três portas de uma peça e quais ela já passou */
export function portasDe(f: Ficha): { nome: string; passou: boolean }[] {
  if (f.tipo === "skill") { const lida = f.estado !== "recusada"; return [{ nome: "Lida do disco", passou: lida }, { nome: "No cardápio", passou: lida && f.estado !== "desligada" }, { nome: "Abre no turno", passou: f.estado === "chamavel" }]; }
  return [{ nome: "Registrada", passou: f.registrada }, { nome: "Com permissão", passou: f.agentes.length > 0 }, { nome: "No turno", passou: f.estado === "chamavel" }];
}

function Trilha({ f }: { f: Ficha }) {
  const portas = portasDe(f), cor = COR[f.estado], parou = portas.findIndex((p) => !p.passou); // só a PRIMEIRA porta fechada leva o aviso
  return (
    <ol data-trilha aria-label="Portas até o turno" style={{ display: "flex", alignItems: "flex-start", gap: 0, margin: "12px 0 0", padding: 0, listStyle: "none" }}>
      {portas.map((p, i) => (
        <li key={p.nome} data-passou={p.passou ? "sim" : "nao"} style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <span aria-hidden style={{ width: 11, height: 11, borderRadius: 99, flex: "none", background: p.passou ? cor : "transparent", border: `1.5px solid ${p.passou ? cor : "rgba(255,255,255,0.28)"}`, boxShadow: p.passou ? `0 0 10px ${cor}88` : "none" }} />
            {i < portas.length - 1 && <span aria-hidden style={{ flex: 1, height: 1.5, background: p.passou && portas[i + 1].passou ? cor : "rgba(255,255,255,0.16)" }} />}
          </div>
          <span style={{ display: "block", marginTop: 5, fontSize: 11, lineHeight: 1.25, color: p.passou ? "#d7d7ea" : "#767692" }}>{p.nome}{i === parou ? " (parou aqui)" : ""}</span>
        </li>
      ))}
    </ol>
  );
}

const chip: React.CSSProperties = { display: "inline-block", padding: "2px 9px", borderRadius: 99, fontSize: 11.5, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)", color: "#d7d7ea" };

function Cartao({ f }: { f: Ficha }) {
  const cor = COR[f.estado];
  return (
    <details data-ficha={f.nome} data-estado={f.estado} className="inv-ficha" style={{ ...GLASS_STYLES.inner, padding: "14px 16px", borderColor: f.estado === "chamavel" ? "rgba(255,255,255,0.10)" : `${cor}66` }}>
      <summary style={{ cursor: "pointer", listStyle: "none" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
          <code style={{ fontSize: 13.5, fontWeight: 600, color: "#fff", overflowWrap: "anywhere" }}>{f.nome}</code>
          <span style={{ flex: "none", fontSize: 11.5, fontWeight: 600, color: cor }}>{NOME_DO_ESTADO[f.estado]}</span>
        </div>
        <p style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.45, color: "#b9b9d2", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{f.faz || f.porque}</p>
        <Trilha f={f} />
      </summary>
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.09)", fontSize: 13, lineHeight: 1.5, color: "#d7d7ea" }}>
        <p style={{ margin: 0 }}><strong style={{ color: "#fff" }}>Por que está assim.</strong> {f.porque}</p>
        <p style={{ margin: "8px 0 0" }}><strong style={{ color: "#fff" }}>Como é chamada.</strong> {f.comoChama}</p>
        {f.tipo === "ferramenta" ? (
          <>
            <p style={{ margin: "10px 0 4px", color: "#9595b4" }}>Quem pode usar</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{f.agentes.length ? f.agentes.map((a) => <span key={a} style={chip}>{a}</span>) : <span style={{ ...chip, borderColor: `${cor}88`, color: cor }}>nenhuma agente</span>}</div>
            <p style={{ margin: "10px 0 4px", color: "#9595b4" }}>O que ela faz no mundo e o que tira ela do turno</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              <span style={chip}>{RISCO[f.risco] ?? f.risco}</span><span style={chip}>{f.origem === "conector" ? "Vem de um conector" : "Da casa"}</span>
              {f.saiSemInternet && <span style={chip}>Sai com “Não buscar na internet”</span>}{f.saiSoConsulta && <span style={chip}>Sai com “Só consultar”</span>}{f.pesoNoCardapio > 0 && <span data-peso-da-ficha style={chip}>{f.pesoNoCardapio} letras no cardápio</span>}
            </div>
          </>
        ) : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            <span style={chip}>Família: {f.familia}</span>{f.agente && <span style={chip}>Ligada à {f.agente}</span>}<span style={chip}>{f.naLoja ? "Tem card na loja" : "Sem card na loja"}</span>
            {f.letras > 0 && <span style={chip}>Procedimento de {f.letras.toLocaleString("pt-BR")} letras</span>}{f.tags.map((t) => <span key={t} style={chip}>{t}</span>)}
          </div>
        )}
      </div>
    </details>
  );
}

/** os avisos para fora (webhooks) do servidor, como o admin os vê; vem de lib/agent/avisosDeFora-boot `resumoDosAvisos` */
export type AvisosNoPainel = { ligado: boolean; destino: string | null; tipos: string[]; enviados: number; falhas: number };

export default function PainelDosComponentes({ fichas, resumo, avisos }: { fichas: readonly Ficha[]; resumo: ResumoDoInventario; avisos?: AvisosNoPainel }) {
  const [tipo, setTipo] = useState<"tudo" | "ferramenta" | "skill">("tudo");
  const [estado, setEstado] = useState<EstadoDaPeca | null>(null);
  const [agente, setAgente] = useState("");
  const [busca, setBusca] = useState("");
  const agentes = useMemo(() => [...new Set(fichas.flatMap((f) => (f.tipo === "ferramenta" ? f.agentes : [])))].sort(), [fichas]);
  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return fichas.filter((f) => (tipo === "tudo" || f.tipo === tipo) && (!estado || f.estado === estado) && (!agente || (f.tipo === "ferramenta" ? f.agentes.includes(agente) : f.estado === "chamavel")) && (!q || f.nome.toLowerCase().includes(q) || f.faz.toLowerCase().includes(q)));
  }, [fichas, tipo, estado, agente, busca]);
  const botao = (ativo: boolean): React.CSSProperties => ({ padding: "7px 14px", borderRadius: 99, fontSize: 13, cursor: "pointer", color: ativo ? "#fff" : "#b9b9d2", background: ativo ? "linear-gradient(180deg, rgba(255,255,255,0.22), rgba(255,255,255,0.06))" : "transparent", border: `1px solid ${ativo ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.12)"}` });
  const problemas = resumo.precisamDeAtencao;
  return (
    <section data-painel-componentes style={{ color: "#e8e8f4", maxWidth: 1480, margin: "0 auto" }}>
      <style>{`.inv-ficha summary::-webkit-details-marker{display:none}.inv-ficha summary:focus-visible,.inv-barra button:focus-visible,.inv-filtros button:focus-visible{outline:2px solid #22d3ee;outline-offset:3px;border-radius:10px}.inv-ficha[open]{background:rgba(255,255,255,0.07)!important}.inv-grade{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));align-items:start}`}</style>
      <h1 style={{ margin: 0, fontSize: "clamp(24px,3vw,34px)", fontWeight: 650, letterSpacing: "-0.02em" }}>O que a agente consegue chamar</h1>
      <p style={{ margin: "8px 0 0", maxWidth: 700, fontSize: 14.5, lineHeight: 1.55, color: "#b9b9d2" }}>Cada peça precisa atravessar três portas para chegar ao turno de um aluno. A trilha em cada ficha mostra onde ela está; a que parou no meio existe no código e não pode ser usada.</p>

      <div className="inv-barra" style={{ ...GLASS_STYLES.shell, marginTop: 20, padding: 16 }}>
        <div role="img" aria-label={ESTADOS.map((e) => `${resumo.porEstado[e]} ${NOME_DO_ESTADO[e]}`).join(", ")} style={{ display: "flex", height: 10, borderRadius: 99, overflow: "hidden", background: "rgba(255,255,255,0.08)" }}>
          {ESTADOS.filter((e) => resumo.porEstado[e] > 0).map((e) => <span key={e} style={{ flex: resumo.porEstado[e], background: COR[e], opacity: e === "recusada" ? 0.6 : 1 }} />)}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 10px", marginTop: 12 }}>
          {ESTADOS.map((e) => (
            <button key={e} type="button" data-filtro-estado={e} aria-pressed={estado === e} onClick={() => setEstado(estado === e ? null : e)} style={{ ...botao(estado === e), display: "flex", alignItems: "center", gap: 8 }}>
              <span aria-hidden style={{ width: 8, height: 8, borderRadius: 99, background: COR[e] }} /><strong style={{ color: "#fff" }}>{resumo.porEstado[e]}</strong> {NOME_DO_ESTADO[e]}
            </button>
          ))}
        </div>
        <p data-aviso={problemas.length ? "problema" : "limpo"} style={{ margin: "12px 0 0", fontSize: 13.5, color: problemas.length ? "#fda4af" : "#9595b4" }}>
          {problemas.length ? `${problemas.length === 1 ? "Uma peça existe e não pode ser chamada" : `${problemas.length} peças existem e não podem ser chamadas`}: ${problemas.join(", ")}.` : `${resumo.ferramentas} ferramentas e ${resumo.skills} skills. Nenhuma peça registrada está presa antes do turno.`}
        </p>
      </div>

      {resumo.cardapio.letras > 0 && (
        <p data-peso style={{ margin: "12px 2px 0", fontSize: 13, color: "#9595b4" }}>
          <strong style={{ color: "#d7d7ea" }}>Cardápio de ferramentas: {resumo.cardapio.letras.toLocaleString("pt-BR")} letras.</strong>{" "}
          É o texto que a agente lê para escolher o que chamar, até duas vezes por turno (cada agente vê só as suas). As mais pesadas: {resumo.cardapio.maisPesadas.map((m) => `${m.nome} (${m.letras})`).join(", ")}.
        </p>
      )}

      {avisos && (
        <p data-avisos={avisos.ligado ? "ligado" : "desligado"} style={{ margin: "12px 2px 0", fontSize: 13, color: "#9595b4" }}>
          <strong style={{ color: avisos.ligado ? "#22d3ee" : "#d7d7ea" }}>Avisos para fora {avisos.ligado ? "ligados" : "sem destino"}.</strong>{" "}
          {avisos.ligado ? `Cada turno do chat avisa ${avisos.destino ?? "o destino configurado"} (${avisos.tipos.join(", ")}). Desde que o servidor subiu: ${avisos.enviados} entregues, ${avisos.falhas} com falha.` : "Nenhum aviso sai enquanto o servidor não tiver AVISOS_DE_FORA_URL e AVISOS_DE_FORA_SEGREDO."}
        </p>
      )}

      <div className="inv-filtros" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, margin: "18px 0 14px" }}>
        {([["tudo", "Tudo"], ["ferramenta", "Ferramentas"], ["skill", "Skills"]] as const).map(([v, r]) => <button key={v} type="button" data-filtro-tipo={v} aria-pressed={tipo === v} onClick={() => setTipo(v)} style={botao(tipo === v)}>{r}</button>)}
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#9595b4", marginLeft: 6 }}>Pelo olhar de
          <select data-filtro-agente value={agente} onChange={(e) => setAgente(e.target.value)} style={{ padding: "7px 10px", borderRadius: 10, fontSize: 13, color: "#fff", background: "rgba(0,0,0,0.35)", border: "1px solid rgba(255,255,255,0.14)" }}>
            <option value="">todas as agentes</option>{agentes.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <input data-busca type="search" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar por nome ou pelo que faz" placeholder="Buscar" style={{ flex: "1 1 180px", maxWidth: 320, marginLeft: "auto", padding: "8px 12px", borderRadius: 10, fontSize: 13.5, color: "#fff", background: "rgba(0,0,0,0.35)", border: "1px solid rgba(255,255,255,0.14)" }} />
      </div>

      <p data-contagem style={{ margin: "0 0 10px", fontSize: 12.5, color: "#767692" }}>{visiveis.length} de {fichas.length}. Toque numa ficha para ver como ela é chamada.</p>
      <div className="inv-grade">{visiveis.map((f) => <Cartao key={`${f.tipo}:${f.nome}`} f={f} />)}</div>
      {!visiveis.length && <p style={{ padding: "40px 0", textAlign: "center", color: "#9595b4" }}>Nada com esses filtros. Limpe a busca ou escolha outro estado.</p>}
    </section>
  );
}
