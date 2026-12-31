/**
 * OFICINA DE HIPÓTESE (PURO): a pessoa preenche as partes (quem, o fator, com o que compara, o que mede, como mede e
 * para que lado espera) e sai a hipótese escrita, a hipótese nula, o resultado que a derrubaria e os pontos fracos:
 * parte que falta, palavra vaga, dois desfechos numa hipótese só, afirmação que nenhum dado derruba. Quem decide é a
 * pessoa: aqui não há modelo nem busca, só a conferência da forma. Não diz se a hipótese é verdadeira nem se é nova.
 */
export type Direcao = "aumenta" | "diminui" | "difere";
export type Hipotese = { populacao: string; fator: string; comparacao: string; desfecho: string; medida: string; direcao: Direcao };
export type Ponto = { campo: keyof Hipotese | "geral"; grave: boolean; texto: string; conserto: string };

export const NOME_DA_DIRECAO: Record<Direcao, string> = { aumenta: "aumenta", diminui: "diminui", difere: "muda (sem lado definido)" };
const lim = (s: string) => String(s ?? "").replace(/\s+/g, " ").trim().replace(/[.;,]+$/, "").slice(0, 300);
const min = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);
export function limpar(h: Hipotese): Hipotese { return { populacao: lim(h.populacao), fator: lim(h.fator), comparacao: lim(h.comparacao), desfecho: lim(h.desfecho), medida: lim(h.medida), direcao: h.direcao in NOME_DA_DIRECAO ? h.direcao : "difere" }; }

const VAGAS = /\b(melhor(?:a|ar|es|ia)?|pior(?:a|ar|es)?|bo[am]s?|ruim|ruins|qualidade|impact[oa]s?|influ[êe]nci[ao]s?|afet[ao]|efeit[oa]s?|desempenho|efic[áa]cia|efici[êe]ncia|sucesso|bem[- ]estar|significativ[oa]s?|importante|relevante|adequad[oa]s?|satisfat[óo]ri[oa]s?)\b/i;
const FROUXAS = /\b(pode(?:m|ria|riam)?|talvez|às vezes|as vezes|eventualmente|em alguns casos|de alguma forma|tende(?:m)? a|possivelmente|provavelmente)\b/i;
const DOIS = /\s(?:e|ou|além de|bem como)\s|\/|;/i;
const TODOS = /\b(sempre|nunca|tod[oa]s? (?:os|as)?|qualquer|nenhum[a]?)\b/i;

