"use client";
/** Dica em degraus a partir do erro da prática (lib/forja/dicaDoErro): um degrau por pedido, nunca a resposta. */
import { useEffect, useMemo, useState } from "react";
import { dicaDoErro } from "@/lib/forja/dicaDoErro";

export default function DicaDoErro({ saida, codigo, linguagem }: { saida: string; codigo: string; linguagem: string }) {
  // no JavaScript o número de linha que chega é o da página que roda o código, não o do editor: fica de fora
  const d = useMemo(() => dicaDoErro(linguagem === "python" ? saida : saida.replace(/\s*\(line \d+\)/g, ""), linguagem === "python" ? codigo : ""), [saida, codigo, linguagem]);
  const [degrau, setDegrau] = useState(0);
  useEffect(() => setDegrau(0), [saida]);
  if (!d) return null;
  return (
    <div data-dica-do-erro className="mt-3 rounded-lg border border-current/20 p-3 text-sm">
      <p className="font-bold">{d.nome}</p>
      {degrau ? <ol className="mt-2 list-decimal space-y-1 pl-5">{d.degraus.slice(0, degrau).map((t) => <li key={t}>{t}</li>)}</ol> : null}
      {degrau < 3 ? <button type="button" onClick={() => setDegrau(degrau + 1)} className="mt-2 rounded-lg border border-current/30 px-3 py-1.5 font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">{degrau ? "Mais uma dica" : "Quero uma dica"}</button> : <p className="mt-2 opacity-75">Essas são as três dicas. A resposta é com você.</p>}
    </div>
  );
}
