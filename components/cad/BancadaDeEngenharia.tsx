"use client";
/** Bancada de engenharia: uma chapa com furos vira folha de desenho e arquivo de corte (DXF); Terraform vira diagrama; e a conta da viga.
 *  Tudo é calculado aqui no aparelho, sem enviar nada. */
import { useMemo, useState } from "react";
import DiagramaMermaid from "@/components/chat/DiagramaMermaid";
import { chapaComFuros, conferirPerfil, folhaDeDesenho, perfilEmDxf } from "@/lib/cad/perfil2d";
import { MATERIAIS, calcularViga } from "@/lib/cad/viga";
import { terraformEmMermaid } from "@/lib/docs/infraDiagrama";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";
import { DaParaCortar } from "./ConferirFabricacao";

const baixar = (nome: string, texto: string, tipo: string) => { const u = URL.createObjectURL(new Blob([texto], { type: tipo })); const a = document.createElement("a"); a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
const campo = "w-24 rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const h2 = "text-xl font-bold text-slate-900 dark:text-white";
const N = ({ rotulo, valor, aoMudar }: { rotulo: string; valor: number; aoMudar: (n: number) => void }) => (<label className="flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">{rotulo}<input type="number" value={Number.isFinite(valor) ? valor : ""} onChange={(e) => aoMudar(e.target.valueAsNumber)} className={campo} /></label>);
const TF = 'resource "aws_vpc" "principal" {}\nresource "aws_subnet" "a" { vpc_id = aws_vpc.principal.id }\nresource "aws_instance" "web" { subnet_id = aws_subnet.a.id }\nresource "aws_db_instance" "banco" { subnet = aws_subnet.a.id }\nresource "aws_s3_bucket" "arquivos" {}';

export function ChapaDeCorte() {
  const [largura, setLargura] = useState(120), [altura, setAltura] = useState(80), [raio, setRaio] = useState(5), [espessura, setEspessura] = useState(3);
  const [furos, setFuros] = useState("15,15,6\n105,15,6\n60,40,20");
  const perfil = useMemo(() => chapaComFuros({ nome: "Chapa", largura, altura, raio, espessura, material: "aço", furos: furos.split("\n").map((l) => l.split(/[,;\s]+/).map(Number)).filter((v) => v.length >= 3 && v.every(Number.isFinite)).map(([x, y, diametro]) => ({ x, y, diametro })) }), [largura, altura, raio, espessura, furos]);
  const erros = conferirPerfil(perfil), invalido = erros.some((e) => e.includes("inválida"));
  const svg = useMemo(() => invalido ? "" : folhaDeDesenho(perfil, { data: new Date().toLocaleDateString("pt-BR") }), [perfil, invalido]);
  return (
    <section aria-labelledby="chapa">
      <h2 id="chapa" className={h2}>Chapa para corte</h2>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <N rotulo="Largura (mm)" valor={largura} aoMudar={setLargura} /><N rotulo="Altura (mm)" valor={altura} aoMudar={setAltura} /><N rotulo="Raio do canto" valor={raio} aoMudar={setRaio} /><N rotulo="Espessura" valor={espessura} aoMudar={setEspessura} />
        <label className="flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Furos, um por linha: x, y, diâmetro<textarea value={furos} onChange={(e) => setFuros(e.target.value)} rows={3} className={`${campo} w-48 font-mono`} /></label>
      </div>
      {erros.length ? <ul role="alert" className="mt-3 list-disc pl-5 text-sm text-amber-700 dark:text-amber-300">{erros.map((e) => <li key={e}>{e}</li>)}</ul> : null}
      {svg ? <img alt={`Folha de desenho da chapa de ${largura} por ${altura} mm com ${perfil.cortes.length} furos`} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} className="mt-4 w-full max-w-3xl rounded-lg bg-white" /> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={bt} disabled={invalido} onClick={() => baixar(nomeDoArquivo("chapa", "dxf"), perfilEmDxf(perfil), "application/dxf")}>Baixar o corte (DXF)</button>
        <button type="button" className={bt} disabled={invalido} onClick={() => baixar(nomeDoArquivo("chapa-desenho", "svg"), svg, "image/svg+xml")}>Baixar a folha de desenho</button>
      </div>
      {invalido ? null : <DaParaCortar perfil={perfil} />}
    </section>
  );
}
export function InfraEmDiagrama() {
  const [hcl, setHcl] = useState(TF);
  const r = useMemo(() => terraformEmMermaid(hcl), [hcl]);
  return (
    <section aria-labelledby="infra">
      <h2 id="infra" className={h2}>Terraform em diagrama</h2>
      <label className="mt-3 flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Cole o código Terraform<textarea value={hcl} onChange={(e) => setHcl(e.target.value)} rows={6} spellCheck={false} className={`${campo} w-full max-w-3xl font-mono`} /></label>
      {"erro" in r ? <p role="alert" className="mt-3 text-sm text-slate-600 dark:text-white/60">{r.erro}</p> : (<><p className="mt-3 text-sm text-slate-600 dark:text-white/60">{r.recursos} recursos, {r.ligacoes} ligações. A seta sai de quem usa.</p><DiagramaMermaid codigo={r.mermaid} /></>)}
    </section>
  );
}
export function ContaDaViga() {
  const [vao, setVao] = useState(500), [largura, setLargura] = useState(20), [altura, setAltura] = useState(10), [forca, setForca] = useState(100);
  const [material, setMaterial] = useState("aco"), [apoio, setApoio] = useState<"engastada" | "biapoiada">("engastada");
  const r = calcularViga({ apoio, vao, secao: { tipo: "retangular", largura, altura }, carga: { tipo: "pontual", forca }, material: MATERIAIS[material] });
  const f = (v: number) => v.toLocaleString("pt-BR", { maximumSignificantDigits: 4 });
  return (
    <section aria-labelledby="viga">
      <h2 id="viga" className={h2}>Esforço numa viga</h2>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Apoio<select value={apoio} onChange={(e) => setApoio(e.target.value as typeof apoio)} className={`${campo} w-56`}><option value="engastada">Presa numa ponta, carga na outra</option><option value="biapoiada">Apoiada nas duas, carga no meio</option></select></label>
        <label className="flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Material<select value={material} onChange={(e) => setMaterial(e.target.value)} className={`${campo} w-48`}>{Object.entries(MATERIAIS).map(([k, m]) => <option key={k} value={k}>{m.nome}</option>)}</select></label>
        <N rotulo="Vão (mm)" valor={vao} aoMudar={setVao} /><N rotulo="Largura (mm)" valor={largura} aoMudar={setLargura} /><N rotulo="Altura (mm)" valor={altura} aoMudar={setAltura} /><N rotulo="Carga (N)" valor={forca} aoMudar={setForca} />
      </div>
      {"erro" in r ? <p role="alert" className="mt-3 text-sm text-slate-600 dark:text-white/60">Não dá para calcular: {r.erro}.</p> : (
        <div aria-live="polite">
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
            {[["Tensão máxima", `${f(r.tensao)} MPa`], ["Coeficiente de segurança", f(r.seguranca)], ["Flecha", `${f(r.flecha)} mm`]].map(([k, v]) => (<div key={k} className="flex flex-col-reverse"><dt className="text-[13px] text-slate-600 dark:text-white/60">{k}</dt><dd className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{v}</dd></div>))}
          </dl>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-white/60">{r.leitura}</p>
        </div>
      )}
    </section>
  );
}
