"use client";
/**
 * CursoDoEstudo — o curso que nasceu de um estudo revisado pelos agentes, na vitrine (GET /api/mercado/estudos/[slug]).
 *   - quem não comprou: a PRÉVIA — título, resumo, autor, preço, o selo dos agentes e a árvore só com os títulos; o
 *     "Comprar" passa a vez pra vitrine (`onComprar`, que abre o Checkout com `estudo`);
 *   - quem comprou (ou o dono): a árvore à esquerda (lições, pastas e arquivos) e o arquivo aberto no Visor da sala, com a
 *     base de conteúdo do curso (`fonte` = /api/mercado/estudos/<slug>/arquivos) e sem edição; embaixo, a prova da lição,
 *     corrigida no servidor (/api/studio/forja/prova, cursoId "estudo:<id>"). O dono lê, mas a prova é de quem comprou.
 */
import { useEffect, useMemo, useState } from "react";
import Visor from "@/components/estudo/Visor";
import { arquivoDoServidor, type ArquivoSala } from "@/components/estudo/useEstudo";
import { Selo } from "@/components/marketplace/Selos";
import { caminhoDo, type NoEstudo } from "@/lib/estudo/tipos";
import type { ArquivoLeitor, Previa } from "@/lib/mercado/cursoEstudo";
import type { LicaoPublica } from "@/lib/quest/prova";
import ProvaDaLicao, { useEstadosDaProva } from "./ProvaDaLicao";
import "./mercado.css";

type Leitura = { "prévia": Previa; acesso: "dono" | "comprou" | "nao"; cursoId?: string; arquivos?: ArquivoLeitor[]; provas?: Record<string, LicaoPublica> };

/** a cópia do Studio vira um arquivo que aponta pra ele mesmo (ref.studio = o id do arquivo do curso): o Visor busca pela fonte */
const paraSala = (a: ArquivoLeitor): ArquivoSala => arquivoDoServidor({
  ...a, origem: "voce",
  ref: a.studio ? { ...(a.ref ?? {}), studio: a.id } : a.ref,
});

/** a lição onde o nó mora (o próprio nó, ou a lição acima da pasta) */
const licaoDe = (arvore: NoEstudo[], noId: string) => caminhoDo(arvore, noId).find((n) => n.tipo === "licao")?.id ?? null;
const licoesEmOrdem = (ns: NoEstudo[]): NoEstudo[] => ns.flatMap((n) => [...(n.tipo === "licao" ? [n] : []), ...licoesEmOrdem(n.filhos)]);

