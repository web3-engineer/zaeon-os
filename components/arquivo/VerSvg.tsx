"use client";
/** Ver um SVG com laudo (lib/arquivo/svg): o arquivo aparece como imagem, modo em que o navegador não roda script nem
 *  busca nada de fora, ao lado do que ele contém. Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import { MAX_SVG, laudoDoSvg } from "@/lib/arquivo/svg";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
const lerTexto = (f: File) => new Promise<string>((ok, erro) => { const l = new FileReader(); l.onload = () => ok(String(l.result ?? "")); l.onerror = () => erro(l.error ?? new Error("leitura falhou")); l.readAsText(f); });

export default function VerSvg() {
  const [texto, setTexto] = useState(""), [nome, setNome] = useState(""), [escuro, setEscuro] = useState(false), [recado, setRecado] = useState("");
  const r = useMemo(() => (texto.trim() ? laudoDoSvg(texto) : null), [texto]);
  const abrir = async (f: File | undefined) => {
    if (!f) return;
    setRecado("");
    if (f.size > MAX_SVG * 4) { setNome(f.name); setTexto(""); setRecado("Arquivo grande demais para um SVG (o teto é 2 MB)."); return; }
    try { setNome(f.name); setTexto(await lerTexto(f)); } catch { setTexto(""); setRecado("Não consegui ler o arquivo."); }
  };
  return (
    <details data-ver-svg>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Ver um SVG com laudo</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para olhar um desenho vetorial que veio de fora antes de usá-lo. Ele aparece como imagem, modo em que o navegador não roda script nem busca nada na internet, e o laudo diz o que o arquivo carrega além do desenho.</p>
      <div className="mt-3 flex max-w-4xl flex-wrap items-end gap-4">
        <label className={rot}>Arquivo SVG<input type="file" data-arquivo accept=".svg,image/svg+xml" onChange={(e) => void abrir(e.target.files?.[0])} className="text-sm text-slate-700 dark:text-white/75" /></label>
        <label className={`${rot} min-w-[16rem] flex-1`}>Ou cole o código do SVG<textarea data-codigo value={texto} onChange={(e) => { setNome(""); setRecado(""); setTexto(e.target.value); }} rows={2} spellCheck={false} className={`${campo} font-mono text-[12px]`} /></label>
      </div>
      {recado ? <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">{recado}</p> : null}
      {r && !r.ok ? <p role="alert" data-erro className="mt-2 max-w-2xl text-sm text-rose-700 dark:text-rose-300">{r.erro}</p> : null}
      {r?.ok ? (
        <div className="mt-3 grid max-w-4xl gap-4 text-sm text-slate-700 dark:text-white/75 md:grid-cols-2">
          <div>
            <div data-palco className={`flex min-h-[12rem] items-center justify-center rounded border border-slate-200 p-3 dark:border-white/10 ${escuro ? "bg-slate-900" : "bg-white"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- o SVG do usuário precisa ser IMAGEM: é o modo em que script e rede ficam desligados */}
              <img data-imagem src={r.imagem} alt={nome ? `Desenho do arquivo ${nome}` : "Desenho do SVG colado"} className="max-h-80 max-w-full" />
            </div>
            <label className="mt-2 flex w-fit items-center gap-2 text-[13px]"><input type="checkbox" data-fundo checked={escuro} onChange={(e) => setEscuro(e.target.checked)} />Ver sobre fundo escuro</label>
          </div>
          <div>
            <p role="status" data-resumo className="break-words font-semibold text-slate-900 dark:text-white">{nome ? `${nome}: ` : ""}{n(r.elementos, "elemento", "elementos")}, {r.letras < 1024 ? `${r.letras} letras` : `${(r.letras / 1024).toFixed(1).replace(".", ",")} mil letras`}.</p>
            <p data-medidas className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{r.largura && r.altura ? `Tamanho declarado: ${r.largura} × ${r.altura}.` : "Sem tamanho declarado: ocupa o espaço que a página der."}{r.viewBox ? ` Área do desenho: ${r.viewBox}.` : ""}</p>
            {r.tags.length ? <p data-tags className="mt-1 break-words text-[13px] text-slate-600 dark:text-white/60">Feito de: {r.tags.map((t) => `${t.quantos} ${t.tag}`).join(", ")}.</p> : null}
            {r.avisos.length ? <ul data-avisos role="alert" className="mt-2 list-disc space-y-1 pl-5 text-amber-700 dark:text-amber-300">{r.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul> : <p data-limpo className="mt-2 text-emerald-700 dark:text-emerald-300">Nada além de desenho: sem script, sem página embutida e sem endereço de fora.</p>}
            <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">O laudo lê o texto do arquivo; não garante que um SVG feito para enganar não esconda algo de outro jeito. Na dúvida, use-o sempre como imagem.</p>
          </div>
        </div>
      ) : null}
    </details>
  );
}
