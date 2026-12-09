/**
 * lib/rag/store.ts — persistência da base RAG (documentos + trechos) no Postgres + pgvector, com `db` injetável.
 *
 * Permissões são `turma_ids` / `dono_ids` (text[]), gravadas no documento E copiadas em cada trecho (a busca filtra
 * no WHERE do próprio trecho). Toda mudança de permissão é ATÔMICA: SQL de array (`array_append` sem duplicata /
 * `array_remove`) sobre o documento e os seus trechos, na MESMA transação, com o documento travado (`FOR UPDATE`)
 * — duas escritas simultâneas no mesmo documento se enfileiram em vez de sobrescrever uma à outra.
 * `rag_trechos.documento_id` tem `ON DELETE CASCADE`: apagar o documento leva os trechos junto.
 */
import { transacao, type RagDb } from "./pg";
import { colunaVetor } from "./embedEscolha";
import type { TrechoCortado } from "./corte";
import { podeVer, type EscopoRag } from "./permissao";
import type { TrechoAchado } from "./busca";

export type { RagDb } from "./pg";

export type RagDocumentoRow = {
  id: string;
  hash: string;
  titulo: string;
  nomeArquivo: string;
  paginas: number;
  markdown: string;
  status: string; // "indexando" | "pronto" | "erro"
  erro: string | null;
  turmaIds: string[];
  donoIds: string[];
  origem: string; // "admin" | "chat" | "gerado"
  criadoPor: string;
  totalTrechos: number;
  comVetor: number;
  createdAt: Date;
  updatedAt: Date;
};
/** Linha de listagem: sem o `markdown` (pesado). */
export type RagDocumentoLista = Omit<RagDocumentoRow, "markdown">;

export type Permissao = { turmaId?: string; donoId?: string };

/** Ids de permissão são strings simples; vazio casaria com nada (ou tudo) — recusa. */
function validar(p: Permissao): void {
  if (p.turmaId === "" || p.donoId === "") throw new Error("permissão com id vazio");
  if (p.turmaId == null && p.donoId == null) throw new Error("permissão sem turmaId nem donoId");
}

// snake_case do banco → camelCase do tipo. `markdown` fica de fora de propósito (ver LISTA).
const COLUNAS_LISTA = `id, hash, titulo, nome_arquivo AS "nomeArquivo", paginas, status, erro, turma_ids AS "turmaIds",
  dono_ids AS "donoIds", origem, criado_por AS "criadoPor", total_trechos AS "totalTrechos", com_vetor AS "comVetor",
  created_at AS "createdAt", updated_at AS "updatedAt"`;
const COLUNAS = `${COLUNAS_LISTA}, markdown`;

const naoExiste = (id: string) => new Error(`documento ${id} não existe`);

export async function buscarPorHash(db: RagDb, hash: string): Promise<RagDocumentoRow | null> {
  const r = await db.query<RagDocumentoRow>(`SELECT ${COLUNAS} FROM rag_documentos WHERE hash = $1`, [hash]);
  return r.rows[0] ?? null;
}

export async function buscarPorId(db: RagDb, id: string): Promise<RagDocumentoRow | null> {
  const r = await db.query<RagDocumentoRow>(`SELECT ${COLUNAS} FROM rag_documentos WHERE id = $1`, [id]);
  return r.rows[0] ?? null;
}

export async function criarDocumento(
  db: RagDb,
  d: { hash: string; titulo: string; nomeArquivo: string; paginas: number; markdown: string; origem: string; criadoPor: string; permissao: Permissao },
): Promise<RagDocumentoRow> {
  validar(d.permissao);
  // Hash duplicado => violação 23505 (propaga; o ingerir trata como corrida de upload).
  const r = await db.query<RagDocumentoRow>(
    `INSERT INTO rag_documentos (hash, titulo, nome_arquivo, paginas, markdown, status, origem, criado_por, turma_ids, dono_ids)
     VALUES ($1, $2, $3, $4, $5, 'indexando', $6, $7, $8::text[], $9::text[])
     RETURNING ${COLUNAS}`,
    [
      d.hash, d.titulo, d.nomeArquivo, d.paginas, d.markdown, d.origem, d.criadoPor,
      d.permissao.turmaId ? [d.permissao.turmaId] : [],
      d.permissao.donoId ? [d.permissao.donoId] : [],
    ],
  );
  return r.rows[0];
}

