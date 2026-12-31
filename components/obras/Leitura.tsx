"use client";
/**
 * O LEITOR — a obra aberta DENTRO da Zaeon, como um livro: a capa abre ao entrar, a folha vira a cada página, e uma
 * barra no topo mostra o caminho da leitura (o quanto já passou e onde ficam os trechos em que a pessoa se apoia).
 * Três skins (noite, papel, sépia) e o tamanho da letra ficam lembrados no aparelho (leituraPrefs).
 * O PDF livre vem pelo proxy da casa (/api/ai/scholar/pdf, com login e guarda contra endereço interno). Obra sem cópia
 * livre: os trechos viram a própria página de leitura, e a fonte abre em outra aba.
 */
import NotasDeMargem from "./NotasDeMargem";
import { useCallback, useEffect, useRef, useState } from "react";
import { FORMAS, formaDe, NOME_FORMA, type Forma } from "@/lib/obras/formas";
import { ROTULO_SUSTENTO } from "@/lib/obras/grafo";
import type { Ligacao, Obra } from "@/lib/obras/tipos";
import { COR_SUSTENTO, SERIFA } from "./estilo";
import { Ouvir, PodcastDaObra, VideoDaObra } from "./FormasDeEstudar";
import { gravarLetra, gravarPagina, gravarSkin, gravarUltimaLeitura, LETRAS, lerLetra, lerPagina, lerSkin, NOME_SKIN, progressoDe, SKINS, TINTAS, type Skin } from "./leituraPrefs";

type Apoio = Omit<Ligacao, "userId">;
type Estado = { fase: "carregando" } | { fase: "erro"; recado: string } | { fase: "pronto"; obra: Obra; apoios: Apoio[] };

const autoria = (o: Obra): string => [o.autores.length > 2 ? `${o.autores[0]} et al.` : o.autores.join(" e "), o.ano ? String(o.ano) : "", o.veiculo ?? ""].filter(Boolean).join(", ");
/** a fonte, fora da Zaeon: a leitura livre, depois o DOI, depois a página */
export const fonteDe = (o: Obra): string | undefined => o.lerUrl ?? o.pdfUrl ?? (o.doi ? `https://doi.org/${o.doi}` : o.url);
/** o endereço do PDF dentro da casa, já na página pedida */
export const pdfNaCasa = (pdfUrl: string, pagina?: number): string =>
  `/api/ai/scholar/pdf?url=${encodeURIComponent(pdfUrl)}${pagina && pagina > 0 ? `#page=${Math.floor(pagina)}` : ""}`;
/** os trechos na ordem do livro: primeiro os que têm página, da menor para a maior */
export const naOrdemDoLivro = (apoios: Apoio[]): Apoio[] =>
  [...apoios].sort((a, b) => (a.localizador?.pagina ?? Infinity) - (b.localizador?.pagina ?? Infinity));

