/**
 * CONFIGURAÇÃO EM CAMADAS COM TRAVAS (PURO): as camadas vêm em ordem, da mais geral para a mais específica:
 *   [global]
 *   modelo = local
 *   !limite = 100        ("!" trava: nenhuma camada abaixo pode mudar)
 *   [equipe]
 *   modelo = claude
 *   limite = 500
 * A camada de baixo sobrepõe a de cima, salvo o que foi travado. Para cada ajuste sai o valor final, a camada de
 * onde veio, quem travou e as tentativas barradas. Só resolve o que foi escrito: não guarda nem aplica nada.
 */
export const MAX_ENTRADA = 200_000, MAX_CAMADAS = 12, MAX_CHAVES = 500;
export type Ajuste = { chave: string; valor: string; origem: string; travadoPor: string | null; sobrepos: { camada: string; valor: string }[]; barradas: { camada: string; valor: string }[] };
export type Resolucao = { camadas: string[]; ajustes: Ajuste[]; erros: string[] };

const limpa = (s: string, n: number) => s.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n);
export function resolverCamadas(texto: string): Resolucao {
  const camadas: string[] = [], erros: string[] = [], mapa = new Map<string, Ajuste>(); let atual: string | null = null;
  String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/).forEach((bruta, i) => {
    const l = bruta.trim(); if (!l || l.startsWith("#") || l.startsWith(";")) return; const sec = l.match(/^\[(.+)\]$/);
    if (sec) { const nome = limpa(sec[1], 40); if (!nome) { erros.push(`Linha ${i + 1}: camada sem nome.`); atual = null; return; } if (camadas.includes(nome)) { erros.push(`Linha ${i + 1}: a camada ${nome} aparece duas vezes; juntei as duas na posição da primeira.`); atual = nome; return; } if (camadas.length >= MAX_CAMADAS) { erros.push(`Linha ${i + 1}: camadas demais; ignorei ${nome}.`); atual = null; return; } camadas.push(nome); atual = nome; return; }
    const par = l.match(/^(!?)\s*([^=]+?)\s*=\s*(.*)$/); if (!par) { erros.push(`Linha ${i + 1}: não entendi. Escreva ajuste = valor.`); return; } if (!atual) { erros.push(`Linha ${i + 1}: o ajuste está fora de uma camada. Comece com [nome da camada].`); return; }
    const trava = par[1] === "!", chave = limpa(par[2], 80), valor = limpa(par[3], 300), a = mapa.get(chave);
    if (!a) { if (mapa.size >= MAX_CHAVES) return; mapa.set(chave, { chave, valor, origem: atual, travadoPor: trava ? atual : null, sobrepos: [], barradas: [] }); return; }
    if (a.travadoPor && a.travadoPor !== atual) { a.barradas.push({ camada: atual, valor }); return; }
    a.sobrepos.push({ camada: a.origem, valor: a.valor }); a.valor = valor; a.origem = atual; if (trava) a.travadoPor = atual;
  });
  return { camadas, ajustes: [...mapa.values()].sort((x, y) => x.chave.localeCompare(y.chave, "pt-BR")), erros };
}
export function resolucaoEmTexto(r: Resolucao): string {
  if (!r.ajustes.length) return "Nenhum ajuste lido.\n"; const b = r.ajustes.reduce((n, a) => n + a.barradas.length, 0);
  return [`${r.ajustes.length} ${r.ajustes.length === 1 ? "ajuste" : "ajustes"} em ${r.camadas.length} ${r.camadas.length === 1 ? "camada" : "camadas"} (${r.camadas.join(" > ")}).${b ? ` ${b} ${b === 1 ? "tentativa barrada" : "tentativas barradas"} por trava.` : ""}`, "",
    ...r.ajustes.map((a) => `${a.chave} = ${a.valor}   (de ${a.origem}${a.travadoPor ? `, travado por ${a.travadoPor}` : ""}${a.barradas.length ? `; barrou ${a.barradas.map((x) => `${x.camada}: ${x.valor}`).join(", ")}` : ""})`), ...(r.erros.length ? ["", "Problemas:", ...r.erros.map((e) => `- ${e}`)] : [])].join("\n") + "\n";
}