/** Trava a linha do documento até o fim da transação (serializa escritas de permissão/trechos do MESMO documento). */
async function travar(tx: RagDb, documentoId: string): Promise<void> {
  const r = await tx.query("SELECT 1 FROM rag_documentos WHERE id = $1 FOR UPDATE", [documentoId]);
  if (r.rows.length === 0) throw naoExiste(documentoId);
}

/**
 * Grava os trechos (sem vetor ainda) e fixa `totalTrechos` no documento. A permissão copiada nos trechos é a do
 * DOCUMENTO no momento da escrita, lida na mesma transação (um `acrescentarPermissao` que rodou antes de existirem
 * trechos não os viu); o `perm` recebido só é mantido por compatibilidade de assinatura e é ignorado.
 */
/**
 * A coluna `marcas_pagina` (rag-schema.sql, nov/2026) já existe neste banco? Lida uma vez por conexão. Antes da
 * migração rodar em produção o código segue funcionando sem ela (páginas pela faixa do trecho, como antes).
 */
const temMarcasCache = new WeakMap<object, Promise<boolean>>();
export function temColunaMarcas(db: RagDb): Promise<boolean> {
  let p = temMarcasCache.get(db as object);
  if (!p) {
    p = db.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = ANY(current_schemas(false)) AND table_name = 'rag_trechos' AND column_name = 'marcas_pagina' LIMIT 1",
    ).then((r: any) => (r.rows?.length ?? 0) > 0).catch(() => false);
    temMarcasCache.set(db as object, p);
  }
  return p;
}

/** SÓ PARA TESTES: esquece o que foi lido sobre a coluna (o teste a remove/recria no meio). */
export function _esquecerColunaMarcas(db: RagDb): void { temMarcasCache.delete(db as object); }

/** As marcas de página dos trechos pedidos (id → [[deslocamento, página]…]). Vazio sem a coluna ou sem marcas. */
export async function marcasDosTrechos(db: RagDb, ids: readonly string[]): Promise<Map<string, Array<[number, number]>>> {
  const out = new Map<string, Array<[number, number]>>();
  const validos = [...new Set(ids)].filter((i) => /^[0-9a-f-]{36}$/i.test(i));
  if (!validos.length || !(await temColunaMarcas(db))) return out;
  const { rows } = await db.query(
    "SELECT id, marcas_pagina FROM rag_trechos WHERE id = ANY($1::uuid[]) AND marcas_pagina IS NOT NULL", [validos],
  );
  for (const r of rows as any[]) {
    const m = Array.isArray(r.marcas_pagina) ? r.marcas_pagina : [];
    const limpas = m.filter((x: unknown) => Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0)) as Array<[number, number]>;
    if (limpas.length) out.set(String(r.id), limpas);
  }
  return out;
}

export async function gravarTrechos(
  db: RagDb,
  documentoId: string,
  trechos: TrechoCortado[],
  _perm: { turmaIds: string[]; donoIds: string[] },
): Promise<number> {
  await transacao(db, async (tx) => {
    await travar(tx, documentoId);
    if (trechos.length > 0 && trechos.some((t) => t.marcas?.length) && (await temColunaMarcas(db))) {
      await tx.query(
        `INSERT INTO rag_trechos (documento_id, ordem, texto, caminho, pagina_ini, pagina_fim, marcas_pagina, turma_ids, dono_ids)
         SELECT d.id, t.ordem, t.texto, t.caminho, t.pagina_ini, t.pagina_fim, NULLIF(t.marcas, 'null')::jsonb, d.turma_ids, d.dono_ids
           FROM rag_documentos d,
                unnest($2::int[], $3::text[], $4::text[], $5::int[], $6::int[], $7::text[]) AS t(ordem, texto, caminho, pagina_ini, pagina_fim, marcas)
          WHERE d.id = $1`,
        [
          documentoId,
          trechos.map((t) => t.ordem), trechos.map((t) => t.texto), trechos.map((t) => t.caminho),
          trechos.map((t) => t.paginaIni), trechos.map((t) => t.paginaFim), trechos.map((t) => JSON.stringify(t.marcas ?? null)),
        ],
      );
    } else if (trechos.length > 0) {
      await tx.query(
        `INSERT INTO rag_trechos (documento_id, ordem, texto, caminho, pagina_ini, pagina_fim, turma_ids, dono_ids)
         SELECT d.id, t.ordem, t.texto, t.caminho, t.pagina_ini, t.pagina_fim, d.turma_ids, d.dono_ids
           FROM rag_documentos d,
                unnest($2::int[], $3::text[], $4::text[], $5::int[], $6::int[]) AS t(ordem, texto, caminho, pagina_ini, pagina_fim)
          WHERE d.id = $1`,
        [
          documentoId,
          trechos.map((t) => t.ordem), trechos.map((t) => t.texto), trechos.map((t) => t.caminho),
          trechos.map((t) => t.paginaIni), trechos.map((t) => t.paginaFim),
        ],
      );
    }
    // Trechos que já existiam (re-gravação) também ficam com as permissões atuais do documento.
    await tx.query(
      `UPDATE rag_trechos t SET turma_ids = d.turma_ids, dono_ids = d.dono_ids
         FROM rag_documentos d WHERE d.id = $1 AND t.documento_id = d.id`,
      [documentoId],
    );
    await tx.query("UPDATE rag_documentos SET total_trechos = $2, updated_at = now() WHERE id = $1", [documentoId, trechos.length]);
  });
  return trechos.length;
}

