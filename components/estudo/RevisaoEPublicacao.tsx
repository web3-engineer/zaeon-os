"use client";
/**
 * RevisaoEPublicacao — no cabeçalho da sala, só pro DONO e só com ESTUDO_CURSO: revisar com os agentes e publicar
 * o estudo revisado como curso na vitrine.
 *   · "Revisar com os agentes" → pergunta se é produção acadêmica (travada em "sim" quando já é) → revisa UMA lição por
 *     pedido, em série (as que têm arquivo e ainda não estão aprovadas), mostrando "Revisando <lição>… 2 de 5"; para no
 *     limite do dia; no fim, o resumo ("4 aprovadas, 1 para ajustar").
 *   · tudo aprovado (≥ 2 lições com arquivo) → "Publicar como curso" (título, resumo, preço) → "Publicado" + a vitrine;
 *     acadêmico → aguardando professor; publicado → a versão, "Atualizar o curso" e "Retirar da vitrine".
 * A fonte (useEstudo) relê o estudo depois de cada pedido: as marcas da árvore e o curso vêm do servidor.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { podeAdministrar } from "@/lib/cartolina/access";
import { idsAbaixo, type NoEstudo } from "@/lib/estudo/tipos";
import { DESTINO_MARKETPLACE } from "@/lib/ui/marketplaceRota";
import { useEstudoCursoFlag } from "./useEstudoFlag";
import type { ArquivoSala, FonteEstudo, RespostaRevisao } from "./useEstudo";
import { C, LETRA, MONO } from "./estilo";

/** os mesmos de lib/estudo/publicarCurso (PRECOS_CURSO; aquele arquivo é do servidor) */
const PRECOS = [5, 9, 14, 20] as const;
const MAX_TITULO = 120, MAX_RESUMO = 280;

const AVISO_MUDOU = "Uma lição mudou ou ainda não foi revisada. Revise de novo antes de publicar.";
const AGUARDANDO = "Aguardando professor da área. A revisão por professor chega em breve.";
const LIMITE = "Você chegou ao limite de revisões de hoje.";

const ERRO_PUBLICAR: Record<string, string> = {
  pendentes: AVISO_MUDOU,
  mudou: AVISO_MUDOU,
  academico: AGUARDANDO,
  sem_licoes: "O curso precisa de pelo menos 2 lições aprovadas.",
  invalido: `Confira o título (até ${MAX_TITULO} letras), o resumo (até ${MAX_RESUMO}) e o preço.`,
  falha_copia: "Não consegui publicar agora. Tente de novo em instantes.",
};
const arquivoSumiu = (nome: string) => `Não achei o arquivo “${nome}”. Abra a lição, apague ou gere de novo esse arquivo e revise de novo.`;

