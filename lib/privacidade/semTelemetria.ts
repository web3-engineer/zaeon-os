/**
 * SEM TELEMETRIA DE TERCEIROS (PURO): a regra que a página de privacidade declara e o teste ao lado garante.
 * A Zaeon não instala pacote de análise de audiência, de gravação de sessão nem de anúncio, e nenhum arquivo do site
 * carrega o script de um desses serviços. O teste lê o package.json e o código de verdade a cada rodada: quem
 * acrescentar um desses, quebra o teste e tem de mudar a declaração junto.
 * Fora do alcance: recursos de terceiros que não são telemetria (fontes, vídeo incorporado, bibliotecas de rede de
 * distribuição) seguem existindo e estão ditos na página; registros de acesso do próprio servidor também.
 */
export const PACOTES_PROIBIDOS: readonly RegExp[] = [
  /^@?sentry(\/|$)/, /^@sentry\//, /^posthog/, /^mixpanel/, /^@segment\//, /^analytics(-node)?$/, /^@amplitude\//, /^amplitude-js$/, /^react-ga4?$/, /^ga-4-react$/, /^@next\/third-parties$/,
  /^@vercel\/(analytics|speed-insights)$/, /^hotjar/, /^@hotjar\//, /^react-hotjar$/, /^logrocket/, /^@fullstory\//, /^@datadog\/browser-/, /^newrelic$/, /^@newrelic\//, /^@bugsnag\//, /^bugsnag/, /^plausible-tracker$/,
  /^react-facebook-pixel$/, /^@microsoft\/clarity$/, /^heap-api$/, /^@rudderstack\//, /^@openreplay\//, /^smartlook-client$/, /^@intercom\/messenger-js-sdk$/,
];
export const ENDERECOS_PROIBIDOS: readonly RegExp[] = [
  /googletagmanager\.com/i, /google-analytics\.com/i, /\bgtag\s*\(\s*["']/, /connect\.facebook\.net/i, /\bfbq\s*\(\s*["']/, /static\.hotjar\.com/i, /clarity\.ms\/tag/i, /cdn\.segment\.com/i, /plausible\.io\/js/i,
  /(?:app|us|eu)\.posthog\.com/i, /cdn\.mxpnl\.com/i, /cdn\.amplitude\.com/i, /cdn\.(?:lr-ingest|logrocket)\.(?:io|com)/i, /fullstory\.com\/s\/fs\.js/i, /browser\.sentry-cdn\.com/i, /ingest\.(?:us\.|de\.)?sentry\.io/i,
  /js-agent\.newrelic\.com/i, /datadoghq-browser-agent\.com/i, /snap\.licdn\.com/i, /analytics\.tiktok\.com/i, /static\.ads-twitter\.com/i, /doubleclick\.net/i, /googlesyndication\.com/i, /cdn\.heapanalytics\.com/i, /cdn\.rudderlabs\.com/i,
];
/** Os pacotes instalados (nomes) que são de telemetria. */
export const pacotesDeTelemetria = (nomes: readonly string[]): string[] => nomes.filter((n) => PACOTES_PROIBIDOS.some((re) => re.test(n))).sort();
/** As linhas de um arquivo que carregam ou chamam um serviço de telemetria (número da linha, a partir de 1). */
export function rastreadoresNoTexto(texto: string): { linha: number; trecho: string }[] {
  const out: { linha: number; trecho: string }[] = [];
  String(texto ?? "").split("\n").forEach((l, i) => { if (ENDERECOS_PROIBIDOS.some((re) => re.test(l))) out.push({ linha: i + 1, trecho: l.trim().slice(0, 160) }); });
  return out;
}
