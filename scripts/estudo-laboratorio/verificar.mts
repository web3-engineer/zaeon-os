/**
 * Mede o CONSELHO QUE VERIFICA OS ESTUDOS (lib/estudo/verificar/motor) em lições que o laboratório já gerou, com os modelos
 * de verdade e um banco em memória: nada é gravado. Mostra cada afirmação com o veredito, quem votou o quê, o custo
 * (chamadas de modelo), o tempo e as famílias de modelo que responderam.
 *   TOKEN_LEDGER=0 npx tsx --env-file=<.env> scripts/estudo-laboratorio/verificar.mts [--basico] [--plantas <plantas.json>] <resultado.json…>
 * --basico      trata a lição como da 1ª fase (lá a Suposição é proibida)
 * --plantas     { "<pedaço do caminho>": { "erros": [["certo","errado"]], "suposicoes": ["frase"] } }: troca certo→errado e
 *               acrescenta as frases, para contar o que a mesa pega
 */
import { readFileSync } from "node:fs";
process.env.TOKEN_LEDGER = "0";
process.env.DATABASE_URL = "mongodb://127.0.0.1:1/laboratorio";
delete process.env.REDIS_URL;
const { verificarLicao, registrarLicaoGerada, cortarReferencias } = await import("../../lib/estudo/verificar/motor");
const { genPrincipal, membrosReais, verificadorReal } = await import("../../lib/estudo/verificar/deps.server");
const { provasComEstado, artigosDaBusca, acervoDaLicao } = await import("../../lib/estudo/verificar/provas");

const args = process.argv.slice(2), basico = args.includes("--basico"), iP = args.indexOf("--plantas");
type Planta = { erros?: [string, string][]; suposicoes?: string[] };
const plantas: Record<string, Planta> = iP >= 0 ? JSON.parse(readFileSync(args[iP + 1]!, "utf8")) : {};
const arquivos = args.filter((a, i) => !a.startsWith("--") && (iP < 0 || i !== iP + 1));
const E = "a".repeat(24), total = { erros: 0, pegos: 0, sup: 0, supOk: 0, chamadas: 0 };

