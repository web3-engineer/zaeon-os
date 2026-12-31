"use client";
/** Manifestos do Kubernetes em diagrama (lib/docs/kubernetesDiagrama). Tudo no navegador. Fechado por padrão. */
import { useMemo, useState } from "react";
import DiagramaMermaid from "@/components/chat/DiagramaMermaid";
import { kubernetesEmMermaid } from "@/lib/docs/kubernetesDiagrama";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const pl = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
export default function KubernetesEmDiagrama() {
  const [yaml, setYaml] = useState("");
  const r = useMemo(() => (yaml.trim() ? kubernetesEmMermaid(yaml) : null), [yaml]);
  return (
    <details data-kubernetes-em-diagrama>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Kubernetes em diagrama</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole os manifestos (vários, separados por ---). O diagrama mostra quem encaminha, quem seleciona e quem lê o quê, e avisa o que aponta para algo que não está no texto.</p>
      <label className="mt-3 flex max-w-4xl flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60">Manifestos em YAML<textarea value={yaml} onChange={(e) => setYaml(e.target.value)} rows={8} spellCheck={false} className={`${campo} font-mono text-[13px]`} /></label>
      {r && "erro" in r ? <p role="alert" className="mt-3 text-sm text-slate-600 dark:text-white/60">{r.erro}</p> : null}
      {r && "mermaid" in r ? (
        <div className="mt-3 max-w-4xl">
          <p role="status" className="text-sm font-semibold text-slate-900 dark:text-white">{pl(r.objetos, "objeto", "objetos")}, {pl(r.ligacoes, "ligação", "ligações")}{r.avisos.length ? `, ${pl(r.avisos.length, "aviso", "avisos")}` : ""}.</p>
          {r.avisos.length ? <ul data-avisos className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-700 dark:text-amber-300">{r.avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}
          <DiagramaMermaid codigo={r.mermaid} />
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Só lê o texto colado: não fala com cluster nenhum e não resolve Helm nem Kustomize. Um aviso pode ser só um objeto que existe em outro arquivo.</p>
        </div>
      ) : null}
    </details>
  );
}
