"use client";
/** Ver o que há dentro de um ZIP sem extrair (lib/arquivo/zip): só a lista do fim do arquivo é lida, no navegador.
 *  Nada é enviado, aberto nem gravado. Fechado por padrão. */
import { useMemo, useState } from "react";
import { emTamanho, lerIndiceDoZip, porExtensao, type Indice } from "@/lib/arquivo/zip";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const MOSTRA = 300;
const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
/** um pedaço do arquivo, sem carregar o resto */
const fatia = (f: File, a: number, z: number) => new Promise<Uint8Array>((ok, erro) => {
  const l = new FileReader();
  l.onload = () => ok(new Uint8Array(l.result as ArrayBuffer)); l.onerror = () => erro(l.error ?? new Error("leitura falhou"));
  l.readAsArrayBuffer(f.slice(a, z));
});

export default function VerDentroDoZip() {
  const [nome, setNome] = useState(""), [r, setR] = useState<Indice | null>(null), [lendo, setLendo] = useState(false), [filtro, setFiltro] = useState("");
  const abrir = async (f: File | undefined) => {
    if (!f) return;
    setNome(f.name); setR(null); setFiltro(""); setLendo(true);
    try { setR(await lerIndiceDoZip(f.size, (a, z) => fatia(f, a, z))); } catch { setR({ ok: false, erro: "Não consegui ler o arquivo." }); } finally { setLendo(false); }
  };
  const achadas = useMemo(() => { if (!r?.ok) return []; const q = filtro.trim().toLowerCase(); return q ? r.entradas.filter((e) => e.nome.toLowerCase().includes(q)) : r.entradas; }, [r, filtro]);
  const tipos = useMemo(() => (r?.ok ? porExtensao(r.entradas) : []), [r]);
  return (
    <details data-ver-zip>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Ver o que há dentro de um ZIP</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para saber o que um ZIP traz antes de extrair: nomes, tamanhos e datas, e o que merece cuidado. Só a lista do fim do arquivo é lida, aqui no navegador; nada é enviado nem aberto.</p>
      <label className={`${rot} mt-3 w-fit`}>Arquivo ZIP<input type="file" data-arquivo accept=".zip,.docx,.xlsx,.pptx,.epub,.jar,.apk,.odt,application/zip" onChange={(e) => void abrir(e.target.files?.[0])} className="text-sm text-slate-700 dark:text-white/75" /></label>
      {lendo ? <p role="status" className="mt-2 text-sm text-slate-600 dark:text-white/60">Lendo a lista…</p> : null}
      {r && !r.ok ? <p role="alert" data-erro className="mt-2 max-w-2xl text-sm text-rose-700 dark:text-rose-300">{r.erro}</p> : null}
      {r?.ok ? (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" data-resumo className="break-words font-semibold text-slate-900 dark:text-white">{nome}: {n(r.arquivos, "arquivo", "arquivos")}{r.pastas ? ` e ${n(r.pastas, "pasta", "pastas")}` : ""}, {emTamanho(r.tamanho)} ao extrair ({emTamanho(r.comprimido)} compactados).</p>
          {tipos.length ? <p data-tipos className="mt-1 text-[13px] text-slate-600 dark:text-white/60">Por tipo: {tipos.map((t) => `${t.quantos} ${t.ext}`).join(", ")}.</p> : null}
          {r.avisos.length ? <ul data-avisos role="alert" className="mt-2 list-disc space-y-1 pl-5 text-amber-700 dark:text-amber-300">{r.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul> : null}
          {r.entradas.length > 8 ? <label className={`${rot} mt-3 w-fit`}>Filtrar pelo nome<input data-filtro value={filtro} onChange={(e) => setFiltro(e.target.value)} className={campo} /></label> : null}
          <div className="mt-2 max-h-96 overflow-auto rounded border border-slate-200 dark:border-white/10">
            <table data-lista className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-white text-slate-600 dark:bg-slate-900 dark:text-white/60"><tr><th scope="col" className="px-2 py-1 font-semibold">Nome</th><th scope="col" className="px-2 py-1 text-right font-semibold">Tamanho</th><th scope="col" className="px-2 py-1 font-semibold">Data</th></tr></thead>
              <tbody>{achadas.slice(0, MOSTRA).map((e, i) => (
                <tr key={i} className="border-t border-slate-100 dark:border-white/5">
                  <td className={`break-all px-2 py-1 ${e.pasta ? "text-slate-500 dark:text-white/45" : "text-slate-900 dark:text-white"}`}>{e.nome}{e.cifrado ? <span className="ml-2 text-amber-700 dark:text-amber-300">com senha</span> : null}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-right tabular-nums">{e.pasta ? "" : emTamanho(e.tamanho)}</td>
                  <td className="whitespace-nowrap px-2 py-1 tabular-nums">{e.quando ?? ""}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <p data-contagem className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{achadas.length === 0 ? "Nenhum item com esse nome." : achadas.length > MOSTRA ? `Mostrando os primeiros ${MOSTRA} de ${achadas.length}; use o filtro para achar o resto.` : n(achadas.length, "item", "itens") + "."}{r.cortado ? ` O ZIP tem ${r.declaradas} itens; a lista guarda só os primeiros ${r.entradas.length}, mas os totais contam todos.` : ""}</p>
          <p className="mt-1 text-[13px] text-slate-600 dark:text-white/60">A data é a gravada no ZIP, sem fuso. Documentos do Word, Excel e PowerPoint, livros em EPUB e pacotes de aplicativo também são ZIPs por dentro.</p>
        </div>
      ) : null}
    </details>
  );
}
