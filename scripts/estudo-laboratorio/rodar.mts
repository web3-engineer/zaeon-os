/**
 * LABORATÓRIO DO ESTUDO GERADO — gera um estudo INTEIRO fora de prod, com o código do gerador de um checkout (`--raiz`):
 * o desta branch ("novo") ou o do main ("main" = o que está na sala hoje). Banco em memória: nada vai pro Mongo.
 * Nas lições-chave do lado novo: o roteiro de aula do vídeo próprio (lib/estudo/gerador/roteiroAula, formato do videodoc) e a curadoria do YouTube.
 *
 *   cd <raiz> && TOKEN_LEDGER=0 npx tsx --env-file=<.env> <este arquivo> --tema "Deep Learning" --rotulo main --saida <dir>
 *
 * Desenho: docs/superpowers/specs/2026-12-13-laboratorio-estudo-design.md
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { execSync } from "node:child_process";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const LAB = path.resolve(AQUI, "../../lib/estudo/laboratorio");
const NOVO = path.resolve(AQUI, "../..");

const { values: a } = parseArgs({ options: {
  tema: { type: "string" }, raiz: { type: "string" }, saida: { type: "string" }, rotulo: { type: "string" },
  limite: { type: "string" }, dominio: { type: "string" }, paralelo: { type: "string" }, "sem-video": { type: "boolean" }, /** só estas lições da trilha, a partir de 1: "2,5" */ so: { type: "string" },
} });
if (!a.tema) { console.error("uso: --tema \"...\" [--raiz dir] [--rotulo novo|main] [--saida dir] [--limite N] [--so 2,5]"); process.exit(2); }
const raiz = path.resolve(a.raiz ?? process.cwd());
const rotulo = a.rotulo ?? "novo";
const slug = a.tema.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "tema";
const saida = path.resolve(a.saida ?? path.join(NOVO, ".laboratorio"), slug, rotulo);
const limite = a.limite ? Number(a.limite) : Infinity;
const paralelo = Math.max(1, Number(a.paralelo ?? 2)); // a fila de prod roda 2 ao mesmo tempo

// nada de banco de verdade, nem ledger: um endereço que não existe faz qualquer escrita esquecida FALHAR aqui
process.env.TOKEN_LEDGER = "0";
process.env.DATABASE_URL = "mongodb://127.0.0.1:1/laboratorio";
delete process.env.REDIS_URL;

const avisos: { em: number; licao?: string; texto: string }[] = [];
let licaoAtual: string | undefined;
const warn = console.warn.bind(console);
console.warn = (...xs: unknown[]) => { avisos.push({ em: Date.now(), licao: licaoAtual, texto: xs.map(String).join(" ").slice(0, 500) }); warn(...xs); };

const info = console.info.bind(console); // o resumo da conferência de fatos de cada lição entra no resultado
console.info = (...xs: unknown[]) => { if (xs[0] === "[estudo-conferir]") avisos.push({ em: Date.now(), licao: licaoAtual, texto: xs.map(String).join(" ").slice(0, 500) }); info(...xs); };

const imp = (rel: string) => import(path.join(raiz, rel));
const { detectarDominio } = await imp("lib/estudo/gerador/dominio.ts");
const { gerarEsqueleto } = await imp("lib/estudo/gerador/esqueleto.ts");
const { criarEstudoGerado } = await imp("lib/estudo/gerador/criar.ts");
const { gerarLicao } = await imp("lib/estudo/gerador/licao.ts");
const { gerarForte } = await imp("lib/estudo/gerador/modelo.ts");
const { bancoMemoria } = await import(path.join(LAB, "bancoMemoria.ts"));
const { metricas } = await import(path.join(LAB, "metricas.ts"));
const { licoesChave } = await import(path.join(NOVO, "lib/estudo/gerador/chave.ts"));
const { curarYoutube } = await import(path.join(NOVO, "lib/estudo/gerador/curadoria.ts"));
const roteiro = await import(path.join(NOVO, "lib/videodoc/roteiro.ts"));
const aula = await import(path.join(NOVO, "lib/estudo/gerador/roteiroAula.ts"));

const commit = (() => { try { return execSync("git rev-parse --short HEAD", { cwd: raiz }).toString().trim(); } catch { return "?"; } })();
const t0 = Date.now();
const userId = "laboratorio";
console.log(`[lab] ${rotulo} @ ${commit} — "${a.tema}" → ${saida}`);

const dominio = a.dominio ?? (await detectarDominio(a.tema));
const tEsq = Date.now();
const esqueleto = await gerarEsqueleto(a.tema, dominio, { userId });
const msEsqueleto = Date.now() - tEsq;
const { db, estudos, arquivos } = bancoMemoria();
const { id: estudoId, ordem } = await criarEstudoGerado(db, { userId, tema: a.tema, dominio, esqueleto, usoId: "lab" });
const arvore = estudos.get(estudoId).arvore as { id: string; titulo: string; filhos: { id: string; titulo: string }[] }[];
const faseDe = new Map(arvore.flatMap((m) => m.filhos.map((l) => [l.id, m.titulo] as const)));
const tituloDe = new Map(arvore.flatMap((m) => m.filhos.map((l) => [l.id, l.titulo] as const)));
const chaves: Set<string> = licoesChave(esqueleto.fases);
console.log(`[lab] domínio ${dominio}, ${ordem.length} lições (esqueleto em ${(msEsqueleto / 1000).toFixed(0)} s); chave: ${[...chaves].join(" | ")}`);

