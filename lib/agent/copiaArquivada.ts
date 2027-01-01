/**
 * CÓPIA ARQUIVADA (PURO). Quando o link que a pessoa mandou saiu do ar (404 ou 410), o agente tenta a cópia guardada
 * pelo Internet Archive (Wayback Machine), lida pelo MESMO leitor de sempre, e diz com todas as letras que é uma cópia
 * e de quando. O endereço original vai para um terceiro (o arquivo): por isso só entra o endereço sem parâmetros e sem
 * usuário/senha, que é onde costumam morar dados de sessão ou da pessoa.
 */
import type { Leitura } from "@/lib/leitor/cliente";

const ARQUIVO = "https://web.archive.org/web/";
const ehDoArquivo = (host: string) => host === "archive.org" || host.endsWith(".archive.org");

/** a página respondeu, mas dizendo que não existe mais */
export const saiuDoAr = (r: Pick<Leitura, "ok" | "status">): boolean => !r.ok && (r.status === 404 || r.status === 410);

/** o endereço da cópia mais recente no arquivo (o conteúdo original, sem a moldura do arquivo); null = não perguntar ao arquivo */
export function enderecoDaCopia(url: string): string | null {
  let u: URL; try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password || u.search || ehDoArquivo(u.hostname.toLowerCase())) return null;
  u.hash = "";
  return `${ARQUIVO}2id_/${u.toString()}`;
}

export type Copia = { /** o endereço da cópia que uma pessoa pode abrir no navegador */ url: string; /** AAAA-MM-DD da captura */ quando: string };
/** a leitura veio mesmo de uma captura datada do arquivo? devolve o endereço visível e a data; senão null */
export function copiaLida(finalUrl: string): Copia | null {
  const m = /^https:\/\/web\.archive\.org\/web\/(\d{4})(\d{2})(\d{2})\d{6}(?:[a-z]{2}_)?\/(https?:\/\/.+)$/.exec(String(finalUrl ?? ""));
  if (!m) return null;
  const [, a, mes, d, original] = m, ano = Number(a), nMes = Number(mes), dia = Number(d);
  if (ano < 1996 || nMes < 1 || nMes > 12 || dia < 1 || dia > 31) return null;
  return { url: `${ARQUIVO}${a}${mes}${d}${finalUrl.slice(ARQUIVO.length + 8, ARQUIVO.length + 14)}/${original}`, quando: `${a}-${mes}-${d}` };
}

/** a frase que vai junto do texto, para o modelo e a pessoa saberem o que estão lendo */
export const avisoDaCopia = (original: string, status: number, c: Copia): string =>
  `[o endereço original <${original}> respondeu ${status} (saiu do ar). O texto abaixo é a cópia guardada pelo Internet Archive em ${c.quando}: pode estar desatualizada, diga isso ao usar.]`;
