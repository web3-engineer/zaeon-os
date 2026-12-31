"use client";
/** Aviso acima da caixa de mensagem: o rascunho parece ter uma chave de acesso, uma senha ou um número de cartão
 *  (lib/agent/memory-segredos, só esses três tipos; e-mail, telefone e CPF não disparam). A pessoa tira com um clique
 *  ou envia assim mesmo: o aviso não bloqueia o envio. Nada do rascunho sai do navegador para essa conferência. */
import { useMemo } from "react";
import { varrerSegredos, type TipoDeSegredo } from "@/lib/agent/memory-segredos";

export const TIPOS_AVISADOS: readonly TipoDeSegredo[] = ["chave", "senha", "cartao"];
const NOME: Partial<Record<TipoDeSegredo, string>> = { chave: "uma chave de acesso", senha: "uma senha", cartao: "um número de cartão" };
const lista = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
export function AvisoDeSegredo({ texto, aoTrocar }: { texto: string; aoTrocar: (novo: string) => void }) {
  const r = useMemo(() => (texto.length >= 8 ? varrerSegredos(texto, TIPOS_AVISADOS) : null), [texto]);
  if (!r?.achados.length) return null;
  return (
    <p role="alert" data-aviso-de-segredo className="flex flex-wrap items-center gap-2 px-1 pb-2 text-[12.5px] text-amber-800 dark:text-amber-200">
      <span>A mensagem parece ter {lista(r.achados.map((t) => NOME[t]!))}. Se enviar assim, isso vai para o modelo e fica na conversa.</span>
      <button type="button" onClick={() => aoTrocar(r.limpo)} className="rounded-full border border-amber-400/70 px-2.5 py-0.5 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Tirar da mensagem</button>
    </p>
  );
}
