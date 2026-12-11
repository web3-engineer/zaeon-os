"use client";
/**
 * useMaterial — o que a PESSOA põe no estudo pelo "Seu espaço" do Conselho: arquivos e links. Tudo vira arquivo da
 * Sala (POST /api/estudo/[id]/arquivos, origem "voce"), então aparece também na árvore de arquivos. Nenhuma rota nova.
 * As funções de cima são puras (testáveis sem rede).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { NO_MODULO_CONSELHO } from "@/lib/conselho/arvore";
import { EXT_BINARIA, MAX_BYTES_ANEXO_IMAGEM, MAX_BYTES_ANEXO_PDF, anexoDoConteudo } from "@/lib/estudo/anexos";

export const MAX_CONTEUDO = 200_000, MAX_NOME = 120;
export type TipoMaterial = "texto" | "diagrama" | "codigo";
export type NovoMaterial = { nome: string; tipo: TipoMaterial; conteudo: string; lang?: string };
export type ItemMaterial = { id: string; noId: string; nome: string; tipo: string; lang?: string; criadoEm: number; meu: boolean; link: { url: string; titulo: string; host: string } | null;
  /** PDF ou imagem que a pessoa subiu (os bytes moram no servidor) */
  anexo?: { url: string; imagem: boolean } | null };
export type Lugar = { id: string; titulo: string };

const LANG_DA_EXT: Record<string, string> = { tsx: "tsx", ts: "tsx", jsx: "js", js: "js", mjs: "js", py: "python", html: "html", htm: "html", css: "css", sql: "sql" };
const TEXTO = new Set(["txt", "md", "markdown", "csv", "tsv", "json", "yaml", "yml", "xml", "log", "tex", "bib", "srt"]);
const CERCA: Record<string, string> = { csv: "csv", tsv: "tsv", json: "json", yaml: "yaml", yml: "yaml", xml: "xml" };
/** o que o seletor de arquivo aceita */
export const ACEITA = [...EXT_BINARIA, ...TEXTO, ...Object.keys(LANG_DA_EXT)].map((e) => `.${e}`).join(",");
/** PDF ou imagem: vai inteiro para o servidor (não vira texto) */
export const ehBinario = (nome: string) => EXT_BINARIA.has(ext(nome));
/** PURO: o PDF/imagem cabe? devolve o recado de erro, ou null */
export function recusaDoBinario(nome: string, bytes: number): string | null {
  if (!bytes) return "Esse arquivo está vazio.";
  if (ext(nome) === "pdf") return bytes > MAX_BYTES_ANEXO_PDF ? "Esse PDF é grande demais (o limite é 10 MB)." : null;
  return bytes > MAX_BYTES_ANEXO_IMAGEM ? "Essa imagem é grande demais (o limite é 4 MB)." : null;
}

const ext = (nome: string) => (/\.([a-z0-9]+)$/i.exec(nome)?.[1] ?? "").toLowerCase();
const cortarNome = (n: string) => n.trim().replace(/\s+/g, " ").slice(0, MAX_NOME);

/** PURO: o arquivo escolhido vira um arquivo da Sala, ou o motivo (em português) de não dar */
export function materialDoArquivo(nome: string, texto: string): { ok: true; novo: NovoMaterial } | { ok: false; erro: string } {
  const e = ext(nome), limpo = cortarNome(nome);
  if (!limpo) return { ok: false, erro: "Esse arquivo está sem nome." };
  if (!TEXTO.has(e) && !LANG_DA_EXT[e]) return { ok: false, erro: "Dá para anexar PDF, imagem, texto, planilha CSV e código. Vídeo, Word ou outro formato: guarde em um lugar seu e anexe o link." };
  if (!texto.trim()) return { ok: false, erro: "Esse arquivo está vazio." };
  // eslint-disable-next-line no-control-regex
  if (/\u0000/.test(texto)) return { ok: false, erro: "Esse arquivo não é de texto. Se for PDF ou imagem, anexe o link." };
  if (LANG_DA_EXT[e]) {
    if (texto.length > MAX_CONTEUDO) return { ok: false, erro: "Esse arquivo é grande demais (o limite é de umas 200 mil letras)." };
    return { ok: true, novo: { nome: limpo, tipo: "codigo", conteudo: texto, lang: LANG_DA_EXT[e] } };
  }
  const conteudo = CERCA[e] ? `\`\`\`${CERCA[e]}\n${texto.replace(/\s+$/, "")}\n\`\`\`\n` : texto;
  if (conteudo.length > MAX_CONTEUDO) return { ok: false, erro: "Esse arquivo é grande demais (o limite é de umas 200 mil letras)." };
  return { ok: true, novo: { nome: limpo, tipo: "texto", conteudo } };
}

