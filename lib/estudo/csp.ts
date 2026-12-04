/**
 * lib/estudo/csp — as CSPs e a resposta binária de um arquivo de OUTRA pessoa aberto direto numa aba (a leitura pelo
 * estudo, peça 1, e a leitura do curso comprado): nada nele roda (um SVG com script, por exemplo); o HTML do diagrama
 * sai em sandbox, como em /api/studio/[id]/file.
 */
export const CSP_BINARIO = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'";
export const CSP_HTML = "sandbox allow-scripts allow-downloads allow-popups; default-src 'none'; style-src 'unsafe-inline' data:; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-ancestors 'self'";

export function binario(buf: Buffer, tipo: string, extra: Record<string, string> = {}): Response {
  return new Response(new Uint8Array(buf), {
    status: 200,
    headers: { "Content-Type": tipo, "Content-Length": String(buf.length), "Cache-Control": "private, max-age=3600", "Content-Security-Policy": CSP_BINARIO, "X-Content-Type-Options": "nosniff", ...extra },
  });
}
