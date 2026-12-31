#!/usr/bin/env node
/**
 * scripts/sbom.ts — grava a lista de componentes do software (SBOM, CycloneDX 1.5 em JSON) a partir do package-lock.json.
 * Uso: npx tsx scripts/sbom.ts [--producao] [--saida caminho.json]
 *   sem --saida, o JSON vai para a saída padrão; o resumo (quantos pacotes, licenças, o que veio sem licença) vai para a saída de erro.
 *   --producao deixa de fora as dependências só de desenvolvimento.
 * Não usa rede. A lógica está em lib/vetting/sbom.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resumoDoSbom, sbomDoLock, type Lock } from "../lib/vetting/sbom";

const args = process.argv.slice(2), i = args.indexOf("--saida"), saida = i >= 0 ? args[i + 1] : undefined;
let lock: Lock;
try { lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as Lock; } catch { console.error("✖ sbom: não achei um package-lock.json legível nesta pasta"); process.exit(1); }
const s = sbomDoLock(lock, { quando: new Date().toISOString(), soProducao: args.includes("--producao") });
if ("erro" in s) { console.error(`✖ sbom: ${s.erro}`); process.exit(1); }
const json = `${JSON.stringify(s, null, 2)}\n`, r = resumoDoSbom(s);
if (saida) writeFileSync(saida, json); else process.stdout.write(json);
console.error(`sbom: ${r.total} componentes (${r.producao} de produção, ${r.desenvolvimento} só de desenvolvimento)${saida ? `, gravado em ${saida}` : ""}`);
console.error(`sbom: licenças mais comuns: ${r.licencas.slice(0, 6).map(([l, n]) => `${l} ${n}`).join(", ")}`);
if (r.semLicenca.length) console.error(`sbom: ${r.semLicenca.length} sem licença declarada no lock: ${r.semLicenca.slice(0, 12).join(", ")}${r.semLicenca.length > 12 ? "…" : ""}`);
if (r.semResumo.length) console.error(`sbom: ${r.semResumo.length} sem resumo de integridade: ${r.semResumo.slice(0, 12).join(", ")}`);
