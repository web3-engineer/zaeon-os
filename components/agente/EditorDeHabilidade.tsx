"use client";
/** Editor de habilidade: campos simples viram um SKILL.md conferido pelo leitor e pela vistoria de segurança da casa
 *  (lib/agent/editorDeSkill). Também confere um arquivo que a pessoa já tem. Nada é enviado nem instalado. Fechado por padrão. */
import { useMemo, useState } from "react";
import { CAMPOS_VAZIOS, conferirSkill, montarSkillMd, nomeDeSkill, type CamposDaSkill, type ConferenciaDaSkill } from "@/lib/agent/editorDeSkill";
import { rascunhoDeSkill } from "@/lib/agent/skillDeRegistro";
import { arquivosDoPacoteDeSkill, pacoteDeSkillZip } from "@/lib/agent/empacotarSkill";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";

function Conferencia({ c }: { c: ConferenciaDaSkill }) {
  const bloqueios = c.seguranca.filter((a) => a.gravidade === "bloqueia"), atencoes = c.seguranca.filter((a) => a.gravidade !== "bloqueia");
  return (
    <div data-conferencia className="mt-2 text-sm text-slate-700 dark:text-white/75">
      <p role="status" className={c.pronta ? "font-semibold text-emerald-700 dark:text-emerald-300" : "font-semibold text-red-700 dark:text-red-300"}>{c.pronta ? "O formato está certo e a vistoria de segurança não barrou nada." : "Ainda não está pronta."}</p>
      {c.erros.length || bloqueios.length ? <ul className="mt-1 list-disc pl-5">{c.erros.map((e) => <li key={e}>{e}</li>)}{bloqueios.map((a) => <li key={`${a.regra}:${a.linha}`}>Linha {a.linha}: {a.porque}. Isso barra a habilidade.</li>)}</ul> : null}
      {atencoes.length ? <ul className="mt-1 list-disc pl-5">{atencoes.map((a) => <li key={`${a.regra}:${a.linha}`}>Linha {a.linha}: {a.porque}. Vale conferir.</li>)}</ul> : null}
      {c.conselhos.length ? <ul data-conselhos className="mt-1 list-disc pl-5 text-slate-600 dark:text-white/60">{c.conselhos.map((e) => <li key={e}>{e}</li>)}</ul> : null}
    </div>
  );
}

