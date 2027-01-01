"use client";
/**
 * useAnexoChat — anexar arquivo NO CHAT (Sala de Estudos e Sala de Pesquisa, o mesmo comportamento):
 * 📎 do composer, ou soltar um arquivo em cima da conversa. O PDF NÃO abre no leitor — a IA lê e responde
 * sobre ele (vai junto em cada pergunta enquanto o chip 📎 estiver lá). O PDF também entra na biblioteca
 * (dá pra arrastar de lá pro leitor depois). Imagem: só anexa (Gemini Vision).
 *
 * `EVT_ANEXAR` (detail `{ sala, id, nome, dataUrl, perguntar? }`): a sala pede pro chat ler um arquivo da
 * biblioteca (ex.: ▶ de um documento) e, opcional, já perguntar algo.
 *
 * MINHA BASE (RAG F3): todo PDF que o aluno logado anexa (📎 com vários, soltar vários, soltar uma PASTA) também sobe
 * pra base pessoal dele — a bandeja acima do composer mostra cada um. 1 PDF: segue o chip de hoje (a IA lê inteiro)
 * e a base guarda em silêncio. Vários: um chip 📚 POR ARQUIVO (`lote`, lib/chat/loteAnexos) que fica enquanto estiver
 * na conversa — as perguntas levam os nomes e o conteúdo vem da base; a Aura confirma o lote (`aoGuardar`).
 * Sem sessão (401): comportamento antigo (a IA lê o primeiro).
 *
 * ARQUIVO DE TEXTO (.txt/.md) — F1 de docs/PLANO_HARNESS_AGENTICO.md. Antes este hook filtrava
 * `ehPdf` e um .txt solto na conversa era DESCARTADO EM SILÊNCIO: não era PDF, não era imagem, a
 * função voltava sem fazer nada. O servidor já aceitava (`/api/rag/minha-base` + lib/rag/textoArquivo),
 * então o pedido "receber múltiplos arquivos de texto" estava fechado só aqui, na porta do cliente.
 * Texto vai SEMPRE pela base (chip 📚), nunca pelo chip de leitura inteira — e isso é melhor de
 * propósito: o caminho do `fileData` DESLIGA o harness (app/api/ai/chat/route.ts gateia em
 * `!fileData`), enquanto o caminho da base mantém o laço, o RAG e as tools de pé.
 */
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { useLibraryFiles, type LibraryFile } from "@/lib/useLibraryFiles";
import { blobParaDataUrl, lerPdf } from "@/lib/pdfStore";
import { gravarAnexoGuardado, lerAnexoGuardado } from "@/lib/chat/anexoGuardado";
import { arquivosDasEntradas, entradasDoDrop } from "@/lib/chat/arquivosSoltos";
import { enviarLote, type EstadoEnvio } from "@/lib/chat/enviarBase";
import { motivoDoErro, resumoDoEnvio, type ErroEnvio } from "@/lib/rag/minhaBase";
import { ehArquivoTexto, semExtensao } from "@/lib/rag/textoArquivo";
import { ehArquivoCsv, ehArquivoHtml, semExtensaoDeTabelaOuHtml } from "@/lib/rag/tabelaEHtml";
import { MOTIVO_FORMATO, ehFormatoNovo, normalizarArquivo } from "@/lib/docs/normalizar";
import { ehArquivoDocx, ehDocAntigo, EXTENSOES_DOCX, MIMES_DOCX } from "@/lib/rag/docx";
import { calcularHashDataUrl } from "@/lib/chat/anexoCliente";
import type { ItemLote } from "@/lib/chat/loteAnexos";

export type AnexoChat = { id: string; nome: string; dataUrl: string; hash?: string };
/** Um PDF subindo pra "Minha base" (a bandeja acima do composer). */
export type EnvioBase = { chave: string; nome: string; estado: EstadoEnvio; erro?: ErroEnvio };
/** Quanto a bandeja fica depois que o lote termina. */
const BANDEJA_MS = 6000;
export type SalaChat = "pesquisa" | "estudos";
export const EVT_ANEXAR = "zaeon:chat:anexar";

