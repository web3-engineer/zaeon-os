/**
 * scripts/meditron-para-jsonl.ts — vinhetas clínicas do MeditronFO → JSONL da fonte `dataset` (base de Medicina).
 *
 *   npm i --no-save hyparquet-compressors        # o parquet deles é ZSTD; o hyparquet sozinho não abre
 *   npx tsx scripts/meditron-para-jsonl.ts --saida /tmp/meditron --quantos 10000
 *   docker cp /tmp/meditron zaeon_web:/tmp/meditron
 *   docker exec -w /app zaeon_web npx tsx scripts/ingerir-bases-area.ts --fontes dataset --dir /tmp/meditron
 *
 * O que entra e por quê (origem, licença, revisão fixada, amostra espaçada) está em lib/rag/meditron.
 * Cada vinheta vira UM documento (~2.300 caracteres): a citação ao aluno aponta pro caso certo. A chave
 * `meditronfo-<id>` faz rodar de novo ser seguro (dedupe na ingestão). Medido em 2026-12-09: 10.000
 * pedidas → 9.886 gravadas (114 sem gabarito, resposta que não fecha no gabarito ou repetidas), pico de 600 MB de RSS.
 */
import { createWriteStream, existsSync, mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { MEDITRON_ARQUIVOS, documentoDaVinheta, indicesEspacados, urlMeditron } from "../lib/rag/meditron";
import { AREA_GERAL, SLUGS_AREA } from "../lib/rag/areas";

const args = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 ? (args[i + 1] ?? d) : d; };
const SAIDA = opt("--saida", "/tmp/meditron");
const QUANTOS = Number(opt("--quantos", "10000"));
const AREA = opt("--area", "medicina");

async function main() {
  // a ingestão pula linha de área desconhecida e só falha no fim: melhor recusar aqui, antes de baixar 77 MB
  if (AREA !== AREA_GERAL && !SLUGS_AREA.includes(AREA)) throw new Error(`--area ${AREA} não existe em lib/rag/areas (${SLUGS_AREA.join(", ")})`);
  const { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } = await import("hyparquet");
  const spec = "hyparquet-" + "compressors"; // fora do package.json de propósito: só este script usa
  const { compressors } = await import(spec).catch(() => {
    throw new Error("falta o hyparquet-compressors (o parquet do MeditronFO é ZSTD): npm i --no-save hyparquet-compressors");
  });

  const fontes = [];
  for (const nome of MEDITRON_ARQUIVOS) {
    const file = await asyncBufferFromUrl({ url: urlMeditron(nome) });
    const metadata = await parquetMetadataAsync(file);
    fontes.push({ nome, file, metadata, linhas: Number(metadata.num_rows) });
  }
  const total = fontes.reduce((s, f) => s + f.linhas, 0);
  const alvos = indicesEspacados(total, QUANTOS); // lança em --quantos inválido, antes de escrever qualquer coisa
  console.log(`[meditron] ${total.toLocaleString("pt-BR")} vinhetas, pegando ${alvos.size.toLocaleString("pt-BR")}`);

  mkdirSync(join(SAIDA, AREA), { recursive: true });
  const destino = join(SAIDA, AREA, "meditronfo-diretrizes.jsonl");
  // Escreve num temporário e só RENOMEIA no fim: conversão interrompida (ou duas ao mesmo tempo, com o
  // `wx` recusando a segunda) nunca deixa um JSONL pela metade no lugar onde a ingestão vai ler.
  const temporario = `${destino}.parcial`;
  if (existsSync(temporario)) throw new Error(`${temporario} existe: outra conversão está rodando ou morreu no meio — confira e apague`);
  const out = createWriteStream(temporario, { flags: "wx" });
  const vistas = new Set<string>();
  let base = 0, gravadas = 0, descartadas = 0;
  for (const f of fontes) {
    // um grupo de linha por arquivo (~26 MB comprimido): lê o arquivo inteiro de uma vez
    const linhas = await parquetReadObjects({ file: f.file, metadata: f.metadata, columns: ["id", "messages", "gold_label"], compressors }) as Record<string, unknown>[];
    linhas.forEach((linha, i) => {
      if (!alvos.has(base + i)) return;
      const d = documentoDaVinheta(linha, AREA);
      const assinatura = d?.texto ?? ""; // o texto INTEIRO: dois casos com o mesmo começo são casos diferentes
      if (!d || vistas.has(assinatura)) { descartadas++; return; }
      vistas.add(assinatura);
      out.write(`${JSON.stringify(d)}\n`);
      gravadas++;
    });
    base += f.linhas;
    console.log(`[meditron] ${f.nome}: ${f.linhas.toLocaleString("pt-BR")} linhas lidas, ${gravadas} gravadas até aqui`);
  }
  await new Promise<void>((r, e) => { out.on("error", e); out.end(() => r()); });
  renameSync(temporario, destino);
  console.log(`[meditron] ${gravadas} documentos em ${destino} (${descartadas} descartadas: sem gabarito, resposta que não fecha no gabarito ou repetidas)`);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