const CSS = `
.ob-leitor{--f:#06060e;min-height:100vh;background:var(--f);color:var(--t);transition:background .35s,color .35s}
.ob-leitor a{color:inherit}
.ob-leitor-topo{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--f) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--l)}
.ob-leitor-barra{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;max-width:1500px;margin:0 auto;padding:10px clamp(14px,3vw,32px)}
.ob-leitor-ctl{display:inline-flex;align-items:center;gap:6px}
.ob-leitor-bt{min-height:34px;padding:0 12px;border-radius:999px;border:1px solid var(--l);background:var(--p);color:var(--t);font-size:13px;cursor:pointer}
.ob-leitor-bt[aria-pressed="true"]{border-color:var(--t)}
.ob-leitor-bt:disabled{opacity:.35;cursor:default}
.ob-leitor-bt:focus-visible,.ob-skin:focus-visible,.ob-marca:focus-visible,.ob-trecho:focus-visible{outline:2px solid var(--t);outline-offset:2px}
.ob-skin{width:26px;height:26px;border-radius:50%;border:1px solid var(--l);cursor:pointer;padding:0}
.ob-skin[aria-pressed="true"]{box-shadow:0 0 0 2px var(--f),0 0 0 3.5px var(--t)}
.ob-caminho{position:relative;height:14px;max-width:1500px;margin:0 auto;padding:0 clamp(14px,3vw,32px)}
.ob-caminho-trilho{position:absolute;left:clamp(14px,3vw,32px);right:clamp(14px,3vw,32px);top:6px;height:2px;border-radius:2px;background:var(--l)}
.ob-caminho-feito{position:absolute;left:0;top:0;height:100%;border-radius:2px;background:linear-gradient(90deg,#8b5cf6,#22d3ee);transition:width .6s cubic-bezier(.2,.7,.2,1)}
.ob-caminho-feito::after{content:"";position:absolute;right:-4px;top:-3px;width:8px;height:8px;border-radius:50%;background:#22d3ee;box-shadow:0 0 10px #22d3ee}
.ob-marca{position:absolute;top:-5px;width:12px;height:12px;margin-left:-6px;border-radius:50%;border:2px solid var(--f);padding:0;cursor:pointer}
.ob-leitor-corpo{display:grid;gap:18px;grid-template-columns:minmax(0,1fr);max-width:1500px;margin:0 auto;padding:18px clamp(14px,3vw,32px) 48px}
@media(min-width:1000px){.ob-leitor-corpo.ob-com-trechos{grid-template-columns:360px minmax(0,1fr);align-items:start}}
.ob-folha-cena{position:relative;perspective:1800px;min-width:0}
.ob-folha{position:relative;border-radius:6px 14px 14px 6px;overflow:hidden;background:var(--p);border:1px solid var(--l);box-shadow:0 30px 60px -30px rgba(0,0,0,.6),inset 14px 0 18px -14px rgba(0,0,0,.35)}
.ob-capa-abre{position:absolute;inset:0;z-index:3;border-radius:6px 14px 14px 6px;transform-origin:left center;backface-visibility:hidden;display:grid;place-items:center;padding:8%;text-align:center;color:#f4f0e6;
  background:linear-gradient(90deg,rgba(0,0,0,.45),transparent 6%,transparent 94%,rgba(0,0,0,.25)),var(--capa);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14),inset 0 0 0 10px rgba(0,0,0,.08)}
.ob-vira{position:absolute;inset:0;z-index:2;pointer-events:none;transform-origin:left center;opacity:0;background:linear-gradient(90deg,transparent 40%,rgba(0,0,0,.28) 78%,rgba(255,255,255,.16) 100%),var(--p)}
.ob-trecho{display:block;width:100%;text-align:left;background:transparent;border:0;border-left:2px solid var(--cor);padding:4px 0 4px 12px;color:var(--t);border-radius:0 8px 8px 0}
.ob-trecho[data-aqui="true"]{background:var(--p)}
button.ob-trecho{cursor:pointer}
.ob-formas{display:inline-flex;padding:3px;border-radius:999px;border:1px solid var(--l);background:var(--p);gap:2px}
.ob-formas button{min-height:30px;padding:0 13px;border-radius:999px;border:0;background:transparent;color:var(--t);font-size:13px;cursor:pointer;opacity:.7}
.ob-formas button[aria-pressed="true"]{background:var(--t);color:var(--f);opacity:1;font-weight:600}
.ob-formas button:focus-visible,.ob-fala:focus-visible{outline:2px solid var(--t);outline-offset:2px}
.ob-fala{display:block;width:100%;text-align:left;background:transparent;border:0;border-left:2px solid transparent;padding:2px 0 2px 14px;margin-left:-16px;font:inherit;cursor:pointer;border-radius:0 8px 8px 0;transition:background .3s,border-color .3s}
.ob-fala[data-lendo="true"]{border-left-color:#22d3ee;background:color-mix(in srgb,#22d3ee 10%,transparent)}
@media (prefers-reduced-motion:no-preference){
  .ob-capa-abre{animation:ob-abre 1.15s cubic-bezier(.6,.05,.25,1) .25s forwards}
  .ob-vira[data-vira="1"]{animation:ob-vira .55s cubic-bezier(.5,.05,.2,1)}
  @keyframes ob-abre{to{transform:rotateY(-118deg);opacity:0}}
  @keyframes ob-vira{0%{opacity:.95;transform:rotateY(0)}100%{opacity:0;transform:rotateY(-96deg)}}
}
@media (prefers-reduced-motion:reduce){.ob-capa-abre{display:none}.ob-caminho-feito{transition:none}}
`;

