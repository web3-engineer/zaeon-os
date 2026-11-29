"use client";
/**
 * Checkout — comprar um curso de autor na DEVNET. Dois jeitos, o mesmo preço (US$ → SOL na cotação, travada 10 min):
 *   - carteira Zaeon (um clique: o servidor assina com a carteira da pessoa, abastecida pelo tesouro);
 *   - Phantom (a carteira do navegador assina a mesma transação: 90% autor, 10% Zaeon, memo da compra).
 * O curso só abre depois que o SERVIDOR leu a transação na devnet (/confirmar). Mostra o link do explorer.
 */
import { useEffect, useState } from "react";
import { assinarEEnviar, conectar, provedorSolana } from "./phantom";
import "./mercado.css";

type Carteira = { endereco: string; saldoSol: number; abastecida: string; explorer: string };
type Props = { slug: string; titulo: string; precoUsd: number; onComprado: () => void; onFechar: () => void };

const curto = (s: string) => (s.length > 12 ? `${s.slice(0, 4)}…${s.slice(-4)}` : s);
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function json(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; body: any }> {
  const r = await fetch(url, init);
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) };
}
const post = (url: string, body: unknown) => json(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function Checkout({ slug, titulo, precoUsd, onComprado, onFechar }: Props) {
  const [carteira, setCarteira] = useState<Carteira | null>(null);
  const [jaTem, setJaTem] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pago, setPago] = useState<{ explorer: string } | null>(null);
  const [sol, setSol] = useState<number | null>(null);

  useEffect(() => {
    let vivo = true;
    void json(`/api/mercado/cursos/${slug}`).then((r) => { if (vivo && r.ok && (r.body.comprado || r.body.souAutor)) setJaTem(true); });
    void json("/api/mercado/carteira").then((r) => { if (vivo && r.ok) setCarteira(r.body); });
    return () => { vivo = false; };
  }, [slug]);

  /** a devnet leva uns segundos pra "confirmar": tenta de novo enquanto não acha */
  async function confirmar(compraId: string, assinatura: string) {
    for (let i = 0; i < 8; i++) {
      const r = await post(`/api/mercado/checkout/${compraId}/confirmar`, { assinatura });
      if (r.ok) return r.body as { explorer: string };
      if (r.body?.code !== "nao_encontrada" || i === 7) throw new Error(r.body?.error ?? "Não consegui confirmar o pagamento.");
      await espera(2_000);
    }
    throw new Error("Não consegui confirmar o pagamento.");
  }

  async function pagarZaeon() {
    setErro(null); setOcupado("Abrindo o checkout…");
    try {
      const c = await post("/api/mercado/checkout", { slug, carteira: "zaeon" });
      if (c.body?.code === "ja_comprado") { setJaTem(true); return; }
      if (!c.ok) throw new Error(c.body?.error ?? "Não consegui abrir o checkout.");
      setSol(c.body.sol);
      setOcupado("Pagando com a carteira Zaeon…");
      const p = await post(`/api/mercado/checkout/${c.body.compraId}/pagar`, {});
      if (!p.ok) throw new Error(p.body?.error ?? "O pagamento não saiu.");
      setOcupado("Conferindo na devnet…");
      setPago(await confirmar(c.body.compraId, p.body.assinatura));
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function pagarPhantom() {
    setErro(null);
    const prov = provedorSolana();
    if (!prov) { setErro("Nenhuma Phantom neste navegador. Instale a Phantom (e ative o modo testnet) ou pague com a carteira Zaeon."); return; }
    setOcupado("Conectando a Phantom…");
    try {
      const endereco = await conectar(prov);
      if (!endereco) throw new Error("A Phantom não devolveu o endereço.");
      const c = await post("/api/mercado/checkout", { slug, carteira: "externa", endereco });
      if (c.body?.code === "ja_comprado") { setJaTem(true); return; }
      if (!c.ok) throw new Error(c.body?.error ?? "Não consegui abrir o checkout.");
      setSol(c.body.sol);
      setOcupado("Assine na Phantom (devnet)…");
      const assinatura = await assinarEEnviar(prov, c.body.mensagem);
      setOcupado("Conferindo na devnet…");
      setPago(await confirmar(c.body.compraId, assinatura));
    } catch (e) {
      const m = (e as Error).message || "";
      setErro(/blockhash|simulat/i.test(m) ? "A Phantom parece estar na mainnet: ative o modo testnet (devnet) e tente de novo." : m);
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="mk-fundo" role="dialog" aria-modal="true" aria-label={`Comprar ${titulo}`} onClick={onFechar}>
      <div className="mk-caixa" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mk-fechar" onClick={onFechar} aria-label="Fechar">✕</button>
        <div className="mk-rot">Comprar curso · Solana devnet</div>
        <h3 className="mk-titulo">{titulo}</h3>
        <div className="mk-preco">US$ {precoUsd.toLocaleString("pt-BR")}</div>
        <div className="mk-sub">{sol != null ? `≈ ${sol.toLocaleString("pt-BR", { maximumFractionDigits: 6 })} SOL · ` : ""}pago em SOL de teste na devnet · 90% vai pro autor</div>

        {jaTem ? (
          <div className="mk-botoes"><div className="mk-ok">Este curso já é seu.</div><button type="button" className="mk-btn" onClick={onComprado}>Abrir curso</button></div>
        ) : pago ? (
          <div className="mk-ok">
            Pago na devnet ✓ <a href={pago.explorer} target="_blank" rel="noreferrer">ver no explorer</a>
            <div className="mk-botoes"><button type="button" className="mk-btn" onClick={onComprado}>Abrir curso</button></div>
          </div>
        ) : (
          <>
            {carteira && (
              <div className="mk-cart">
                <span>Carteira Zaeon <a href={carteira.explorer} target="_blank" rel="noreferrer">{curto(carteira.endereco)}</a></span>
                <span>{carteira.saldoSol.toLocaleString("pt-BR", { maximumFractionDigits: 4 })} SOL{carteira.abastecida === "falhou" ? " · o faucet está seco agora" : ""}</span>
              </div>
            )}
            <div className="mk-botoes">
              <button type="button" className="mk-btn" disabled={!!ocupado} onClick={pagarZaeon}>Pagar com a carteira Zaeon</button>
              <button type="button" className="mk-btn mk-sec" disabled={!!ocupado} onClick={pagarPhantom}>Pagar com a Phantom (devnet)</button>
            </div>
            {ocupado && <div className="mk-sub" style={{ marginTop: 10 }}>{ocupado}</div>}
          </>
        )}
        {erro && <div className="mk-erro">{erro}</div>}
      </div>
    </div>
  );
}
