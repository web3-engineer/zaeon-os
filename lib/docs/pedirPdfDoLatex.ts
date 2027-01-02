/**
 * lib/docs/pedirPdfDoLatex.ts — O NAVEGADOR PEDE O PDF DE UM .tex (POST /api/docs/latex/pdf).
 * Devolve o arquivo pronto ou o recado e os motivos, já em frases. Nada fica guardado: o PDF vive na aba.
 */
export type PdfDoLatex = { ok: true; blob: Blob; nome: string } | { ok: false; recado: string; motivos: string[] };

export async function pedirPdfDoLatex(p: { tex: string; bib?: string; nome?: string }, buscar: typeof fetch = fetch): Promise<PdfDoLatex> {
  let r: Response;
  try {
    r = await buscar("/api/docs/latex/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tex: p.tex, bib: p.bib ?? "", nome: p.nome ?? "" }) });
  } catch { return { ok: false, recado: "Não consegui falar com o servidor. Confira a conexão e tente de novo.", motivos: [] }; }
  if (r.ok && (r.headers.get("Content-Type") ?? "").startsWith("application/pdf")) {
    const nome = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? "documento.pdf";
    // a conexão pode cair no meio do arquivo, depois dos cabeçalhos
    try { return { ok: true, blob: await r.blob(), nome }; }
    catch { return { ok: false, recado: "A conexão caiu enquanto o PDF chegava. Tente de novo.", motivos: [] }; }
  }
  const j = await r.json().catch(() => null) as { erro?: unknown; motivos?: unknown } | null;
  return {
    ok: false, recado: typeof j?.erro === "string" && j.erro ? j.erro : "Não consegui gerar o PDF.",
    motivos: (Array.isArray(j?.motivos) ? j.motivos : []).filter((m): m is string => typeof m === "string").slice(0, 20),
  };
}

/** entrega o arquivo ao navegador como download */
export function baixarBlob(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