/** as frases: hipótese, nula, pergunta e o que derrubaria. `null` enquanto faltar fator ou desfecho. */
export function montarHipotese(bruta: Hipotese): { hipotese: string; nula: string; pergunta: string; derruba: string } | null {
  const h = limpar(bruta); if (!h.fator || !h.desfecho) return null;
  const quem = h.populacao ? `Em ${min(h.populacao)}, ` : "", contra = h.comparacao ? ` em comparação com ${min(h.comparacao)}` : "", como = h.medida ? `, medido por ${min(h.medida)}` : "";
  const verbo = h.direcao === "aumenta" ? "aumenta" : h.direcao === "diminui" ? "diminui" : "muda";
  const frase = (v: string) => { const f = `${quem}${quem ? min(h.fator) : h.fator} ${v} ${min(h.desfecho)}${contra}${como}.`; return f[0].toUpperCase() + f.slice(1); };
  const lado = h.direcao === "aumenta" ? "maior" : h.direcao === "diminui" ? "menor" : "diferente";
  const oQue = h.medida ? min(h.medida) : min(h.desfecho), ref = h.comparacao ? `com ${min(h.comparacao)}` : "sem o fator";
  return {
    hipotese: frase(verbo), nula: frase("não muda"),
    pergunta: `${quem ? quem[0].toUpperCase() + quem.slice(1) : ""}${quem ? min(h.fator) : h.fator} ${verbo} ${min(h.desfecho)}${contra}?`,
    derruba: h.direcao === "difere" ? `Cai se ${oQue} com ${min(h.fator)} ficar igual ao valor ${ref}, dentro da margem de erro.` : `Cai se ${oQue} com ${min(h.fator)} não for ${lado} do que ${ref}, ou se a diferença couber na margem de erro.`,
  };
}
/** pontos fracos da forma, os graves primeiro */
export function conferirHipotese(bruta: Hipotese): Ponto[] {
  const h = limpar(bruta), p: Ponto[] = [], add = (campo: Ponto["campo"], grave: boolean, texto: string, conserto: string) => p.push({ campo, grave, texto, conserto });
  if (!h.fator) add("fator", true, "Falta o fator: o que você muda ou compara.", "Diga a intervenção, a exposição ou a característica que separa os grupos.");
  if (!h.desfecho) add("desfecho", true, "Falta o desfecho: o que você espera ver mudar.", "Diga uma coisa só, que dê para observar.");
  if (h.fator && h.desfecho && h.fator.toLowerCase() === h.desfecho.toLowerCase()) add("geral", true, "O fator e o desfecho são a mesma coisa.", "A hipótese liga duas coisas diferentes; reescreva uma delas.");
  if (!h.comparacao && h.fator) add("comparacao", true, "Não há com o que comparar.", "Diga o grupo ou a condição de referência (sem o fator, o método atual, antes da mudança). Sem isso não dá para dizer que algo aumentou.");
  if (!h.medida && h.desfecho) add("medida", true, "Não diz como o desfecho é medido.", "Aponte o instrumento ou o número: nota de 0 a 10 na prova X, minutos até dormir, casos por mil habitantes.");
  if (!h.populacao) add("populacao", false, "Não diz em quem ou em quê.", "Delimite: quem, onde e quando. A hipótese vale só para o grupo que você estudar.");
  if (h.desfecho && VAGAS.test(h.desfecho) && !h.medida) add("desfecho", true, `O desfecho usa uma palavra vaga (“${h.desfecho.match(VAGAS)![0]}”) e não há medida que a defina.`, "Troque por algo que duas pessoas mediriam igual, ou preencha a medida.");
  else if (h.desfecho && VAGAS.test(h.desfecho)) add("desfecho", false, `O desfecho usa uma palavra vaga (“${h.desfecho.match(VAGAS)![0]}”).`, "A medida já ajuda; se puder, ponha no próprio desfecho o que é medido.");
  if (h.medida && VAGAS.test(h.medida)) add("medida", false, `A medida ainda é vaga (“${h.medida.match(VAGAS)![0]}”).`, "Diga a escala, a unidade ou o teste usado.");
  if (h.desfecho && DOIS.test(` ${h.desfecho} `)) add("desfecho", false, "Parece haver mais de um desfecho na mesma hipótese.", "Uma hipótese por desfecho: se um sobe e o outro não, você não sabe dizer se ela se confirmou.");
  if (h.fator && DOIS.test(` ${h.fator} `)) add("fator", false, "Parece haver mais de um fator.", "Com dois fatores juntos você não sabe qual deles causou a mudança; separe ou trate como um pacote só, com nome.");
  for (const [campo, v] of [["fator", h.fator], ["desfecho", h.desfecho]] as const) if (FROUXAS.test(v)) add(campo, true, `“${v.match(FROUXAS)![0]}” deixa a hipótese impossível de derrubar.`, "Afirme: aumenta, diminui ou muda. Se o dado vier ao contrário, a hipótese tem de cair.");
  if (h.populacao && TODOS.test(h.populacao)) add("populacao", false, `“${h.populacao.match(TODOS)![0]}” promete mais do que uma amostra consegue mostrar.`, "Delimite o grupo que você de fato vai observar.");
  if (h.direcao === "difere" && h.fator && h.desfecho) add("direcao", false, "A hipótese não diz para que lado.", "Se a teoria ou estudos anteriores apontam um lado, diga; hipótese com lado é mais fácil de derrubar e, por isso, mais informativa.");
  return p.sort((a, b) => Number(b.grave) - Number(a.grave));
}
export function resumoDaHipotese(p: readonly Ponto[]): string {
  const g = p.filter((x) => x.grave).length, l = p.length - g; if (!p.length) return "A forma está completa: dá para testar e dá para derrubar.";
  return `${g ? `${g} ${g === 1 ? "ponto que impede o teste" : "pontos que impedem o teste"}` : "Dá para testar"}${l ? `${g ? " e " : ", com "}${l} ${l === 1 ? "ponto a apertar" : "pontos a apertar"}` : ""}.`;
}
export function hipoteseEmMarkdown(bruta: Hipotese): string {
  const h = limpar(bruta), m = montarHipotese(h), p = conferirHipotese(h), L = ["# Hipótese", ""];
  if (m) L.push(`**Pergunta:** ${m.pergunta}`, "", `**Hipótese:** ${m.hipotese}`, "", `**Hipótese nula:** ${m.nula}`, "", `**O que a derrubaria:** ${m.derruba}`, "");
  L.push("## Partes", "", `- Em quem ou em quê: ${h.populacao || "(falta)"}`, `- Fator: ${h.fator || "(falta)"}`, `- Comparação: ${h.comparacao || "(falta)"}`, `- Desfecho: ${h.desfecho || "(falta)"}`, `- Medida: ${h.medida || "(falta)"}`, `- Lado esperado: ${NOME_DA_DIRECAO[h.direcao]}`, "", "## Conferência da forma", "", resumoDaHipotese(p), "");
  for (const x of p) L.push(`- ${x.grave ? "[impede o teste] " : ""}${x.texto} ${x.conserto}`);
  return `${L.join("\n").trim()}\n`;
}