/** O que vai inteiro num envio do lote. É um corpo JSON só, em base64: sem teto, uma pasta de PDFs seria um pedido de centenas de MB. */
export const MAX_ARQUIVOS_NO_ENVIO = 6;
export const MAX_BYTES_NO_ENVIO = 30 * 1024 * 1024;

const ehPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
/** .txt/.md — o MESMO critério do servidor (lib/rag/textoArquivo), pra cliente e rota não divergirem. */
const ehTexto = (f: File) => { const a = { name: f.name, type: f.type }; return ehArquivoTexto(a) || ehArquivoCsv(a) || ehArquivoHtml(a); };   // planilha em texto e página salva vão pelo caminho de texto
/** Word (.docx/.docm) — o MESMO critério do servidor (lib/rag/docx), pelo mesmo motivo do texto. */
const ehDocx = (f: File) => ehArquivoDocx({ name: f.name, type: f.type });
const ehSuportado = (f: File) => ehPdf(f) || ehTexto(f) || ehDocx(f);
/**
 * O `.doc` BINÁRIO antigo (pré-2007). NÃO é suportado — o conversor não o abre — mas é reconhecido
 * de propósito: antes do .docx entrar, QUALQUER Word era descartado em silêncio aqui (o mesmo
 * defeito que o .txt tinha e que o cabeçalho deste arquivo documenta). Reconhecer permite DIZER
 * "salve como .docx" em vez de o arquivo desaparecer sem explicação.
 */
const ehWordAntigo = (f: File) => ehDocAntigo({ name: f.name, type: f.type });
/** o nome sem a extensão, qualquer uma das que aceitamos */
const nomeLimpo = (f: File) => {
  if (ehPdf(f)) return f.name.replace(/\.pdf$/i, "");
  for (const e of EXTENSOES_DOCX) if (f.name.toLowerCase().endsWith(e)) return f.name.slice(0, -e.length);
  return semExtensaoDeTabelaOuHtml(semExtensao(f.name));
};

/** Um arquivo do lote pronto pro envio. O tipo vai CERTO no data: URL: o Windows manda .docx sem tipo, e o nome aqui já perdeu a extensão. */
async function lerDoLote(f: File, id: string): Promise<AnexoChat | null> {
  const cru = await blobParaDataUrl(f).catch(() => null);
  if (!cru) return null;
  const dataUrl = cru.replace(/^data:[^,]*,/, `data:${ehPdf(f) ? "application/pdf" : MIMES_DOCX[0]};base64,`);
  const hash = (await calcularHashDataUrl(dataUrl)) ?? undefined;
  return { id, nome: nomeLimpo(f), dataUrl, ...(hash ? { hash } : {}) };
}

/** #414: o PDF arrastado da biblioteca não abriu (o site de origem recusou ou saiu do ar) — a mensagem da Aura, com o link
 *  pro site quando é um endereço da web (o upload local não tem pra onde mandar). */
export function avisoPdfNaoAbriu(titulo: string, pdfUrl: string): string {
  const nome = (titulo || "esse documento").replace(/\.pdf$/i, "");
  const web = /^https?:\/\//i.test(pdfUrl);
  return web
    ? `Não consegui abrir **${nome}** aqui: o site de origem não deixou baixar o PDF (ou saiu do ar). Abra no [site original](${pdfUrl}), baixe o arquivo e solte o PDF aqui na conversa — aí eu leio.`
    : `Não consegui abrir **${nome}**: o arquivo não está mais disponível. Solte o PDF de novo aqui na conversa — aí eu leio.`;
}

