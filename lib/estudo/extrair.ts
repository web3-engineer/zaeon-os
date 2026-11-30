/**
 * lib/estudo/extrair — o que da resposta do chat vira ARQUIVO do estudo (puro, sem banco).
 * Mermaid → diagrama; bloco com linguagem → código; o texto SEM os blocos só vira arquivo se for DOCUMENTO
 * (título # / ## e ≥ 600 caracteres) ou se o pedido do turno pede para salvar.
 */
import { createHash } from "node:crypto";

export type ArquivoExtraido = { tipo: "diagrama" | "codigo" | "texto"; nome: string; conteudo: string; lang?: string; hash: string };

const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

export function slug(s: string): string {
  return semAcento(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");
}

/** só as formas imperativas, como FRASE inteira (limite de palavra): "como salvar um arquivo?" e "aguarde" não pedem */
const GATILHOS = ["salva isso", "salve isso", "guarda isso", "guarde isso", "faz um resumo", "faca um resumo", "resume isso"];
const RE_GATILHOS = GATILHOS.map((g) => new RegExp(`(^|[^a-z0-9])${g.replace(/ /g, "\\s+")}(?![a-z0-9])`));
export function pedeSalvar(pedido: string): boolean {
  const p = semAcento(String(pedido ?? "")).toLowerCase();
  return RE_GATILHOS.some((re) => re.test(p));
}

const EXT: Record<string, string> = {
  python: "py", py: "py", javascript: "js", js: "js", typescript: "ts", ts: "ts", tsx: "tsx", html: "html", css: "css", json: "json",
  sql: "sql", bash: "sh", sh: "sh", java: "java", c: "c", cpp: "cpp", rust: "rs", go: "go",
};
const extDe = (lang: string) => EXT[lang.toLowerCase()] ?? "txt";

const MIN_DOCUMENTO = 600;

export function arquivosDoTexto(texto: string, pedido: string): ArquivoExtraido[] {
  const out: ArquivoExtraido[] = [];
  const re = /```([^\n`]*)\n([\s\S]*?)```/g;
  const resto = String(texto ?? "").replace(re, (bloco, info: string, corpo: string) => {
    const lang = info.trim().split(/\s+/)[0] ?? "";
    if (!lang) return bloco; // sem linguagem (saída, desenho em ASCII): fica no texto
    const conteudo = bloco.trim();
    if (lang.toLowerCase() === "mermaid") {
      const linha = corpo.split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("%%") && !/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|gantt|pie|mindmap|journey|timeline)\b/i.test(l));
      out.push({ tipo: "diagrama", nome: `${slug(linha ?? "") || "diagrama"}.diagrama`, conteudo, hash: sha1(conteudo) });
    } else {
      const com = corpo.split("\n").map((l) => l.trim()).find((l) => /^(\/\/|#|--|\/\*)/.test(l));
      const base = slug(com?.replace(/^(\/\/|#|--|\/\*)+\s*/, "").replace(/\*\/\s*$/, "") ?? "") || "codigo";
      out.push({ tipo: "codigo", nome: `${base}.${extDe(lang)}`, conteudo: corpo.replace(/\n+$/, ""), lang, hash: sha1(corpo.replace(/\n+$/, "")) });
    }
    return "";
  }).trim();
  if (resto) {
    const titulo = resto.match(/^#{1,2}\s+(.+)$/m);
    const documento = !!titulo && resto.length >= MIN_DOCUMENTO;
    if (documento || pedeSalvar(pedido)) {
      const h = resto.match(/^#{1,6}\s+(.+)$/m);
      out.push({ tipo: "texto", nome: `${slug(h?.[1] ?? "") || "resumo"}.md`, conteudo: resto, hash: sha1(resto) });
    }
  }
  return out;
}