/** as lições que têm arquivo (nelas ou nas pastas delas), na ordem da árvore */
export function licoesComArquivo(arvore: NoEstudo[], arquivos: ArquivoSala[]): NoEstudo[] {
  const nos = new Set(arquivos.map((a) => a.noId));
  const out: NoEstudo[] = [];
  const andar = (ns: NoEstudo[]) => ns.forEach((n) => {
    if (n.tipo === "licao" && idsAbaixo(n).some((id) => nos.has(id))) out.push(n);
    andar(n.filhos);
  });
  andar(arvore);
  return out;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/** aprovada pelos agentes ou por professor: não volta pra fila */
const aprovada = (n: NoEstudo) => n.revisao === "agentes" || n.revisao === "professor";

type Resumo = { aprovadas: number; ajustar: number; falhas: number; limite: boolean; caiu: boolean };
type Aviso = { texto: string; cor?: string } | null;

/** `ligadoDireto`: a prévia (/zz-estudo) já sabe que está ligada e não pergunta nada à rede */
export default function RevisaoEPublicacao({ fonte, ligadoDireto = false }: { fonte: FonteEstudo; ligadoDireto?: boolean }) {
  return ligadoDireto ? <Painel fonte={fonte} ligado /> : <PainelComFlag fonte={fonte} />;
}

function PainelComFlag({ fonte }: { fonte: FonteEstudo }) {
  return <Painel fonte={fonte} ligado={useEstudoCursoFlag() === true} />;
}

function Painel({ fonte, ligado }: { fonte: FonteEstudo; ligado: boolean }) {
  const { estudo, arquivos, papel, academico = false, curso = null, revisar, publicar, retirar } = fonte;
  const [dialogo, setDialogo] = useState<"revisar" | "publicar" | null>(null);
  const [progresso, setProgresso] = useState<{ titulo: string; i: number; n: number } | null>(null);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [retirando, setRetirando] = useState(false);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const comArquivo = useMemo(() => licoesComArquivo(estudo?.arvore ?? [], arquivos), [estudo, arquivos]);
  const pronto = comArquivo.length >= 2 && comArquivo.every(aprovada);

  if (!ligado || !estudo || !revisar || !publicar || !retirar || !podeAdministrar(papel)) return null;
  const ocupado = progresso !== null || retirando;
  const publicado = curso?.status === "publicado";

  const comecar = async (acad: boolean) => {
    setDialogo(null); setResumo(null); setAviso(null);
    const fila = comArquivo.filter((n) => !aprovada(n));
    const r: Resumo = { aprovadas: comArquivo.length - fila.length, ajustar: 0, falhas: 0, limite: false, caiu: false };
    // tudo já aprovado: um pedido só pra gravar o "acadêmico" (o servidor não chama o modelo em lição aprovada)
    if (!fila.length && acad && !academico && comArquivo[0]) {
      setProgresso({ titulo: comArquivo[0].titulo, i: 1, n: 1 });
      const resp = await revisar(true, comArquivo[0].id);
      if (!vivo.current) return;
      setProgresso(null);
      if (!resp) { setAviso({ texto: "Não consegui revisar agora. Tente de novo.", cor: C.coral }); return; }
      if (resp.limite) r.limite = true;
    }
    for (let i = 0; i < fila.length; i++) {
      const n = fila[i]!;
      setProgresso({ titulo: n.titulo, i: i + 1, n: fila.length });
      const resp: RespostaRevisao | null = await revisar(acad, n.id);
      if (!vivo.current) return;
      if (!resp) { r.caiu = true; break; }
      const l = resp.licoes.find((x) => x.noId === n.id);
      if (l?.falhou) r.falhas++;
      else if (l?.revisao === "agentes") r.aprovadas++;
      else if (l?.revisao === "ajustar") r.ajustar++;
      if (resp.limite) { r.limite = true; break; }
    }
    setProgresso(null);
    setResumo(r);
  };

  const pedirRevisao = () => {
    setAviso(null); setResumo(null);
    if (!comArquivo.length) { setAviso({ texto: "Nenhuma lição tem arquivos ainda. Peça algo na conversa antes de revisar." }); return; }
    setDialogo("revisar");
  };

  const tirarDaVitrine = async () => {
    setRetirando(true); setAviso(null); setResumo(null);
    const ok = await retirar();
    if (!vivo.current) return;
    setRetirando(false);
    setAviso(ok ? { texto: "O curso saiu da vitrine. Quem comprou continua lendo.", cor: C.verde } : { texto: "Não consegui retirar o curso agora. Tente de novo.", cor: C.coral });
  };

  const botao = (rotulo: string, onClick: () => void, forte = false) => (
    <button
      type="button" onClick={onClick} disabled={ocupado}
      className="z-foco z-alvo rounded-[3px] border px-2.5 py-1 text-[13px] disabled:opacity-40"
      style={forte ? { background: C.ambar, borderColor: C.ambar, color: C.sobre, fontWeight: 600 } : { borderColor: C.fio, color: C.tinta }}
    >{rotulo}</button>
  );

  // o que vai na linha de baixo do cabeçalho: o andamento, o resumo ou um aviso
  let linha: ReactNode = null;
  if (progresso) {
    linha = <span>Revisando {progresso.titulo}… {progresso.i} de {progresso.n}</span>;
  } else if (resumo) {
    linha = (
      <span className="flex flex-wrap gap-x-3">
        <span style={{ color: C.tinta }}>{plural(resumo.aprovadas, "aprovada", "aprovadas")}, {resumo.ajustar} para ajustar</span>
        {resumo.falhas > 0 && <span style={{ color: C.coral }}>{resumo.falhas === 1 ? "1 lição não foi revisada agora." : `${resumo.falhas} lições não foram revisadas agora.`} Tente de novo.</span>}
        {resumo.caiu && <span style={{ color: C.coral }}>Não consegui terminar a revisão agora. Tente de novo.</span>}
        {resumo.limite && <span style={{ color: C.ambarTexto }}>{LIMITE}</span>}
      </span>
    );
  } else if (aviso) {
    linha = <span style={{ color: aviso.cor ?? C.suave }}>{aviso.texto}</span>;
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {botao("Revisar com os agentes", pedirRevisao)}
        {publicado ? (
          <>
            <span className="text-[12.5px]" style={{ color: C.verde }}>Publicado · versão {curso!.versao}</span>
            {pronto && !academico && botao("Atualizar o curso", () => setDialogo("publicar"))}
            {botao("Retirar da vitrine", () => void tirarDaVitrine())}
          </>
        ) : academico ? (
          <span className="text-[12.5px]" style={{ color: C.suave }}>{AGUARDANDO}</span>
        ) : pronto ? botao("Publicar como curso", () => setDialogo("publicar"), true) : null}
      </div>

      {linha && (
        <div role="status" className="order-last flex basis-full items-center gap-3 text-[13px]" style={{ color: C.suave }}>
          {linha}
          {!progresso && (
            <button type="button" aria-label="Fechar o resumo" onClick={() => { setResumo(null); setAviso(null); }} className="z-foco ml-auto rounded-[3px] p-1" style={{ color: C.apagado }}>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {dialogo === "revisar" && <DialogoRevisar academico={academico} onFechar={() => setDialogo(null)} onRevisar={(a) => void comecar(a)} />}
      {dialogo === "publicar" && (
        <DialogoPublicar
          atualizar={publicado} tituloInicial={estudo.titulo} publicar={publicar}
          onFechar={() => setDialogo(null)}
        />
      )}
    </>
  );
}

function Moldura({ rotulo, onFechar, children }: { rotulo: string; onFechar: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onFechar]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: "rgba(5,15,30,.6)" }} onMouseDown={onFechar}>
      <div
        role="dialog" aria-modal="true" aria-label={rotulo} onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-[6px] border p-5" style={{ background: C.fundo, borderColor: C.fio, color: C.tinta, fontFamily: LETRA }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold">{rotulo}</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="z-foco rounded-[3px] p-1" style={{ color: C.apagado }}><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const opcao = "flex cursor-pointer items-center gap-2 rounded-[3px] border px-3 py-1.5 text-[13.5px]";

function DialogoRevisar({ academico, onFechar, onRevisar }: { academico: boolean; onFechar: () => void; onRevisar: (academico: boolean) => void }) {
  const [escolha, setEscolha] = useState<boolean | null>(academico ? true : null);
  return (
    <Moldura rotulo="Revisar com os agentes" onFechar={onFechar}>
      <p className="mt-1 text-[12.5px] leading-snug" style={{ color: C.suave }}>
        Os agentes leem cada lição com arquivos e dizem o que ajustar. A lição aprovada ganha uma prova de 5 perguntas.
      </p>
      <fieldset className="mt-4">
        <legend className="text-[13.5px] font-semibold">É produção acadêmica (TCC, artigo, monografia)?</legend>
        <div className="mt-2 flex gap-2">
          {([[true, "Sim"], [false, "Não"]] as const).map(([v, rotulo]) => (
            <label key={rotulo} className={opcao} style={{ borderColor: escolha === v ? C.ambar : C.fio, opacity: academico ? 0.7 : 1 }}>
              <input type="radio" name="academico" checked={escolha === v} disabled={academico} onChange={() => setEscolha(v)} />
              {rotulo}
            </label>
          ))}
        </div>
        {academico && <p className="mt-2 text-[12px]" style={{ color: C.apagado }}>Este estudo já está marcado como produção acadêmica.</p>}
      </fieldset>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onFechar} className="z-foco rounded-[3px] px-3 py-1 text-[13px]" style={{ color: C.suave }}>Cancelar</button>
        <button
          type="button" disabled={escolha === null} onClick={() => escolha !== null && onRevisar(escolha)}
          className="z-foco rounded-[3px] px-3 py-1 text-[13px] font-semibold disabled:opacity-40" style={{ background: C.ambar, color: C.sobre }}
        >Revisar agora</button>
      </div>
    </Moldura>
  );
}

function DialogoPublicar({ atualizar: atualizarAoAbrir, tituloInicial, publicar, onFechar }: {
  atualizar: boolean; tituloInicial: string; publicar: NonNullable<FonteEstudo["publicar"]>; onFechar: () => void;
}) {
  // fixo ao abrir: depois de publicar a leitura traz o curso, e o diálogo não troca de nome no meio do "Publicado"
  const [atualizar] = useState(atualizarAoAbrir);
  const [titulo, setTitulo] = useState(tituloInicial.slice(0, MAX_TITULO));
  const [resumo, setResumo] = useState("");
  const [preco, setPreco] = useState<number>(PRECOS[0]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<{ slug: string; versao: number } | null>(null);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const enviar = async () => {
    if (!titulo.trim()) { setErro("Dê um título ao curso."); return; }
    setEnviando(true); setErro(null);
    const r = await publicar({ titulo: titulo.trim(), resumo: resumo.trim(), precoUsd: preco });
    if (!vivo.current) return;
    setEnviando(false);
    if (r.ok) setFeito({ slug: r.slug, versao: r.versao });
    else if (r.code === "arquivo" && r.nome) setErro(arquivoSumiu(r.nome));
    else setErro(ERRO_PUBLICAR[r.code] ?? "Não consegui publicar agora. Tente de novo.");
  };

  const campo = "mt-1 w-full rounded-[3px] border bg-transparent px-2.5 py-1.5 text-[13.5px] outline-none";
  return (
    <Moldura rotulo={atualizar ? "Atualizar o curso" : "Publicar como curso"} onFechar={enviando ? () => {} : onFechar}>
      {feito ? (
        <div className="mt-3">
          <p className="text-[15px] font-semibold" style={{ color: C.verde }}>Publicado</p>
          <p className="mt-1 text-[13px]" style={{ color: C.suave }}>Versão {feito.versao}, na vitrine com o selo dos agentes.</p>
          <p className="mt-2 text-[12.5px]" style={{ color: C.apagado }}>Endereço do curso: <span style={{ fontFamily: MONO, color: C.tinta }}>{feito.slug}</span></p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={onFechar} className="z-foco rounded-[3px] px-3 py-1 text-[13px]" style={{ color: C.suave }}>Fechar</button>
            <a href={DESTINO_MARKETPLACE} className="z-foco rounded-[3px] px-3 py-1 text-[13px] font-semibold" style={{ background: C.ambar, color: C.sobre }}>Ver na vitrine</a>
          </div>
        </div>
      ) : (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
          <label className="block text-[12.5px]" style={{ color: C.suave }}>
            Título
            <input value={titulo} maxLength={MAX_TITULO} onChange={(e) => setTitulo(e.target.value)} className={campo} style={{ borderColor: C.fio, color: C.tinta }} />
          </label>
          <label className="mt-3 block text-[12.5px]" style={{ color: C.suave }}>
            Resumo
            <textarea value={resumo} maxLength={MAX_RESUMO} rows={3} onChange={(e) => setResumo(e.target.value)} placeholder="O que a pessoa aprende neste curso." className={`${campo} resize-none`} style={{ borderColor: C.fio, color: C.tinta }} />
          </label>
          <p className="text-right text-[11px] tabular-nums" style={{ color: C.apagado }}>{resumo.length}/{MAX_RESUMO}</p>
          <fieldset className="mt-1">
            <legend className="text-[12.5px]" style={{ color: C.suave }}>Preço</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {PRECOS.map((p) => (
                <label key={p} className={opcao} style={{ borderColor: preco === p ? C.ambar : C.fio }}>
                  <input type="radio" name="preco" checked={preco === p} onChange={() => setPreco(p)} />
                  US$ {p}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mt-4 text-[12.5px] leading-snug" style={{ color: C.suave }}>O curso inclui os arquivos de todos os membros. A receita vai pra você.</p>
          {erro && <p role="alert" className="mt-3 text-[12.5px]" style={{ color: C.coral }}>{erro}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={onFechar} disabled={enviando} className="z-foco rounded-[3px] px-3 py-1 text-[13px] disabled:opacity-40" style={{ color: C.suave }}>Cancelar</button>
            <button type="submit" disabled={enviando} className="z-foco rounded-[3px] px-3 py-1 text-[13px] font-semibold disabled:opacity-40" style={{ background: C.ambar, color: C.sobre }}>
              {enviando ? "Publicando…" : atualizar ? "Publicar a nova versão" : "Publicar na vitrine"}
            </button>
          </div>
        </form>
      )}
    </Moldura>
  );
}
