/**
 * lib/mensagens/fotosDaTela.ts — #1026: o que a tela sabe das fotos (CLIENTE).
 *   - a cópia do aparelho (item 8): quem envia vê a foto na hora, sem baixar de volta a que acabou de subir;
 *   - as fotos que dá para passar uma a uma, com quem mandou, a hora e a legenda (itens 11 e 12).
 */
import { urlDoAnexo, type AnexoWire, type MensagemWire } from "@/lib/canal/wire";
import { legendaDe } from "./extras";

/** quantas cópias ficam na memória (cada uma tem uns 300 KB) */
export const COPIAS_MAX = 20;
const copias = new Map<string, string>();

/** guarda a cópia (o arquivo que subiu); passou do limite → solta a mais antiga */
export function guardarCopia(anexoId: string, arquivo: Blob): void {
  esquecerCopia(anexoId);
  copias.set(anexoId, URL.createObjectURL(arquivo));
  if (copias.size > COPIAS_MAX) esquecerCopia(copias.keys().next().value as string);
}
export function esquecerCopia(anexoId: string): void {
  const url = copias.get(anexoId);
  if (url) { copias.delete(anexoId); URL.revokeObjectURL(url); }
}
/** de onde a foto vem: da cópia do aparelho, se ainda existe; senão, do servidor */
export const enderecoDaFoto = (canalId: string, anexoId: string): string => copias.get(anexoId) ?? urlDoAnexo(canalId, anexoId);

export type FotoAberta = { chave: string; anexo: AnexoWire; autorNome?: string; em?: string; legenda?: string; /** "1 de 3", quando a mensagem tem várias */ n?: number; total?: number };

const daMensagem = (id: string, fotos: readonly AnexoWire[], info: { autorNome: string; em: string; legenda: string }): FotoAberta[] =>
  fotos.map((anexo, i) => ({ chave: `${id}:${anexo.id}`, anexo, ...info, ...(fotos.length > 1 ? { n: i + 1, total: fotos.length } : {}) }));

/** as fotos das mensagens que estão na tela, da mais antiga à mais nova */
export function fotosDasMensagens(msgs: readonly MensagemWire[], eu: string | null): FotoAberta[] {
  return msgs.flatMap((m) => {
    const fotos = m.apagada ? [] : m.anexos?.filter((a) => a.tipo === "foto") ?? [];
    return daMensagem(m.id, fotos, { autorNome: m.autorId === eu ? "Você" : m.autorNome ?? "Alguém", em: m.createdAt, legenda: legendaDe(m) });
  });
}

/** as da janela "Arquivos da conversa" (vêm da mais nova para a mais antiga), na mesma ordem da conversa */
export function fotosDosArquivos(itens: readonly { mensagemId: string; autorNome: string; em: string; legenda?: string; anexo: AnexoWire }[]): FotoAberta[] {
  const porMsg = new Map<string, typeof itens[number][]>();
  for (const i of itens) porMsg.set(i.mensagemId, [...(porMsg.get(i.mensagemId) ?? []), i]);
  return [...porMsg].reverse().flatMap(([id, xs]) => daMensagem(id, xs.map((x) => x.anexo), { autorNome: xs[0]!.autorNome, em: xs[0]!.em, legenda: xs[0]!.legenda ?? "" }));
}

/** "19:34" hoje; "26/12, 19:34" nos outros dias */
export function quandoFoi(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === agora.toDateString() ? hora : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, ${hora}`;
}
