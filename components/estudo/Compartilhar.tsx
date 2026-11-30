"use client";
/**
 * Compartilhar — só o dono: busca gente pelo nome (GET /api/estudo/[id]/pessoas?q=), convida como editor ou leitor
 * (POST, o convite chega pra pessoa aceitar), lista quem já está (GET ?membros=1) e remove (DELETE ?userId=).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { C, LETRA } from "./estilo";

type Pessoa = { id: string; name: string | null; course?: string | null };
type Membro = { userId: string; nome: string; papel: string };
type Estado = "enviando" | "enviado" | "ja_esta" | "falhou";

const PAPEL: Record<string, string> = { editor: "Editor", leitor: "Leitor" };

export default function Compartilhar({ estudoId, onFechar }: { estudoId: string; onFechar: () => void }) {
  const base = `/api/estudo/${encodeURIComponent(estudoId)}/pessoas`;
  const [membros, setMembros] = useState<Membro[] | null>(null);
  const [q, setQ] = useState("");
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [papelDe, setPapelDe] = useState<Record<string, string>>({});
  const [estado, setEstado] = useState<Record<string, Estado>>({});
  const [erroMembros, setErroMembros] = useState(false);
  const busca = useRef(0);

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
        if (n === busca.current) setPessoas(r.ok && Array.isArray(d.pessoas) ? d.pessoas : []);
      } catch { if (n === busca.current) setPessoas([]); }
    }, 250);
    return () => clearTimeout(t);
  }, [q, base]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onFechar]);

  const convidar = async (p: Pessoa) => {
    const papel = papelDe[p.id] ?? "editor";
    setEstado((s) => ({ ...s, [p.id]: "enviando" }));
    try {
      const r = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: p.id, papel }) });
      setEstado((s) => ({ ...s, [p.id]: r.ok ? "enviado" : r.status === 409 ? "ja_esta" : "falhou" }));
    } catch { setEstado((s) => ({ ...s, [p.id]: "falhou" })); }
  };

  const remover = async (m: Membro) => {
    const antes = membros;
    setMembros((ms) => (ms ?? []).filter((x) => x.userId !== m.userId));
    try {
      const r = await fetch(`${base}?userId=${encodeURIComponent(m.userId)}`, { method: "DELETE" });
      if (!r.ok) setMembros(antes);
    } catch { setMembros(antes); }
  };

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
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px]">{nome}</p>
                    {p.course && <p className="truncate text-[11.5px]" style={{ color: C.apagado }}>{p.course}</p>}
                  </div>
                  {ids.has(p.id) || e === "ja_esta" ? <span className="text-[12px]" style={{ color: C.apagado }}>Já está no estudo</span>
                    : e === "enviado" ? <span className="text-[12px]" style={{ color: C.verde }}>Convite enviado</span>
                    : (
                      <>
                        <select
                          aria-label={`Papel de ${nome}`} value={papelDe[p.id] ?? "editor"} onChange={(ev) => setPapelDe((s) => ({ ...s, [p.id]: ev.target.value }))}
                          className="rounded-[3px] border bg-transparent px-1.5 py-1 text-[12.5px]" style={{ borderColor: C.fio, color: C.tinta }}
                        >
                          <option value="editor" style={{ color: "#000" }}>Editor</option>
                          <option value="leitor" style={{ color: "#000" }}>Leitor</option>
                        </select>
                        <button
                          type="button" onClick={() => void convidar(p)} disabled={e === "enviando"} aria-label={`Convidar ${nome}`}
                          className="z-foco rounded-[3px] px-2.5 py-1 text-[12.5px] font-semibold disabled:opacity-40" style={{ background: C.ambar, color: C.fundo }}
                        >
                          {e === "falhou" ? "Tentar de novo" : "Convidar"}
                        </button>
                      </>
                    )}
                </li>
              );
            })}
          </ul>
        )}
        {q.trim().length >= 2 && pessoas.length === 0 && <p className="mt-2 text-[12.5px]" style={{ color: C.apagado }}>Ninguém com esse nome ainda.</p>}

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
                    <button type="button" onClick={() => void remover(m)} aria-label={`Remover ${nome}`} className="z-foco rounded-[3px] px-2 py-1 text-[12px]" style={{ color: C.coral }}>Remover</button>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
    </div>
  );
}
