"use client";

/**
 * #927: erro no próprio layout (o app/error.tsx não alcança). Aqui o Next troca o layout inteiro, então precisa do
 * <html> e do <body>. Sem importar CSS de propósito: a TelaDeErro tem estilo inline (o CSS pode ser o que sumiu).
 */
import { TelaDeErro } from "@/components/sistema/TelaDeErro";

export default function ErroGlobal({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0 }}>
        <TelaDeErro error={error} reset={reset} />
      </body>
    </html>
  );
}
