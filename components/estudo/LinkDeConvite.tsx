"use client";
/**
 * LinkDeConvite — o link "Chamar seus amigos pra estudar" de um estudo: pede ao servidor (só o dono recebe), mostra,
 * copia e, no celular, abre a folha de compartilhar do sistema. Quem abrir o link, logado, entra como leitor.
 * `jaPedir` = pede sozinho ao aparecer (o cartão de "Estudo criado"); sem ele, espera o clique (a janela Compartilhar).
 * `podeTrocar` mostra "Trocar o link", que mata os links já mandados.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Link2, Share2 } from "lucide-react";
import { C, MONO, tom } from "./estilo";

type Estado = "parado" | "pedindo" | "falhou";
const COPIADO_MS = 2200;

export default function LinkDeConvite({ estudoId, jaPedir = false, podeTrocar = false }: { estudoId: string; jaPedir?: boolean; podeTrocar?: boolean }) {
  const [link, setLink] = useState<string | null>(null);
  const [estado, setEstado] = useState<Estado>("parado");
  const [copiado, setCopiado] = useState(false);
  const [trocado, setTrocado] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const pedindo = useRef(false);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (relogio.current) clearTimeout(relogio.current); }, []);

  const pedir = useCallback(async (trocar = false) => {
    if (pedindo.current) return;
    pedindo.current = true;
    setEstado("pedindo");
    try {
      const r = await fetch(`/api/estudo/${estudoId}/chamada`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(trocar ? { trocar: true } : {}) });
      const d = (await r.json().catch(() => null)) as { url?: string } | null;
      if (r.ok && typeof d?.url === "string" && d.url.startsWith("/")) { setLink(`${window.location.origin}${d.url}`); setEstado("parado"); setTrocado(trocar); setCopiado(false); }
      else setEstado("falhou");
    } catch { setEstado("falhou"); }
    finally { pedindo.current = false; }
  }, [estudoId]);
  useEffect(() => { if (jaPedir) void pedir(); }, [jaPedir, pedir]);

  const copiar = async () => {
    if (!link) return;
    let ok = false;
    try { await navigator.clipboard.writeText(link); ok = true; } catch { /* sem permissão ou navegador antigo: seleciona pra pessoa copiar */ }
    if (!ok) { campo.current?.focus(); campo.current?.select(); try { ok = document.execCommand("copy"); } catch { ok = false; } }
    if (!ok) return;
    setCopiado(true);
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => setCopiado(false), COPIADO_MS);
  };
  const podeEnviar = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const enviar = () => { if (link) void navigator.share({ title: "Vem estudar comigo na Zaeon", url: link }).catch(() => undefined); };

  if (!link) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {estado === "pedindo" ? <p role="status" className="text-[13px]" style={{ color: C.suave }}>Criando o link…</p> : (
          <button type="button" onClick={() => void pedir()} className="z-foco z-alvo flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-[13px] font-semibold" style={{ borderColor: tom(C.traco, 55), color: C.traco }}>
            <Link2 className="h-3.5 w-3.5" aria-hidden /> {estado === "falhou" ? "Tentar de novo" : "Criar link de convite"}
          </button>
        )}
        {estado === "falhou" && <p role="alert" className="text-[12.5px]" style={{ color: C.coral }}>Não deu para criar o link agora.</p>}
      </div>
    );
  }
  return (
    <div>
      <div className="flex flex-wrap items-stretch gap-2">
        <input
          ref={campo} readOnly value={link} aria-label="Link de convite" onFocus={(e) => e.currentTarget.select()}
          className="z-foco min-w-0 flex-1 basis-[12rem] rounded-[8px] border bg-transparent px-2.5 py-1.5 text-[12.5px] outline-none"
          style={{ borderColor: C.fio, color: C.tinta, fontFamily: MONO }}
        />
        <button type="button" onClick={() => void copiar()} className="z-acao z-alvo flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[13px] font-semibold">
          {copiado ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />} {copiado ? "Link copiado" : "Copiar link"}
        </button>
        {podeEnviar && (
          <button type="button" onClick={enviar} className="z-foco z-alvo flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-[13px] font-semibold" style={{ borderColor: tom(C.traco, 55), color: C.traco }}>
            <Share2 className="h-3.5 w-3.5" aria-hidden /> Enviar
          </button>
        )}
      </div>
      <p className="mt-1.5 text-[12.5px] leading-snug" style={{ color: C.suave }}>
        Quem abrir o link entra no estudo para ler e estudar junto. Vale por 7 dias.
        {podeTrocar && <>{" "}<button type="button" onClick={() => void pedir(true)} disabled={estado === "pedindo"} className="z-foco rounded-[3px] underline underline-offset-2 disabled:opacity-40" style={{ color: C.traco }}>Trocar o link</button></>}
      </p>
      <p role="status" className="text-[12.5px]" style={{ color: estado === "falhou" ? C.coral : C.suave }}>
        {estado === "falhou" ? "Não deu para trocar o link agora." : trocado ? "Link novo criado. Os links antigos pararam de valer." : ""}
      </p>
    </div>
  );
}
