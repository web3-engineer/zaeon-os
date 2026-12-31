// Prova técnica da ilustração viva (Etapa 0): serve as páginas montadas pela skill em iframe isolado, com a MESMA
// política de lib/estudo/csp.ts (CSP_HTML), mais a ponte de comandos. Só para teste local; não é código de produção.
import http from "node:http";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SAIDA = path.join(AQUI, "out");
const PORTA = Number(process.env.PORT || 3177);
// cópia literal de lib/estudo/csp.ts
const CSP_HTML = "sandbox allow-scripts allow-downloads allow-popups; default-src 'none'; style-src 'unsafe-inline' data:; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-ancestors 'self'";

// a ponte: ouve só quem enquadra a página e chama as funções da própria página
const PONTE = `<script>(function(){
  var pai = window.parent, casa = null, I = function(){ return window.__illustrate; };   // casa: a vista com que a página abre (setView conta a partir dela)
  function diz(m){ try { pai.postMessage(m, '*'); } catch (e) {} }
  window.addEventListener('message', function(e){
    if (e.source !== pai) return;
    var m = e.data; if (!m || typeof m !== 'object' || !m.zaeon) return;
    try {
      if (m.zaeon === 'estado') {
        var s = m.estado || {};
        if (s.fechado) I().setCut(0); else if (typeof s.corte === 'number') I().setCut(Math.max(0, Math.min(1, s.corte)));
        if (typeof s.passo === 'number') I().goStep(s.passo - 1);
        if ('destaque' in s) I().pin(s.destaque || null);
        if ('rotulos' in s) document.documentElement.classList.toggle('z-sem-rotulos', !s.rotulos);
        diz({ zaeon: 'feito', estado: s });
      } else if (m.zaeon === 'vista') { diz({ zaeon: 'vista', vista: I().view() }); }
      else if (m.zaeon === 'definirVista') { if (m.abs) { casa = casa || I().view(); I().setView(m.a - casa[0], m.e - casa[1]); } else I().setView(m.a, m.e); diz({ zaeon: 'feito' }); }
      else if (m.zaeon === 'diag') { var c = document.getElementById('gl'), i0 = I().info(); I().fps().then(function(f){ diz({ zaeon: 'diag', info: i0, depois: I().info(), fps: f, tela: [innerWidth, innerHeight], canvas: [c.width, c.height, c.clientWidth, c.clientHeight], escala: document.getElementById('stage').style.transform, falhou: window.__illustrateFailed || null, oculto: document.hidden }); }); }
      else if (m.zaeon === 'sobre') { var d = I().data(); diz({ zaeon: 'sobre', pecas: d.parts.map(function(p){ return { id: p.id, nome: p.name }; }), passos: d.steps.map(function(x){ return x.name; }) }); }
    } catch (err) { diz({ zaeon: 'erro', said: String(err && err.message || err) }); }
  });
  diz({ zaeon: 'ponte' });
  // a página só avisa 'drawn' quando é aberta para foto (#at); quem confere a tinta na tela é o OLHO (no <head>)
  var espera = setInterval(function(){
    var o = window.__zaeonGL || {};
    if (window.__illustrateFailed) { clearInterval(espera); return; }
    if (o.pronto) { clearInterval(espera); try { casa = I().view(); } catch (e) {} diz({ zaeon: 'pronta', tinta: Math.round(o.tinta * 1000) / 1000, ms: o.ms, quadros: o.quadros }); }
    else if (performance.now() > 60000) { clearInterval(espera); diz({ zaeon: 'erro', said: 'não desenhou em 60 s', tinta: o.tinta || 0, quadros: o.quadros || 0 }); }
  }, 100);
})();</script>`;
// o OLHO: entra antes do motor da página. Depois de cada quadro INTEIRO que a página desenha (no mesmo instante, com a
// tela ainda válida), lê 15 linhas finas e conta a tinta; o limite é o da própria página (0,4%). A página tem esse aviso
// pronto ('drawn'), mas só o manda quando é aberta para foto (#at), então aqui ele é refeito por fora, sem mexer nela.
const OLHO = `<script>(function(){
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
const ROTULOS = `<style>.z-sem-rotulos #labels,.z-sem-rotulos #leaders,.z-sem-rotulos #partTag,.z-sem-rotulos #caption{visibility:hidden!important}</style>`;
// modo palco: só o desenho; o que é texto da página some (fica no "Abrir")
const PALCO = `<style>#head,#intro,#labels,#leaders,#box1,#box2,#fact,#timeline,#caption,#transport,#power,#gauges,#cutctl,#turn,#pickhint,#sources,#reset,#zoomInd,#lens{display:none!important}</style>`;

