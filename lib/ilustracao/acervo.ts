/**
 * lib/ilustracao/acervo — os desenhos prontos, no disco (lib/ilustracao/acervo/): `indice.json` (as fichas),
 * `motor-<hash>.html` (o motor, uma vez) e `<chave>/c<n>.json` (a folha de cada camada). Quem enche é
 * scripts/ilustracao-acervo.ts, a partir das páginas que a skill montou. Só servidor.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { juntar } from "./pagina";
import type { FichaDoAcervo, Folha } from "./tipos";

export const RAIZ_DO_ACERVO = "lib/ilustracao/acervo";
const raiz = () => join(process.cwd(), RAIZ_DO_ACERVO);

let indice: FichaDoAcervo[] | null = null;
const motores = new Map<string, string>();

export function fichasDoAcervo(): FichaDoAcervo[] {
  if (indice) return indice;
  try { const v: unknown = JSON.parse(readFileSync(join(raiz(), "indice.json"), "utf8")); indice = Array.isArray(v) ? (v as FichaDoAcervo[]) : []; } catch { indice = []; }
  return indice;
}

/** a página de uma camada, pronta para o iframe isolado; null = não existe */
export function paginaDoAcervo(chave: string, camada: number, o: { palco?: boolean } = {}): string | null {
  const f = fichasDoAcervo().find((x) => x.chave === chave);
  if (!f || !Number.isInteger(camada) || camada < 0 || camada >= f.camadas || !/^[a-f0-9]{6,40}$/.test(f.motor)) return null;
  try {
    let motor = motores.get(f.motor);
    if (!motor) { motor = readFileSync(join(raiz(), `motor-${f.motor}.html`), "utf8"); motores.set(f.motor, motor); }
    return juntar(motor, JSON.parse(readFileSync(join(raiz(), f.chave, `c${camada}.json`), "utf8")) as Folha, o);
  } catch { return null; }
}
