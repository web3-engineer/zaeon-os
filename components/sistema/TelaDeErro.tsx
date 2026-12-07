"use client";

/**
 * TelaDeErro — #927: no lugar da tela branca em inglês ("Application error: a client-side exception has occurred").
 * Usada por app/error.tsx (erro numa tela, a navbar fica) e app/global-error.tsx (erro no layout).
 *
 *  - pedaço do site que sumiu num deploy (ChunkLoadError) → recarrega sozinha, no máximo 1× por minuto, e mostra
 *    "Atualizando…" enquanto isso;
 *  - já recarregou há menos de 1 min (o erro voltou) → "Saiu uma versão nova da Zaeon" + Atualizar (sem laço);
 *  - outro erro → "Algo deu errado nesta tela" + Tentar de novo (reset) e Atualizar a página.
 *
 * Estilo INLINE de propósito: se o pedaço que sumiu for o CSS, a tela continua no visual da Zaeon (o mesmo do aviso
 * "demorando" do public/sw.js).
 */
import { useEffect, useState, type CSSProperties } from "react";
import { ehErroDeChunk, recarregarSeForChunk, type Recarga } from "@/lib/ui/versaoNova";

type Estado = Recarga | "pensando";

const S: Record<string, CSSProperties> = {
  tela: { minHeight: "100svh", display: "grid", placeItems: "center", padding: 24, boxSizing: "border-box", textAlign: "center", background: "#030014", color: "#e8f3ff", font: '16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif' },
  anel: { width: 44, height: 44, margin: "0 auto 20px", borderRadius: "50%", border: "3px solid rgba(56,240,255,.25)", borderTopColor: "#38f0ff", animation: "zaeon-gira 1s linear infinite" },
  titulo: { fontSize: 20, margin: "0 0 8px", fontWeight: 600 },
  texto: { margin: "0 auto 24px", color: "#9fb2d4", maxWidth: 360 },
  botoes: { display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" },
  principal: { minHeight: 44, padding: "0 22px", borderRadius: 999, border: "1px solid rgba(56,240,255,.5)", background: "rgba(56,240,255,.12)", color: "#e8f3ff", font: "inherit", fontWeight: 600, cursor: "pointer" },
  discreto: { minHeight: 44, padding: "0 22px", borderRadius: 999, border: "1px solid rgba(255,255,255,.15)", background: "transparent", color: "#9fb2d4", font: "inherit", cursor: "pointer" },
};

export function TelaDeErro({ error, reset }: { error: unknown; reset?: () => void }) {
  const [estado, setEstado] = useState<Estado>(() => (ehErroDeChunk(error) ? "pensando" : "nao_e_chunk")); // erro comum não pisca "Atualizando"

  useEffect(() => {
    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* sem storage */ }
    const r = recarregarSeForChunk(error, { storage, recarregar: () => window.location.reload() });
    // erro que NÃO é de deploy: fica no console (com o digest do Next, quando vem do servidor) para dar para investigar
    if (r === "nao_e_chunk") console.error("[TelaDeErro]", (error as { digest?: string } | null)?.digest ?? "", error);
    setEstado(r);
  }, [error]);

  const atualizar = () => window.location.reload();

  if (estado === "pensando" || estado === "recarregou") {
    return (
      <main style={S.tela} data-tela-erro="atualizando">
        <div>
          <style>{"@keyframes zaeon-gira{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){[data-anel]{animation:none!important}}"}</style>
          <div style={S.anel} data-anel aria-hidden />
          <h1 role="status" style={S.titulo}>Atualizando a Zaeon…</h1>
        </div>
      </main>
    );
  }

  if (estado === "ja_recarregou") {
    return (
      <main style={S.tela} data-tela-erro="versao">
        <div>
          <h1 role="status" style={S.titulo}>Saiu uma versão nova da Zaeon</h1>
          <p style={S.texto}>Esta tela ainda é da versão anterior. Atualize para continuar de onde parou.</p>
          <div style={S.botoes}><button type="button" onClick={atualizar} style={S.principal}>Atualizar</button></div>
        </div>
      </main>
    );
  }

  return (
    <main style={S.tela} data-tela-erro="erro">
      <div>
        <h1 role="alert" style={S.titulo}>Algo deu errado nesta tela</h1>
        <p style={S.texto}>Não foi nada que você fez. Tente de novo; se continuar, atualize a página.</p>
        <div style={S.botoes}>
          {reset && <button type="button" onClick={() => reset()} style={S.principal}>Tentar de novo</button>}
          <button type="button" onClick={atualizar} style={reset ? S.discreto : S.principal}>Atualizar a página</button>
        </div>
      </div>
    </main>
  );
}

export default TelaDeErro;