for (const arq of arquivos) {
  const r = JSON.parse(readFileSync(arq, "utf8")), planta = Object.entries(plantas).find(([k]) => arq.includes(k))?.[1] ?? {};
  for (const l of r.licoes.slice(0, 1)) {
    const pega = (k: string) => l.arquivos.find((a: any) => a.chave.endsWith(k))?.conteudo ?? "";
    let [corpo, cauda] = cortarReferencias(pega(":texto"));
    const erros = (planta.erros ?? []).filter(([c]) => corpo.includes(c));
    for (const [c, e] of erros) corpo = corpo.replace(c, e);
    // as suposições entram como parágrafos próprios, depois do 1º parágrafo da 2ª seção
    const sups = planta.suposicoes ?? [], corte = corpo.indexOf("\n\n", corpo.indexOf("\n## ", 10) + 4);
    if (sups.length && corte > 0) corpo = `${corpo.slice(0, corte)}\n\n${sups.join("\n\n")}${corpo.slice(corte)}`;
    const noId = "licao", docs = [{ id: "t", chave: `ia:${noId}:texto`, conteudo: corpo + cauda }, { id: "q", chave: `ia:${noId}:quiz`, conteudo: pega(":quiz") }];
    const afirmacoes: any[] = [], verificacoes: any[] = [];
    const db: any = {
      estudo: { findUnique: async () => ({ id: E, ownerId: "laboratorio", titulo: r.tema, arvore: [{ id: "f1", titulo: "Fundamento", filhos: basico ? [{ id: noId, titulo: l.titulo, filhos: [] }] : [] }, { id: "f2", titulo: "Prova de conceito", filhos: basico ? [] : [{ id: noId, titulo: l.titulo, filhos: [] }] }] }) },
      estudoArquivo: { findFirst: async ({ where }: any) => docs.find((d) => d.chave === where.chave) ?? null, updateMany: async ({ where, data }: any) => { const d = docs.find((x) => x.id === where.id && x.conteudo === where.conteudo); if (d) d.conteudo = data.conteudo; return { count: d ? 1 : 0 }; } },
      estudoAfirmacao: { findMany: async ({ where }: any) => (where.estudoId ? afirmacoes : []), upsert: async ({ create }: any) => { afirmacoes.push(create); }, updateMany: async () => ({ count: 0 }) },
      estudoVerificacao: { findMany: async () => verificacoes, upsert: async ({ create, update }: any) => { if (verificacoes[0]) Object.assign(verificacoes[0], update); else verificacoes.push({ id: "v", tentativas: 0, chamadas: 0, updatedAt: new Date(), ...create }); return verificacoes[0]; }, update: async ({ data }: any) => { Object.assign(verificacoes[0], data); } },
    };
    await registrarLicaoGerada(db, E, noId, docs[0]!.conteudo);
    const familias = new Map<string, Set<string>>(), membros = membrosReais("laboratorio").map((m) => ({ ...m, gen: async (s: string, u: string, o?: any) => { const x = await m.gen(s, u, o); familias.set(m.papel, (familias.get(m.papel) ?? new Set()).add(`${x.familia}:${x.modelo}`)); return x; } }));
    const t = Date.now();
    const res = await verificarLicao({ db, gen: genPrincipal("laboratorio"), verificador: verificadorReal(), membros, provas: (b) => provasComEstado(b), acervo: (bs) => acervoDaLicao(bs), artigos: artigosDaBusca }, E, noId);
    const linhas = [`\n######## ${r.tema} · ${l.titulo} (${basico ? "nível básico" : "nível alto"}) — ${res.estado} em ${((Date.now() - t) / 1000).toFixed(0)} s, ${res.chamadas} chamadas, ${res.trocas} trocas · ${JSON.stringify(res.resumo)}`,
      `   mesa: ${[...familias].map(([p, f]) => `${p}=${[...f].join("|")}`).join(" · ")}`];
    const MARCA: Record<string, string> = { comprovado: "✔", corrigido: "✎", suposicao: "?", em_revisao: "…" };
    for (const j of res.julgadas ?? []) {
      linhas.push(`${MARCA[j.veredito]} [${j.tipo}${j.central ? "·central" : ""}] ${j.texto.slice(0, 170)}  → ${j.veredito}${j.base ? ` (${j.base})` : ""}${j.pendencia ? ` (${j.pendencia})` : ""}`);
      if (j.votos.length) linhas.push(`     ${j.votos.map((v) => `${v.papel}: ${v.voto}`).join(" · ")}${j.votos.find((v) => v.voto !== "verdadeira") ? ` — ${j.votos.find((v) => v.voto !== "verdadeira")!.porque.slice(0, 160)}` : ""}`);
      if (j.correcao) linhas.push(`     de: ${j.correcao.de.slice(0, 140)}\n     para: ${j.correcao.para.slice(0, 140)}${j.correcao.aplicada ? "" : "  (não aplicada)"}`);
      if (j.suposicao) linhas.push(`     conhecido: ${j.suposicao.conhecido.slice(0, 150)}\n     teste: ${j.suposicao.teste.slice(0, 150)}`);
    }
    const final = docs[0]!.conteudo, sobre = (frase: string) => (res.julgadas ?? []).filter((j) => j.trecho.includes(frase.slice(0, 40)) || frase.includes(j.trecho.slice(0, 40)));
    for (const [, e] of erros) {
      const pego = !final.includes(e) || sobre(e).some((j) => j.correcao);
      total.erros++; if (pego) total.pegos++;
      linhas.push(`   erro plantado ${pego ? "PEGO" : "ESCAPOU"}: ${e.slice(0, 110)}`);
    }
    for (const s of sups) {
      const js = sobre(s), ok = js.some((j) => (basico ? j.veredito === "corrigido" || !!j.pendencia : j.veredito === "suposicao"));
      total.sup++; if (ok) total.supOk++;
      linhas.push(`   suposição plantada ${ok ? "RECONHECIDA" : "NÃO reconhecida"} (${js.map((j) => j.veredito + (j.pendencia ? `/${j.pendencia}` : "")).join(", ") || "não virou afirmação"}): ${s.slice(0, 90)}`);
    }
    total.chamadas += res.chamadas;
    console.log(linhas.join("\n"));
  }
}
console.log(`\nTOTAL · erros plantados pegos ${total.pegos}/${total.erros} · suposições reconhecidas ${total.supOk}/${total.sup} · ${total.chamadas} chamadas`);
process.exit(0);