/** `SET <col> = CASE ... array_append sem duplicata` — idempotente. `$n` é o parâmetro com o id. */
const comId = (col: string, n: number) => `${col} = CASE WHEN $${n} = ANY(${col}) THEN ${col} ELSE array_append(${col}, $${n}) END`;
const semId = (col: string, n: number) => `${col} = array_remove(${col}, $${n})`;

/** Monta o SET de permissão (`turma_ids` e/ou `dono_ids`) e os parâmetros (a partir de $2; $1 é o documento). */
function montarSet(p: Permissao, f: (col: string, n: number) => string): { set: string; params: string[] } {
  const partes: string[] = [];
  const params: string[] = [];
  if (p.turmaId != null) { params.push(p.turmaId); partes.push(f("turma_ids", params.length + 1)); }
  if (p.donoId != null) { params.push(p.donoId); partes.push(f("dono_ids", params.length + 1)); }
  return { set: partes.join(", "), params };
}

/** Documento E todos os trechos, numa transação. Idempotente (sem duplicata). */
export async function acrescentarPermissao(db: RagDb, documentoId: string, p: Permissao): Promise<void> {
  validar(p);
  const { set, params } = montarSet(p, comId);
  await transacao(db, async (tx) => {
    await travar(tx, documentoId);
    // Documento primeiro (se algo falhar no meio, o retry idempotente completa; ninguém ganha acesso a mais do que o documento declara).
    await tx.query(`UPDATE rag_documentos SET ${set}, updated_at = now() WHERE id = $1`, [documentoId, ...params]);
    await tx.query(`UPDATE rag_trechos SET ${set} WHERE documento_id = $1`, [documentoId, ...params]);
  });
}

/** Remove uma permissão; se era a última, apaga o documento e os trechos — tudo na mesma transação. */
export async function removerPermissao(db: RagDb, documentoId: string, p: Permissao): Promise<"removida" | "documento_apagado"> {
  validar(p);
  const { set, params } = montarSet(p, semId);
  return transacao(db, async (tx) => {
    await travar(tx, documentoId);
    // Trechos primeiro (é neles que o filtro da busca olha), depois o documento.
    await tx.query(`UPDATE rag_trechos SET ${set} WHERE documento_id = $1`, [documentoId, ...params]);
    const r = await tx.query<{ turma_ids: string[]; dono_ids: string[] }>(
      `UPDATE rag_documentos SET ${set}, updated_at = now() WHERE id = $1 RETURNING turma_ids, dono_ids`,
      [documentoId, ...params],
    );
    const { turma_ids, dono_ids } = r.rows[0];
    if (turma_ids.length === 0 && dono_ids.length === 0) {
      await tx.query("DELETE FROM rag_trechos WHERE documento_id = $1", [documentoId]);
      await tx.query("DELETE FROM rag_documentos WHERE id = $1", [documentoId]);
      return "documento_apagado" as const;
    }
    return "removida" as const;
  });
}

/**
 * Apaga o documento e todos os seus trechos, numa transação. Documento que já não existe não é erro (idempotente).
 * Trava o documento ANTES de tocar nos trechos (mesma ordem de lock das demais escritas: sem deadlock).
 */
export async function apagarDocumento(db: RagDb, documentoId: string): Promise<void> {
  await transacao(db, async (tx) => {
    await tx.query("SELECT 1 FROM rag_documentos WHERE id = $1 FOR UPDATE", [documentoId]);
    await tx.query("DELETE FROM rag_trechos WHERE documento_id = $1", [documentoId]);
    await tx.query("DELETE FROM rag_documentos WHERE id = $1", [documentoId]);
  });
}

