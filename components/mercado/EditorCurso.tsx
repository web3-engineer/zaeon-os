"use client";
/**
 * EditorCurso — o autor verificado transforma o estudo com selo em CURSO: o agente monta o rascunho (módulos com estudo
 * e prova), o autor edita, define o preço (US$ 5–20) e publica no Marketplace. A prova de cada módulo é editada como
 * JSON (o formato do Solana Basics); o servidor valida tudo de novo antes de publicar.
 */
import { useEffect, useState } from "react";
import { PRECO_MAX_USD, PRECO_MIN_USD, precoValido } from "@/lib/mercado/preco";
import "./mercado.css";

type Modulo = { titulo: string; estudo: string; prova: unknown[] };
type Props = { pesquisaSlug: string; slugInicial?: string; onFechar: () => void };

export default function EditorCurso({ pesquisaSlug, slugInicial, onFechar }: Props) {
  const [slug, setSlug] = useState<string | null>(slugInicial ?? null);
  const [titulo, setTitulo] = useState("");
  const [resumo, setResumo] = useState("");
  const [preco, setPreco] = useState("10");
  const [status, setStatus] = useState("rascunho");
  const [mods, setMods] = useState<{ titulo: string; estudo: string; prova: string }[]>([]);
  const [carregando, setCarregando] = useState<string | null>("O agente está montando o rascunho a partir do seu estudo…");
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        let s = slugInicial ?? null;
        if (!s) {
          const r = await fetch("/api/mercado/cursos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pesquisa: pesquisaSlug }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error ?? "Não consegui montar o rascunho.");
          s = j.slug as string;
        }
        const r = await fetch(`/api/mercado/cursos/${s}`);
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.souAutor) throw new Error("Não consegui abrir o curso.");
        if (!vivo) return;
        setSlug(s); setTitulo(j.curso.titulo); setResumo(j.curso.resumo ?? ""); setPreco(String(j.curso.precoUsd)); setStatus(j.curso.status);
        setMods((j.modulosCrus as Modulo[]).map((m) => ({ titulo: m.titulo, estudo: m.estudo, prova: JSON.stringify(m.prova, null, 2) })));
        setCarregando(null);
      } catch (e) {
        if (vivo) { setErro((e as Error).message); setCarregando(null); }
      }
    })();
    return () => { vivo = false; };
  }, [pesquisaSlug, slugInicial]);

  const muda = (i: number, campo: "titulo" | "estudo" | "prova", v: string) => setMods((ms) => ms.map((m, j) => (j === i ? { ...m, [campo]: v } : m)));

  async function salvar(publicar: boolean) {
    setErro(null); setSalvo(null);
    const precoUsd = Number(preco.replace(",", "."));
    if (!precoValido(precoUsd)) { setErro(`O preço vai de US$ ${PRECO_MIN_USD} a US$ ${PRECO_MAX_USD}.`); return; }
    let modulos: Modulo[];
    try {
      modulos = mods.map((m, i) => {
        try { return { titulo: m.titulo, estudo: m.estudo, prova: JSON.parse(m.prova) }; } catch { throw new Error(`Módulo ${i + 1}: a prova não é um JSON válido.`); }
      });
    } catch (e) { setErro((e as Error).message); return; }
    const r = await fetch(`/api/mercado/cursos/${slug}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulo, resumo, precoUsd, modulos, publicar }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(j.error ?? "Não consegui salvar."); return; }
    if (publicar) setStatus("publicado");
    setSalvo(publicar ? "Publicado no Marketplace ✓" : "Salvo ✓");
  }

  return (
    <div className="mk-fundo" role="dialog" aria-modal="true" aria-label="Transformar em curso" onClick={onFechar}>
      <div className="mk-caixa mk-larga" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mk-fechar" onClick={onFechar} aria-label="Fechar">✕</button>
        <div className="mk-rot">Curso do autor verificado · {status === "publicado" ? "publicado" : "rascunho"}</div>
        {carregando ? <p className="mk-sub">{carregando}</p> : (
          <>
            <label className="mk-campo">Título<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} /></label>
            <label className="mk-campo">Resumo<textarea rows={2} value={resumo} onChange={(e) => setResumo(e.target.value)} maxLength={600} /></label>
            <label className="mk-campo">Preço (US$ {PRECO_MIN_USD}–{PRECO_MAX_USD}, pago em SOL na devnet)<input inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} /></label>
            {mods.map((m, i) => (
              <div className="mk-mod" key={i}>
                <label className="mk-campo">Módulo {i + 1}<input value={m.titulo} onChange={(e) => muda(i, "titulo", e.target.value)} /></label>
                <label className="mk-campo">Estudo (markdown)<textarea rows={6} value={m.estudo} onChange={(e) => muda(i, "estudo", e.target.value)} /></label>
                <label className="mk-campo">Prova (JSON: q-choice / q-written)<textarea rows={6} value={m.prova} onChange={(e) => muda(i, "prova", e.target.value)} style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }} /></label>
              </div>
            ))}
            <div className="mk-botoes">
              <button type="button" className="mk-btn" onClick={() => void salvar(true)}>Publicar no Marketplace</button>
              <button type="button" className="mk-btn mk-sec" onClick={() => void salvar(false)}>Salvar rascunho</button>
            </div>
          </>
        )}
        {salvo && <div className="mk-ok">{salvo}</div>}
        {erro && <div className="mk-erro">{erro}</div>}
      </div>
    </div>
  );
}