/** PURO: o endereço digitado vira uma URL http(s) limpa (aceita sem o "https://"), ou null */
export function urlLimpa(cru: string): URL | null {
  const t = cru.trim();
  if (!t || /\s/.test(t)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname.includes(".") || u.username || u.password) return null;
    return u;
  } catch { return null; }
}
const semColchete = (s: string) => s.replace(/[\[\]\n\r]/g, " ").replace(/\s+/g, " ").trim();

/** PURO: o link vira um arquivo de texto com UMA linha `[título](url)` — é assim que a tela o reconhece como link */
export function materialDoLink(cru: string, titulo = ""): { ok: true; novo: NovoMaterial } | { ok: false; erro: string } {
  const u = urlLimpa(cru);
  if (!u) return { ok: false, erro: "Esse endereço não parece um link. Cole algo como https://site.com/pagina." };
  const host = u.hostname.replace(/^www\./, "");
  const nome = cortarNome(semColchete(titulo) || host);
  const href = u.href.replace(/[()\s]/g, (c) => encodeURIComponent(c));
  return { ok: true, novo: { nome, tipo: "texto", conteudo: `[${semColchete(titulo) || host}](${href})\n` } };
}

/** PURO: o arquivo é um link guardado pelo espaço? (uma linha só, `[título](http…)`) */
export function linkDoConteudo(conteudo: string): ItemMaterial["link"] {
  const m = /^\s*\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)\s*$/.exec(conteudo ?? "");
  const u = m && urlLimpa(m[2]);
  return m && u ? { url: u.href, titulo: m[1], host: u.hostname.replace(/^www\./, "") } : null;
}

/** PURO: as lições onde dá para guardar (fora o módulo do conselho, que é só das atas) */
export function lugaresDaArvore(arvore: NoEstudo[]): Lugar[] {
  const out: Lugar[] = [];
  const anda = (nos: NoEstudo[], pai: string) => {
    for (const n of nos) {
      if (n.id === NO_MODULO_CONSELHO) continue;
      if (n.tipo === "licao") out.push({ id: n.id, titulo: pai ? `${pai} › ${n.titulo}` : n.titulo });
      anda(n.filhos ?? [], n.tipo === "modulo" ? n.titulo : pai);
    }
  };
  anda(Array.isArray(arvore) ? arvore : [], "");
  return out;
}

export type Material = {
  carregado: boolean; edita: boolean; itens: ItemMaterial[]; lugares: Lugar[];
  anexarArquivo(arquivo: File, noId: string): Promise<string | null>;
  anexarLink(url: string, titulo: string, noId: string): Promise<string | null>;
  apagar(id: string): Promise<string | null>;
};

const FALHOU = "Não deu para guardar agora. Tente de novo.";

