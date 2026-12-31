"use client";
/**
 * Compartilhar — só o dono: busca gente pelo nome (GET /api/estudo/[id]/pessoas?q=), convida como editor ou leitor
 * (POST, o convite chega pra pessoa aceitar), lista quem já está (GET ?membros=1) e remove (DELETE ?userId=).
 * Remover tem "Desfazer" (#896, item 05): a pessoa sai da lista na hora e o DELETE só vai quando o aviso some
 * (REMOVER_MS), ou ao fechar a janela. Convite com a foto da conta e "Leitor" como padrão (#896, item 10).
 * #919: o papel é escolhido em dois botões, Leitor | Editor, e não numa lista do navegador (a lista aberta saía com as
 * cores do sistema e o "Leitor" quase sumia no teste do #917).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { C, LETRA } from "./estilo";
import LinkDeConvite from "./LinkDeConvite";

type Pessoa = { id: string; name: string | null; image?: string | null; course?: string | null };
type Membro = { userId: string; nome: string; papel: string };
type Estado = "enviando" | "enviado" | "ja_esta" | "falhou";

const PAPEL: Record<string, string> = { editor: "Editor", leitor: "Leitor" };
/** quanto tempo o "Desfazer" de remover fica na janela */
export const REMOVER_MS = 6000;
/** quem é convidado sem escolher vira leitor: o menor poder que já serve (o dono troca para editor) */
export const PAPEL_PADRAO = "leitor";

function Foto({ p }: { p: Pessoa }) {
  const nome = (p.name ?? "").trim();
  const iniciais = nome.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join("") || "?";
  // eslint-disable-next-line @next/next/no-img-element
  if (p.image) return <img src={p.image} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />;
  return <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold" style={{ background: C.folha, border: `1px solid ${C.fio}`, color: C.traco }}>{iniciais}</span>;
}

/** Leitor | Editor lado a lado: um clique, as duas opções à vista e iguais em todo navegador */
function EscolhaDePapel({ nome, valor, onEscolher }: { nome: string; valor: string; onEscolher: (papel: string) => void }) {
  return (
    <div role="group" aria-label={`Papel de ${nome}`} className="mt-1 inline-flex rounded-[4px] border p-0.5" style={{ borderColor: C.fio, background: C.folha }}>
      {(["leitor", "editor"] as const).map((papel) => {
        const marcado = valor === papel;
        return (
          <button
            key={papel} type="button" aria-pressed={marcado} onClick={() => onEscolher(papel)}
            className="z-foco rounded-[3px] px-2.5 py-0.5 text-[12.5px]"
            style={marcado ? { background: C.realce, color: C.tinta, fontWeight: 600, boxShadow: `inset 0 0 0 1px ${C.traco}` } : { color: C.suave }}
          >
            {PAPEL[papel]}
          </button>
        );
      })}
    </div>
  );
}

