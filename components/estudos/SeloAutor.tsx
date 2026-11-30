/** SeloAutor — "✓ Autor verificado · <trilha>" (P4), com link pra prova pública. Sem trilha, nada. */
export default function SeloAutor({ trilha, slug, className = "" }: { trilha?: string; slug?: string; className?: string }) {
  if (!trilha) return null;
  const rotulo = <>✓ Autor verificado · {trilha}</>;
  return slug
    ? <a href={`/verificado/${slug}`} className={`font-semibold text-emerald-300 hover:underline ${className}`} title="Ver a prova do selo" onClick={(e) => e.stopPropagation()}>{rotulo}</a>
    : <span className={`font-semibold text-emerald-300 ${className}`}>{rotulo}</span>;
}
