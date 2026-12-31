/**
 * scripts/ilustracao-acervo — põe um desenho no acervo (lib/ilustracao/acervo) a partir das páginas que a skill montou,
 * uma por camada, da mais simples para a mais rica. Só entra desenho que alguém já olhou.
 *   npx tsx scripts/ilustracao-acervo.ts <chave> "<termo em inglês>" "<nome>" "<outros nomes separados por |>" c0.html [c1.html …]
 * Recusa: página que não separa, camadas com motores diferentes, camada que perde peça da anterior.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAIZ_DO_ACERVO } from "../lib/ilustracao/acervo";
import { juntar, lerFolha, separar } from "../lib/ilustracao/pagina";
import type { FichaDoAcervo } from "../lib/ilustracao/tipos";

const [chave, termo, nome, outros, ...paginas] = process.argv.slice(2);
const sair = (m: string): never => { console.error(`ERRO: ${m}`); process.exit(1); };
if (!chave || !/^[a-z0-9-]{1,60}$/.test(chave) || !termo || !nome || !paginas.length || paginas.length > 4) sair("uso: <chave> <termo> <nome> <nomes|…> c0.html [c1.html c2.html c3.html]");

const raiz = join(process.cwd(), RAIZ_DO_ACERVO);
let motor = "", hash = "", antes: Set<string> | null = null, ultima: ReturnType<typeof lerFolha> = null;
const folhas = paginas.map((p, i) => {
  const s = separar(readFileSync(p, "utf8")) ?? sair(`${p}: não é uma página da skill`);
  const h = createHash("sha1").update(s.motor).digest("hex").slice(0, 12);
  if (hash && h !== hash) sair(`${p}: o motor é diferente do da camada 0 (outro idioma ou outra versão da skill)`);
  motor = s.motor; hash = h;
  const lida = lerFolha(s.folha) ?? sair(`${p}: os dados não abrem`);
  if (!juntar(s.motor, s.folha)) sair(`${p}: a página não remonta`);
  const ids = new Set(lida.pecas.map((x) => x.id));
  const perdeu = antes ? [...antes].filter((x) => !ids.has(x)) : [];
  if (perdeu.length) sair(`camada ${i}: perdeu peça da anterior (${perdeu.join(", ")})`);
  antes = ids; ultima = lida;
  return s.folha;
});

mkdirSync(join(raiz, chave), { recursive: true });
if (!existsSync(join(raiz, `motor-${hash}.html`))) writeFileSync(join(raiz, `motor-${hash}.html`), motor);
folhas.forEach((f, i) => writeFileSync(join(raiz, chave, `c${i}.json`), JSON.stringify(f)));
const arq = join(raiz, "indice.json");
const indice: FichaDoAcervo[] = existsSync(arq) ? JSON.parse(readFileSync(arq, "utf8")) : [];
const ficha: FichaDoAcervo = { chave, termo, nome, nomes: (outros ?? "").split("|").map((x) => x.trim()).filter(Boolean), camadas: folhas.length, pecas: ultima!.pecas, escrito: ultima!.escrito, motor: hash };
writeFileSync(arq, `${JSON.stringify([...indice.filter((x) => x.chave !== chave), ficha].sort((a, b) => a.chave.localeCompare(b.chave)), null, 1)}\n`);
console.log(`OK: ${chave} no acervo, ${folhas.length} camada(s), ${ficha.pecas.length} peças, motor ${hash} (${Math.round(motor.length / 1024)} KB), folhas ${folhas.map((f) => `${Math.round(f.dados.length / 1024)} KB`).join(" + ")}`);
