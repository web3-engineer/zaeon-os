/**
 * lib/mensagens/ultimoToque.ts — #998 PR 2 (item 15): reagir e votar com toques rápidos: vale o ÚLTIMO. (tela, sem React)
 *
 * Antes cada toque mandava o seu pedido e toda resposta era aplicada: a do 1º toque chegava depois do 2º e a reação
 * tirada "voltava"; e dois pedidos juntos podiam ser gravados na ordem trocada. Agora, por mensagem, vai um pedido por
 * vez; tocou de novo no meio → quando ele termina, vai só o último pedido. Enquanto isso (e FOLGA_MS depois, para o
 * aviso ao vivo atrasado), `querido` diz o que a tela deve mostrar por cima do que chegar.
 */
export const FOLGA_MS = 3_000;

type Estado<V> = { querido: V; confirmado: V; rodando: boolean; ate: number };

export class UltimoToque<V> {
  private m = new Map<string, Estado<V>>();
  constructor(
    private mandar: (chave: string, v: V) => Promise<void>,
    /** não deu: a tela volta ao que o servidor tem */
    private falhou: (chave: string, confirmado: V, erro: unknown) => void,
  ) {}

  /** `agora` = o que a tela mostra antes deste toque (o ponto de volta, se o servidor recusar) */
  pedir(chave: string, v: V, agora: V): void {
    const e = this.m.get(chave);
    if (e?.rodando) { e.querido = v; return; }
    const novo: Estado<V> = { querido: v, confirmado: agora, rodando: true, ate: Infinity };
    this.m.set(chave, novo);
    void this.rodar(chave, novo);
  }

  /** o que eu quero nesta mensagem (null = nenhum toque recente: vale o que o servidor disser) */
  querido(chave: string): { v: V } | null {
    const e = this.m.get(chave);
    if (!e) return null;
    if (Date.now() > e.ate) { this.m.delete(chave); return null; }
    return { v: e.querido };
  }

  private async rodar(chave: string, e: Estado<V>): Promise<void> {
    for (;;) {
      const v = e.querido;
      try {
        await this.mandar(chave, v);
        e.confirmado = v;
      } catch (erro) {
        if (e.querido === v) {
          e.rodando = false;
          this.m.delete(chave);
          this.falhou(chave, e.confirmado, erro);
          return;
        }
      }
      if (e.querido === v) { e.rodando = false; e.ate = Date.now() + FOLGA_MS; return; }
    }
  }
}