export default function EditorDeHabilidade() {
  const [c, setC] = useState<CamposDaSkill>(CAMPOS_VAZIOS), [pronto, setPronto] = useState("");
  const muda = (k: keyof CamposDaSkill) => (e: { target: { value: string } }) => setC((v) => ({ ...v, [k]: e.target.value }));
  const vazio = !Object.values(c).some((v) => v.trim()), md = useMemo(() => montarSkillMd(c), [c]), conf = useMemo(() => (vazio ? null : conferirSkill(md)), [vazio, md]), confPronto = useMemo(() => (pronto.trim() ? conferirSkill(pronto) : null), [pronto]);
  const [recado, setRecado] = useState(""), pacote = useMemo(() => (vazio ? null : arquivosDoPacoteDeSkill(md)), [vazio, md]);
  const baixarPacote = async () => { try { const blob = await pacoteDeSkillZip(md); if (!blob || !pacote) return; const u = URL.createObjectURL(blob), el = document.createElement("a"); el.href = u; el.download = `habilidade-${pacote.nome}.zip`; el.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); setRecado("Pacote baixado."); } catch { setRecado("Não consegui montar o pacote."); } };
  const [registro, setRegistro] = useState(""), [recadoRegistro, setRecadoRegistro] = useState("");
  const usarRegistro = () => {
    const r = rascunhoDeSkill(registro); if (!r.quantos) { setRecadoRegistro("Não achei nenhum comando que valha um passo. Cole o histórico do terminal da tarefa."); return; }
    setC((v) => ({ ...v, passos: r.passos, cuidados: r.cuidados || v.cuidados }));
    setRecadoRegistro(`Preenchi ${r.quantos} ${r.quantos === 1 ? "passo" : "passos"}${r.cuidados ? " e os cuidados" : ""}. ${r.descartadas} ${r.descartadas === 1 ? "linha ficou" : "linhas ficaram"} de fora${r.limpos ? `; troquei ${r.limpos} ${r.limpos === 1 ? "dado sensível" : "dados sensíveis"} por marcador` : ""}${r.cortado ? "; o registro era longo e parei no limite de passos" : ""}. Revise e escreva o nome e a descrição.`);
  };
  const baixar = () => { const u = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = "SKILL.md"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return (
    <details data-editor-de-habilidade>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Editor de habilidade</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Uma habilidade é um arquivo SKILL.md que ensina o agente a fazer uma tarefa do seu jeito. Preencha os campos; eu monto o arquivo e confiro o formato e a segurança.</p>
      <details className="mt-3 max-w-3xl" data-de-registro>
        <summary className="w-fit cursor-pointer select-none rounded text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Começar do registro de uma tarefa que deu certo</summary>
        <label className={`${rot} mt-2`}>Cole o histórico do terminal; linhas com nota: ou cuidado: viram cuidados<textarea value={registro} onChange={(e) => setRegistro(e.target.value)} rows={5} spellCheck={false} className={`${campo} font-mono`} /></label>
        <button type="button" className={`${bt} mt-2`} disabled={!registro.trim()} onClick={usarRegistro}>Preencher os passos</button>
        <p aria-live="polite" data-recado-registro className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recadoRegistro}</p>
        <p className="mt-1 text-[13px] text-slate-600 dark:text-white/60">É um rascunho por regra, sem IA: tiro comandos de olhar em volta, repetições, caminhos da sua máquina e dados sensíveis. Substitui os passos que estiverem no campo.</p>
      </details>
      <div className="mt-3 grid max-w-3xl gap-3 md:grid-cols-2">
        <label className={rot}>Nome<input value={c.nome} onChange={muda("nome")} maxLength={80} className={campo} />{c.nome.trim() ? <span data-nome-final>Fica como: <code>{nomeDeSkill(c.nome) || "(vazio)"}</code></span> : null}</label>
        <label className={rot}>O que ela faz, em uma frase<input value={c.descricao} onChange={muda("descricao")} maxLength={600} className={campo} /></label>
        <label className={`${rot} md:col-span-2`}>Quando o agente deve usar<input value={c.quando} onChange={muda("quando")} maxLength={300} className={campo} /></label>
        <label className={rot}>Passos, um por linha<textarea value={c.passos} onChange={muda("passos")} rows={5} className={campo} /></label>
        <label className={rot}>Cuidados, um por linha (opcional)<textarea value={c.cuidados} onChange={muda("cuidados")} rows={5} className={campo} /></label>
      </div>
      {conf ? (
        <div className="mt-3 max-w-3xl">
          <Conferencia c={conf} />
          <pre data-skill-md className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded border border-slate-200 p-3 text-[13px] text-slate-800 dark:border-white/10 dark:text-white/80">{md}</pre>
          <button type="button" className={`${bt} mt-2`} disabled={!conf.pronta} onClick={baixar}>Baixar o SKILL.md</button>
          {pacote ? (
            <details className="mt-2" data-pacote>
              <summary className="w-fit cursor-pointer select-none rounded text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Levar para outros aplicativos de agente</summary>
              <p className="mt-1 text-[13px] text-slate-600 dark:text-white/60">O pacote traz a mesma habilidade no formato de cada aplicativo. Extraia na raiz do projeto.</p>
              <ul className="mt-1 list-disc pl-5 text-[13px] text-slate-700 dark:text-white/75">{pacote.arquivos.filter((x) => x.para !== "Você").map((x) => <li key={x.caminho}>{x.para}: <code>{x.caminho}</code>{x.colar ? " (trecho para colar no arquivo do projeto)" : ""}</li>)}</ul>
              <button type="button" className={`${bt} mt-2`} disabled={!conf.pronta} onClick={() => void baixarPacote()}>Baixar o pacote (ZIP)</button>
              <p className="mt-1 text-[13px] text-slate-600 dark:text-white/60">Só o arquivo do Claude Code é conferido aqui. Os outros seguem a convenção pública de cada aplicativo e não foram testados dentro deles.</p>
              <p aria-live="polite" data-recado-pacote className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
            </details>
          ) : null}
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Ponha o arquivo numa pasta com o mesmo nome da habilidade, dentro da pasta de habilidades do seu agente.</p>
        </div>
      ) : null}
      <details className="mt-4 max-w-3xl" data-conferir-pronto>
        <summary className="w-fit cursor-pointer select-none rounded text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conferir um SKILL.md que você já tem</summary>
        <label className={`${rot} mt-2`}>Cole o arquivo<textarea value={pronto} onChange={(e) => setPronto(e.target.value)} rows={6} spellCheck={false} className={`${campo} font-mono`} /></label>
        {confPronto ? <Conferencia c={confPronto} /> : null}
      </details>
    </details>
  );
}