/** o material da pessoa neste estudo, lido do servidor; cada ação devolve o recado de erro, ou null */
export function useMaterial(estudoId: string, ligado = true): Material {
  const [s, setS] = useState<{ carregado: boolean; edita: boolean; itens: ItemMaterial[]; lugares: Lugar[] }>({ carregado: false, edita: false, itens: [], lugares: [] });
  const atual = useRef(estudoId); atual.current = estudoId;
  const itensRef = useRef(s.itens); itensRef.current = s.itens;
  const base = `/api/estudo/${encodeURIComponent(estudoId)}`;

  const ler = useCallback(async () => {
    const id = estudoId;
    try {
      const r = await fetch(base, { cache: "no-store" });
      if (atual.current !== id || !r.ok) return;
      const d = await r.json();
      if (atual.current !== id || !d?.estudo) return;
      const eu = typeof d.eu === "string" ? d.eu : null;
      const itens: ItemMaterial[] = (Array.isArray(d.arquivos) ? d.arquivos : [])
        .filter((a: Record<string, unknown>) => a.origem === "voce")
        .map((a: Record<string, unknown>) => ({
          id: String(a.id), noId: String(a.noId ?? ""), nome: String(a.nome ?? ""), tipo: String(a.tipo ?? "texto"),
          ...(typeof a.lang === "string" && a.lang ? { lang: a.lang } : {}),
          criadoEm: Date.parse(String(a.createdAt)) || 0, meu: !!eu && a.autorId === eu,
          link: linkDoConteudo(typeof a.conteudo === "string" ? a.conteudo : ""),
          anexo: anexoDoConteudo(typeof a.conteudo === "string" ? a.conteudo : ""),
        }))
        .sort((x: ItemMaterial, y: ItemMaterial) => y.criadoEm - x.criadoEm);
      setS({ carregado: true, edita: d.papel === "dono" || d.papel === "editor", itens, lugares: lugaresDaArvore(d.estudo.arvore) });
    } catch { /* fica como está */ }
  }, [base, estudoId]);

  useEffect(() => { if (ligado) void ler(); }, [ler, ligado]);

  const criar = useCallback(async (novo: NovoMaterial, noId: string): Promise<string | null> => {
    if (!noId) return "Este estudo ainda não tem uma lição onde guardar.";
    try {
      const r = await fetch(`${base}/arquivos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...novo, noId }) });
      if (!r.ok) return r.status === 403 ? "Só quem edita o estudo pode guardar coisas aqui." : FALHOU;
      await ler();
      return null;
    } catch { return FALHOU; }
  }, [base, ler]);

  const anexarArquivo = useCallback(async (arquivo: File, noId: string) => {
    if (ehBinario(arquivo.name)) {
      if (!noId) return "Este estudo ainda não tem uma lição onde guardar.";
      const recusa = recusaDoBinario(arquivo.name, arquivo.size);
      if (recusa) return recusa;
      try {
        const corpo = new FormData(); corpo.append("file", arquivo, arquivo.name); corpo.append("noId", noId);
        const r = await fetch(`${base}/anexos`, { method: "POST", body: corpo });
        if (!r.ok) {
          if (r.status === 403) return "Só quem edita o estudo pode guardar coisas aqui.";
          const d = r.status === 413 || r.status === 415 ? await r.json().catch(() => null) : null;
          return typeof d?.error === "string" ? d.error : FALHOU;
        }
        await ler();
        return null;
      } catch { return FALHOU; }
    }
    if (arquivo.size > 4 * MAX_CONTEUDO) return "Esse arquivo é grande demais (o limite é de umas 200 mil letras).";
    const texto = await arquivo.text().catch(() => null);
    if (texto === null) return "Não deu para ler esse arquivo.";
    const m = materialDoArquivo(arquivo.name, texto);
    return m.ok ? criar(m.novo, noId) : m.erro;
  }, [criar, base, ler]);

  const anexarLink = useCallback(async (url: string, titulo: string, noId: string) => {
    const m = materialDoLink(url, titulo);
    return m.ok ? criar(m.novo, noId) : m.erro;
  }, [criar]);

  const apagar = useCallback(async (id: string) => {
    try {
      // o anexo sai pela rota dele, que também apaga os bytes do disco
      const anexo = itensRef.current.find((i) => i.id === id)?.anexo;
      const r = await fetch(anexo ? anexo.url : `${base}/arquivos?arquivoId=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!r.ok) return "Não deu para apagar agora.";
      await ler();
      return null;
    } catch { return "Não deu para apagar agora."; }
  }, [base, ler]);

  return { ...s, anexarArquivo, anexarLink, apagar };
}
