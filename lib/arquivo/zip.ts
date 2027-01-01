/**
 * O ÍNDICE de um arquivo ZIP, lido sem abrir nada do que está dentro.
 *
 * Um ZIP guarda no fim uma lista de tudo o que contém (nome, tamanho, data). Ler só essa lista responde "o que tem aqui?"
 * sem descompactar: nenhum arquivo de dentro é aberto, executado ou escrito em disco. O leitor pede só os pedaços de que
 * precisa (o fim do arquivo e a lista), então um ZIP de vários GB não entra inteiro na memória.
 *
 * O conteúdo de um ZIP vem de fora e não é confiado: todo tamanho e posição lidos são conferidos contra o tamanho real do
 * arquivo, há teto de entradas e de tamanho da lista, e os nomes saem sem caracteres de controle. O que seria perigoso ao
 * extrair (nome que sobe de pasta, caminho absoluto, compressão absurda) vira aviso em palavras.
 */
export type Entrada = { nome: string; pasta: boolean; tamanho: number; comprimido: number; cifrado: boolean; quando: string | null };
export type Indice = { ok: true; entradas: Entrada[]; declaradas: number; cortado: boolean; tamanho: number; comprimido: number; arquivos: number; pastas: number; avisos: string[] } | { ok: false; erro: string };
/** devolve os bytes de [inicio, fim) do arquivo */
export type LerFatia = (inicio: number, fim: number) => Promise<Uint8Array>;

export const MAX_ENTRADAS = 5000;
export const MAX_LISTA = 16 * 1024 * 1024;
export const MAX_NOME = 300;
/** a partir de quanto um item conta para o aviso de compressão fora do comum */
export const GRANDE = 100 * 1024 * 1024;
const FIM = 0x06054b50, ITEM = 0x02014b50, LOCALIZADOR64 = 0x07064b50, FIM64 = 0x06064b50;
const u16 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const u32 = (b: Uint8Array, i: number) => (b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16) | (b[i + 3]! << 24)) >>> 0;
/** 8 bytes como número; acima do que um número guarda com exatidão vira NaN (e o chamador recusa) */
const u64 = (b: Uint8Array, i: number) => { const alto = u32(b, i + 4), baixo = u32(b, i); return alto > 0x1fffff ? NaN : alto * 0x100000000 + baixo; };
const dois = (n: number) => String(n).padStart(2, "0");

/** data e hora no formato do ZIP (sem fuso); valores impossíveis viram null */
export function quandoDoZip(data: number, hora: number): string | null {
  const dia = data & 31, mes = (data >> 5) & 15, ano = 1980 + (data >> 9), min = (hora >> 5) & 63, h = hora >> 11;
  if (!dia || !mes || mes > 12 || h > 23 || min > 59) return null;
  return `${ano}-${dois(mes)}-${dois(dia)} ${dois(h)}:${dois(min)}`;
}
/** o nome como texto para MOSTRAR: UTF-8 quando é válido, senão byte a byte; sem caracteres de controle, cortado no teto */
export function nomeLegivel(b: Uint8Array): string {
  let t: string;
  try { t = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { t = Array.from(b, (c) => String.fromCharCode(c)).join(""); }
  t = t.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "\uFFFD");
  return t.length > MAX_NOME ? `${t.slice(0, MAX_NOME)}…` : t;
}
export function emTamanho(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "?";
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB", "TB"]; let v = n / 1024, i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v < 10 ? 1 : 0).replace(".", ",")} ${u[i]}`;
}
/** a extensão em minúsculas, ou "" (sem ponto, ou ponto no começo do nome) */
export const extensaoDe = (nome: string): string => { const base = nome.split("/").pop() ?? "", i = base.lastIndexOf("."); return i > 0 && i < base.length - 1 ? base.slice(i + 1).toLowerCase().slice(0, 12) : ""; };
/** quantos arquivos de cada extensão, do mais comum ao menos */
export function porExtensao(entradas: readonly Entrada[], max = 8): { ext: string; quantos: number }[] {
  const m = new Map<string, number>();
  for (const e of entradas) if (!e.pasta) { const x = extensaoDe(e.nome) || "(sem extensão)"; m.set(x, (m.get(x) ?? 0) + 1); }
  return [...m].map(([ext, quantos]) => ({ ext, quantos })).sort((a, b) => b.quantos - a.quantos || a.ext.localeCompare(b.ext)).slice(0, max);
}
const sobeDePasta = (nome: string) => nome.split(/[\\/]/).includes("..");
const absoluto = (nome: string) => /^([\\/]|[a-zA-Z]:[\\/])/.test(nome);

