"use client";
/**
 * MenuLink — o "Link" do board (só o dono): copia um link de edição ou de leitura (#901 itens 12 e 14).
 * - 12: era um <details>, que só fechava clicando de novo em "Link". Agora fecha ao clicar fora, com Esc e depois de copiar.
 * - 14: o link vem do servidor e só DEPOIS é copiado; quando a resposta demora, o navegador recusa a cópia (ela precisa
 *   vir logo depois de um clique). Antes: nada aparecia entre o clique e a mensagem (e cada clique novo criava outro
 *   link) e, na recusa, o link cru aparecia cortado e sem dar pra selecionar. Agora: "Gerando link…" na hora, os botões
 *   travam até terminar e, se a cópia falhar, o link fica num campo selecionável com o botão "Copiar" (esse clique é
 *   novo, então o navegador aceita).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link2, X } from "lucide-react";
import { useFecharFora } from "./fecharFora";

type Papel = "editor" | "leitor";
type Estado =
  | { tipo: "gerando"; papel: Papel }
  | { tipo: "copiado"; papel: Papel }
  | { tipo: "manual"; papel: Papel; link: string }
  | { tipo: "erro"; msg: string }
  | null;

/** quanto tempo o "copiado" fica na tela */
export const AVISO_LINK_MS = 5000;
const NOME: Record<Papel, string> = { editor: "edição", leitor: "leitura" };

export default function MenuLink({ convidar }: { convidar: (papel: Papel) => Promise<string | null> }) {
  const [aberto, setAberto] = useState(false);
  const [estado, setEstado] = useState<Estado>(null);
  const raiz = useRef<HTMLDivElement>(null), gatilho = useRef<HTMLButtonElement>(null);
  const fechar = useCallback(() => setAberto(false), []);
  useFecharFora(raiz, aberto, fechar, gatilho);
  const gerando = estado?.tipo === "gerando";

  // o "copiado" some sozinho; o link manual e o erro ficam até a pessoa fechar
  useEffect(() => {
    if (estado?.tipo !== "copiado") return;
    const t = setTimeout(() => setEstado(null), AVISO_LINK_MS);
    return () => clearTimeout(t);
  }, [estado]);

  const copiar = async (papel: Papel) => {
    if (gerando) return;
    setEstado({ tipo: "gerando", papel });
    // revisão do #903: o "Link" só aparece pro dono, então sem link é FALHA do pedido (rede ou servidor), não falta de
    // permissão; e um erro lançado não pode deixar o "Gerando link…" preso. O menu fecha pra o aviso aparecer.
    const link = await convidar(papel).catch(() => null);
    setAberto(false);
    if (!link) { setEstado({ tipo: "erro", msg: "Não consegui gerar o link agora. Tente de novo." }); return; }
    try { await navigator.clipboard.writeText(link); setEstado({ tipo: "copiado", papel }); }
    catch { setEstado({ tipo: "manual", papel, link }); }
  };
  const copiarDeNovo = async (papel: Papel, link: string) => {
    try { await navigator.clipboard.writeText(link); setEstado({ tipo: "copiado", papel }); } catch { /* fica o campo: dá pra selecionar e copiar à mão */ }
  };

  return (
    <div ref={raiz} className="relative">
      <button ref={gatilho} type="button" className="board-tool" aria-haspopup="menu" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
        <Link2 size={14} aria-hidden="true" /> Link
      </button>
      {aberto && (
        <div role="menu" aria-label="Copiar link do board" className="absolute left-0 top-full z-[100] mt-2 flex min-w-[190px] flex-col gap-1 rounded-xl border border-sky-300/30 bg-[#061e34] p-2 shadow-xl">
          {(["editor", "leitor"] as const).map((p) => (
            <button key={p} type="button" role="menuitem" disabled={gerando} onClick={() => void copiar(p)}
              className="rounded-lg px-2 py-2 text-left hover:bg-sky-300/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:cursor-wait disabled:opacity-50">
              {estado?.tipo === "gerando" && estado.papel === p ? "Gerando link…" : `Copiar link de ${NOME[p]}`}
            </button>
          ))}
        </div>
      )}
      {estado && estado.tipo !== "gerando" && (
        <div role="status" className="absolute left-0 top-full z-[99] mt-2 w-[min(88vw,380px)] select-text rounded-lg border border-sky-300/30 bg-[#061e34] px-3 py-2 text-[13px] text-sky-50 shadow-xl" style={aberto ? { visibility: "hidden" } : undefined}>
          {estado.tipo === "copiado" && <p>Link de {NOME[estado.papel]} copiado — vale 7 dias.</p>}
          {estado.tipo === "erro" && <div className="flex items-center gap-2"><p className="min-w-0 flex-1 text-amber-100">{estado.msg}</p><button type="button" aria-label="Fechar aviso" onClick={() => setEstado(null)} className="shrink-0 rounded p-1 hover:bg-sky-300/10"><X size={14} aria-hidden="true" /></button></div>}
          {estado.tipo === "manual" && (
            <div>
              <div className="flex items-center gap-2"><p className="min-w-0 flex-1">O navegador não deixou copiar. Copie o link de {NOME[estado.papel]} (vale 7 dias):</p><button type="button" aria-label="Fechar aviso" onClick={() => setEstado(null)} className="shrink-0 rounded p-1 hover:bg-sky-300/10"><X size={14} aria-hidden="true" /></button></div>
              <div className="mt-2 flex gap-2">
                <input readOnly value={estado.link} aria-label={`Link de ${NOME[estado.papel]}`} onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 select-text rounded border border-sky-300/30 bg-sky-950 px-2 py-1.5 font-mono text-[12px] text-sky-50" />
                <button type="button" onClick={() => void copiarDeNovo(estado.papel, estado.link)} className="shrink-0 rounded-md bg-[#ffd36b] px-2.5 py-1 text-[12px] font-semibold text-[#051c32] hover:brightness-110">Copiar</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
