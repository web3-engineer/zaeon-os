"use client";
/**
 * PreviaLink — o cartão embaixo de uma mensagem com link (#988, ideia 8): a imagem, o site, o título e a descrição.
 * Quem busca a página é o servidor (/api/mensagens/previa-link); a mesma URL é pedida uma vez só por aba.
 * Sem prévia (o site não tem título, está fora do ar ou é endereço bloqueado), não aparece nada.
 */
import { useEffect, useState } from "react";
import type { PreviaDeLink } from "@/lib/mensagens/previaLink";
import { TXT, TXT_2, TXT_MUDO } from "@/lib/canal/vidro";

const pedidas = new Map<string, Promise<PreviaDeLink | null>>();

export function pedirPrevia(url: string): Promise<PreviaDeLink | null> {
  let p = pedidas.get(url);
  if (!p) {
    p = fetch(`/api/mensagens/previa-link?url=${encodeURIComponent(url)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j?.previa?.titulo ? (j.previa as PreviaDeLink) : null))
      .catch(() => null);
    pedidas.set(url, p);
  }
  return p;
}

export default function PreviaLink({ url, minha }: { url: string; minha: boolean }) {
  const [previa, setPrevia] = useState<PreviaDeLink | null>(null);
  const [semImagem, setSemImagem] = useState(false);
  useEffect(() => {
    let vivo = true;
    void pedirPrevia(url).then((p) => { if (vivo) setPrevia(p); });
    return () => { vivo = false; };
  }, [url]);
  if (!previa) return null;
  return (
    <a data-previa-link="" href={previa.url} target="_blank" rel="noopener noreferrer nofollow"
      className={`mt-1.5 block overflow-hidden rounded-xl ring-1 transition-colors ${minha ? "bg-white/15 ring-white/25 hover:bg-white/20" : "bg-white/70 ring-slate-900/10 hover:bg-white dark:bg-white/[0.06] dark:ring-white/10 dark:hover:bg-white/[0.1]"}`}>
      {previa.imagem && !semImagem && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/mensagens/previa-link?img=${encodeURIComponent(previa.imagem)}`} alt="" loading="lazy" onError={() => setSemImagem(true)}
          className="block aspect-[1.91/1] w-full bg-black/5 object-cover dark:bg-white/5" />
      )}
      <span className="block px-2.5 py-2">
        <span className={`block truncate text-[11px] uppercase tracking-wide ${minha ? "text-cyan-50/80" : TXT_MUDO}`}>{previa.site}</span>
        <span className={`line-clamp-2 text-[13px] font-semibold leading-snug ${minha ? "text-white" : TXT}`}>{previa.titulo}</span>
        {previa.descricao && <span className={`mt-0.5 line-clamp-2 text-[12px] leading-snug ${minha ? "text-cyan-50/85" : TXT_2}`}>{previa.descricao}</span>}
      </span>
    </a>
  );
}
