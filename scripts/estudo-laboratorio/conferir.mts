/**
 * Mede a CONFERÊNCIA DE FATOS (lib/estudo/gerador/conferencia) em lições que o laboratório já gerou, sem gerar de novo:
 * o que trocou, o que o juiz recusou, o que mudou no quiz e quanto levou. Não grava nada.
 *   TOKEN_LEDGER=0 npx tsx --env-file=<.env> scripts/estudo-laboratorio/conferir.mts <resultado.json…>
 */
import { readFileSync } from "node:fs";
process.env.TOKEN_LEDGER = "0";
process.env.DATABASE_URL = "mongodb://127.0.0.1:1/laboratorio";
delete process.env.REDIS_URL;
const { conferirTexto, conferirQuiz, provasDoFato, PENSAR_DA_CONFERENCIA } = await import("../../lib/estudo/gerador/conferencia");
const { gerarForte } = await import("../../lib/estudo/gerador/modelo");
const { lerQuiz } = await import("../../lib/estudo/passos");

const gen = <T,>(s: string, u: string, o?: { temperature?: number; timeoutMs?: number }) =>
  gerarForte<T>(s, u, { timeoutMs: o?.timeoutMs ?? 90_000, userId: "laboratorio", fase: "conferir", temperature: o?.temperature, maxOutputTokens: 16_000, pensar: PENSAR_DA_CONFERENCIA });
await Promise.all(process.argv.slice(2).map(async (arq) => {
  const r = JSON.parse(readFileSync(arq, "utf8"));
  for (const l of r.licoes) {
    const pega = (k: string) => l.arquivos.find((a: any) => a.chave.endsWith(k))?.conteudo ?? "";
    const texto = pega(":texto").split(/\n## (?:Referências|Para ir além)\n/)[0], linhas: string[] = [];
    // as fontes da lição, lidas da própria seção de referências (sem os resumos, que o laboratório não guarda)
    const fontes = [...pega(":texto").matchAll(/^(\d+)\. (.+?) \((\d{4}|s\.d\.)\)\. \*\*(.+?)\*\*/gm)].map((m: string[]) => ({ n: Number(m[1]), titulo: `${m[2]} (${m[3]}). ${m[4]}`, autores: [m[2]!] }));
    const comum = { titulo: l.titulo, estudo: r.tema, gen, fontes, provas: provasDoFato };
    let t = Date.now();
    const c = await conferirTexto({ ...comum, texto });
    linhas.push(`\n######## ${r.tema} · ${l.titulo} — texto em ${((Date.now() - t) / 1000).toFixed(0)} s, conferido=${c.conferido}, ${c.trocas.length} trocas, ${c.duvidas.length} dúvidas`);
    for (const x of c.trocas) linhas.push(`✔ ${x.de}\n  → ${x.para}\n    (${x.motivo})`);
    for (const x of c.duvidas) linhas.push(`? ${x.trecho}\n  → ${x.correcao}\n    (${x.problema})`);
    t = Date.now();
    const quiz = (lerQuiz(pega(":quiz")) ?? []).map((q) => ({ ...q }));
    const z = await conferirQuiz({ ...comum, texto: c.texto, quiz });
    linhas.push(`-- quiz em ${((Date.now() - t) / 1000).toFixed(0)} s: conferido=${z.conferido}, corrigidas ${z.corrigidas}, trocadas ${z.trocadas}, removidas ${z.removidas}`);
    const antes = new Map(quiz.map((q) => [q.pergunta, q.certa]));
    for (const q of z.quiz) if (antes.get(q.pergunta) !== q.certa) linhas.push(`  ✎ ${q.pergunta}\n     ${q.opcoes.map((o, i) => `${i === q.certa ? "[X] " : ""}${o}`).join(" | ")}\n     ${q.porque ?? ""}`);
    for (const q of quiz) if (!z.quiz.some((x) => x.pergunta === q.pergunta)) linhas.push(`  ✗ saiu: ${q.pergunta} (gabarito: ${q.opcoes[q.certa]})`);
    console.log(linhas.join("\n"));
  }
}));
process.exit(0);