export default function CursoDoEstudo({ slug, onFechar, onComprar }: { slug: string; onFechar: () => void; onComprar?: () => void }) {
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [licao, setLicao] = useState<string | null>(null);
  const [arquivoId, setArquivoId] = useState<string | null>(null);
  const [aprovados, setAprovados] = useState<string[]>([]);
  const [completou, setCompletou] = useState(false);
  // as respostas e a última correção de cada lição ficam aqui: trocar de lição não apaga
  const [provaDe, mudaProva] = useEstadosDaProva();

  useEffect(() => {
    let vivo = true;
    fetch(`/api/mercado/estudos/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!vivo) return;
        if (!r.ok || !j?.["prévia"]) { setErro("Não consegui abrir o curso."); return; }
        setLeitura(j as Leitura);
      })
      .catch(() => { if (vivo) setErro("Não consegui abrir o curso."); });
    return () => { vivo = false; };
  }, [slug]);

  const arvore = useMemo(() => leitura?.["prévia"].arvore ?? [], [leitura]);
  const arquivos = useMemo(() => (leitura?.arquivos ?? []).map(paraSala), [leitura]);
  const temConteudo = !!leitura && leitura.acesso !== "nao";

  // abre na primeira lição que tem arquivo, no primeiro arquivo dela
  useEffect(() => {
    if (!temConteudo || licao) return;
    const primeira = licoesEmOrdem(arvore).find((l) => arquivos.some((a) => licaoDe(arvore, a.noId) === l.id)) ?? licoesEmOrdem(arvore)[0];
    if (!primeira) return;
    setLicao(primeira.id);
    setArquivoId(arquivos.find((a) => licaoDe(arvore, a.noId) === primeira.id)?.id ?? null);
  }, [temConteudo, licao, arvore, arquivos]);

  // o que já foi aprovado (só quem comprou faz a prova)
  const cursoId = leitura?.acesso === "comprou" ? leitura.cursoId : undefined;
  useEffect(() => {
    if (!cursoId) return;
    let vivo = true;
    fetch(`/api/studio/forja/prova?cursoId=${encodeURIComponent(cursoId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && Array.isArray(d?.aprovados)) setAprovados(d.aprovados); })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, [cursoId]);

  const abrirLicao = (id: string) => {
    setLicao(id);
    setArquivoId(arquivos.find((a) => licaoDe(arvore, a.noId) === id)?.id ?? null);
  };
  const abrirArquivo = (a: ArquivoSala) => { setArquivoId(a.id); setLicao(licaoDe(arvore, a.noId)); };

  const p = leitura?.["prévia"];
  const aberto = arquivos.find((a) => a.id === arquivoId) ?? null;
  const prova = licao ? leitura?.provas?.[licao] : undefined;
  const fonte = `/api/mercado/estudos/${encodeURIComponent(slug)}/arquivos`;

  /** a árvore: na prévia só os títulos; no curso, lições clicáveis e os arquivos de cada nó */
  const no = (n: NoEstudo, nivel: number) => {
    const doNo = temConteudo ? arquivos.filter((a) => a.noId === n.id) : [];
    const pad = { paddingLeft: nivel * 12 };
    return (
      <li key={n.id}>
        {temConteudo && n.tipo === "licao" ? (
          <button type="button" onClick={() => abrirLicao(n.id)} className="block w-full rounded-[6px] px-2 py-1 text-left text-[13px]"
            style={{ ...pad, background: licao === n.id ? "rgba(56,189,248,.14)" : undefined, color: "#e6f6ff" }}>
            {aprovados.includes(n.id) ? "✓ " : ""}{n.titulo}
          </button>
        ) : (
          <div className={n.tipo === "modulo" ? "mt-2 px-2 py-1 text-[13px] font-semibold" : "px-2 py-1 text-[13px]"} style={{ ...pad, color: n.tipo === "modulo" ? "#7dd3fc" : "#e6f6ff" }}>{n.titulo}</div>
        )}
        {doNo.length > 0 && (
          <ul>
            {doNo.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => abrirArquivo(a)} className="block w-full truncate rounded-[6px] px-2 py-0.5 text-left text-[12px]"
                  style={{ paddingLeft: (nivel + 1) * 12 + 8, color: a.id === arquivoId ? "#e6f6ff" : "rgba(214,240,255,.6)", background: a.id === arquivoId ? "rgba(255,255,255,.06)" : undefined }}>
                  {a.nome}
                </button>
              </li>
            ))}
          </ul>
        )}
        {n.filhos.length > 0 && <ul>{n.filhos.map((f) => no(f, nivel + 1))}</ul>}
      </li>
    );
  };

  return (
    <div className="mk-fundo" role="dialog" aria-modal="true" aria-label={p?.titulo ?? "Curso"} onClick={onFechar}>
      <div className="mk-caixa mk-larga" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mk-fechar" onClick={onFechar} aria-label="Fechar">✕</button>
        {!p ? <p className="mk-sub">{erro ?? "Abrindo o curso…"}</p> : (
          <>
            <div className="flex items-center gap-2">
              <Selo tipo="agentes" tamanho={26} />
              <span className="mk-sub">
                Curso revisado pelos agentes · {leitura?.acesso === "comprou" ? `${aprovados.length} de ${p.licoes} lições` : `${p.licoes} lições`}
              </span>
            </div>
            <h3 className="mk-titulo">{p.titulo}</h3>
            <div className="mk-sub">de {p.autor}</div>
            {completou && <div className="mk-ok">Curso concluído 🎉 Sua credencial de conclusão está sendo emitida na Solana.</div>}

            {!temConteudo ? (
              <>
                {p.resumo && <p className="mt-3 text-[14px]" style={{ color: "rgba(230,246,255,.85)" }}>{p.resumo}</p>}
                <div className="mk-preco">US$ {p.precoUsd.toLocaleString("pt-BR")}</div>
                <div className="mk-sub">pago em SOL de teste na devnet · {p.arquivos} arquivos · cada lição termina numa prova</div>
                <ul className="mk-mod">{arvore.map((n) => no(n, 0))}</ul>
                {onComprar && <div className="mk-botoes"><button type="button" className="mk-btn" onClick={onComprar}>Comprar · devnet</button></div>}
              </>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
                <nav aria-label="Lições do curso" className="mk-mod" style={{ margin: 0 }}>
                  <ul>{arvore.map((n) => no(n, 0))}</ul>
                </nav>
                <div className="min-w-0">
                  {aberto
                    ? <Visor key={aberto.id} a={aberto} arvore={arvore} fonte={fonte} edita={false} eu={null} />
                    : <p className="mk-sub">Esta lição não tem arquivo.</p>}
                  {licao && (
                    <div className="mk-mod">
                      <h4>Prova da lição</h4>
                      {leitura?.acesso === "dono"
                        ? <p className="mk-sub">Você é o autor: a prova é de quem comprou.</p>
                        : prova && cursoId
                          ? <ProvaDaLicao key={licao} cursoId={cursoId} noId={licao} prova={prova.prova} unidade="lição"
                              estado={provaDe(licao)} onEstado={mudaProva(licao)}
                              onCorrigida={(r) => { setAprovados(r.aprovados); if (r.completou) setCompletou(true); }} />
                          : <p className="mk-sub">Esta lição não tem prova.</p>}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
