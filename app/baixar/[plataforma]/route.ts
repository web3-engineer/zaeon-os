import { ROTA_DA_SECAO, ehPlataforma, enderecoDoArquivo } from "@/lib/apps/downloads";

/**
 * /baixar/windows e /baixar/android: o endereço fixo do instalador. Manda para o arquivo do lançamento atual
 * (lib/apps/downloads.ts); sem instalador daquela plataforma, ou com nome desconhecido, volta para a seção App.
 * O destino é relativo de propósito: atrás do proxy, o endereço que o servidor enxerga não é o do site.
 */
export function GET(_req: Request, { params }: { params: { plataforma: string } }) {
  const destino = ehPlataforma(params.plataforma) ? enderecoDoArquivo(params.plataforma) : null;
  return new Response(null, {
    status: 302,
    // sem guardar: na troca de versão o mesmo endereço passa a apontar para outro arquivo
    headers: { Location: destino ?? ROTA_DA_SECAO, "Cache-Control": "no-store" },
  });
}
