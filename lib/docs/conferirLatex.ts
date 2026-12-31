/**
 * CONFERÊNCIA DE LATEX E BIBTEX (PURO): acha, enquanto a pessoa escreve, o que faria a compilação quebrar ou sair com
 * "??": chave sem par, \begin sem \end, fórmula que não fecha, rótulo repetido, referência a rótulo que não existe,
 * citação sem entrada na bibliografia e entrada de bibliografia repetida ou incompleta.
 * Não compila nada e não conhece os pacotes: é uma triagem pelo texto. O que ela não vê, o compilador ainda pode acusar.
 */
export type Achado = { onde: "tex" | "bib"; linha: number; grave: boolean; texto: string };
export type Conferencia = { achados: Achado[]; contagem: { ambientes: number; rotulos: number; referencias: number; citacoes: number; entradas: number } };
export const MAX_TEXTO = 1_000_000, MAX_ACHADOS = 200;
const LITERAIS = /^(verbatim\*?|lstlisting|minted|Verbatim|comment)$/;

/** tira comentários (% que não é \%) e o miolo dos ambientes literais, sem mexer na contagem de linhas */
export function semComentarios(tex: string): string {
  let literal = "";
  return tex.split("\n").map((l) => {
    if (literal) { if (l.includes(`\\end{${literal}}`)) { const fim = l.slice(l.indexOf(`\\end{${literal}}`)); literal = ""; return fim; } return ""; }
    let s = l; for (let i = 0; i < s.length; i++) { if (s[i] === "\\") { i++; continue; } if (s[i] === "%") { s = s.slice(0, i); break; } }
    const m = /\\begin\{([^}]*)\}/.exec(s); if (m && LITERAIS.test(m[1]) && !s.includes(`\\end{${m[1]}}`)) { literal = m[1]; return s.slice(0, m.index + m[0].length); }
    return s;
  }).join("\n");
}

const chaves = (s: string) => s.split(",").map((k) => k.trim()).filter(Boolean);
const OBRIGATORIOS: Record<string, string[][]> = {
  article: [["author"], ["title"], ["journal", "journaltitle"], ["year", "date"]], book: [["author", "editor"], ["title"], ["publisher"], ["year", "date"]],
  inproceedings: [["author"], ["title"], ["booktitle"], ["year", "date"]], conference: [["author"], ["title"], ["booktitle"], ["year", "date"]], incollection: [["author"], ["title"], ["booktitle"], ["publisher"], ["year", "date"]],
  phdthesis: [["author"], ["title"], ["school", "institution"], ["year", "date"]], mastersthesis: [["author"], ["title"], ["school", "institution"], ["year", "date"]], thesis: [["author"], ["title"], ["school", "institution"], ["year", "date"]],
  techreport: [["author"], ["title"], ["institution"], ["year", "date"]], report: [["author"], ["title"], ["institution"], ["year", "date"]], misc: [["title"]], online: [["title"]], unpublished: [["author"], ["title"]], manual: [["title"]], booklet: [["title"]],
};
const NOME_CAMPO: Record<string, string> = { author: "autor", editor: "organizador", title: "título", journal: "periódico", journaltitle: "periódico", year: "ano", date: "data", publisher: "editora", booktitle: "título do livro ou dos anais", school: "instituição", institution: "instituição" };