/** os bytes de um PDF da biblioteca como data: URL (remoto pelo proxy; upload local direto) */
export async function pdfDaBiblioteca(f: LibraryFile): Promise<string | null> {
  try {
    const r = await fetch(/^https?:\/\//i.test(f.pdfUrl) ? `/api/ai/scholar/pdf?url=${encodeURIComponent(f.pdfUrl)}` : f.pdfUrl);
    if (!r.ok) return null;
    return await blobParaDataUrl(await r.blob());
  } catch { return null; }
}

export function useAnexoChat(
  sala: SalaChat,
  o: {
    focar: () => void;
    perguntar: (texto: string) => void;
    /** soltar um documento DA BIBLIOTECA na conversa = a IA lê (Estudos) */
    aceitaBiblioteca?: boolean;
    /** a confirmação da Aura (Markdown) depois de guardar na base — a sala põe como mensagem dela */
    aoGuardar?: (markdown: string) => void;
    /**
     * #873 PR 3: a conversa aberta. O anexo é DESTA conversa: abrir outra (ou uma nova) começa sem anexo, e voltar
     * traz o dela de volta. Antes o anexo era um só para a sala inteira — a conversa nova já nascia "lendo" o PDF da
     * anterior, e a IA respondia sobre o arquivo errado. Sem `conversa`: o comportamento antigo (um anexo só).
     */
    conversa?: string | null;
  },
) {
  const { saveFile, files } = useLibraryFiles();
  const filesRef = useRef(files);
  filesRef.current = files;
  const [anexo, setAnexo] = useState<AnexoChat | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const anexoRef = useRef<AnexoChat | null>(null);
  anexoRef.current = anexo;
  const oRef = useRef(o);
  oRef.current = o;

  const prepararHash = (a: AnexoChat | null) => {
    if (!a || a.hash || a.id.startsWith("img-")) return;
    void calcularHashDataUrl(a.dataUrl).then((hash) => {
      if (!hash) return;
      if (anexoRef.current?.id === a.id && anexoRef.current?.dataUrl === a.dataUrl) {
        const comHash = { ...anexoRef.current, hash };
        anexoRef.current = comHash;
        setAnexo(comHash);
      }
    });
  };
  const fixar = (a: AnexoChat | null) => {
    anexoRef.current = a;
    setAnexo(a);
    prepararHash(a);
  };

  // Vários PDFs: os chips 📚 da conversa. O chip é a ÚNICA lista do que está em jogo; o conteúdo de cada um fica por id e só é
  // lido na hora do envio (`lerLote`) — assim tirar um chip ou trocar de conversa nunca manda arquivo que não está na tela.
  const [lote, setLote] = useState<ItemLote[]>([]);
  const loteRef = useRef<ItemLote[]>([]);
  const conteudoDoLote = useRef(new Map<string, { bytes: number; ler: () => Promise<AnexoChat | null> }>());
  const fixarLote = (l: ItemLote[]) => { loteRef.current = l; setLote(l); };

  // #873 PR 3: o anexo e o lote de CADA conversa (só na memória da aba do navegador — o PDF é grande demais pra guardar)
  const conversaRef = useRef(o.conversa ?? null);
  const porConversa = useRef(new Map<string, { anexo: AnexoChat | null; lote: ItemLote[] }>());
  useEffect(() => {
    const nova = o.conversa ?? null;
    const antes = conversaRef.current;
    if (nova === antes) return;
    if (antes) porConversa.current.set(antes, { anexo: anexoRef.current, lote: loteRef.current });
    conversaRef.current = nova;
    const dela = nova ? porConversa.current.get(nova) : undefined;
    fixar(dela?.anexo ?? null);
    fixarLote(dela?.lote ?? []);
    if (!dela) void restaurar(nova);
  }, [o.conversa]);
  // #873 PR 4: a página recarregou — a conversa aberta pega de volta o PDF dela (o arquivo está na Biblioteca do aparelho)
  useEffect(() => { void restaurar(conversaRef.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function restaurar(conversa: string | null) {
    try { await restaurarDe(conversa); } catch { /* sem IndexedDB/armazenamento: a conversa abre sem o anexo, como antes */ }
  }
  async function restaurarDe(conversa: string | null) {
    const g = lerAnexoGuardado(sala, conversa);
    if (!g || !conversa) return;
    const blob = await lerPdf(g.id).catch(() => null);
    const dataUrl = blob ? await blobParaDataUrl(blob) : null;
    if (!dataUrl) { gravarAnexoGuardado(sala, conversa, null); return; }   // o arquivo saiu da Biblioteca: esquece
    if (conversa === conversaRef.current) { if (!anexoRef.current && !loteRef.current.length) fixar({ id: g.id, nome: g.nome, dataUrl }); }
    else if (!porConversa.current.get(conversa)) porConversa.current.set(conversa, { anexo: { id: g.id, nome: g.nome, dataUrl }, lote: [] });
  }
  const guardar = (conversa: string | null, a: AnexoChat | null) => gravarAnexoGuardado(sala, conversa, a ? { id: a.id, nome: a.nome } : null);
  /** o arquivo terminou de carregar DEPOIS que o aluno trocou de conversa: fica na conversa onde ele foi anexado */
  const fixarNa = (conversa: string | null, a: AnexoChat) => {
    guardar(conversa, a);
    if (conversa === conversaRef.current) { fixar(a); return; }
    if (conversa) {
      porConversa.current.set(conversa, { anexo: a, lote: porConversa.current.get(conversa)?.lote ?? [] });
      if (!a.hash && !a.id.startsWith("img-")) {
        void calcularHashDataUrl(a.dataUrl).then((hash) => {
          if (!hash) return;
          const slot = porConversa.current.get(conversa);
          if (slot?.anexo?.id === a.id && slot.anexo.dataUrl === a.dataUrl) {
            porConversa.current.set(conversa, { ...slot, anexo: { ...slot.anexo, hash } });
          }
        });
      }
    }
  };

  // Minha base: a bandeja de envios e uma versão que sobe a cada lote terminado (a lista "Minha base" se recarrega).
  const [envios, setEnvios] = useState<EnvioBase[]>([]);
  const [versaoBase, setVersaoBase] = useState(0);
  const numLoteRef = useRef(0);

  /** Sobe os arquivos pra base pessoal. `silencioso`: só a bandeja (a Aura só fala se falhar). "nao_logado" = sem sessão. */
  const guardarNaBase = useCallback(async (pdfs: File[], silencioso: boolean): Promise<"ok" | "nao_logado"> => {
    const lote = ++numLoteRef.current;
    const chaves = pdfs.map((_, i) => `${lote}-${i}`);
    setEnvios((v) => [...v, ...pdfs.map((f, i) => ({ chave: chaves[i], nome: nomeLimpo(f), estado: "na_fila" as const }))]);
    const rs = await enviarLote(pdfs, {
      aoMudar: (i, estado, r) => setEnvios((v) => v.map((e) => (e.chave === chaves[i] ? { ...e, estado, erro: r?.erro } : e))),
    });
    const sair = () => setEnvios((v) => v.filter((e) => !chaves.includes(e.chave)));
    if (rs === "nao_logado") { sair(); return "nao_logado"; }
    setVersaoBase((n) => n + 1);
    setTimeout(sair, BANDEJA_MS);
    const ruins = rs.filter((r) => r.status === "erro");
    if (!silencioso) oRef.current.aoGuardar?.(resumoDoEnvio(rs));
    else if (ruins.length) oRef.current.aoGuardar?.(`Não guardei **${ruins[0].nomeArquivo.replace(/\.pdf$/i, "")}** na sua base: ${motivoDoErro(ruins[0].erro)}.`);
    return "ok";
  }, []);

  const anexarArquivos = useCallback(async (brutos: File[]) => {
    // FORMATOS NOVOS (lib/docs/normalizar): planilha CSV/TSV, página HTML e livro EPUB viram um .md aqui no aparelho
    // e seguem pelo caminho do texto. O que não deu para ler é dito, não some.
    const files: File[] = [];
    for (const f of brutos) {
      if (!ehFormatoNovo(f)) { files.push(f); continue; }
      try { files.push(await normalizarArquivo(f)); }
      catch (e) { oRef.current.aoGuardar?.(`Não consigo abrir **${f.name}**: ${MOTIVO_FORMATO[(e as Error)?.message] ?? "o arquivo não pôde ser lido"}.`); }
    }
    const docs = files.filter(ehSuportado);
    // O .doc ANTIGO: diz, em vez de sumir. Era o que acontecia com TODO Word antes desta mudança, e
    // é o mesmo defeito que o .txt tinha (ver o cabeçalho deste arquivo) — o arquivo não era PDF,
    // não era imagem, e a função voltava sem fazer nada nem avisar.
    const antigos = files.filter((f) => !ehSuportado(f) && ehWordAntigo(f));
    if (antigos.length) {
      oRef.current.aoGuardar?.(
        `Não consigo abrir **${antigos[0].name}**: ${motivoDoErro("doc_antigo")}.`,
      );
    }
    if (docs.length) {
      const ids = docs.map((f, i) => {
        // sufixo aleatório: dois lotes no mesmo ms davam o mesmo id (tirar um chip tirava o outro; a biblioteca sobrescrevia)
        const id = `${ehPdf(f) ? "pdf" : ehDocx(f) ? "docx" : "txt"}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${i}`;
        // SÓ PDF vai pra biblioteca: ela é um acervo de PDF (arrastar de lá abre o leitor), e um
        // .txt ali viraria um item que não abre. O texto vive na base, que é onde ele é útil.
        if (ehPdf(f)) void saveFile({ id, title: nomeLimpo(f), source: "upload", savedAt: Date.now() }, f);
        return id;
      });
      // o chip de hoje: a IA lê o PDF inteiro (1 PDF; ou o 1º, quando não dá pra guardar na base)
      const daConversa = conversaRef.current;
      const lerPrimeiroPdf = async () => {
        const i = docs.findIndex(ehPdf);
        if (i < 0) return false;   // lote só de texto: não existe caminho de leitura inteira
        const dataUrl = await blobParaDataUrl(docs[i]);
        if (!dataUrl) return false;
        fixarNa(daConversa, { id: ids[i], nome: nomeLimpo(docs[i]), dataUrl });
        return true;
      };
      // Texto NUNCA pega o chip de leitura inteira: o `fileData` desliga o harness (ver o cabeçalho),
      // e o Gemini leria um .md cru sem a estrutura que a ingestão preserva.
      if (docs.length === 1 && ehPdf(docs[0]) && !loteRef.current.length) {
        await lerPrimeiroPdf();
        void guardarNaBase(docs, true);
      } else {
        // vários (ou mais um sobre um lote, ou um arquivo de texto): a conversa segue pela base, com um chip por
        // arquivo. O chip de leitura inteira sai (faria o turno ler só ele) e entra no lote.
        const anexoAnterior = anexoRef.current && !anexoRef.current.id.startsWith("img-") ? anexoRef.current : null;
        const antes = anexoAnterior ? [{ id: anexoAnterior.id, nome: anexoAnterior.nome }] : [];
        const novos = docs.map((f, i) => ({ id: ids[i], nome: nomeLimpo(f) }));
        fixar(null);
        guardar(conversaRef.current, null);
        fixarLote([...antes, ...loteRef.current, ...novos].filter((a, i, l) => l.findIndex((b) => b.nome === a.nome) === i));
        // #499 Parte 6: os PDFs/DOCXs do lote vão inteiros no envio, pra comparar documentos pelo mesmo caminho da Parte 3
        if (anexoAnterior) conteudoDoLote.current.set(anexoAnterior.id, { bytes: anexoAnterior.dataUrl.length * 0.75, ler: async () => anexoAnterior });
        docs.forEach((f, i) => {
          if (!ehPdf(f) && !ehDocx(f)) return;
          let lido: Promise<AnexoChat | null> | undefined;
          conteudoDoLote.current.set(ids[i]!, { bytes: f.size, ler: () => (lido ??= lerDoLote(f, ids[i]!)) });
        });
        void guardarNaBase(docs, false).then(async (r) => {
          if (r !== "nao_logado") return;
          // Sem sessão não há base. Com PDF, cai no comportamento antigo (a IA lê o primeiro);
          // só com texto, não há para onde cair — então a Aura DIZ, em vez de engolir o arquivo.
          for (const id of ids) conteudoDoLote.current.delete(id);
          fixarLote([]);
          if (!(await lerPrimeiroPdf())) oRef.current.aoGuardar?.(`Não guardei seus arquivos: ${motivoDoErro("nao_logado")}.`);
        });
      }
      oRef.current.focar();
      return;
    }
    const img = files.find((f) => f.type.startsWith("image/"));
    if (img) { const dataUrl = await blobParaDataUrl(img); if (dataUrl) { fixar({ id: `img-${Date.now()}`, nome: img.name, dataUrl }); oRef.current.focar(); } }
  }, [saveFile, guardarNaBase]);

  const anexarDaBiblioteca = useCallback(async (id: string) => {
    const f = filesRef.current.find((x) => x.id === id); if (!f) return;
    const daConversa = conversaRef.current;
    const dataUrl = await pdfDaBiblioteca(f);
    if (dataUrl) { fixarNa(daConversa, { id: f.id, nome: f.title, dataUrl }); oRef.current.focar(); return; }
    // #414: antes não acontecia NADA ("o PDF não aparece quando arrastamos") — agora a Aura diz o que houve e o caminho
    oRef.current.aoGuardar?.(avisoPdfNaoAbriu(f.title, f.pdfUrl));
  }, []);

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<AnexoChat & { sala: SalaChat; perguntar?: string }>).detail;
      if (!d?.dataUrl || d.sala !== sala) return;
      fixar({ id: d.id, nome: d.nome, dataUrl: d.dataUrl });
      if (d.perguntar) { const p = d.perguntar; setTimeout(() => oRef.current.perguntar(p), 0); } else oRef.current.focar();
    };
    window.addEventListener(EVT_ANEXAR, on);
    return () => window.removeEventListener(EVT_ANEXAR, on);
  }, [sala]);

  /**
   * Os documentos do lote com o conteúdo, pra ir no envio. Chame no MESMO tique do envio: a lista é fotografada na hora, então
   * trocar de conversa durante a leitura não troca os arquivos. Passou do teto, o arquivo segue só pela base (como sempre foi).
   */
  const lerLote = useCallback(async (): Promise<AnexoChat[]> => {
    const escolhidos: Array<() => Promise<AnexoChat | null>> = [];
    let soma = 0;
    for (const { id } of loteRef.current) {
      const c = conteudoDoLote.current.get(id);
      if (!c || escolhidos.length >= MAX_ARQUIVOS_NO_ENVIO || soma + c.bytes > MAX_BYTES_NO_ENVIO) continue;
      soma += c.bytes;
      escolhidos.push(c.ler);
    }
    return (await Promise.all(escolhidos.map((ler) => ler()))).filter((a): a is AnexoChat => !!a);
  }, []);

  /** soltar arquivo(s) do computador em cima da conversa */
  const soltar = {
    onDragOver: (e: DragEvent) => {
      const t = e.dataTransfer.types;
      if (t.includes("Files") || (o.aceitaBiblioteca && t.includes("text/zaeon-file"))) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setArrastando(true); }
    },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setArrastando(false); },
    onDrop: (e: DragEvent) => {
      setArrastando(false);
      const doc = o.aceitaBiblioteca ? e.dataTransfer.getData("text/zaeon-file") : "";
      if (doc) { e.preventDefault(); void anexarDaBiblioteca(doc); return; }
      if (!e.dataTransfer.files?.length) return;
      e.preventDefault();
      // pasta inteira: as entradas têm de ser pegas AGORA (o DataTransfer esvazia depois do primeiro await)
      const entradas = entradasDoDrop(e.dataTransfer);
      const soltos = Array.from(e.dataTransfer.files);
      if (entradas?.some((x) => x.isDirectory)) void arquivosDasEntradas(entradas).then((fs) => anexarArquivos(fs));
      else void anexarArquivos(soltos);
    },
  };

  return {
    anexo, anexoRef, filesRef, tirar: () => { fixar(null); guardar(conversaRef.current, null); oRef.current.focar(); }, anexarArquivos, anexarDaBiblioteca, soltar, arrastando, envios, versaoBase,
    lote, loteRef, lerLote,
    /** tira um arquivo do foco da conversa (segue na base); sem id = limpa o lote (conversa nova) */
    tirarDoLote: (id?: string) => {
      for (const a of loteRef.current) if (!id || a.id === id) conteudoDoLote.current.delete(a.id);
      fixarLote(id ? loteRef.current.filter((a) => a.id !== id) : []);
    },
  };
}

