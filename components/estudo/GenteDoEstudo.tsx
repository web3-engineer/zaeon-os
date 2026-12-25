"use client";
/**
 * GenteDoEstudo — as FOTOS de quem divide o estudo comigo, no cabeçalho da Sala (e, no PR do redesign, na tira da
 * conversa minimizada). Bolinha verde = está com o estudo aberto agora; selo âmbar = mensagens dela que não li.
 * Clicar abre a conversa direta (janelinha). Mensagens desligadas: a foto só mostra o nome.
 */
import type { GenteEstudo } from "@/lib/estudo/gente";
import { C } from "./estilo";

export const MAX_FOTOS = 5;

export function Foto({ p, tam = 28 }: { p: Pick<GenteEstudo, "nome" | "imagem">; tam?: number }) {
  return (
    <span aria-hidden className="grid shrink-0 place-items-center overflow-hidden rounded-full border-[1.5px] font-semibold"
      style={{ width: tam, height: tam, borderColor: C.traco, background: C.folha, color: C.tinta, fontSize: Math.round(tam * 0.42) }}>
      {p.imagem ? <img src={p.imagem} alt="" className="h-full w-full object-cover" /> : (p.nome.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

export default function GenteDoEstudo({ gente, online, naoLidas, podeConversar, onAbrir, vertical = false }: {
  gente: readonly GenteEstudo[];
  online: ReadonlySet<string>;
  naoLidas: Readonly<Record<string, number>>;
  podeConversar: boolean;
  onAbrir(userId: string): void;
  vertical?: boolean;
}) {
  if (!gente.length) return null;
  const vistas = gente.slice(0, MAX_FOTOS), resto = gente.slice(MAX_FOTOS);
  return (
    <div role="group" aria-label="Quem estuda com você" className={`flex items-center ${vertical ? "flex-col gap-2" : "gap-1.5"}`}>
      {vistas.map((p) => {
        const on = online.has(p.userId), n = naoLidas[p.userId] ?? 0;
        const rotulo = `${podeConversar ? "Conversar com " : ""}${p.nome}${on ? " (online)" : ""}${n ? `, ${n} ${n === 1 ? "mensagem nova" : "mensagens novas"}` : ""}`;
        return (
          <button key={p.userId} type="button" aria-label={rotulo} title={rotulo} aria-disabled={!podeConversar || undefined}
            onClick={() => { if (podeConversar) onAbrir(p.userId); }}
            className={`z-foco relative rounded-full [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:-inset-2 [@media(pointer:coarse)]:after:content-[''] ${podeConversar ? "cursor-pointer hover:brightness-110" : "cursor-default"}`}>
            <Foto p={p} />
            {on && <span data-online className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2" style={{ background: C.verde, borderColor: C.fundo }} />}
            {n > 0 && (
              <span data-nao-lidas className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold tabular-nums"
                style={{ background: C.ambar, color: C.sobre }}>{n > 99 ? "99+" : n}</span>
            )}
          </button>
        );
      })}
      {resto.length > 0 && (
        <span className="text-[12px] tabular-nums" style={{ color: C.suave }} title={resto.map((p) => p.nome).join(", ")}>+{resto.length}</span>
      )}
    </div>
  );
}