export type EntradaBib = { tipo: string; chave: string; linha: number; campos: Record<string, string>; /** false quando a entrada não pôde ser lida até o fim */ inteira: boolean };
/** leitor tolerante de BibTeX: devolve as entradas que conseguiu ler e os problemas de forma */
export function lerBibtex(bib: string): { entradas: EntradaBib[]; achados: Achado[] } {
  const s = bib.slice(0, MAX_TEXTO), entradas: EntradaBib[] = [], achados: Achado[] = [];
  let i = 0, linha = 1;
  const anda = (ate: number) => { for (; i < ate; i++) if (s[i] === "\n") linha++; };
  const pulaBranco = () => { while (i < s.length && /\s/.test(s[i])) { if (s[i] === "\n") linha++; i++; } };
  /** lê um valor entre chaves ou aspas começando em s[i]; devolve null se não fechar */
  const delimitado = (): string | null => {
    const abre = s[i], ini = i + 1; let prof = 0;
    for (let j = i; j < s.length; j++) {
      const c = s[j]; if (c === "\\") { j++; continue; }
      if (c === "{") prof++; else if (c === "}") { prof--; if (abre === "{" && prof === 0) { const v = s.slice(ini, j); anda(j + 1); return v; } }
      else if (c === '"' && abre === '"' && j > i && prof === 0) { const v = s.slice(ini, j); anda(j + 1); return v; }
    }
    return null;
  };
  while (i < s.length) {
    const arroba = s.indexOf("@", i); if (arroba < 0) break; anda(arroba); const l0 = linha;
    const m = /^@([A-Za-z]+)\s*([{(])/.exec(s.slice(i, i + 80)); if (!m) { i++; continue; }
    const tipo = m[1].toLowerCase(); anda(i + m[0].length - 1);
    if (tipo === "comment" || tipo === "preamble" || tipo === "string") { if (s[i] === "{") { if (delimitado() === null) { achados.push({ onde: "bib", linha: l0, grave: true, texto: `O bloco @${tipo} que começa aqui não fecha.` }); break; } } else i++; continue; }
    i++; pulaBranco(); const km = /^[^,\s{}()]*/.exec(s.slice(i, i + 300))!; const chave = km[0]; anda(i + chave.length); pulaBranco();
    const e: EntradaBib = { tipo, chave, linha: l0, campos: {}, inteira: true }; let fechou = false, quebrou = false, campoAberto = false;
    if (!chave) achados.push({ onde: "bib", linha: l0, grave: true, texto: `A entrada @${tipo} não tem chave (o nome usado no \\cite).` });
    while (i < s.length) {
      pulaBranco(); if (s[i] === ",") { i++; continue; } if (s[i] === "}" || s[i] === ")") { i++; fechou = true; break; }
      const fm = /^([A-Za-z][\w:-]*)\s*=\s*/.exec(s.slice(i, i + 200)); if (!fm) { quebrou = true; break; }
      const campo = fm[1].toLowerCase(), lc = linha; anda(i + fm[0].length); let valor = "";
      for (;;) {
        pulaBranco(); if (s[i] === "{" || s[i] === '"') { const v = delimitado(); if (v === null) { achados.push({ onde: "bib", linha: lc, grave: true, texto: `O campo "${campo}" de "${chave}" abre e não fecha.` }); i = s.length; campoAberto = true; break; } valor += v; }
        else { const bm = /^[^\s,#})]*/.exec(s.slice(i, i + 300))!; valor += bm[0]; anda(i + bm[0].length); if (!bm[0]) break; }
        pulaBranco(); if (s[i] === "#") { i++; continue; } break;
      }
      if (campo in e.campos) achados.push({ onde: "bib", linha: lc, grave: false, texto: `"${chave}" tem o campo "${campo}" duas vezes; vale só um.` });
      e.campos[campo] = valor.replace(/\s+/g, " ").trim();
    }
    e.inteira = fechou; if (!fechou && !campoAberto) achados.push({ onde: "bib", linha: l0, grave: true, texto: quebrou ? `A entrada "${chave || tipo}" tem um trecho que não é "campo = valor" perto da linha ${linha}.` : `A entrada "${chave || tipo}" que começa aqui não fecha.` });
    entradas.push(e);
  }
  return { entradas, achados };
}

export function conferirLatex(texBruto: string, bibBruto = ""): Conferencia {
  const achados: Achado[] = [], tex = semComentarios(String(texBruto ?? "").slice(0, MAX_TEXTO));
  const grave = (linha: number, texto: string) => achados.push({ onde: "tex", linha, grave: true, texto }), aviso = (linha: number, texto: string) => achados.push({ onde: "tex", linha, grave: false, texto });
  // 1. chaves, ambientes e fórmulas, numa passada só
  const re = /\\\\|\\(begin|end)\s*\{([^}\n]*)\}|\\[{}$%&#_]|\\\[|\\\]|\\\(|\\\)|\$\$|\$|[{}]|\n[ \t]*\n/g;
  const abertas: number[] = [], ambientes: { nome: string; linha: number }[] = []; let conta = 0, pos = 0, linha = 1, mat: { tipo: string; linha: number } | null = null, m: RegExpExecArray | null;
  const FECHA: Record<string, string> = { "\\[": "\\]", "\\(": "\\)" };
  while ((m = re.exec(tex))) {
    for (; pos < m.index; pos++) if (tex[pos] === "\n") linha++;
    const t = m[0];
    if (m[1] === "begin") { ambientes.push({ nome: m[2].trim(), linha }); conta++; }
    else if (m[1] === "end") {
      const nome = m[2].trim(), k = ambientes.map((a) => a.nome).lastIndexOf(nome);
      if (k < 0) grave(linha, `\\end{${nome}} não tem um \\begin{${nome}} antes.`);
      else { for (const a of ambientes.splice(k + 1)) grave(a.linha, `\\begin{${a.nome}} não foi fechado antes do \\end{${nome}} da linha ${linha}.`); ambientes.pop(); }
    }
    else if (t === "{") abertas.push(linha);
    else if (t === "}") { if (!abertas.pop()) grave(linha, "Há uma chave } fechando sem uma { aberta antes."); }
    else if (t === "$" || t === "$$") { if (mat && (mat.tipo === t || mat.tipo === "$")) mat = mat.tipo === "$" && t === "$$" ? { tipo: "$", linha } : null; else if (!mat) mat = { tipo: t, linha }; else grave(linha, `Há um ${t} dentro da fórmula aberta com ${mat.tipo} na linha ${mat.linha}.`); }
    else if (t === "\\[" || t === "\\(") { if (mat) grave(linha, `${t} aparece dentro da fórmula aberta na linha ${mat.linha}.`); else mat = { tipo: t, linha }; }
    else if (t === "\\]" || t === "\\)") { if (mat && FECHA[mat.tipo] === t) mat = null; else grave(linha, `${t} não tem o ${t === "\\]" ? "\\[" : "\\("} correspondente antes.`); }
    else if (t.startsWith("\n") && mat && (mat.tipo === "$" || mat.tipo === "\\(")) { grave(mat.linha, `A fórmula aberta com ${mat.tipo} nesta linha não fecha no mesmo parágrafo.`); mat = null; }
  }
  for (const l of abertas) grave(l, "A chave { aberta nesta linha não fecha.");
  for (const a of ambientes) grave(a.linha, `\\begin{${a.nome}} não tem \\end{${a.nome}}.`);
  if (mat) grave(mat.linha, `A fórmula aberta com ${mat.tipo} nesta linha não fecha.`);
  // 2. esqueleto do documento (um trecho solto, sem nenhum dos dois, é aceito)
  const temClasse = /\\documentclass\b/.test(tex), temCorpo = /\\begin\s*\{document\}/.test(tex);
  if (temClasse && !temCorpo) grave(1, "Há \\documentclass mas falta \\begin{document}.");
  if (temCorpo && !temClasse) grave(1, "Há \\begin{document} mas falta \\documentclass no começo.");
  // 3. rótulos e referências
  const linhaDe = (i: number) => { let n = 1; for (let k = 0; k < i; k++) if (tex.charCodeAt(k) === 10) n++; return n; };
  const rotulos = new Map<string, number>(), usados = new Set<string>(); let nRef = 0, nCit = 0;
  for (const r of tex.matchAll(/\\label\s*\{([^}\n]*)\}/g)) { const k = r[1].trim(), l = linhaDe(r.index!); if (rotulos.has(k)) grave(l, `O rótulo "${k}" já foi usado na linha ${rotulos.get(k)}; cada \\label precisa de um nome só seu.`); else rotulos.set(k, l); }
  for (const r of tex.matchAll(/\\(?:ref|eqref|autoref|cref|Cref|pageref|nameref|vref)\*?\s*\{([^}\n]*)\}/g)) for (const k of chaves(r[1])) { nRef++; usados.add(k); if (!rotulos.has(k)) grave(linhaDe(r.index!), `A referência "${k}" aponta para um rótulo que não existe; no PDF sairia "??".`); }
  for (const [k, l] of rotulos) if (!usados.has(k) && /^(fig|tab|eq|sec|cap|alg|lst)[:.-]/i.test(k)) aviso(l, `O rótulo "${k}" não é citado em nenhum lugar do texto.`);
  // 4. citações contra a bibliografia
  const citadas = new Map<string, number>(); let citaTudo = false;
  for (const r of tex.matchAll(/\\(?:[A-Za-z]*cite[A-Za-z]*)\*?\s*(?:\[[^\]\n]*\]\s*)*\{([^}\n]*)\}/g)) for (const k of chaves(r[1])) { if (k === "*") { citaTudo = true; continue; } nCit++; if (!citadas.has(k)) citadas.set(k, linhaDe(r.index!)); }
  const noTexto = new Set([...tex.matchAll(/\\bibitem\s*(?:\[[^\]\n]*\])?\s*\{([^}\n]*)\}/g)].map((r) => r[1].trim()));
  const bib = String(bibBruto ?? ""); let entradas: EntradaBib[] = [];
  if (bib.trim()) {
    const lido = lerBibtex(bib); entradas = lido.entradas; achados.push(...lido.achados);
    const vistas = new Map<string, number>();
    for (const e of entradas) {
      if (!e.chave) continue; const kk = e.chave.toLowerCase();
      if (vistas.has(kk)) achados.push({ onde: "bib", linha: e.linha, grave: true, texto: `A chave "${e.chave}" já está na linha ${vistas.get(kk)}; chaves repetidas quebram a bibliografia.` }); else vistas.set(kk, e.linha);
      if (e.inteira) for (const grupo of OBRIGATORIOS[e.tipo] ?? []) if (!grupo.some((c) => e.campos[c])) achados.push({ onde: "bib", linha: e.linha, grave: false, texto: `"${e.chave}" (@${e.tipo}) está sem ${NOME_CAMPO[grupo[0]] ?? grupo[0]}.` });
      if (e.campos.year && !/^\d{4}$/.test(e.campos.year.replace(/[{}]/g, "").trim())) achados.push({ onde: "bib", linha: e.linha, grave: false, texto: `O ano de "${e.chave}" está escrito "${e.campos.year.slice(0, 20)}"; o esperado são quatro algarismos.` });
    }
    for (const [k, l] of citadas) if (!vistas.has(k.toLowerCase()) && !noTexto.has(k)) grave(l, `A citação "${k}" não tem entrada na bibliografia; no PDF sairia "[?]".`);
    if (!citaTudo && citadas.size) for (const e of entradas) if (e.chave && ![...citadas.keys()].some((k) => k.toLowerCase() === e.chave.toLowerCase())) achados.push({ onde: "bib", linha: e.linha, grave: false, texto: `"${e.chave}" está na bibliografia e não é citada no texto.` });
  } else if (noTexto.size) { for (const [k, l] of citadas) if (!noTexto.has(k)) grave(l, `A citação "${k}" não tem \\bibitem correspondente.`); }
  achados.sort((a, b) => (a.onde === b.onde ? a.linha - b.linha || Number(b.grave) - Number(a.grave) : a.onde === "tex" ? -1 : 1));
  return { achados: achados.slice(0, MAX_ACHADOS), contagem: { ambientes: conta, rotulos: rotulos.size, referencias: nRef, citacoes: nCit, entradas: entradas.length } };
}