/** o chip 📎 acima do texto do composer */
export function ChipAnexo({ anexo, onTirar }: { anexo: AnexoChat; onTirar: () => void }) {
  return (
    <div className="flex items-center gap-2 px-1 pb-2">
      <span className="inline-flex items-center gap-1.5 max-w-full min-h-[32px] pl-3 pr-1 rounded-full text-[12px] font-semibold bg-cyan-500/12 border border-cyan-400/40 text-cyan-800 dark:text-cyan-100" title="A IA está lendo este arquivo">
        <span aria-hidden>📎</span>
        <span className="truncate max-w-[16rem]">{anexo.nome}</span>
        <button type="button" onClick={onTirar} aria-label="Parar de ler este arquivo" className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-cyan-500/20">×</button>
      </span>
    </div>
  );
}

/** os chips 📚 dos vários arquivos da conversa (cada um sai no ×; segue na base) */
export function ChipsLote({ lote, onTirar }: { lote: ItemLote[]; onTirar: (id: string) => void }) {
  if (!lote.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-1 pb-2" aria-label="Arquivos nesta conversa">
      {lote.map((a) => (
        <span key={a.id} className="inline-flex items-center gap-1.5 max-w-full min-h-[32px] pl-3 pr-1 rounded-full text-[12px] font-semibold bg-cyan-500/12 border border-cyan-400/40 text-cyan-800 dark:text-cyan-100" title="Na conversa — a IA responde pelos trechos deste arquivo na sua base">
          <span aria-hidden>📚</span>
          <span className="truncate max-w-[12rem]">{a.nome}</span>
          <button type="button" onClick={() => onTirar(a.id)} aria-label={`Tirar ${a.nome} da conversa`} className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-cyan-500/20">×</button>
        </span>
      ))}
    </div>
  );
}

/** o aviso "solte para a IA ler" por cima da conversa enquanto se arrasta um arquivo */
export function AvisoSoltar() {
  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center pointer-events-none" style={{ background: "rgba(34,211,238,0.08)", backdropFilter: "blur(2px)" }}>
      <div className="flex items-center gap-2 px-4 py-2 rounded-full" style={{ background: "rgba(8,47,73,0.92)", border: "1px solid rgba(34,211,238,0.7)" }}>
        <span aria-hidden>📎</span>
        <span className="text-[11px] font-black uppercase tracking-wide text-cyan-100">Soltar: a IA lê e guarda na sua base</span>
      </div>
    </div>
  );
}