export async function lerIndiceDoZip(total: number, ler: LerFatia): Promise<Indice> {
  const nao = (erro: string): Indice => ({ ok: false, erro });
  if (!Number.isSafeInteger(total) || total < 22) return nao("O arquivo é pequeno demais para ser um ZIP.");
  // o registro do fim tem 22 bytes mais um comentário de até 65.535; procura de trás para a frente
  const inicioDoFim = Math.max(0, total - (22 + 65535)), cauda = await ler(inicioDoFim, total);
  let p = -1;
  for (let i = cauda.length - 22; i >= 0; i--) if (u32(cauda, i) === FIM && i + 22 + u16(cauda, i + 20) <= cauda.length) { p = i; break; }
  if (p < 0) return nao("Não achei a lista de arquivos no fim: isto não parece um ZIP, ou está cortado.");
  let declaradas = u16(cauda, p + 10), tamLista = u32(cauda, p + 12), posLista = u32(cauda, p + 16);
  if (u16(cauda, p + 4) !== 0 || u16(cauda, p + 6) !== 0) return nao("Este ZIP está dividido em vários volumes; não leio esse tipo.");
  if (declaradas === 0xffff || tamLista === 0xffffffff || posLista === 0xffffffff) {
    // ZIP grande (ZIP64): os números de verdade ficam num registro à parte, apontado logo antes do fim
    const pl = p - 20;
    const loc = pl >= 0 ? cauda.subarray(pl, pl + 20) : inicioDoFim + pl >= 0 ? await ler(inicioDoFim + pl, inicioDoFim + pl + 20) : new Uint8Array(0);
    if (loc.length < 20 || u32(loc, 0) !== LOCALIZADOR64) return nao("O ZIP diz ser do formato grande, mas falta o registro que aponta a lista.");
    const pos64 = u64(loc, 8);
    if (!Number.isFinite(pos64) || pos64 + 56 > total) return nao("O ZIP aponta a lista para fora do arquivo.");
    const r = await ler(pos64, pos64 + 56);
    if (r.length < 56 || u32(r, 0) !== FIM64) return nao("O registro da lista do ZIP grande está danificado.");
    declaradas = u64(r, 32); tamLista = u64(r, 40); posLista = u64(r, 48);
  }
  if (![declaradas, tamLista, posLista].every(Number.isFinite) || posLista + tamLista > total) return nao("A lista de arquivos aponta para fora do ZIP: arquivo cortado ou danificado.");
  if (tamLista > MAX_LISTA) return nao(`A lista de arquivos deste ZIP tem ${emTamanho(tamLista)}; o teto é ${emTamanho(MAX_LISTA)}.`);
  const b = await ler(posLista, posLista + tamLista);
  const entradas: Entrada[] = []; const avisos: string[] = []; const vistos = new Set<string>();
  let i = 0, tamanho = 0, comprimido = 0, arquivos = 0, pastas = 0, cifrados = 0, sobem = 0, absolutos = 0, repetidos = 0, lidas = 0, quebrada = false, maiorTaxa = 0;
  while (i + 46 <= b.length && lidas < declaradas) {
    if (u32(b, i) !== ITEM) { quebrada = true; break; }
    const marcas = u16(b, i + 8), nNome = u16(b, i + 28), nExtra = u16(b, i + 30), nCom = u16(b, i + 32);
    if (i + 46 + nNome + nExtra + nCom > b.length) { quebrada = true; break; }
    let comp = u32(b, i + 20), tam = u32(b, i + 24);
    if (comp === 0xffffffff || tam === 0xffffffff) {
      // campo extra 0x0001: os tamanhos de 8 bytes, na ordem, só dos campos que vieram "cheios"
      let x = i + 46 + nNome; const fimX = x + nExtra;
      while (x + 4 <= fimX) {
        const id = u16(b, x), n = u16(b, x + 2); let y = x + 4;
        if (id === 1) { if (tam === 0xffffffff && y + 8 <= x + 4 + n) { tam = u64(b, y); y += 8; } if (comp === 0xffffffff && y + 8 <= x + 4 + n) comp = u64(b, y); break; }
        x += 4 + n;
      }
    }
    if (!Number.isFinite(tam) || !Number.isFinite(comp)) { tam = 0; comp = 0; }
    const nome = nomeLegivel(b.subarray(i + 46, i + 46 + nNome)), pasta = nome.endsWith("/"), cifrado = (marcas & 1) === 1;
    lidas++; tamanho += tam; comprimido += comp;
    if (pasta) pastas++; else arquivos++;
    if (cifrado) cifrados++;
    if (sobeDePasta(nome)) sobem++;
    if (absoluto(nome)) absolutos++;
    if (vistos.has(nome)) repetidos++; else if (vistos.size < MAX_ENTRADAS) vistos.add(nome);
    // só conta item que fica grande de verdade ao abrir: um arquivo pequeno cheio de zeros não é problema
    if (comp > 0 && tam >= GRANDE && tam / comp > maiorTaxa) maiorTaxa = tam / comp;
    if (entradas.length < MAX_ENTRADAS) entradas.push({ nome, pasta, tamanho: tam, comprimido: comp, cifrado, quando: quandoDoZip(u16(b, i + 14), u16(b, i + 12)) });
    i += 46 + nNome + nExtra + nCom;
  }
  if (quebrada || lidas < declaradas) avisos.push(`A lista está danificada: o ZIP diz ter ${declaradas} itens e só ${lidas} puderam ser lidos.`);
  if (sobem) avisos.push(`${sobem} ${sobem === 1 ? "item tem" : "itens têm"} “..” no caminho: ao extrair, um programa descuidado gravaria fora da pasta escolhida.`);
  if (absolutos) avisos.push(`${absolutos} ${absolutos === 1 ? "item tem" : "itens têm"} caminho absoluto (começa na raiz do disco).`);
  if (cifrados) avisos.push(`${cifrados} ${cifrados === 1 ? "item está protegido" : "itens estão protegidos"} por senha.`);
  if (repetidos) avisos.push(`${repetidos} ${repetidos === 1 ? "nome aparece" : "nomes aparecem"} mais de uma vez: ao extrair, um substitui o outro.`);
  if (maiorTaxa >= 200 || (comprimido > 0 && tamanho / comprimido >= 100 && tamanho > 1024 ** 3)) avisos.push(`Compressão fora do comum (um item cresce ${Math.round(maiorTaxa)} vezes ao abrir; o total vai de ${emTamanho(comprimido)} para ${emTamanho(tamanho)}): confira se há espaço antes de extrair.`);
  return { ok: true, entradas, declaradas, cortado: lidas > entradas.length, tamanho, comprimido, arquivos, pastas, avisos };
}
