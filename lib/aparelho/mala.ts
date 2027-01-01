/**
 * LEVAR OS DADOS DESTE APARELHO PARA OUTRO (PURO, sem rede).
 * Muita coisa da Zaeon fica só no navegador: ajustes do chat, skins, diário do estudo, favoritos, rascunhos, lixeira.
 * `fazerAMala` junta isso num arquivo JSON; `lerAMala` confere um arquivo desses; `desfazerAMala` grava no aparelho novo.
 * Nunca entram: o que cheira a credencial (pelo nome da chave ou pelo valor), carteira, presença, e o que é só do momento
 * (pedidos pendentes, marcas de recarga). Na volta só passa chave da Zaeon, texto, dentro do teto de tamanho.
 */
export const TIPO_DA_MALA = "zaeon-aparelho";
export const VERSAO_DA_MALA = 1;
export const MAX_ITEM = 1_000_000;
export const MAX_MALA = 5_000_000;
export const MAX_ITENS = 2000;

/** só o que é da Zaeon; o resto do navegador (outros sites não existem aqui, mas bibliotecas guardam coisas) fica de fora */
const DA_CASA = /^(zaeon[.:_]|zaeonPainel$|octa\.|forum-visao:|frota-ia$)/;
/** pelo nome: credencial, carteira, quem está online, e o que é do momento */
const FORA_PELO_NOME = /(token|senha|secret|segredo|password|credential|credencial|api[-_.]?key|login|auth|sess(ion|ao)|carteira|wallet|presence|presenca|handoff|invite|convite|pendente|\.pedido|montandoEm|recarga|debug|\.abrir$)/i;
/** pelo valor: formatos conhecidos de chave e de token */
const FORA_PELO_VALOR = /(sk-[A-Za-z0-9_-]{16,}|hf_[A-Za-z0-9]{16,}|gsk_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[abpsr]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

export type MotivoDeFora = "nao-e-da-casa" | "credencial" | "grande" | "nao-e-texto";
export const podeIr = (chave: string, valor: unknown): MotivoDeFora | null => {
  if (typeof chave !== "string" || !DA_CASA.test(chave) || chave.length > 200) return "nao-e-da-casa";
  if (typeof valor !== "string") return "nao-e-texto";
  if (FORA_PELO_NOME.test(chave) || FORA_PELO_VALOR.test(valor)) return "credencial";
  if (valor.length > MAX_ITEM) return "grande";
  return null;
};

export type Mala = { tipo: typeof TIPO_DA_MALA; versao: number; feitoEm: string; itens: Record<string, string> };
type Guarda = Pick<Storage, "length" | "key" | "getItem" | "setItem">;

export function fazerAMala(guarda: Guarda, agora: Date = new Date()): { mala: Mala; levados: number; deixados: number } {
  const itens: Record<string, string> = Object.create(null); let levados = 0, deixados = 0, peso = 0;
  const chaves: string[] = []; for (let i = 0; i < guarda.length; i++) { const k = guarda.key(i); if (k != null) chaves.push(k); }
  for (const k of chaves.sort()) {
    const v = guarda.getItem(k);
    if (podeIr(k, v) || levados >= MAX_ITENS || peso + (v as string).length > MAX_MALA) { if (DA_CASA.test(k)) deixados++; continue; }
    itens[k] = v as string; levados++; peso += (v as string).length;
  }
  return { mala: { tipo: TIPO_DA_MALA, versao: VERSAO_DA_MALA, feitoEm: agora.toISOString(), itens: { ...itens } }, levados, deixados };
}

export type Leitura = { ok: true; itens: [string, string][]; recusados: number; feitoEm: string } | { ok: false; erro: string };
/** confere um arquivo vindo de fora: nada dele é confiado */
export function lerAMala(texto: string): Leitura {
  if (typeof texto !== "string" || texto.length > MAX_MALA * 1.2) return { ok: false, erro: "O arquivo é grande demais para ser um arquivo de dados da Zaeon." };
  let o: unknown; try { o = JSON.parse(texto); } catch { return { ok: false, erro: "Este arquivo não é um arquivo de dados da Zaeon (não consegui ler)." }; }
  const m = o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : null;
  if (!m || m.tipo !== TIPO_DA_MALA) return { ok: false, erro: "Este arquivo não é um arquivo de dados da Zaeon." };
  if (m.versao !== VERSAO_DA_MALA) return { ok: false, erro: "Este arquivo foi feito por outra versão da Zaeon e não pode ser lido aqui." };
  const bruto = m.itens && typeof m.itens === "object" && !Array.isArray(m.itens) ? (m.itens as Record<string, unknown>) : null;
  if (!bruto) return { ok: false, erro: "O arquivo não traz nenhum dado." };
  const itens: [string, string][] = []; let recusados = 0, peso = 0;
  for (const k of Object.keys(bruto).sort()) {
    const v = bruto[k];
    if (podeIr(k, v) || itens.length >= MAX_ITENS || peso + (v as string).length > MAX_MALA) { recusados++; continue; }
    itens.push([k, v as string]); peso += (v as string).length;
  }
  const d = typeof m.feitoEm === "string" ? new Date(m.feitoEm) : null;
  return { ok: true, itens, recusados, feitoEm: d && !Number.isNaN(d.getTime()) ? d.toISOString() : "" };
}

/** grava no aparelho. `substituir` falso (o padrão) só põe o que ainda não existe aqui. */
export function desfazerAMala(guarda: Guarda, itens: readonly [string, string][], substituir = false): { postos: number; mantidos: number; falharam: number } {
  let postos = 0, mantidos = 0, falharam = 0;
  for (const [k, v] of itens) {
    if (podeIr(k, v)) { falharam++; continue; }
    if (!substituir && guarda.getItem(k) !== null) { mantidos++; continue; }
    try { guarda.setItem(k, v); postos++; } catch { falharam++; }
  }
  return { postos, mantidos, falharam };
}
export const nomeDaMala = (agora: Date = new Date()): string => `zaeon-dados-do-aparelho-${agora.toISOString().slice(0, 10)}.json`;
