/**
 * A ABERTURA da landing: quando a logo pode sair de cena. Regra PURA (a tela está em components/main/Abertura.tsx).
 *
 * A logo aparece com o HTML, antes de qualquer JavaScript. Ela só sai quando o site embaixo está pronto — textos do
 * idioma e fontes — e nunca antes de terminar o desenho. O teto existe pra uma rede ruim não prender ninguém nela.
 */
/** o desenho da logo dura isto (o mesmo tempo das animações em abertura.module.css) */
export const DESENHO_MS = 1250;
/** quem pediu menos movimento vê a logo parada, só o bastante pra não piscar */
export const DESENHO_PARADO_MS = 350;
/** depois disto a logo sai mesmo que algo ainda esteja baixando */
export const TETO_MS = 6000;
/** o sumiço (o mesmo tempo da transição em abertura.module.css) */
export const SAIDA_MS = 600;

/** quanto falta pra logo sair, em ms, contando de quando ela apareceu; `null` = ainda depende do site ficar pronto */
export function faltaParaSair(a: { decorrido: number; pronto: boolean; menosMovimento: boolean }): number | null {
  if (a.decorrido >= TETO_MS) return 0;
  if (!a.pronto) return null;
  return Math.max(0, (a.menosMovimento ? DESENHO_PARADO_MS : DESENHO_MS) - a.decorrido);
}

/** os idiomas que existem em public/locales (os mesmos de src/i18n.ts) */
export const IDIOMAS = ["de", "en", "es", "fr", "ko", "pt", "zh"] as const;

/**
 * Script que roda junto com o HTML: adianta o download dos textos (antes eles só começavam depois de todo o
 * JavaScript). Mesma ordem de escolha do detector do i18next: ?lng → cookie → localStorage → sessionStorage → navegador.
 * O inglês vai junto porque é a reserva, e o i18next espera pelos dois.
 */
export const SCRIPT_IDIOMA = `(function(){try{var L=${JSON.stringify(IDIOMAS)},g=function(s){try{return window[s].getItem("i18nextLng")}catch(e){return null}},c=(document.cookie.match(/(?:^|; )i18next=([^;]+)/)||[])[1],q=(location.search.match(/[?&]lng=([^&]+)/)||[])[1];var v=[q,c,g("localStorage"),g("sessionStorage")].concat(navigator.languages||[navigator.language]),l="en";for(var i=0;i<v.length;i++){var b=(v[i]||"").toLowerCase().split("-")[0];if(L.indexOf(b)>=0){l=b;break}}(l==="en"?["en"]:[l,"en"]).forEach(function(x){var k=document.createElement("link");k.rel="preload";k.as="fetch";k.crossOrigin="anonymous";k.href="/locales/"+x+"/common.json";document.head.appendChild(k)})}catch(e){}})()`;