export async function marcarErro(db: RagDb, documentoId: string, erro: string): Promise<void> {
  const r = await db.query(
    "UPDATE rag_documentos SET status = 'erro', erro = left($2, 500), updated_at = now() WHERE id = $1",
    [documentoId, String(erro)],
  );
  if (r.rowCount === 0) throw naoExiste(documentoId);
}

/** Literal pgvector: `[0.1,0.2,...]` (parâmetro de texto, convertido com `::vector` no SQL). */
function literalVetor(v: number[]): string {
  if (!Array.isArray(v) || v.length === 0 || v.some((x) => typeof x !== "number" || !Number.isFinite(x))) {
    throw new Error("embedding inválido (vazio ou com valor não numérico)");
  }
  return `[${v.join(",")}]`;
}

/** Grava os vetores, recalcula `com_vetor` e, quando todos os trechos têm vetor, vira "pronto". */
export async function registrarVetores(db: RagDb, documentoId: string, itens: { trechoId: string; embedding: number[] }[]): Promise<void> {
  const literais = itens.map((it) => literalVetor(it.embedding));
  const col = colunaVetor();   // #499: os nossos vetores vão pra `embedding_local`, os do Vertex ficam onde estão
  await transacao(db, async (tx) => {
    // Documento travado PRIMEIRO (mesma ordem das permissões ⇒ sem deadlock) e checa existência. Com a trava, o
    // count abaixo roda DEPOIS de qualquer registrarVetores concorrente ter commitado (sem com_vetor velho).
    await travar(tx, documentoId);
    if (itens.length > 0) {
      await tx.query(
        `UPDATE rag_trechos t SET ${col} = v.e::vector
           FROM unnest($1::uuid[], $2::text[]) AS v(id, e)
          WHERE t.id = v.id AND t.documento_id = $3`,
        [itens.map((it) => it.trechoId), literais, documentoId],
      );
    }
    await tx.query(
      `WITH c AS (SELECT count(*)::int AS n FROM rag_trechos WHERE documento_id = $1 AND ${col} IS NOT NULL)
       UPDATE rag_documentos d
          SET com_vetor = c.n,
              status = CASE WHEN d.status = 'indexando' AND d.total_trechos > 0 AND c.n = d.total_trechos THEN 'pronto' ELSE d.status END,
              updated_at = now()
         FROM c WHERE d.id = $1`,
      [documentoId],
    );
  });
}

/**
 * RE-EMBEDAR (#499): todo documento com trecho SEM vetor na coluna do embedder ligado volta a "indexando" (com
 * `com_vetor` recontado nessa coluna) e sai na lista pra ir pra fila. `registrarVetores` devolve o "pronto" quando a
 * coluna enche. `semPrefixoTurma` (ex.: "area:") deixa de fora as bases por área; `limite` faz em parcelas.
 */
export async function prepararReembed(
  db: RagDb,
  o: { semPrefixoTurma?: string; limite?: number; soContar?: boolean } = {},
): Promise<string[]> {
  const col = colunaVetor();
  const filtro = `d.total_trechos > 0
       AND EXISTS (SELECT 1 FROM rag_trechos t WHERE t.documento_id = d.id AND t.${col} IS NULL)
       AND ($1::text IS NULL OR NOT EXISTS (SELECT 1 FROM unnest(d.turma_ids) x WHERE x LIKE $1 || '%'))`;
  const lim = Number.isFinite(o.limite) && (o.limite as number) > 0 ? Math.floor(o.limite as number) : null;
  if (o.soContar) {
    const r = await db.query<{ id: string }>(`SELECT d.id FROM rag_documentos d WHERE ${filtro} ORDER BY d.created_at LIMIT $2`, [o.semPrefixoTurma ?? null, lim]);
    return r.rows.map((x) => String(x.id));
  }
  const r = await db.query<{ id: string }>(
    `UPDATE rag_documentos d
        SET status = 'indexando', erro = NULL, updated_at = now(),
            com_vetor = (SELECT count(*)::int FROM rag_trechos t WHERE t.documento_id = d.id AND t.${col} IS NOT NULL)
      WHERE d.id IN (SELECT d.id FROM rag_documentos d WHERE ${filtro} ORDER BY d.created_at LIMIT $2)
      RETURNING d.id`,
    [o.semPrefixoTurma ?? null, lim],
  );
  return r.rows.map((x) => String(x.id));
}

