/**
 * VERSÕES CORTADAS DA CONVERSA (PURO). Editar uma pergunta (ou pedir outra resposta) corta a conversa dali para baixo e
 * o que vinha depois some da tela e do servidor. Aqui esse pedaço cortado fica guardado NESTE APARELHO, por conversa,
 * para a pessoa reler a versão anterior e trazer a pergunta antiga de volta à caixa de mensagem. É só leitura: não é um
 * ramo em que dê para continuar conversando, e o agente não relê o que está aqui.
 */
export const CHAVE_VERSOES_CORTADAS = "zaeon:chat:versoes-cortadas";
export const MAX_VERSOES_POR_CONVERSA = 5, MAX_CONVERSAS_COM_VERSOES = 40, MAX_MENSAGENS_NA_VERSAO = 30, MAX_LETRAS_NA_MENSAGEM = 3000;
type Guarda = Pick<Storage, "getItem" | "setItem">;
export type MensagemCortada = { de: "pessoa" | "agente"; texto: string };
export type VersaoCortada = { em: number; mensagens: MensagemCortada[] };
type Entrada = { role?: string; text?: string };

const limpar = (v: unknown): string => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, MAX_LETRAS_NA_MENSAGEM).trim();

/** as mensagens cortadas no formato guardado: só as que têm texto, dentro dos tetos */
export function emVersao(cortadas: readonly Entrada[], agora: number): VersaoCortada | null {
  const mensagens = cortadas.map((m) => ({ de: m?.role === "user" ? "pessoa" as const : "agente" as const, texto: limpar(m?.text) })).filter((m) => m.texto).slice(0, MAX_MENSAGENS_NA_VERSAO);
  // só a pergunta, sem resposta nenhuma, não é uma versão que valha guardar
  return mensagens.some((m) => m.de === "agente") ? { em: agora, mensagens } : null;
}

/** o que está guardado, já conferido; qualquer coisa fora do formato é ignorada */
export function lerVersoes(bruto: string | null): Record<string, VersaoCortada[]> {
  let o: unknown; try { o = JSON.parse(bruto ?? "null"); } catch { return {}; }
  if (!o || typeof o !== "object" || Array.isArray(o)) return {};
  const fora: Record<string, VersaoCortada[]> = {};
  for (const [id, lista] of Object.entries(o as Record<string, unknown>)) {
    if (!id || id.length > 120 || !Array.isArray(lista)) continue;
    const boas: VersaoCortada[] = [];
    for (const v of lista as VersaoCortada[]) {
      if (!v || typeof v !== "object" || !Array.isArray(v.mensagens)) continue;
      const mensagens = v.mensagens.filter((m) => m && (m.de === "pessoa" || m.de === "agente")).map((m) => ({ de: m.de, texto: limpar(m.texto) })).filter((m) => m.texto).slice(0, MAX_MENSAGENS_NA_VERSAO);
      if (mensagens.length) boas.push({ em: Number.isFinite(Number(v.em)) ? Number(v.em) : 0, mensagens });
    }
    if (boas.length) fora[id] = boas.slice(0, MAX_VERSOES_POR_CONVERSA);
  }
  return fora;
}
export const versoesDaConversa = (guarda: Guarda, id: string | null | undefined): VersaoCortada[] => (id ? lerVersoes(guarda.getItem(CHAVE_VERSOES_CORTADAS))[id] ?? [] : []);

/** guarda o pedaço cortado como a versão mais nova da conversa; devolve as versões da conversa depois de guardar */
export function guardarVersao(guarda: Guarda, id: string, cortadas: readonly Entrada[], agora: number = Date.now()): VersaoCortada[] {
  const todas = lerVersoes(guarda.getItem(CHAVE_VERSOES_CORTADAS)), nova = id ? emVersao(cortadas, agora) : null;
  if (!nova) return todas[id] ?? [];
  todas[id] = [nova, ...(todas[id] ?? [])].slice(0, MAX_VERSOES_POR_CONVERSA);
  // passado o teto de conversas, saem as que tiveram corte há mais tempo
  const ficam = Object.entries(todas).sort((a, b) => b[1][0]!.em - a[1][0]!.em).slice(0, MAX_CONVERSAS_COM_VERSOES);
  guarda.setItem(CHAVE_VERSOES_CORTADAS, JSON.stringify(Object.fromEntries(ficam)));
  return todas[id]!;
}
/** esquece as versões de uma conversa (a pessoa pediu, ou a conversa foi apagada) */
export function esquecerVersoes(guarda: Guarda, id: string): void {
  const todas = lerVersoes(guarda.getItem(CHAVE_VERSOES_CORTADAS));
  if (!(id in todas)) return;
  delete todas[id]; guarda.setItem(CHAVE_VERSOES_CORTADAS, JSON.stringify(todas));
}
/** a primeira pergunta da versão (o que a pessoa tinha escrito antes de editar), para o rótulo e para trazer de volta */
export const perguntaDaVersao = (v: VersaoCortada): string => v.mensagens.find((m) => m.de === "pessoa")?.texto ?? "";