export default function Compartilhar({ estudoId, onFechar }: { estudoId: string; onFechar: () => void }) {
  const base = `/api/estudo/${encodeURIComponent(estudoId)}/pessoas`;
  const [membros, setMembros] = useState<Membro[] | null>(null);
  const [q, setQ] = useState("");
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [papelDe, setPapelDe] = useState<Record<string, string>>({});
  const [estado, setEstado] = useState<Record<string, Estado>>({});
  const [erroMembros, setErroMembros] = useState(false);
  const busca = useRef(0);
  // #930: o termo cuja resposta já chegou — "Ninguém com esse nome" só depois dela (antes piscava enquanto buscava)
  const [buscado, setBuscado] = useState("");

  const lerMembros = useCallback(async () => {
    try {
      const r = await fetch(`${base}?membros=1`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErroMembros(true); return; }
      setMembros(Array.isArray(d.membros) ? d.membros : []);
    } catch { setErroMembros(true); }
  }, [base]);
  useEffect(() => { void lerMembros(); }, [lerMembros]);

  useEffect(() => {
    const termo = q.trim();
    const n = ++busca.current;
    if (termo.length < 2) { setPessoas([]); return; }
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`${base}?q=${encodeURIComponent(termo)}`, { cache: "no-store" });
        const d = await r.json().catch(() => ({}));
        if (n === busca.current) { setPessoas(r.ok && Array.isArray(d.pessoas) ? d.pessoas : []); setBuscado(termo); }
      } catch { if (n === busca.current) { setPessoas([]); setBuscado(termo); } }
    }, 250);
    return () => clearTimeout(t);
  }, [q, base]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onFechar]);

  const convidar = async (p: Pessoa) => {
    const papel = papelDe[p.id] ?? PAPEL_PADRAO;
    setEstado((s) => ({ ...s, [p.id]: "enviando" }));
    try {
      const r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: p.id, papel }) });
      setEstado((s) => ({ ...s, [p.id]: r.ok ? "enviado" : r.status === 409 ? "ja_esta" : "falhou" }));
    } catch { setEstado((s) => ({ ...s, [p.id]: "falhou" })); }
  };

  // ── remover com "Desfazer": sai da lista na hora; o DELETE espera o aviso sumir ──
  const [saindo, setSaindo] = useState<Membro | null>(null);
  const saindoRef = useRef<Membro | null>(null);
  const timerSaida = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmarSaida = useCallback(() => {
    const m = saindoRef.current; if (!m) return;
    if (timerSaida.current) { clearTimeout(timerSaida.current); timerSaida.current = null; }
    saindoRef.current = null; setSaindo(null);
    void (async () => {
      try {
        const r = await fetch(`${base}?userId=${encodeURIComponent(m.userId)}`, { method: "DELETE" });
        if (!r.ok) throw new Error("falhou");
      } catch { void lerMembros(); } // não saiu: a lista volta a mostrar a pessoa
    })();
  }, [base, lerMembros]);
  const remover = (m: Membro) => {
    confirmarSaida(); // uma segunda remoção confirma a primeira
    saindoRef.current = m; setSaindo(m);
    setMembros((ms) => (ms ?? []).filter((x) => x.userId !== m.userId));
    timerSaida.current = setTimeout(confirmarSaida, REMOVER_MS);
  };
  const desfazerSaida = () => {
    const m = saindoRef.current; if (!m) return;
    if (timerSaida.current) { clearTimeout(timerSaida.current); timerSaida.current = null; }
    saindoRef.current = null; setSaindo(null);
    setMembros((ms) => (ms && !ms.some((x) => x.userId === m.userId) ? [...ms, m] : ms));
  };
  // fechar a janela confirma a remoção que estava esperando
  useEffect(() => () => confirmarSaida(), [confirmarSaida]);

  const ids = new Set((membros ?? []).map((m) => m.userId));
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: "rgba(5,15,30,.6)" }} onMouseDown={onFechar}>
      <div
        role="dialog" aria-modal="true" aria-label="Compartilhar"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-[6px] border p-5" style={{ background: C.fundo, borderColor: C.fio, color: C.tinta, fontFamily: LETRA }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold">Compartilhar</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="z-foco rounded-[3px] p-1" style={{ color: C.apagado }}><X className="h-4 w-4" /></button>
        </div>
        <h3 className="mt-3 text-[13px] font-semibold">Chamar por link</h3>
        <div className="mt-1.5"><LinkDeConvite estudoId={estudoId} podeTrocar /></div>

        <h3 className="mt-5 text-[13px] font-semibold">Chamar pelo nome</h3>
        <p className="mt-1 text-[12.5px] leading-snug" style={{ color: C.suave }}>Editor mexe na árvore e conversa no estudo. Leitor só vê. A pessoa recebe o convite e aceita.</p>

        <input
          type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar pessoa pelo nome" placeholder="Buscar pessoa pelo nome"
          className="mt-4 w-full rounded-[3px] border bg-transparent px-2.5 py-1.5 text-[13.5px] outline-none" style={{ borderColor: C.fio, color: C.tinta }}
        />
        {pessoas.length > 0 && (
          <ul className="mt-2 space-y-1">
            {pessoas.map((p) => {
              const nome = p.name || "Sem nome", e = estado[p.id];
              return (
                <li key={p.id} className="flex items-center gap-2 rounded-[3px] px-1 py-1">
                  <Foto p={p} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px]">{nome}</p>
                    {p.course && <p className="truncate text-[12px]" style={{ color: C.apagado }}>{p.course}</p>}
                    {!(ids.has(p.id) || e === "ja_esta" || e === "enviado") && (
                      <EscolhaDePapel nome={nome} valor={papelDe[p.id] ?? PAPEL_PADRAO} onEscolher={(papel) => setPapelDe((s) => ({ ...s, [p.id]: papel }))} />
                    )}
                  </div>
                  {ids.has(p.id) || e === "ja_esta" ? <span className="text-[12px]" style={{ color: C.apagado }}>Já está no estudo</span>
                    : e === "enviado" ? <span className="text-[12px]" style={{ color: C.verde }}>Convite enviado</span>
                    : (
                        <button
                          type="button" onClick={() => void convidar(p)} disabled={e === "enviando"} aria-label={`Convidar ${nome}`}
                          className="z-foco rounded-[3px] px-2.5 py-1 text-[12.5px] font-semibold disabled:opacity-40" style={{ background: C.ambar, color: C.sobre }}
                        >
                          {e === "falhou" ? "Tentar de novo" : "Convidar"}
                        </button>
                    )}
                </li>
              );
            })}
          </ul>
        )}
        {q.trim().length >= 2 && pessoas.length === 0 && (buscado === q.trim()
          ? <p className="mt-2 text-[12.5px]" style={{ color: C.apagado }}>Ninguém com esse nome ainda.</p>
          : <p role="status" className="mt-2 text-[12.5px]" style={{ color: C.apagado }}>Buscando…</p>)}

        <h3 className="mt-5 text-[13px] font-semibold">Quem está no estudo</h3>
        {erroMembros ? <p className="mt-1 text-[12.5px]" style={{ color: C.coral }}>Não consegui ler a lista agora.</p>
          : membros === null ? <p className="mt-1 text-[12.5px]" style={{ color: C.apagado }}>Lendo…</p>
          : membros.length === 0 ? <p className="mt-1 text-[12.5px]" style={{ color: C.apagado }}>Só você, por enquanto.</p>
          : (
            <ul className="mt-1.5 space-y-1">
              {membros.map((m) => {
                const nome = m.nome || "Sem nome";
                return (
                  <li key={m.userId} className="flex items-center gap-2 px-1 py-1">
                    <span className="min-w-0 flex-1 truncate text-[13.5px]">{nome}</span>
                    <span className="text-[12px]" style={{ color: C.suave }}>{PAPEL[m.papel] ?? m.papel}</span>
                    <button type="button" onClick={() => remover(m)} aria-label={`Remover ${nome}`} className="z-foco rounded-[3px] px-2 py-1 text-[12px]" style={{ color: C.coral }}>Remover</button>
                  </li>
                );
              })}
            </ul>
          )}
        {saindo && (
          <div role="status" className="mt-3 flex items-center gap-3 rounded-[4px] border px-3 py-2 text-[13px]" style={{ borderColor: C.ambar, background: C.folha }}>
            <span className="min-w-0 flex-1 truncate">{saindo.nome || "A pessoa"} saiu do estudo</span>
            <button type="button" onClick={desfazerSaida} className="z-foco shrink-0 rounded-[3px] px-2 py-1 font-semibold" style={{ color: C.ambarTexto }}>Desfazer</button>
          </div>
        )}
      </div>
    </div>
  );
}
