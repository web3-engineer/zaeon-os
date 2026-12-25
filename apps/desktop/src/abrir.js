// A tela local da casca: confere se a Zaeon responde e troca a janela para o site; sem resposta, mostra "Sem conexão".
// O endereço vem da casca (`window.__ZAEON_CASCA__`, posto por src-tauri/src/main.rs).
(function () {
  "use strict";
  var casca = window.__ZAEON_CASCA__ || { url: "https://zaeon.com.br", plataforma: "" };
  var origem = casca.plataforma === "windows" ? "windows" : casca.plataforma === "macos" ? "mac" : "desktop";
  // a mesma entrada do app instalado pelo navegador (app/manifest.ts): direto na conversa
  var destino = casca.url + "/research-lab?tab=sala-de-estudos&estudo=chat&origem=" + origem;
  var abrindo = document.getElementById("abrindo"), sem = document.getElementById("sem-conexao"), tentar = document.getElementById("tentar");
  var ocupado = false;

  function mostrar(falhou) { abrindo.hidden = falhou; sem.hidden = !falhou; if (falhou) tentar.focus(); }

  function abrir() {
    if (ocupado) return;
    ocupado = true; mostrar(false);
    var corte = new AbortController(), relogio = setTimeout(function () { corte.abort(); }, 8000);
    // "no-cors": qualquer resposta do servidor serve (até um erro dele); só a falta de rede cai no catch
    fetch(casca.url + "/api/health", { mode: "no-cors", cache: "no-store", signal: corte.signal })
      .then(function () { window.location.replace(destino); })
      .catch(function () { ocupado = false; mostrar(true); })
      .finally(function () { clearTimeout(relogio); });
  }

  tentar.addEventListener("click", abrir);
  window.addEventListener("online", abrir);   // a internet voltou: tenta sozinho
  abrir();
})();