export async function trechosSemVetor(db: RagDb, documentoId: string, limite: number): Promise<{ id: string; texto: string }[]> {
  const r = await db.query<{ id: string; texto: string }>(
    `SELECT id, texto FROM rag_trechos WHERE documento_id = $1 AND ${colunaVetor()} IS NULL ORDER BY ordem ASC LIMIT $2`,
    [documentoId, limite],
  );
  return r.rows.map((x) => ({ id: String(x.id), texto: x.texto }));
}

/** Sem `markdown`. Turma e dono juntos => união (OU). Sem filtro => todos. */
export async function listarDocumentos(db: RagDb, f: { turmaId?: string; donoId?: string }): Promise<RagDocumentoLista[]> {
  const ou: string[] = [];
  const params: string[] = [];
  if (f.turmaId) { params.push(f.turmaId); ou.push(`$${params.length} = ANY(turma_ids)`); }
  if (f.donoId) { params.push(f.donoId); ou.push(`$${params.length} = ANY(dono_ids)`); }
  const where = ou.length === 0 ? "" : `WHERE ${ou.join(" OR ")}`;
  const r = await db.query<RagDocumentoLista>(`SELECT ${COLUNAS_LISTA} FROM rag_documentos ${where} ORDER BY created_at DESC, id`, params);
  return r.rows;
}

/** Quantos documentos (não-erro) o escopo enxerga, separando pessoais de turma. */
export async function contarBase(db: RagDb, e: EscopoRag): Promise<{ pessoais: number; deTurma: number }> {
  const r = await db.query<{ pessoais: string | number; de_turma: string | number }>(
    `SELECT count(*) FILTER (WHERE $1::text = ANY(dono_ids)) AS pessoais,
            count(*) FILTER (WHERE turma_ids && $2::text[]) AS de_turma
       FROM rag_documentos WHERE status <> 'erro'`,
    [e.userId, e.turmaIds],
  );
  return { pessoais: Number(r.rows[0].pessoais), deTurma: e.turmaIds.length === 0 ? 0 : Number(r.rows[0].de_turma) };
}

/**
 * Documentos que a pessoa ENVIOU para a base pessoal (teto da "Minha base"): os dela, fora os em erro e os gerados pelo
 * chat (que têm teto próprio, F4). Documento de turma que também é dela conta — ocupa a lista dela do mesmo jeito.
 */
export async function contarEnviadosPessoais(db: RagDb, donoId: string): Promise<number> {
  const r = await db.query<{ n: string | number }>(
    `SELECT count(*) AS n FROM rag_documentos
      WHERE $1::text = ANY(dono_ids) AND status <> 'erro' AND coalesce(origem, '') <> 'gerado'`,
    [donoId],
  );
  return Number(r.rows[0].n);
}

/**
 * TODOS os trechos de um documento, em ordem, com a MESMA regra de permissão da busca no WHERE (lib/rag/busca
 * `montarSql`) e o `podeVer` em memória por cima. É a varredura exaustiva da skill de trechos (lib/trechos): a busca
 * devolve no máximo k trechos; "todas as vezes que o texto fala de X" exige ler o documento inteiro.
 */
export async function trechosDoDocumento(
  db: RagDb, documentoId: string, e: EscopoRag, limite = 400,
): Promise<Array<TrechoAchado & { ordem: number }>> {
  const { rows } = await db.query(
    `SELECT t.id, t.documento_id, d.titulo, t.texto, t.pagina_ini, t.pagina_fim, t.ordem, t.turma_ids, t.dono_ids
       FROM rag_trechos t JOIN rag_documentos d ON d.id = t.documento_id
      WHERE t.documento_id = $1 AND (t.turma_ids && $2::text[] OR t.dono_ids @> ARRAY[$3]::text[])
      ORDER BY t.ordem
      LIMIT $4::int`,
    [documentoId, e.turmaIds, e.userId, Math.max(1, Math.min(2000, Math.floor(limite)))],
  );
  return (rows as any[])
    .filter((r) => podeVer({ turmaIds: r.turma_ids ?? [], donoIds: r.dono_ids ?? [] }, e))
    .map((r) => ({
      trechoId: String(r.id), documentoId: String(r.documento_id), titulo: String(r.titulo ?? ""), texto: String(r.texto ?? ""),
      paginaIni: Number(r.pagina_ini) || 1, paginaFim: Number(r.pagina_fim) || Number(r.pagina_ini) || 1, ordem: Number(r.ordem) || 0,
      score: 0, similaridade: null, porTexto: true,
      ...(!(r.dono_ids ?? []).length && (r.turma_ids ?? []).length && (r.turma_ids as string[]).every((t) => t.startsWith("area:")) ? { publico: true } : {}),
    }));
}
