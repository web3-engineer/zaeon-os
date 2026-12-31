/** npx tsx scripts/doutor.ts [--servicos]  — confere a instalação. Não lê valores de variáveis, só se existem.
 *  Com --servicos, também bate em GATEWAY_URL/health e no /api/health local (porta 3101 ou PORT). Sai com 1 se houver erro. */
import { existsSync, readFileSync, statfsSync } from "node:fs";
import { join } from "node:path";
import { ENV_OBRIGATORIAS, ENV_RECOMENDADAS, PACOTES, conferir, relatorio, veredito, type Fatos } from "../lib/doutor/conferir";

const raiz = process.cwd();
const versao = (p: string): string | null => { try { return JSON.parse(readFileSync(join(raiz, "node_modules", p, "package.json"), "utf8")).version ?? null; } catch { return null; } };
const bate = async (url: string) => { const t = Date.now(); try { const r = await fetch(url, { signal: AbortSignal.timeout(5000) }); return { ok: r.ok, ms: Date.now() - t, detalhe: r.ok ? undefined : `HTTP ${r.status}` }; } catch { return { ok: false, detalhe: "sem resposta" }; } };

async function main() {
  let disco: number | null = null;
  try { const s = statfsSync(raiz); disco = (s.bavail * s.bsize) / 1e9; } catch { /* sem leitura de disco */ }
  const f: Fatos = {
    node: process.version,
    pacotes: Object.fromEntries(PACOTES.map((p) => [p, versao(p)])),
    env: Object.fromEntries([...ENV_OBRIGATORIAS, ...ENV_RECOMENDADAS].map((n) => [n, !!process.env[n]?.trim()])),
    prismaGerado: existsSync(join(raiz, "node_modules", ".prisma", "client", "index.js")),
    discoLivreGb: disco,
  };
  if (process.argv.includes("--servicos")) {
    f.servicos = { "site local": await bate(`http://localhost:${process.env.PORT || 3101}/api/health`) };
    const g = process.env.GATEWAY_URL?.trim();
    if (g) f.servicos["gateway dos modelos"] = await bate(`${g.replace(/\/+$/, "")}/health`);
  }
  const as = conferir(f);
  console.log(relatorio(as));
  process.exit(veredito(as) === "erro" ? 1 : 0);
}
void main();
