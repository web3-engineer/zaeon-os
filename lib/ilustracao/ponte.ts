/**
 * lib/ilustracao/ponte — o que entra na página do desenho antes de ela ir para o iframe isolado (provado em
 * docs/ILUSTRACAO_PROVA.md). A página não é alterada: são três acréscimos.
 *   OLHO (no <head>): a página só avisa que desenhou quando é aberta para foto; aqui, depois de cada quadro inteiro, lê
 *     15 linhas finas da tela e conta a tinta, com o limite da própria página (0,4%).
 *   PONTE (antes do </body>): recebe comandos SÓ da janela de cima e chama o controle da página (window.__illustrate).
 *   CSS: no palco some tudo que não é o desenho; e uma classe esconde nomes e legendas (pergunta sem cola).
 * Comandos: {zaeon:'estado', estado} · {zaeon:'vista'} · {zaeon:'definirVista', a, e}. Avisos: 'ponte', 'pronta', 'vista', 'erro'.
 */
export const OLHO = `<script>(function(){
  var st = window.__zaeonGL = { pronto: false, ult: -1e9, quadros: 0, tinta: 0 }, raf = window.requestAnimationFrame.bind(window);
  function olha(){
    if (st.pronto) return; var agora = performance.now(); if (agora - st.ult < 250) return; st.ult = agora;
    var c = document.getElementById('gl'); if (!c) return; var gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return;
    st.quadros++;
    var w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, linha = new Uint8Array(w * 4), n = 0, tot = 0;
    for (var y = 1; y < 16; y++) { gl.readPixels(0, Math.floor(h * y / 16), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, linha); for (var i = 3; i < linha.length; i += 32) { tot++; if (linha[i] > 40) n++; } }
    st.tinta = n / tot; if (n > 0.004 * tot) { st.pronto = true; st.ms = Math.round(agora); }
  }
  window.requestAnimationFrame = function(cb){ return raf(function(t){ cb(t); try { olha(); } catch (e) {} }); };
})();</script>`;

export const PONTE = `<script>(function(){
  var pai = window.parent, casa = null, I = function(){ return window.__illustrate; };
  function diz(m){ try { pai.postMessage(m, '*'); } catch (e) {} }
  // o passo que mostra a peça: o que começa por ela; senão o primeiro que a inclui (o número muda entre camadas)
  function passoDa(id){
    var ps = (I().data().steps || []), i;
    for (i = 0; i < ps.length; i++) if ((ps[i].zone || [])[0] === id) return i;
    for (i = 0; i < ps.length; i++) if ((ps[i].zone || []).indexOf(id) >= 0) return i;
    return -1;
  }
  function aplica(s){
    if (s.fechado) I().setCut(0); else if (typeof s.corte === 'number') I().setCut(Math.max(0, Math.min(1, s.corte)));
    if (typeof s.foco === 'string') { var p = passoDa(s.foco); if (p >= 0) I().goStep(p); }
    if ('destaque' in s) I().pin(s.destaque || null);
    document.documentElement.classList.toggle('z-sem-rotulos', s.rotulos === false);
  }
  window.addEventListener('message', function(e){
    if (e.source !== pai) return;
    var m = e.data; if (!m || typeof m !== 'object' || !m.zaeon) return;
    try {
      if (m.zaeon === 'estado') { aplica(m.estado || {}); diz({ zaeon: 'feito' }); }
      else if (m.zaeon === 'vista') diz({ zaeon: 'vista', vista: I().view() });
      else if (m.zaeon === 'definirVista') { casa = casa || I().view(); I().setView(m.a - casa[0], m.e - casa[1]); diz({ zaeon: 'feito' }); }
    } catch (err) { diz({ zaeon: 'erro', said: String(err && err.message || err) }); }
  });
  diz({ zaeon: 'ponte' });
  var espera = setInterval(function(){
    var o = window.__zaeonGL || {};
    if (window.__illustrateFailed) { clearInterval(espera); diz({ zaeon: 'erro', said: 'a página não abriu' }); return; }
    if (o.pronto) { clearInterval(espera); try { casa = I().view(); } catch (e) {} diz({ zaeon: 'pronta', vista: casa }); }
    else if (performance.now() > 60000) { clearInterval(espera); diz({ zaeon: 'erro', said: 'não desenhou em 60 s' }); }
  }, 100);
})();</script>`;

export const CSS_ROTULOS = `<style>.z-sem-rotulos #labels,.z-sem-rotulos #leaders,.z-sem-rotulos #partTag,.z-sem-rotulos #caption{visibility:hidden!important}</style>`;
/** no palco da lição só o desenho fica: o texto e as perguntas já estão ao lado */
export const CSS_PALCO = `<style>#head,#intro,#box1,#box2,#fact,#timeline,#caption,#transport,#power,#gauges,#cutctl,#turn,#pickhint,#sources,#reset,#zoomInd,#lens{display:none!important}html,body{background:transparent!important}</style>`;

export type Comando = { zaeon: "estado"; estado: import("./tipos").EstadoDoDesenho } | { zaeon: "vista" } | { zaeon: "definirVista"; a: number; e: number };
export type Aviso = { zaeon: "ponte" } | { zaeon: "pronta"; vista?: [number, number] | null } | { zaeon: "vista"; vista: [number, number] } | { zaeon: "feito" } | { zaeon: "erro"; said?: string };

/** a mensagem veio mesmo da ponte? (qualquer página pode mandar postMessage) */
export function lerAviso(x: unknown): Aviso | null {
  const m = x as { zaeon?: unknown } | null;
  return m && typeof m === "object" && typeof m.zaeon === "string" && ["ponte", "pronta", "vista", "feito", "erro"].includes(m.zaeon) ? (m as Aviso) : null;
}
