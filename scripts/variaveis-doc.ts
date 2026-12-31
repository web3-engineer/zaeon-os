#!/usr/bin/env node
/** scripts/variaveis-doc.ts — regrava docs/VARIAVEIS_DE_AMBIENTE.md a partir do .env.example (lib/agent/documentarVariaveis). Uso: npm run docs:env */
import { readFileSync, writeFileSync } from "node:fs";
import { lerModeloParaDoc, variaveisEmMarkdown } from "../lib/agent/documentarVariaveis";

const vars = lerModeloParaDoc(readFileSync(".env.example", "utf8"));
writeFileSync("docs/VARIAVEIS_DE_AMBIENTE.md", variaveisEmMarkdown(vars));
console.error(`docs/VARIAVEIS_DE_AMBIENTE.md: ${vars.length} variáveis, ${vars.filter((v) => !v.nota && !v.grupoDe).length} sem comentário no modelo`);
