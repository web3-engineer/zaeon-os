/**
 * lib/estudo/gerador/area — a ÁREA do assunto de uma lição, pelas palavras: decide que visual combina com ela e o que a
 * escrita precisa ter. Não é o domínio do estudo (esse continua um dos 6 de ./tipos): um estudo "geral" pode ser de física,
 * e um de "código" pode ser de engenharia reversa. PURA.
 */
export type Area = "corpo" | "quimica" | "matematica" | "fisica" | "codigo" | "reversa" | "maquinas" | "geral";

const PALAVRAS: [Exclude<Area, "geral">, RegExp][] = [
  // a reversa vem antes do código: as palavras dela são mais específicas
  ["reversa", /\b(engenharia reversa|reversao|reverse engineering|ghidra|ida pro|radare2?|rizin|binwalk|frida|desmont\w+|disassembl\w+|descompil\w+|decompil\w+|malware|crackme|firmware|binarios?|shellcode|ofusca\w+)\b/g],
  ["matematica", /\b(matematica|calculo (i+|1|2|3|diferencial|integral)|algebra|geometria|trigonometria|derivad\w+|integra(l|is)|limites?|funca?o(es)? (afim|quadratica|exponencial|logaritmica)|equaca?o(es)?|matriz(es)?|vetor(es)?|probabilidade|estatistica|teorema|logaritmo\w*|polinomio\w*)\b/g],
  ["fisica", /\b(fisica|mecanica|cinematica|dinamica|newton|movimento|velocidade|aceleracao|forca|energia|termodinamica|eletromagnetismo|eletricidade|circuitos?|ondas?|optica|gravitacao|pendulo|oscila\w+|relatividade|quantica|fluidos?)\b/g],
  ["quimica", /\b(quimica|bioquimica|molecula\w*|atomo\w*|ligaca?o(es)? (quimicas?|covalent\w+|ionicas?)|reaca?o(es)?|acidos?|bases?|organica|farmacologia|farmaco\w*|enzima\w*|proteina\w*|aminoacido\w*|estequiometria)\b/g],
  ["corpo", /\b(anatomia|fisiologia|corpo humano|ossos?|cranio|coluna|musculos?|coracao|cerebro|encefalo|pulma?o(es)?|rins?|figado|neuro\w+|cardio\w+|ortopedia|sistema (nervoso|digestivo|digestorio|respiratorio|esqueletico|muscular|urinario|circulatorio))\b/g],
  ["maquinas", /\b(maquinas?|motor(es)?|engrenage\w+|mecanismo\w*|pecas?|usinagem|cad|impressao 3d|estrutura metalica|rolamento\w*|parafuso\w*|turbina\w*|robo(s|tica)?)\b/g],
  ["codigo", /\b(codigo|programa\w+|python|javascript|typescript|react|api|algoritmo\w*|software|banco de dados|sql|backend|frontend|rust|solana|smart contract\w*|recurs\w+|estruturas? de dados|git|compilador\w*)\b/g],
];
const liso = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** a área com mais palavras; o título da LIÇÃO vale mais que o do estudo; nada = "geral" */
export function areaDaLicao(licao: string, estudo = ""): Area {
  let melhor: Area = "geral", max = 0;
  for (const [area, re] of PALAVRAS) {
    const n = 2 * (liso(licao).match(re)?.length ?? 0) + (liso(estudo).match(re)?.length ?? 0);
    if (n > max) { melhor = area; max = n; }
  }
  return melhor;
}

/** o que a escrita da lição precisa ter em cada área (vai junto do prompt do domínio) */
export const ESCRITA_DA_AREA: Partial<Record<Area, string>> = {
  matematica: "Assunto de MATEMÁTICA: escreva as contas em LaTeX ($…$ e $$…$$), sem pular passo; diga a intuição geométrica antes da fórmula; no exemplo resolvido, confira o resultado no fim.",
  fisica: "Assunto de FÍSICA: diga o fenômeno antes da fórmula; escreva as contas em LaTeX com as unidades do SI; diga o que acontece quando cada grandeza cresce; no exemplo resolvido, confira a unidade e a ordem de grandeza.",
  quimica: "Assunto de QUÍMICA: cite as substâncias pelo nome; ligue a forma da molécula ao que ela faz; equações balanceadas em LaTeX.",
  reversa: "Assunto de ENGENHARIA REVERSA: a lição é PRÁTICA e gira em torno do objetivo final. Mostre o caminho nas ferramentas (Ghidra em primeiro lugar; strings, file, objdump, binwalk, GDB ou Frida quando couber): o que abrir, onde clicar, o que procurar, como confirmar. " +
    "Separe sempre o que foi OBSERVADO do que é SUPOSIÇÃO. Os exemplos usam programa próprio, crackme de estudo ou software com autorização; nunca ensine a burlar licença, DRM, anti-cheat ou autenticação de terceiros.",
};
