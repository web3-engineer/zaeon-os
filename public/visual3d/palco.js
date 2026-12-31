// O palco de um visual 3D da Zaeon (public/visual3d/cenas/<slug>/index.html).
// Liga a cena, que roda numa moldura própria do tocador, à página da Zaeon em volta (/visual/<slug>):
//   página → palco → cena    { zaeon: "visual", vista?, sel?, zoom?, oi? }
//   cena   → palco → página  { zaeon: "visual", pronto?, vista?, sel? }
//   palco  → página          { zaeon: "visual", palco: "tocando" | "falhou", porque? }
// Só repassa mensagens marcadas { zaeon: "visual" }, e só entre a página da mesma origem e a moldura da cena.
const pagina = window.parent !== window ? window.parent : null;
const moldura = () => window.raea?.player?.frame?.contentWindow ?? null;
const dizer = (m) => pagina?.postMessage({ zaeon: "visual", ...m }, location.origin);

addEventListener("message", (e) => {
  const m = e.data;
  if (!m || typeof m !== "object" || m.zaeon !== "visual") return;
  const cena = moldura();
  if (pagina && e.source === pagina && e.origin === location.origin) cena?.postMessage(m, "*");
  else if (cena && e.source === cena) pagina?.postMessage(m, location.origin);
});

const ESPERA = 45_000;
const comecou = Date.now();
const dito = document.getElementById("said");
(async function ligar() {
  // o tocador (site.js) se anuncia em window.raea quando a cena carregou; se ele escrever um erro, paramos de esperar
  while (!window.raea?.player) {
    if (dito?.textContent) return dizer({ palco: "falhou", porque: dito.textContent.slice(0, 200) });
    if (Date.now() - comecou > ESPERA) return dizer({ palco: "falhou", porque: "demorou demais" });
    await new Promise((r) => setTimeout(r, 120));
  }
  if (dito?.textContent) return dizer({ palco: "falhou", porque: dito.textContent.slice(0, 200) });
  try {
    const demora = new Promise((_, nao) => setTimeout(() => nao(new Error("demorou demais")), ESPERA));
    await Promise.race([window.raea.player.play(), demora]);
    dizer({ palco: "tocando" });
  } catch (erro) {
    dizer({ palco: "falhou", porque: String(erro?.message ?? erro).slice(0, 200) });
  }
})();
