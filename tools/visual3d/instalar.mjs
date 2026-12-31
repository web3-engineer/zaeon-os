/**
 * tools/visual3d/instalar.mjs — põe no site uma cena 3D já montada pelo raea.
 *
 *     raea page tools/visual3d/cenas/<cena>.tsx <pasta>      (monta: só empacota, não precisa de placa de vídeo)
 *     node tools/visual3d/instalar.mjs <slug> <pasta> [capa.png]
 *
 * O que sai, em public/visual3d/:
 *   motor/<whole-hash>/…           o motor do raea (igual para todas as cenas; copiado uma vez por versão)
 *   cenas/<slug>/film.json         a cena (o `engine` passa a apontar para ../../motor/<whole-hash>/)
 *   cenas/<slug>/site.js           o tocador que o raea gera
 *   cenas/<slug>/index.html        o palco da Zaeon (tools/visual3d/palco.html)
 *   cenas/<slug>/capa.png          a imagem de quem não consegue abrir o 3D e do link compartilhado
 *
 * Depois disso, a cena só aparece no site quando ganha uma ficha em lib/visual3d/acervo.ts.
 * Nada aqui roda o raea nem baixa coisa alguma: só copia arquivos que já estão no disco.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(AQUI, "../../public/visual3d");

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MOTOR = /^engine\/(whole-[a-f0-9]{8,40})\/$/;

/** a cena do raea com o endereço do motor trocado para o do site; estoura se o arquivo não for o esperado */
export function cenaParaOSite(texto) {
  const cena = JSON.parse(texto);
  const m = MOTOR.exec(String(cena?.engine ?? ""));
  if (!m || !Array.isArray(cena.names) || typeof cena.film !== "object" || cena.film === null) throw new Error("film.json não é uma página do raea");
  if (cena.files && Object.keys(cena.files).length) throw new Error("a cena traz arquivos próprios (modelos, sons): este instalador ainda não os copia");
  return { motor: m[1], texto: JSON.stringify({ ...cena, engine: `../../motor/${m[1]}/` }) };
}

export function instalar(slug, pasta, capa) {
  if (!SLUG.test(slug)) throw new Error(`slug inválido: ${slug}`);
  const { motor, texto } = cenaParaOSite(readFileSync(join(pasta, "film.json"), "utf8"));
  const doMotor = join(SITE, "motor", motor);
  if (!existsSync(doMotor)) {
    const origem = join(pasta, "engine", motor);
    const arquivos = readdirSync(origem).filter((a) => /^[a-z0-9-]+\.(js|wasm)$/.test(a));
    mkdirSync(doMotor, { recursive: true });
    for (const a of arquivos) cpSync(join(origem, a), join(doMotor, a));
  }
  const daCena = join(SITE, "cenas", slug);
  mkdirSync(daCena, { recursive: true });
  writeFileSync(join(daCena, "film.json"), texto);
  cpSync(join(pasta, "site.js"), join(daCena, "site.js"));
  cpSync(join(AQUI, "palco.html"), join(daCena, "index.html"));
  if (capa) cpSync(capa, join(daCena, "capa.png"));
  return { motor, pasta: daCena };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [slug, pasta, capa] = process.argv.slice(2);
  if (!slug || !pasta) { console.error("uso: node tools/visual3d/instalar.mjs <slug> <pasta da página do raea> [capa.png]"); process.exit(2); }
  const r = instalar(slug, resolve(pasta), capa ? resolve(capa) : undefined);
  console.log(`instalada em ${r.pasta} (motor ${r.motor})`);
}
