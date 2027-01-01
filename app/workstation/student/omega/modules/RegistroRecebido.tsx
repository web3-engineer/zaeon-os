"use client";
/** Conferir um registro de pesquisa recebido e comparar com a pesquisa aberta (lib/scholar/registroRecebido). Tudo no navegador. */
import { useState } from "react";
import { somaDe, type Manifesto } from "@/lib/scholar/rigor-indice";
import { MAX_ARQUIVO, NOME_DA_SOMA, compararRegistros, conferirSoma, lerRegistro, resumoDaComparacao, type Comparacao, type EstadoDaSoma } from "@/lib/scholar/registroRecebido";

const ROTULO = "text-xs text-slate-500 dark:text-white/50";
const COR: Record<EstadoDaSoma, string> = { confere: "text-emerald-700 dark:text-emerald-300", alterado: "text-rose-700 dark:text-rose-300", sem_soma: "text-amber-700 dark:text-amber-300" };
type Visto = { nome: string; manifesto: Manifesto; soma: EstadoDaSoma; c: Comparacao };
const lerTexto = (f: File) => new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result ?? "")); r.onerror = () => erro(r.error); r.readAsText(f); });
function Lista({ titulo, itens, marca }: { titulo: string; itens: string[]; marca: string }) {
  if (!itens.length) return null;
  return <div data-lista={marca} className="mt-2"><p className="text-sm font-medium text-slate-900 dark:text-white">{titulo} ({itens.length})</p><ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-white/75">{itens.slice(0, 30).map((t, i) => <li key={i}>{t}</li>)}</ul>{itens.length > 30 ? <p className={ROTULO}>e mais {itens.length - 30}.</p> : null}</div>;
}
export default function RegistroRecebido({ atual, somar = somaDe }: { atual: () => Manifesto; somar?: (t: string) => Promise<string> }) {
  const [visto, setVisto] = useState<Visto | null>(null), [erro, setErro] = useState("");
  const abrir = async (f: File | undefined) => {
    setVisto(null); setErro(""); if (!f) return;
    if (f.size > MAX_ARQUIVO) { setErro("O arquivo é grande demais para ser um registro de pesquisa."); return; }
    try {
      const l = lerRegistro(await lerTexto(f)); if (!l.ok) { setErro(l.erro); return; }
      setVisto({ nome: f.name.slice(0, 120), manifesto: l.manifesto, soma: await conferirSoma(l.manifesto, l.somaDeclarada, somar), c: compararRegistros(l.manifesto, atual()) });
    } catch { setErro("Não consegui ler o arquivo."); }
  };
  return (
    <details data-registro-recebido className="mt-4">
      <summary className="w-fit cursor-pointer select-none rounded text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conferir um registro que você recebeu</summary>
      <p className={`mt-2 ${ROTULO}`}>Abra o arquivo de registro de outra pesquisa. A soma é refeita aqui para dizer se o conteúdo foi alterado, e as fontes e afirmações são comparadas com as desta pesquisa. O arquivo não sai do seu navegador.</p>
      <label className={`mt-2 flex flex-col gap-1 ${ROTULO}`}>Arquivo de registro (.json)<input type="file" accept="application/json,.json" onChange={(e) => void abrir(e.target.files?.[0])} className="text-sm text-slate-900 dark:text-white" /></label>
      {erro ? <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">{erro}</p> : null}
      {visto ? (
        <div className="mt-3">
          <p data-soma={visto.soma} role="status" className={`text-sm font-medium ${COR[visto.soma]}`}>{NOME_DA_SOMA[visto.soma]}</p>
          <p className={`mt-1 ${ROTULO}`}>{visto.nome}{visto.manifesto.feitoEm ? `, gerado em ${visto.manifesto.feitoEm.slice(0, 10)}` : ""}. Pergunta: {visto.manifesto.pergunta || "(sem pergunta)"}</p>
          {!visto.c.mesmaPergunta ? <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">A pergunta do registro não é a desta pesquisa; a comparação abaixo pode não fazer sentido.</p> : null}
          {!visto.c.contagemBate ? <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">As contagens escritas no registro não batem com o que ele lista.</p> : null}
          <p data-comparacao className="mt-2 text-sm text-slate-900 dark:text-white">{resumoDaComparacao(visto.c)}</p>
          <Lista marca="fontes-la" titulo="Fontes que só o registro tem" itens={visto.c.fontes.soLa} />
          <Lista marca="fontes-aqui" titulo="Fontes que só esta pesquisa tem" itens={visto.c.fontes.soAqui} />
          <Lista marca="afirmacoes-la" titulo="Afirmações que só o registro tem" itens={visto.c.afirmacoes.soLa} />
          <Lista marca="afirmacoes-aqui" titulo="Afirmações que só esta pesquisa tem" itens={visto.c.afirmacoes.soAqui} />
          <Lista marca="retratadas" titulo="Fontes do registro marcadas como retratadas" itens={visto.c.retratadasLa} />
          <p className={`mt-2 ${ROTULO}`}>A soma só diz que o arquivo não mudou desde que foi gerado; não diz quem o gerou nem se a pesquisa está certa. A comparação casa fonte por DOI ou título e afirmação pelo texto.</p>
        </div>
      ) : null}
    </details>
  );
}
