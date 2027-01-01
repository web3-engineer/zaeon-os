/**
 * PACOTE DA PESQUISA: o caderno (lib/docs/cadernoDaPesquisa) vira uma pasta que outro agente, ou outra pessoa, lê sem
 * precisar da conversa: uma página por afirmação (o achado, a evidência que o sustenta e a pergunta que responde),
 * uma por experimento (o que foi feito e o que saiu dele), a trilha na ordem em que as notas foram escritas, as
 * perguntas, leituras, decisões e revisões, e um `pacote.json` com tudo e as ligações. As páginas se ligam por links
 * relativos. `arquivosDoPacote` é pura; `pacoteDaPesquisaZip` fecha o ZIP (jszip, carregado só na hora).
 * Só empacota o que a pessoa escreveu: não lê artigo nem repositório, e não julga se a evidência basta.
 */
import { MARCA, NOME_TIPO, type Caderno, type Nota, type Tipo } from "./cadernoDaPesquisa";

export type ArquivosDoPacote = Record<string, string>;
const PASTA: Partial<Record<Tipo, string>> = { A: "afirmacoes", E: "experimentos" };
const PAGINA: Partial<Record<Tipo, string>> = { P: "perguntas.md", L: "leituras.md", D: "decisoes.md", R: "revisoes.md" };
const md = (s: string) => s.replace(/[\u0000-\u001f]+/g, " ").replace(/([\\`*_[\]<>|#])/g, "\\$1");
/** caminho de uma nota dentro do pacote, a partir da raiz */
export const caminhoDaNota = (id: string): string => { const t = id[0] as Tipo; return PASTA[t] ? `${PASTA[t]}/${id}.md` : `${PAGINA[t]}#${id.toLowerCase()}`; };
const link = (id: string, de: "raiz" | "pasta") => `[${id}](${de === "pasta" ? "../" : ""}${caminhoDaNota(id)})`;

export function arquivosDoPacote(c: Caderno, o: { titulo?: string; agora?: Date } = {}): ArquivosDoPacote {
  if (!c.notas.length) return {};
  const titulo = String(o.titulo ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 120) || "Pesquisa sem título", dia = (o.agora ?? new Date()).toISOString().slice(0, 10);
  const porId = new Map(c.notas.map((n) => [n.id, n])), de = (t: Tipo) => c.notas.filter((n) => n.tipo === t), a: ArquivosDoPacote = {};
  const lista = (ids: string[], onde: "raiz" | "pasta") => ids.map((id) => `- ${link(id, onde)}: ${md(porId.get(id)?.texto ?? "") || "(vazia)"}`);
  const lado = (n: Nota, ts: Tipo[], l: "cita" | "citadaPor") => n[l].filter((id) => ts.includes(id[0] as Tipo));
  const solto = (id: string) => c.avisos.filter((v) => v.id === id).map((v) => `- ${md(v.texto)}`);
  const bloco = (titulo: string, linhas: string[], vazio?: string) => (linhas.length ? [`## ${titulo}`, "", ...linhas, ""] : vazio ? [`## ${titulo}`, "", vazio, ""] : []);

  for (const n of de("A")) { const ev = lado(n, ["E", "L"], "cita");
    a[caminhoDaNota(n.id)] = [`# ${n.id}: afirmação`, "", md(n.texto) || "(vazia)", "", `Situação: ${ev.length ? "com evidência ligada" : "sem evidência ligada"}.`, "",
      ...bloco("Evidência", lista(ev, "pasta"), "Nenhuma nota de experimento ou de leitura foi ligada a esta afirmação."), ...bloco("Responde a", lista(lado(n, ["P"], "cita"), "pasta")),
      ...bloco("Outras ligações", lista([...lado(n, ["A", "D", "R"], "cita"), ...n.citadaPor], "pasta")), ...bloco("O que ficou solto", solto(n.id)), "[Voltar ao início](../LEIA-ME.md)", ""].join("\n"); }
  for (const n of de("E")) a[caminhoDaNota(n.id)] = [`# ${n.id}: experimento`, "", md(n.texto) || "(vazia)", "",
    ...bloco("O que saiu dele", lista(lado(n, ["A"], "citadaPor"), "pasta"), "Nenhuma afirmação cita este experimento ainda."), ...bloco("De onde veio", lista(n.cita, "pasta")),
    ...bloco("Também citado por", lista(n.citadaPor.filter((id) => id[0] !== "A"), "pasta")), ...bloco("O que ficou solto", solto(n.id)), "[Voltar ao início](../LEIA-ME.md)", ""].join("\n");
  for (const t of ["P", "L", "D", "R"] as Tipo[]) { const ns = de(t); if (!ns.length) continue;
    a[PAGINA[t]!] = [`# ${NOME_TIPO[t]}`, "", ...ns.flatMap((n) => [`## ${n.id}`, "", md(n.texto) || "(vazia)", "", ...(n.cita.length ? [`Liga a: ${n.cita.map((id) => link(id, "raiz")).join(", ")}`, ""] : []), ...(n.citadaPor.length ? [`Citada por: ${n.citadaPor.map((id) => link(id, "raiz")).join(", ")}`, ""] : []), ...solto(n.id), ...(solto(n.id).length ? [""] : [])]), "[Voltar ao início](LEIA-ME.md)", ""].join("\n"); }
  a["trilha.md"] = ["# Trilha", "", "As notas na ordem em que foram escritas.", "", ...[...c.notas].sort((x, y) => x.linha - y.linha).map((n, i) => `${i + 1}. ${MARCA[n.tipo]} ${link(n.id, "raiz")}: ${md(n.texto) || "(vazia)"}`), "", "[Voltar ao início](LEIA-ME.md)", ""].join("\n");

  const afirm = de("A"), comEv = afirm.filter((n) => lado(n, ["E", "L"], "cita").length).length, n1 = (q: number, um: string, mais: string) => `${q} ${q === 1 ? um : mais}`;
  a["LEIA-ME.md"] = [`# ${md(titulo)}`, "", `Pacote da pesquisa, montado em ${dia} na Zaeon a partir do caderno de quem pesquisou. ${n1(c.notas.length, "nota", "notas")}; ${afirm.length ? `${comEv} de ${n1(afirm.length, "afirmação", "afirmações")} com evidência ligada` : "nenhuma afirmação registrada"}.`, "",
    "Cada página liga às outras. Para outro programa ler, use o `pacote.json`.", "",
    ...bloco("Afirmações", afirm.map((n) => `- ${link(n.id, "raiz")}: ${md(n.texto) || "(vazia)"}${lado(n, ["E", "L"], "cita").length ? "" : " (sem evidência ligada)"}`)), ...bloco("Experimentos", lista(de("E").map((n) => n.id), "raiz")),
    ...bloco("O resto", [...(["P", "L", "D", "R"] as Tipo[]).filter((t) => de(t).length).map((t) => `- [${NOME_TIPO[t]}](${PAGINA[t]}) (${de(t).length})`), "- [Trilha](trilha.md): as notas na ordem em que foram escritas"]),
    ...bloco("O que ficou solto", c.avisos.map((v) => `- ${md(v.texto)}`), "Nada: cada afirmação tem evidência, cada pergunta tem resposta e cada decisão tem motivo."),
    "O pacote só organiza o que foi escrito no caderno. Ele não confere se a evidência basta para a afirmação.", ""].join("\n");
  a["pacote.json"] = JSON.stringify({ tipo: "zaeon-pacote-da-pesquisa", versao: 1, titulo, montadoEm: dia,
    notas: c.notas.map((n) => ({ id: n.id, tipo: MARCA[n.tipo], texto: n.texto, arquivo: caminhoDaNota(n.id), cita: n.cita, citadaPor: n.citadaPor })),
    ligacoes: c.notas.flatMap((n) => n.cita.map((para) => ({ de: n.id, para }))), afirmacoes: afirm.map((n) => ({ id: n.id, evidencia: lado(n, ["E", "L"], "cita"), responde: lado(n, ["P"], "cita") })), solto: c.avisos.map((v) => ({ id: v.id ?? null, texto: v.texto })) }, null, 1);
  return a;
}

export async function pacoteDaPesquisaZip(c: Caderno, o: { titulo?: string; agora?: Date } = {}): Promise<Blob | null> {
  const arquivos = arquivosDoPacote(c, o), nomes = Object.keys(arquivos).sort(); if (!nomes.length) return null;
  const JSZip = (await import("jszip")).default, zip = new JSZip(), date = o.agora ?? new Date();
  for (const n of nomes) zip.file(n, arquivos[n], { date });
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
