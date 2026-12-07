"use client";

/**
 * #927: erro ao desenhar uma tela (a navbar continua). Antes não existia: o erro subia até o Next e aparecia a tela
 * branca "Application error". Pedaço que sumiu num deploy = recarrega sozinha; o resto = aviso no visual da Zaeon.
 */
import { TelaDeErro } from "@/components/sistema/TelaDeErro";

export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <TelaDeErro error={error} reset={reset} />;
}