const pagina = (nome, palco) => {
  const f = path.join(SAIDA, nome + ".html");
  if (!/^[a-z0-9-]+$/.test(nome) || !existsSync(f)) return null;
  let h = readFileSync(f, "utf8");
  h = h.replace("<head>", "<head>" + OLHO).replace("</head>", ROTULOS + (palco ? PALCO : "") + "</head>");
  const i = h.lastIndexOf("</body>");
  return h.slice(0, i) + PONTE + h.slice(i);
};

const nomes = () => readdirSync(SAIDA).filter((x) => x.endsWith(".html")).map((x) => x.slice(0, -5)).sort();

const SALA = () => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prova: ilustração no palco</title>
<style>
  body{margin:0;font:15px/1.5 system-ui,sans-serif;background:#0d1424;color:#e7ecf5;height:100vh;display:flex}
  #esq{width:44%;padding:18px;overflow:auto;box-sizing:border-box}
  #dir{flex:1;padding:16px 16px 16px 0;box-sizing:border-box;display:flex;flex-direction:column;gap:8px}
  #palco{position:relative;flex:1;border-radius:14px;overflow:hidden;background:#fff;border:1px solid #2a3550}
  #palco iframe{position:absolute;border:0;transition:opacity .35s}
  button{font:inherit;margin:3px 4px 3px 0;padding:6px 10px;border-radius:8px;border:1px solid #3a4770;background:#16203a;color:inherit;cursor:pointer}
  button:hover{background:#1f2c4d}
  h3{margin:14px 0 4px;font-size:13px;color:#9fb0d0;font-weight:600}
  #log{font:12px/1.45 ui-monospace,monospace;white-space:pre-wrap;background:#0a0f1c;border-radius:8px;padding:8px;max-height:210px;overflow:auto}
  select,input{font:inherit}
</style></head><body>
<div id="esq">
  <b>Prova técnica: ilustração no palco</b>
  <h3>Desenho</h3>
  <select id="qual">${nomes().map((n) => `<option${n === "heart" ? " selected" : ""}>${n}</option>`).join("")}</select>
  <label><input type="checkbox" id="modo" checked> modo palco (só o desenho)</label>
  <label>aproximar <input type="range" id="zoom" min="100" max="260" value="100"></label>
  <h3>Estados (o que cada card mandaria)</h3>
  <div id="estados">
    <button data-e='{"fechado":true,"rotulos":true}'>Título: fechado</button>
    <button data-e='{"corte":1}'>1º texto: abre o corte</button>
    <button data-e='{"corte":0.5}'>corte pela metade</button>
    <span id="passos"></span>
    <button data-e='{"rotulos":false}'>Pergunta: sem nomes</button>
    <button data-e='{"rotulos":true}'>volta os nomes</button>
  </div>
  <h3>Peças (destacar)</h3><div id="pecas"></div>
  <h3>Vista e troca de camada</h3>
  <button id="vista">ler a vista</button>
  <button id="girar">girar 15°</button>
  <button id="trocar">carregar outra camada escondida e trocar ao ficar pronta</button>
  <button id="estranho">mandar comando por outra janela (deve ser ignorado)</button>
  <h3>Mensagens</h3><div id="log"></div>
</div>
<div id="dir"><div id="palco"></div></div>
<script>
  const $ = (id) => document.getElementById(id), palco = $('palco'), log = (t) => { $('log').textContent = new Date().toLocaleTimeString() + '  ' + t + '\\n' + $('log').textContent; };
  let atual = null, t0 = 0, ultimaVista = null;
  window.__msgs = [];
  function quadro(nome){
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts');
    f.src = '/p/' + nome + ($('modo').checked ? '?palco=1' : '');
    f.dataset.nome = nome; f.style.opacity = '0';
    ajustar(f); palco.appendChild(f); return f;
  }
  function ajustar(f){ const z = +$('zoom').value / 100; f.style.width = (z*100) + '%'; f.style.height = (z*100) + '%'; f.style.left = (-(z-1)*50) + '%'; f.style.top = (-(z-1)*50) + '%'; }
  function manda(m, f){ (f || atual).contentWindow.postMessage(m, '*'); }
  function abrir(nome){ palco.innerHTML = ''; t0 = performance.now(); atual = quadro(nome); }
  addEventListener('message', (e) => {
    const f = [...palco.querySelectorAll('iframe')].find((x) => x.contentWindow === e.source);
    if (!f) { log('IGNORADA: mensagem de janela desconhecida'); return; }
    const m = e.data || {}; window.__msgs.push({ de: f.dataset.nome, ...m });
    if (m.illustrate === 'drawn' || m.zaeon === 'pronta') { if (m.zaeon) log(f.dataset.nome + ': tinta em ' + (m.tinta * 100).toFixed(1) + '% da tela, ' + m.ms + ' ms depois de a página começar'); log(f.dataset.nome + ': desenhou em ' + Math.round(performance.now() - t0) + ' ms'); f.dataset.pronto = '1'; if (f === atual) { f.style.opacity = '1'; manda({ zaeon: 'sobre' }); } else trocar(f); }
    else if (m.illustrate === 'failed') log(f.dataset.nome + ': FALHOU: ' + m.said);
    else if (m.zaeon === 'sobre') { $('pecas').innerHTML = m.pecas.map((p) => '<button data-p="' + p.id + '">' + p.nome + '</button>').join('') + '<button data-p="">nenhuma</button>'; $('passos').innerHTML = m.passos.map((n, i) => '<button data-e=\\'{"passo":' + (i+1) + '}\\'>Passo ' + (i+1) + ': ' + n + '</button>').join(''); log(f.dataset.nome + ': ' + m.pecas.length + ' peças, ' + m.passos.length + ' passos'); }
    else if (m.zaeon === 'vista') { ultimaVista = m.vista; log('vista: ' + JSON.stringify(m.vista)); }
    else if (m.zaeon) log(f.dataset.nome + ': ' + JSON.stringify(m));
  });
  function trocar(novo){ const velho = atual; if (ultimaVista) manda({ zaeon: 'definirVista', abs: true, a: ultimaVista[0], e: ultimaVista[1] }, novo); if (window.__estado) manda({ zaeon: 'estado', estado: window.__estado }, novo); novo.style.opacity = '1'; velho.style.opacity = '0'; atual = novo; manda({ zaeon: 'sobre' }); setTimeout(() => velho.remove(), 400); log('trocou para ' + novo.dataset.nome + ' sem recarregar a tela'); }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.e) { window.__estado = Object.assign(window.__estado || {}, JSON.parse(b.dataset.e)); manda({ zaeon: 'estado', estado: JSON.parse(b.dataset.e) }); }
    else if ('p' in b.dataset) manda({ zaeon: 'estado', estado: { destaque: b.dataset.p || null } });
  });
  $('vista').onclick = () => manda({ zaeon: 'vista' });
  $('girar').onclick = () => manda({ zaeon: 'definirVista', a: 15, e: 0 });
  $('trocar').onclick = () => { manda({ zaeon: 'vista' }); const lista = [...$('qual').options].map((o) => o.value), outro = lista[(lista.indexOf(atual.dataset.nome) + 1) % lista.length]; t0 = performance.now(); log('carregando ' + outro + ' escondido…'); quadro(outro); };
  $('estranho').onclick = () => { const w = document.createElement('iframe'); w.style.display = 'none'; w.srcdoc = '<script>parent.frames[0].postMessage({zaeon:"estado",estado:{fechado:true}},"*");parent.postMessage({zaeon:"feito",de:"intruso"},"*")<\\/script>'; document.body.appendChild(w); };
  $('qual').onchange = () => abrir($('qual').value);
  $('modo').onchange = () => abrir($('qual').value);
  $('zoom').oninput = () => ajustar(atual);
  abrir($('qual').value);
</script></body></html>`;

http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(SALA()); return; }
  const m = /^\/p\/([a-z0-9-]+)$/.exec(u.pathname);
  const h = m && pagina(m[1], u.searchParams.get("palco") === "1");
  if (!h) { res.writeHead(404); res.end("não achei"); return; }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP_HTML, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
  res.end(h);
}).listen(PORTA, "127.0.0.1", () => console.log("prova no ar em http://127.0.0.1:" + PORTA));
