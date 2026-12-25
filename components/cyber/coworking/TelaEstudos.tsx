"use client";
/**
 * TelaEstudos — a TELA DE ESTUDOS da nave inicial (fatia "telas" do coworking vivo): ver os estudos, criar um, mudar
 * o título e abrir no tablet. Usa as mesmas rotas do laboratório por um serviço injetável
 * (lib/cyber/coworking/estudosNave); pra editar de verdade, "Abrir" leva ao laboratório no tablet, já no estudo.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { LIMITE, podeEditar, type EstudoNave, type ServicoEstudos } from "@/lib/cyber/coworking/estudosNave";

const quando = (iso: string | null): string => {
  if (!iso) return "";
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return "";
  const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  return dias <= 0 ? "hoje" : dias === 1 ? "ontem" : dias < 30 ? `há ${dias} dias` : d.toLocaleDateString("pt-BR");
};

export default function TelaEstudos({ servico, abrir, fechar, onde, temaInicial }: { /** a Zaeon sugeriu um tema: o campo já vem preenchido (quem cria é a pessoa) */ temaInicial?: string; servico: ServicoEstudos; /** leva ao tablet, já neste estudo */ abrir: (estudoId: string) => void; fechar: () => void; /** de onde a tela abriu (o subtítulo) */ onde: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [estudos, setEstudos] = useState<EstudoNave[] | null>(null);
  const [erro, setErro] = useState("");
  const [texto, setTexto] = useState(() => (temaInicial ?? "").slice(0, LIMITE.temaMax));
  const [ocupado, setOcupado] = useState<"" | "criar" | "gerar" | "renomear">("");
  const [comIA, setComIA] = useState(false);
  const [editando, setEditando] = useState<{ id: string; titulo: string } | null>(null);
  const vivo = useRef(true);
  useEffect(() => { const d = dialog.current; if (d && !d.open) d.showModal(); vivo.current = true; return () => { vivo.current = false; }; }, []);

  const carregar = useCallback(async () => {
    const r = await servico.listar(); if (!vivo.current) return;
    if (r.ok) { setEstudos(r.valor); setErro(""); } else { setEstudos([]); setErro(r.erro); }
  }, [servico]);
  useEffect(() => { void carregar(); void servico.podeGerar().then((v) => { if (vivo.current) setComIA(v); }); }, [carregar, servico]);

  const criar = async (modo: "criar" | "gerar") => {
    if (ocupado || !texto.trim()) return;
    setOcupado(modo); setErro("");
    const r = modo === "gerar" ? await servico.gerar(texto) : await servico.criar(texto);
    if (!vivo.current) return;
    setOcupado("");
    if (!r.ok) { setErro(r.erro); return; }
    setTexto(""); abrir(r.valor.id);   // o estudo novo abre no tablet (é lá que ele ganha lições)
  };
  const enviar = (e: FormEvent) => { e.preventDefault(); void criar("criar"); };
  const renomear = async (e: FormEvent) => {
    e.preventDefault(); if (!editando || ocupado) return;
    setOcupado("renomear"); setErro("");
    const r = await servico.renomear(editando.id, editando.titulo);
    if (!vivo.current) return;
    setOcupado("");
    if (!r.ok) { setErro(r.erro); return; }
    setEstudos((l) => (l ?? []).map((x) => (x.id === editando.id ? { ...x, titulo: r.valor.titulo } : x))); setEditando(null);
  };

  return (
    <dialog ref={dialog} onClose={fechar} onClick={(e) => { if (e.target === dialog.current) fechar(); }} aria-labelledby="tela-estudos-titulo"
      className="m-auto w-[min(94vw,680px)] rounded-3xl border border-emerald-300/30 bg-[#06101a]/95 p-0 text-white shadow-2xl backdrop:bg-black/60">
      <div className="flex max-h-[min(86vh,720px)] flex-col p-5 sm:p-6">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-200/80">{onde}</p>
            <h2 id="tela-estudos-titulo" className="mt-1 text-xl font-semibold">Estudos</h2>
          </div>
          <button type="button" onClick={fechar} aria-label="Fechar" className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-white/15 text-white/80 hover:bg-white/10">✕</button>
        </header>

        <form onSubmit={enviar} className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3">
          <label htmlFor="tela-estudos-novo" className="text-xs font-semibold text-white/80">Começar um estudo novo</label>
          <input id="tela-estudos-novo" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={LIMITE.temaMax} placeholder="Ex.: redes neurais do zero" autoComplete="off"
            className="mt-2 min-h-[44px] w-full rounded-xl border border-white/15 bg-black/40 px-3 text-sm text-white placeholder:text-white/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300" />
          <div className="mt-2 flex flex-wrap gap-2">
            {comIA && <button type="button" disabled={!!ocupado || texto.trim().length < LIMITE.temaMin} onClick={() => void criar("gerar")} className="min-h-[42px] flex-1 rounded-full bg-emerald-300 px-4 text-sm font-semibold text-slate-950 disabled:opacity-50">{ocupado === "gerar" ? "A IA está traçando…" : "Traçar com a IA"}</button>}
            <button type="submit" disabled={!!ocupado || !texto.trim() || texto.trim().length > LIMITE.titulo} className={`min-h-[42px] flex-1 rounded-full px-4 text-sm font-semibold disabled:opacity-50 ${comIA ? "border border-white/20 text-white" : "bg-emerald-300 text-slate-950"}`}>{ocupado === "criar" ? "Criando…" : "Criar em branco"}</button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-white/50">O estudo abre no tablet, onde ele ganha lições e onde você conversa com a Aura sobre ele.</p>
        </form>

        {erro && <p role="alert" className="mt-3 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">{erro}</p>}

        <h3 className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-white/55">Os seus estudos</h3>
        <div className="mt-2 min-h-[120px] flex-1 overflow-y-auto pr-1">
          {estudos === null ? <p className="py-6 text-center text-sm text-white/55">Carregando…</p>
            : estudos.length === 0 ? (!erro && <p className="py-6 text-center text-sm text-white/55">Você ainda não tem estudos. Comece um aí em cima.</p>)
            : (
              <ul className="space-y-2">
                {estudos.map((e) => (
                  <li key={e.id} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    {editando?.id === e.id ? (
                      <form onSubmit={renomear} className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`renomear-${e.id}`} className="sr-only">Novo título</label>
                        <input id={`renomear-${e.id}`} autoFocus value={editando.titulo} onChange={(ev) => setEditando({ id: e.id, titulo: ev.target.value })} maxLength={LIMITE.titulo}
                          className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/20 bg-black/40 px-3 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300" />
                        <button type="submit" disabled={ocupado === "renomear" || !editando.titulo.trim()} className="min-h-[42px] rounded-full bg-emerald-300 px-4 text-sm font-semibold text-slate-950 disabled:opacity-50">Salvar</button>
                        <button type="button" onClick={() => setEditando(null)} className="min-h-[42px] rounded-full border border-white/15 px-4 text-sm text-white/80">Cancelar</button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{e.titulo}</p>
                          <p className="mt-0.5 truncate text-xs text-white/55">
                            {e.licoes ? `${e.feitas} de ${e.licoes} lições` : "Sem lições ainda"}{e.onde ? ` · agora: ${e.onde}` : ""}{e.dono ? ` · de ${e.dono}` : ""}{quando(e.atualizadoEm) ? ` · ${quando(e.atualizadoEm)}` : ""}
                          </p>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={e.pct} aria-label={`Progresso de ${e.titulo}`}>
                            <div className="h-full rounded-full bg-emerald-300" style={{ width: `${e.pct}%` }} />
                          </div>
                        </div>
                        {podeEditar(e) && <button type="button" onClick={() => setEditando({ id: e.id, titulo: e.titulo })} aria-label={`Mudar o título de ${e.titulo}`} title="Mudar o título" className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-white/15 text-white/75 hover:bg-white/10">✎</button>}
                        <button type="button" onClick={() => abrir(e.id)} className="min-h-[42px] shrink-0 rounded-full bg-emerald-300 px-4 text-sm font-semibold text-slate-950">Abrir</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
        </div>
      </div>
    </dialog>
  );
}