export default function Leitura({ obraId, dados, hrefVoltar = "/biblioteca", textoDeExemplo }: { obraId: string; dados?: { obra: Obra; apoios: Apoio[] }; hrefVoltar?: string; /** a prévia sem login: o que a leitura guiada mostra */ textoDeExemplo?: string[] }) {
  // a forma de estudar a obra: ler, ouvir, podcast ou vídeo (?modo= na chegada)
  const [forma, setForma] = useState<Forma>("ler");
  const [ouvido, setOuvido] = useState(0);
  useEffect(() => setForma(formaDe(new URLSearchParams(window.location.search).get("modo"))), []);
  const [e, setE] = useState<Estado>(dados ? { fase: "pronto", ...dados } : { fase: "carregando" });
  const [pagina, setPagina] = useState<number | undefined>(undefined);
  // as preferências do aparelho entram depois de montar (o servidor não as conhece)
  const [skin, setSkin] = useState<Skin>("noite");
  const [letra, setLetra] = useState(1);
  const [comTrechos, setComTrechos] = useState(true);
  const [capa, setCapa] = useState(true);
  const [vira, setVira] = useState(0);
  const [terminou, setTerminou] = useState(false);
  const quadro = useRef<HTMLIFrameElement>(null);
  const vivo = !dados;

  useEffect(() => { setSkin(lerSkin()); setLetra(lerLetra()); setPagina(lerPagina(obraId)); }, [obraId]);
  useEffect(() => {
    if (dados) return;
    let aqui = true;
    fetch(`/api/obras/${obraId}`).then(async (r) => {
      if (!aqui) return;
      if (r.status === 401) return setE({ fase: "erro", recado: "Entre na sua conta para ler esta obra." });
      if (r.status === 404) return setE({ fase: "erro", recado: "Esta obra não está na sua biblioteca." });
      if (!r.ok) return setE({ fase: "erro", recado: "A obra não respondeu agora. Tente de novo em instantes." });
      const d = await r.json();
      setE({ fase: "pronto", obra: d.obra, apoios: d.apoios ?? [] });
    }).catch(() => aqui && setE({ fase: "erro", recado: "Sem conexão. Confira a internet e tente de novo." }));
    return () => { aqui = false; };
  }, [obraId, dados]);

  const titulo = e.fase === "pronto" ? e.obra.titulo : "";
  const paginas = e.fase === "pronto" ? e.obra.paginas : undefined;
  useEffect(() => { if (titulo) gravarUltimaLeitura(obraId, titulo); }, [obraId, titulo]);

  // guardar o progresso na estante (só na vida real), sem um pedido por página virada
  const espera = useRef<ReturnType<typeof setTimeout>>();
  const guardar = useCallback((progresso: number, prateleira?: "lendo" | "lidos") => {
    if (!vivo) return;
    clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      void fetch("/api/obras/estante", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ obraId, progresso, ...(prateleira ? { prateleira } : {}) }) }).catch(() => null);
    }, prateleira ? 0 : 1500);
  }, [obraId, vivo]);
  useEffect(() => () => clearTimeout(espera.current), []);

  const irPara = useCallback((p: number) => {
    const alvo = Math.max(1, paginas ? Math.min(paginas, Math.floor(p)) : Math.floor(p));
    setPagina(alvo); setVira((v) => v + 1); setCapa(false);
    gravarPagina(obraId, alvo);
    const feito = progressoDe(alvo, paginas);
    if (feito > 0) guardar(feito, "lendo");
  }, [obraId, paginas, guardar]);

  if (e.fase !== "pronto") {
    return <div role="status" style={{ minHeight: "60vh", display: "grid", placeItems: "center", color: "#a3a3c2", fontSize: 15, padding: 24, textAlign: "center" }}>{e.fase === "carregando" ? "Abrindo a obra…" : e.recado}</div>;
  }
  const { obra } = e, apoios = naOrdemDoLivro(e.apoios), fonte = fonteDe(obra), c = TINTAS[skin];
  const feito = terminou ? 1 : forma === "ouvir" ? ouvido : progressoDe(pagina, obra.paginas);
  const tamanho = LETRAS[letra];
  const marcas = obra.paginas ? apoios.filter((a) => a.localizador?.pagina) : [];
  const mudarSkin = (s: Skin) => { setSkin(s); gravarSkin(s); };
  const mudarLetra = (d: number) => { const n = Math.min(LETRAS.length - 1, Math.max(0, letra + d)); setLetra(n); gravarLetra(n); };

  const trecho = (a: Apoio, i: number, grande = false) => {
    const p = a.localizador?.pagina, vai = Boolean(obra.pdfUrl && p);
    const corpo = (
      <>
        {a.trecho ? <span style={{ display: "block", fontFamily: SERIFA, fontSize: tamanho * (grande ? 1.15 : 1), lineHeight: 1.55, color: c.citacao }}>“{a.trecho}”</span> : null}
        <span style={{ display: "block", marginTop: a.trecho ? 6 : 0, fontSize: tamanho * 0.92, lineHeight: 1.5 }}>{a.afirmacao}</span>
        <span style={{ display: "block", marginTop: 4, fontSize: 12, color: c.fraca }}>{[p ? `página ${p}` : "", a.localizador?.secao ?? "", ROTULO_SUSTENTO[a.estado]].filter(Boolean).join(", ")}</span>
      </>
    );
    const estilo = { ["--cor" as string]: COR_SUSTENTO[a.estado] };
    return (
      <li key={a.id ?? i}>
        {vai ? <button type="button" className="ob-trecho" data-aqui={pagina === p} onClick={() => irPara(p!)} aria-label={`Ir à página ${p}`} style={estilo}>{corpo}</button> : <div className="ob-trecho" style={estilo}>{corpo}</div>}
      </li>
    );
  };

  return (
    <div className="ob-leitor" style={{ ["--f" as string]: c.fundo, ["--p" as string]: c.folha, ["--t" as string]: c.tinta, ["--l" as string]: c.linha, ["--capa" as string]: obra.capaCor }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />

      <div className="ob-leitor-topo">
        <div className="ob-leitor-barra">
          <a href={hrefVoltar} className="ob-leitor-bt" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Biblioteca</a>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            <h1 style={{ fontFamily: SERIFA, fontSize: "clamp(17px, 2vw, 22px)", fontWeight: 500, lineHeight: 1.2, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{obra.titulo}</h1>
            <p style={{ margin: "2px 0 0", fontSize: 12.5, color: c.suave, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{autoria(obra)}</p>
          </div>
          <div className="ob-formas" role="group" aria-label="Como estudar esta obra">
            {FORMAS.map((f) => <button key={f} type="button" aria-pressed={forma === f} onClick={() => setForma(f)}>{NOME_FORMA[f]}</button>)}
          </div>
          <div className="ob-leitor-ctl" role="group" aria-label="Skin de leitura">
            {SKINS.map((s) => <button key={s} type="button" className="ob-skin" aria-pressed={skin === s} aria-label={`Skin ${NOME_SKIN[s]}`} title={NOME_SKIN[s]} onClick={() => mudarSkin(s)} style={{ background: TINTAS[s].fundo }} />)}
          </div>
          <div className="ob-leitor-ctl" role="group" aria-label="Tamanho da letra">
            <button type="button" className="ob-leitor-bt" onClick={() => mudarLetra(-1)} disabled={letra === 0} aria-label="Diminuir a letra" style={{ fontSize: 12 }}>A−</button>
            <button type="button" className="ob-leitor-bt" onClick={() => mudarLetra(1)} disabled={letra === LETRAS.length - 1} aria-label="Aumentar a letra" style={{ fontSize: 15 }}>A+</button>
          </div>
          {forma === "ler" && obra.pdfUrl && apoios.length ? <button type="button" className="ob-leitor-bt" aria-pressed={comTrechos} onClick={() => setComTrechos((v) => !v)}>Trechos</button> : null}
          {vivo ? <button type="button" className="ob-leitor-bt" aria-pressed={terminou} onClick={() => { setTerminou(true); guardar(1, "lidos"); }}>{terminou ? "Lido" : "Terminei de ler"}</button> : null}
        </div>

        {/* o caminho da leitura: o quanto já passou e, em cada ponto, um trecho em que a pessoa se apoia */}
        <div className="ob-caminho" role="progressbar" aria-label="Progresso da leitura" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(feito * 100)}>
          <div className="ob-caminho-trilho">
            <div className="ob-caminho-feito" style={{ width: `${feito * 100}%`, opacity: feito > 0 ? 1 : 0 }} />
            {forma === "ler" && marcas.map((a, i) => {
              const p = a.localizador!.pagina!;
              return <button key={a.id ?? i} type="button" className="ob-marca" onClick={() => irPara(p)} title={`Página ${p}: ${a.afirmacao.slice(0, 90)}`} aria-label={`Ir ao trecho da página ${p}`}
                style={{ left: `${progressoDe(p, obra.paginas) * 100}%`, background: COR_SUSTENTO[a.estado] }} />;
            })}
          </div>
        </div>
      </div>

      {forma !== "ler" ? (
        <div className="ob-leitor-corpo">
          <section aria-label={NOME_FORMA[forma]} style={{ minWidth: 0 }}>
            <div className="ob-folha" style={{ maxHeight: forma === "ouvir" ? "calc(100vh - 130px)" : undefined, overflowY: forma === "ouvir" ? "auto" : undefined }}>
              {forma === "ouvir" ? <Ouvir obraId={obraId} c={c} tamanho={tamanho} exemplo={textoDeExemplo} capitulosDeExemplo={textoDeExemplo && textoDeExemplo.length > 4 ? [{ titulo: "O néfron", de: 0, n: 4 }, { titulo: "A formação da urina", de: 4, n: textoDeExemplo.length - 4 }] : undefined} aoProgresso={(f) => { setOuvido(f); if (f > 0) guardar(f, "lendo"); }} /> : null}
              {forma === "podcast" ? <PodcastDaObra obraId={obraId} c={c} vivo={vivo} /> : null}
              {forma === "video" ? <VideoDaObra obraId={obraId} c={c} vivo={vivo} /> : null}
            </div>
          </section>
        </div>
      ) : (
      <div className={`ob-leitor-corpo${obra.pdfUrl && comTrechos && apoios.length ? " ob-com-trechos" : ""}`}>
        {obra.pdfUrl && comTrechos && apoios.length ? (
          <section aria-label="Trechos em que você se apoia" style={{ minWidth: 0, position: "sticky", top: 92, maxHeight: "calc(100vh - 110px)", overflowY: "auto", paddingRight: 4 }}>
            <h2 style={{ margin: 0, fontSize: 13, fontWeight: 500, color: c.suave }}>{apoios.length === 1 ? "O trecho em que você se apoia" : `Os ${apoios.length} trechos em que você se apoia`}</h2>
            <ol style={{ listStyle: "none", margin: "12px 0 0", padding: 0, display: "grid", gap: 14 }}>{apoios.map((a, i) => trecho(a, i))}</ol>
          </section>
        ) : null}

        <section aria-label="A obra" style={{ minWidth: 0 }}>
          <div className="ob-folha-cena">
            <div className="ob-folha">
              {obra.pdfUrl && !vivo ? (
                /* a prévia sem login não tem como buscar o PDF: mostra a folha no lugar dele */
                <div style={{ height: "min(84vh, 1200px)", display: "grid", placeItems: "center", background: skin === "noite" ? "#16161d" : skin === "sepia" ? "#f4ead5" : "#fff", color: c.suave, textAlign: "center", padding: 24 }}>
                  <div>
                    <p style={{ margin: 0, fontFamily: SERIFA, fontSize: 44, color: c.tinta }}>{pagina ?? 1}</p>
                    <p style={{ margin: "10px 0 0", fontSize: 13.5, maxWidth: "40ch" }}>Nesta prévia o PDF não carrega. Com a sua conta, a página da obra abre aqui.</p>
                  </div>
                </div>
              ) : obra.pdfUrl ? (
                <iframe ref={quadro} title={obra.titulo} src={pdfNaCasa(obra.pdfUrl, pagina)} style={{ display: "block", width: "100%", height: "min(84vh, 1200px)", border: 0, background: "#fff", filter: c.pdf }} />
              ) : (
                <div style={{ padding: "clamp(22px, 5vw, 64px)", maxWidth: "68ch", margin: "0 auto", minHeight: "56vh" }}>
                  <p style={{ margin: 0, fontSize: 13, color: c.suave, lineHeight: 1.5 }}>
                    Esta obra não tem uma cópia livre em PDF, então o texto inteiro não abre aqui. {apoios.length ? "Abaixo, os trechos em que você se apoia, na ordem do livro." : "Nenhuma memória sua se apoia nela ainda."}
                  </p>
                  {apoios.length ? <ol style={{ listStyle: "none", margin: "26px 0 0", padding: 0, display: "grid", gap: 26 }}>{apoios.map((a, i) => trecho(a, i, true))}</ol> : null}
                  {fonte ? <p style={{ margin: "30px 0 0" }}><a href={fonte} target="_blank" rel="noopener noreferrer" className="ob-leitor-bt" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Abrir na fonte</a></p> : null}
                </div>
              )}
              <div key={vira} className="ob-vira" data-vira={vira ? "1" : "0"} aria-hidden />
            </div>
            {capa ? (
              <div className="ob-capa-abre" aria-hidden onAnimationEnd={() => setCapa(false)}>
                <div>
                  <p style={{ margin: 0, fontFamily: SERIFA, fontSize: "clamp(22px, 3.4vw, 40px)", lineHeight: 1.15 }}>{obra.titulo}</p>
                  <p style={{ margin: "14px 0 0", fontSize: 14, opacity: 0.8 }}>{autoria(obra)}</p>
                </div>
              </div>
            ) : null}
          </div>

          {obra.pdfUrl ? (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 12 }}>
              <div className="ob-leitor-ctl" role="group" aria-label="Virar a página">
                <button type="button" className="ob-leitor-bt" onClick={() => irPara((pagina ?? 1) - 1)} disabled={(pagina ?? 1) <= 1}>Página anterior</button>
                <label style={{ fontSize: 13, color: c.suave, display: "inline-flex", alignItems: "center", gap: 6 }}>
                  Página
                  <input type="number" min={1} max={obra.paginas} value={pagina ?? 1} onChange={(ev) => { const n = Number(ev.target.value); if (Number.isFinite(n) && n >= 1) irPara(n); }}
                    style={{ width: 74, minHeight: 34, borderRadius: 10, border: `1px solid ${c.linha}`, background: c.folha, color: c.tinta, padding: "0 8px", fontSize: 13 }} />
                  {obra.paginas ? `de ${obra.paginas}` : ""}
                </label>
                <button type="button" className="ob-leitor-bt" onClick={() => irPara((pagina ?? 1) + 1)} disabled={Boolean(obra.paginas && (pagina ?? 1) >= obra.paginas)}>Próxima página</button>
              </div>
              {fonte ? <a href={fonte} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5, color: c.suave, textUnderlineOffset: 3 }}>Abrir na fonte</a> : null}
            </div>
          ) : null}
          <NotasDeMargem obraId={obraId} titulo={obra.titulo} pagina={obra.pdfUrl ? pagina ?? 1 : undefined} irPara={obra.pdfUrl ? irPara : undefined} c={c} />
        </section>
      </div>
      )}
    </div>
  );
}
