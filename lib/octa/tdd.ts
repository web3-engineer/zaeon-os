/** EVIDÊNCIA DE TESTE PRIMEIRO (PURO): o agente de código registra cada rodada de teste e o que mudou entre elas. Daqui sai o
 *  veredito: houve vermelho (teste falhando pelo motivo certo), depois verde (passando), e o verde continuou depois de arrumar?
 *  Lê a saída do vitest, jest, pytest ou go test para tirar os números; saída que não reconhece vira "sem leitura". */
export type Rodada = { passaram: number; falharam: number; cobertura?: number | null };
export type Passo = { quando: string; mudou: "teste" | "codigo" | "arrumacao" | "nada"; rodada: Rodada | null };
export type Fase = "vermelho" | "verde" | "arrumado";
export type Veredito = { fases: Fase[]; completo: boolean; faltou: string[]; cobertura: number | null; frase: string };

export function lerSaidaDeTeste(saida: string): Rodada | null {
  const s = saida.replace(/\u001b\[[0-9;]*m/g, "");
  const num = (re: RegExp) => { const m = re.exec(s); return m ? Number(m[1]) : null; };
  let passaram: number | null = null, falharam: number | null = null;
  const vit = /^\s*Tests\s+(.*)$/m.exec(s);
  if (vit) { passaram = Number(/(\d+) passed/.exec(vit[1])?.[1] ?? 0); falharam = Number(/(\d+) failed/.exec(vit[1])?.[1] ?? 0); }
  else if (/^Tests:\s/m.test(s)) { const l = /^Tests:\s+(.*)$/m.exec(s)![1]; passaram = Number(/(\d+) passed/.exec(l)?.[1] ?? 0); falharam = Number(/(\d+) failed/.exec(l)?.[1] ?? 0); }
  else if (/=+ .*\b(passed|failed|error)\b.* in [\d.]+s/.test(s)) { passaram = num(/(\d+) passed/) ?? 0; falharam = (num(/(\d+) failed/) ?? 0) + (num(/(\d+) errors?\b/) ?? 0); }
  else if (/^(ok|FAIL|---\s(PASS|FAIL))\b/m.test(s)) { passaram = (s.match(/^\s*--- PASS/gm) ?? s.match(/^ok\s/gm) ?? []).length; falharam = (s.match(/^\s*--- FAIL/gm) ?? s.match(/^FAIL\s/gm) ?? []).length; }
  if (passaram === null || falharam === null) return null;
  const cob = num(/All files\s*\|\s*([\d.]+)/) ?? num(/^TOTAL\s.*?(\d+)%\s*$/m) ?? num(/coverage:\s*([\d.]+)%/);
  return { passaram, falharam, cobertura: cob };
}
export function vereditoTdd(passos: readonly Passo[], o: { coberturaMinima?: number } = {}): Veredito {
  const fases: Fase[] = [], faltou: string[] = []; let cobertura: number | null = null, iVermelho = -1, iVerde = -1;
  passos.forEach((p, i) => { if (!p.rodada) return; if (p.rodada.cobertura != null) cobertura = p.rodada.cobertura; if (iVermelho < 0 && p.rodada.falharam > 0 && p.mudou === "teste") iVermelho = i; else if (iVermelho >= 0 && iVerde < 0 && p.rodada.falharam === 0 && p.rodada.passaram > 0 && p.mudou === "codigo") iVerde = i; });
  if (iVermelho >= 0) fases.push("vermelho"); else faltou.push("um teste novo falhando antes do código");
  if (iVerde >= 0) fases.push("verde"); else faltou.push("o teste passando depois de mexer no código");
  const depois = passos.slice(iVerde + 1).filter((p) => p.mudou === "arrumacao" && p.rodada);
  if (iVerde >= 0 && depois.length) { if (depois.every((p) => p.rodada!.falharam === 0)) fases.push("arrumado"); else faltou.push("os testes continuarem passando depois da arrumação"); }
  const min = o.coberturaMinima;
  if (min != null && (cobertura === null || cobertura < min)) faltou.push(cobertura === null ? "a medida de cobertura" : `cobertura de ${min}% (está em ${cobertura}%)`);
  const completo = fases.includes("vermelho") && fases.includes("verde") && !faltou.length;
  return { fases, completo, faltou, cobertura, frase: completo ? `Teste primeiro cumprido: ${fases.join(", ")}${cobertura !== null ? `, cobertura de ${cobertura}%` : ""}.` : `Faltou: ${faltou.join("; ")}.` };
}