type Lic = { noId: string; fase: string; titulo: string; chave: boolean; ms: number; ok: boolean; erro?: string };
const licoes: Lic[] = [];
const so = a.so?.split(",").map(Number);
const fila = so ? ordem.filter((_: string, i: number) => so.includes(i + 1)) : ordem.slice(0, limite);
let prox = 0;
async function trabalhador() {
  while (prox < fila.length) {
    const noId = fila[prox++]!;
    const titulo = tituloDe.get(noId)!;
    licaoAtual = titulo;
    const t = Date.now();
    console.log(`[lab] → ${titulo}`);
    try {
      await gerarLicao({ db, avisar: async () => {}, video: async () => null }, estudoId, noId);
      licoes.push({ noId, fase: faseDe.get(noId)!, titulo, chave: chaves.has(titulo), ms: Date.now() - t, ok: true });
    } catch (e) {
      licoes.push({ noId, fase: faseDe.get(noId)!, titulo, chave: chaves.has(titulo), ms: Date.now() - t, ok: false, erro: (e as Error)?.message });
      console.log(`[lab] ✗ ${titulo}: ${(e as Error)?.message}`);
    }
    console.log(`[lab] ✓ ${titulo} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  }
}
await Promise.all(Array.from({ length: paralelo }, trabalhador));
licoes.sort((x, y) => ordem.indexOf(x.noId) - ordem.indexOf(y.noId));

// os extras das lições-chave (só no lado novo): o roteiro do vídeo próprio e a curadoria do YouTube
const videos: Record<string, unknown> = {}, curadoria: Record<string, unknown> = {};
if (rotulo !== "main" && !a["sem-video"]) {
  for (const l of licoes.filter((x) => x.chave && x.ok)) {
    licaoAtual = l.titulo;
    const texto = String(arquivos.find((f: any) => f.noId === l.noId && f.chave.endsWith(":texto"))?.conteudo ?? "");
    try {
      const gen = (s: string, u: string) => gerarForte(s, u, { timeoutMs: 90_000, userId, fase: "video-roteiro", maxOutputTokens: 8_000 });
      // o roteiro de AULA (./roteiroAula): pedido → checagem contra a lição → limpeza da fala sobre o meio
      const bruto = roteiro.lerRoteiro(await gen(aula.ROTEIRO_AULA_SYSTEM, aula.promptRoteiroAula({ titulo: l.titulo, tema: a.tema, texto })));
      const conferido = bruto ? roteiro.lerRoteiro(await gen(aula.CHECAGEM_AULA_SYSTEM, aula.promptChecagemAula(bruto, texto)).catch(() => null)) : null;
      const pronto = conferido ?? bruto;
      videos[l.noId] = (pronto && aula.limparRoteiroAula(pronto)) ?? pronto ?? { erro: "o roteiro não saiu" };
    } catch (e) { videos[l.noId] = { erro: (e as Error)?.message }; }
    curadoria[l.noId] = await curarYoutube(`${l.titulo} ${a.tema}`.replace(/^Introdução:\s*/i, ""));
    console.log(`[lab] 🎬 ${l.titulo}: roteiro ${(videos[l.noId] as any)?.slides?.length ?? "✗"} slides, YouTube ${(curadoria[l.noId] as any).videos.length} (${(curadoria[l.noId] as any).motivo ?? "ok"})`);
  }
}

// os arquivos: um .md por lição (texto + quiz + código) e o resultado.json pro relatório
await mkdir(path.join(saida, "licoes"), { recursive: true });
const porLicao = licoes.map((l, i) => {
  const fs = arquivos.filter((f: any) => f.noId === l.noId).map((f: any) => ({ nome: f.nome, tipo: f.tipo, lang: f.lang, chave: f.chave, ref: f.ref ?? undefined, conteudo: String(f.conteudo ?? "") }));
  const texto = fs.find((f: any) => f.chave.endsWith(":texto"))?.conteudo ?? "";
  return { ...l, n: i + 1, arquivos: fs, metricas: metricas(texto), quiz: (fs.find((f: any) => f.chave.endsWith(":quiz"))?.conteudo.match(/^\d+\.\s/gm) ?? []).length };
});
for (const l of porLicao) {
  const nome = `${String(l.n).padStart(2, "0")}-${l.titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").slice(0, 50)}.md`;
  const ordem = (f: any) => (f.chave.endsWith(":texto") ? 0 : f.chave.endsWith(":quiz") ? 2 : 1); // a lição primeiro, o quiz no fim
  await writeFile(path.join(saida, "licoes", nome), [...l.arquivos].sort((x: any, y: any) => ordem(x) - ordem(y)).map((f: any) => `<!-- ${f.nome} -->\n${f.tipo === "codigo" ? "```" + (f.lang ?? "") + "\n" + f.conteudo + "\n```" : f.conteudo}`).join("\n\n---\n\n"));
}
const resultado = { rotulo, commit, tema: a.tema, dominio, inicio: t0, fim: Date.now(), msEsqueleto, esqueleto, chaves: [...chaves], licoes: porLicao, videos, curadoria, avisos };
await writeFile(path.join(saida, "resultado.json"), JSON.stringify(resultado, null, 1));
console.log(`[lab] pronto em ${((Date.now() - t0) / 60000).toFixed(1)} min: ${porLicao.filter((l) => l.ok).length}/${porLicao.length} lições → ${saida}`);
process.exit(0);
