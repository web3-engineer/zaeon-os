/** lib/mensagens/pdfjs.ts — o leitor de PDF (pdfjs), carregado só quando precisa, com o worker da mesma versão. (CLIENTE) */
export async function carregarPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = "https://unpkg.com/pdfjs-dist@3.4.120/build/pdf.worker.min.js";
  return pdfjs;
}
