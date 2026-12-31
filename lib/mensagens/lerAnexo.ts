/**
 * lib/mensagens/lerAnexo.ts — #1026 (item 19): ler o arquivo da conversa em pedaços (SERVER).
 *
 * O leitor do GridFS pede o arquivo todo ao banco e só entrega quando chega tudo: num PDF de 4 MB eram uns 9 s de espera
 * antes do primeiro byte. Aqui vêm só os pedaços pedidos, em grupos pequenos, e cada grupo segue assim que chega. O pedaço
 * lido fica um tempo na memória do servidor: abrir de novo (ou o trecho ao lado) não volta ao banco.
 * Quem pode abrir é conferido ANTES, a cada pedido (abrirAnexo) — aqui só se lê.
 */
export type Faixa = { inicio: number; /** o último byte, incluído */ fim: number };
/** os pedaços `de`..`ate` (incluídos) do arquivo, na ordem */
export type LerPedacos = (de: number, ate: number) => Promise<Uint8Array[]>;

/**
 * O cabeçalho `Range`: um trecho só (o leitor de PDF pede assim). `null` = manda inteiro (sem o cabeçalho, ou de um
 * jeito que não atendemos); "fora" = o trecho não existe no arquivo (416).
 */
export function lerFaixa(cabecalho: string | null | undefined, total: number): Faixa | "fora" | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec((cabecalho ?? "").trim());
  if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) { // "os últimos N"
    const n = Number(m[2]);
    return n && total ? { inicio: Math.max(0, total - n), fim: total - 1 } : "fora";
  }
  const inicio = Number(m[1]), fim = m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
  if (m[2] && Number(m[2]) < inicio) return null;
  return inicio < total ? { inicio, fim } : "fora";
}

/** o que fica na memória, no total: o usado há mais tempo sai primeiro (o arquivo guardado no banco nunca muda) */
export const GUARDA_MAX_BYTES = 48 * 1024 * 1024;

export function criarGuarda(max = GUARDA_MAX_BYTES) {
  const itens = new Map<string, Uint8Array>();
  /** pedaços a caminho: dois pedidos do mesmo pedaço esperam a mesma leitura */
  const vindo = new Map<string, Promise<Uint8Array>>();
  let total = 0;
  const tirar = (k: string) => { const x = itens.get(k); if (x) { total -= x.byteLength; itens.delete(k); } };
  const pegar = (k: string): Uint8Array | null => {
    const x = itens.get(k);
    if (!x) return null;
    itens.delete(k); itens.set(k, x); // usado agora: vai para o fim da fila
    return x;
  };
  const guardar = (k: string, bytes: Uint8Array) => {
    tirar(k);
    if (bytes.byteLength > max) return;
    itens.set(k, bytes); total += bytes.byteLength;
    while (total > max) tirar(itens.keys().next().value!);
  };
  return {
    /** acabou de subir: já fica aqui (quem recebe costuma abrir logo) */
    encher(id: string, bytes: Uint8Array, pedaco: number): void {
      for (let n = 0; n * pedaco < bytes.byteLength; n++) guardar(`${id}:${n}`, bytes.slice(n * pedaco, (n + 1) * pedaco));
    },
    /** os pedaços `de`..`ate` do arquivo: os que já estão aqui, e os que faltam numa leitura só por trecho */
    async pedacos(id: string, de: number, ate: number, ler: LerPedacos): Promise<Uint8Array[]> {
      const vao: Promise<Uint8Array>[] = [];
      for (let n = de; n <= ate; n++) {
        const k = `${id}:${n}`, tem = pegar(k), vem = vindo.get(k);
        if (tem || vem) { vao.push(tem ? Promise.resolve(tem) : vem!); continue; }
        let fim = n;
        while (fim < ate && !itens.has(`${id}:${fim + 1}`) && !vindo.has(`${id}:${fim + 1}`)) fim++;
        const inicio = n, leitura = ler(inicio, fim);
        for (; n <= fim; n++) {
          const chave = `${id}:${n}`, i = n - inicio;
          const um = leitura.then((ps) => { if (!ps[i] || ps.length !== fim - inicio + 1) throw new Error("arquivo incompleto no banco"); guardar(chave, ps[i]!); return ps[i]!; })
            .finally(() => vindo.delete(chave));
          um.catch(() => undefined);
          vindo.set(chave, um); vao.push(um);
        }
        n = fim;
      }
      return Promise.all(vao);
    },
  };
}
export type Guarda = ReturnType<typeof criarGuarda>;

/** quantos pedaços (de 255 KB) vêm por vez: o primeiro sozinho, para a resposta começar logo */
const GRUPOS = [1, 2, 4];
/** quantos grupos ficam a caminho enquanto o de agora é entregue */
const ADIANTADOS = 3;

export function abrirEmPedacos({ id, total, pedaco, faixa, ler, guarda }: {
  id: string; total: number; /** o tamanho de cada pedaço no banco */ pedaco: number;
  faixa: Faixa | null; ler: LerPedacos; guarda: Guarda;
}): ReadableStream<Uint8Array> {
  const { inicio, fim } = faixa ?? { inicio: 0, fim: total - 1 };
  const ultimo = Math.floor(fim / pedaco);
  let proximo = Math.floor(inicio / pedaco), vez = 0;
  type Grupo = { de: number; vem: Promise<Uint8Array[]> };
  const pedir = (): Grupo | null => {
    if (!total || proximo > ultimo) return null;
    const de = proximo, ate = Math.min(ultimo, de + GRUPOS[Math.min(vez++, GRUPOS.length - 1)]! - 1);
    proximo = ate + 1;
    const vem = guarda.pedacos(id, de, ate, ler);
    vem.catch(() => undefined); // quem espera por ele trata o erro; se ninguém chegar a esperar, não derruba o servidor
    return { de, vem };
  };
  const adiantados: Grupo[] = [];
  return new ReadableStream<Uint8Array>({
    async pull(c) {
      const g = adiantados.shift() ?? pedir();
      if (!g) { c.close(); return; }
      // os próximos já vão sendo pedidos, juntos: cada um numa conexão com o banco
      while (adiantados.length < ADIANTADOS) { const p = pedir(); if (!p) break; adiantados.push(p); }
      (await g.vem).forEach((p, i) => {
        const comeca = (g.de + i) * pedaco;
        if (p.byteLength !== Math.min(pedaco, total - comeca)) throw new Error("arquivo incompleto no banco");
        c.enqueue(p.subarray(Math.max(0, inicio - comeca), Math.min(p.byteLength, fim + 1 - comeca)));
      });
      if (!adiantados.length && proximo > ultimo) c.close();
    },
    cancel() { proximo = ultimo + 1; adiantados.length = 0; },
  });
}
