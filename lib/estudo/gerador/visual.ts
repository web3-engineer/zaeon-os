/**
 * lib/estudo/gerador/visual — O QUE A LIÇÃO MOSTRA (regra do dono, 24/12/2026: toda lição mostra; o visual acompanha o que
 * está sendo dito e perguntado do lado esquerdo). Depois do texto e do quiz prontos, a IA ESCOLHE: para cada pergunta e
 * cada parte importante, que visual explica aquilo. Ela só escolhe; o visual vem de fonte conferida:
 *
 *   ilustração → o acervo de desenhos em corte (lib/ilustracao; só com ESTUDO_ILUSTRAR=1) · montagem → a bancada de eletrônica
 *   (lib/montagem; só com ESTUDO_MONTAGEM=1 e em lição que monta um circuito com placa) · cena → o modelo 3D sob medida
 *   (./visual3d; só com ESTUDO_VISUAL3D=1: o modelo escreve a descrição, o parser fechado confere, o visor desenha) · anatomia → o atlas · molécula → o PubChem · peça → o kernel CAD · gráfico, simulação, geometria e conta → os
 *   validadores do chat (parser fechado) · código em passos → linhas que existem · fluxo e linha do tempo → o diagrama é
 *   MONTADO aqui a partir das caixas (o modelo não escreve a sintaxe, então ele sempre abre).
 *
 * Depois da fonte vêm duas travas: o que está escrito no visual não pode entregar a resposta (regra fixa, `entregaResposta`;
 * num 3D o nome some e ele fica), e uma REVISÃO confere se o que ele diz está certo. O que não passa volta uma vez para o
 * modelo com o motivo. No fim sempre há pelo menos um: o desenho da própria lição, o modelo 3D do assunto
 * (com ESTUDO_VISUAL3D=1) ou, na falta dos dois, o mapa das partes dela. Na engenharia reversa o visual é detalhe: no máximo 2, só fluxo e código.
 */
import type { GenJson } from "@/lib/map/gatekeeper";
import { validarMermaid } from "@/lib/chat/diagrama";
import { parseGrafico, amostrar } from "@/lib/chat/grafico";
import { ehGraficoDeDados } from "@/lib/chat/graficoDados";
import { parseGeometria } from "@/lib/chat/geometria";
import { parsePassos } from "@/lib/chat/passos";
import { parseSimulacao } from "@/lib/chat/simulacao";
import { parseCodigoPassos } from "@/lib/chat/codigoPassos";
import { nomeDoAtlasEmPortugues } from "@/lib/anatomia/nomeNaTela";
import { liso, temTrecho } from "@/lib/estudo/passos";
import { secoesDoMarkdown } from "@/lib/estudo/secoes";
import type { RefArquivo, TipoArquivo } from "@/lib/estudo/tipos";
import type { Area } from "./area";
import { METODO_DE_ESCOLHA } from "@/lib/ilustracao/metodo";
import type { DadosDaIlustracao, Momento, PecaDoDesenho } from "@/lib/ilustracao/tipos";
import { catalogoParaOPedido } from "@/lib/montagem/catalogo";
import type { DadosDaMontagem, PassoDaMontagem } from "@/lib/montagem/tipos";
import { falaDeMontagem, montagemLigada, validarMontagem } from "@/lib/montagem/validar";
import type { Quiz } from "./didatica";
import type { Cena3D } from "@/lib/visual3d/cena";

export type VisualPronto = { nome: string; tipo: TipoArquivo; conteudo?: string; ref: RefArquivo };
type Achado = { ok: true; conteudo?: string; studio?: string; /** o nome que aparece na tela */ naTela?: string; /** o mesmo 3D sem dizer o nome */ semNome?: string; /** o que é, para não repetir */ id?: string } | { ok: false; motivo: string };
/** de onde vem o que não é desenhado aqui; sem `peca` (servidor sem o kernel CAD) o tipo nem é oferecido */
export type FontesDeVisual = {
  anatomia?: (termo: string, nome: string, explica: string) => Promise<Achado>;
  /** as estruturas citadas na lição que o atlas tem mesmo, da mais citada para a menos */
  noAtlas?: (texto: string, titulo: string) => { termo: string; nome: string; trecho: string }[];
  molecula?: (termo: string, nome: string) => Promise<Achado>;
  peca?: (descricao: string) => Promise<Achado>;
  /** os desenhos do acervo de que a lição fala mesmo (no título, ou citados várias vezes), do mais citado para o menos */
  noAcervo?: (texto: string, titulo: string) => { termo: string; nome: string; pecas: PecaDoDesenho[] }[];
  /** o desenho em camadas do acervo; sem isto (ESTUDO_ILUSTRAR desligada, acervo vazio) o tipo nem é oferecido */
  ilustracao?: (termo: string, nome: string) => Promise<{ ok: true; dados: DadosDaIlustracao } | { ok: false; motivo: string }>;
  /** a bancada de eletrônica (lib/montagem) está ligada (ESTUDO_MONTAGEM=1); sem isto o tipo nem é oferecido */
  montagem?: boolean;
  /** o modelo 3D sob medida (./visual3d, só com ESTUDO_VISUAL3D=1): o modelo forte escreve a descrição da cena e o visor
   *  único a desenha no painel. null = não ficou pronta. Sem isto o tipo nem é oferecido. Uma por lição (leva minutos) */
  cena?: (a: { oQue: string; partes: string[]; licao: string; estudo: string; texto: string }) => Promise<Cena3D | null>;
};

const TIPOS = ["ilustracao", "montagem", "anatomia", "molecula", "peca", "cena", "grafico", "simulacao", "geometria", "conta", "codigo", "fluxo", "linha"] as const;
export type TipoVisual = (typeof TIPOS)[number];
export const MAX_VISUAIS = 6, MAX_NA_REVERSA = 2;

/** o que vem pronto de uma fonte (o modelo só escolhe): não passa pela revisão do que o modelo escreveu */
const DA_FONTE: readonly TipoVisual[] = ["ilustracao", "anatomia", "molecula", "peca"];
const COMO: Record<TipoVisual, string> = {
  ilustracao: `ilustracao (o desenho em corte de uma coisa do acervo: abre, fecha e vai para a peça de que a lição fala em cada ponto, e fica mais detalhado conforme a lição avança; o MELHOR quando a lição é sobre a coisa): {"tipo":"ilustracao","termo":"<o termo do acervo, em INGLÊS, como listado>","nome":"<em português>","explica":"<1 frase do que olhar>","momentos":[{"trecho":"<de 5 a 12 palavras seguidas COPIADAS da lição>","peca":"<id da peça em foco>","fechado":false}]} (de 2 a 6 momentos, na ordem da lição; "peca" só com os ids listados no acervo; "fechado":true mostra a coisa por fora; nas perguntas os nomes somem sozinhos)`,
  montagem: `montagem (a bancada de eletrônica: as peças de verdade e os fios entre os pinos; o MELHOR quando a lição monta um circuito com placa): {"tipo":"montagem","pecas":[{"id":"uno","tipo":"arduino-uno"},{"id":"r1","tipo":"resistor","valor":220},{"id":"led1","tipo":"led","cor":"vermelho","nome":"LED vermelho"}],"ligacoes":[{"de":"uno:13","para":"r1:1"},{"de":"r1:2","para":"led1:A"},{"de":"led1:C","para":"uno:GND.1"}],"explica":"<1 frase do que olhar>","passos":[{"trecho":"<de 5 a 12 palavras seguidas COPIADAS da lição>","pecas":["r1","led1"]}]} (de 2 a 10 peças, SÓ do catálogo listado e com os pinos escritos como nele; uma placa só; toda peça ligada; exatamente o circuito que a lição descreve, sem peça a mais; "passos" diz que peças acender em cada ponto da lição)`,
  anatomia: `anatomia (3D do corpo humano; o atlas é de adulto masculino e não tem célula, tecido nem feto): {"tipo":"anatomia","termo":"<nome anatômico em INGLÊS, a menor estrutura que mostra o assunto: mitral valve, femur, left ventricle>","nome":"<o nome em português>","explica":"<1 frase do que olhar>"}`,
  molecula: `molecula (3D da substância real): {"tipo":"molecula","termo":"<nome da substância em INGLÊS, como no PubChem: caffeine>","nome":"<em português>"}`,
  peca: `peca (3D de uma peça mecânica simples, construída com medidas): {"tipo":"peca","termo":"<o que é a peça, com as medidas principais em mm>"}`,
  cena: `cena (um modelo 3D feito SOB MEDIDA da coisa de que a lição fala: a pessoa gira, abre por dentro e toca em cada parte para ler o que ela é): {"tipo":"cena","termo":"<o que modelar, em português e bem específico: flor de angiosperma em corte>","partes":["<de 4 a 10 partes que a lição cita, com o nome que ela usa>"]}`,
  grafico: `grafico (funções de x, pontos e formas): {"tipo":"grafico","dados":{"funcoes":[{"expr":"x^2-4","rotulo":"f(x)"}],"x":[-5,5],"pontos":[{"x":2,"y":0,"rotulo":"raiz"}],"formas":[{"tipo":"vetor","de":[0,0],"ate":[2,1],"rotulo":"v"}]}} (formas: poligono com "pontos", circulo com "centro" e "raio", segmento, vetor)`,
  simulacao: `simulacao (a curva muda quando a pessoa mexe nos controles; o MELHOR para física e para "o que acontece se…"): {"tipo":"simulacao","dados":{"x":{"rotulo":"Tempo","unidade":"s","faixa":[0,4]},"y":{"rotulo":"Altura","unidade":"m"},"parametros":[{"nome":"v","rotulo":"Velocidade inicial","unidade":"m/s","min":5,"max":30,"valor":20}],"curvas":[{"expr":"v*x - 9.8*x^2/2","rotulo":"Altura"}]}} (a variável do eixo é sempre x; de 1 a 4 parâmetros com nome de letra minúscula, nunca x, e ou pi; ângulos em radianos; de 1 a 3 curvas)`,
  geometria: `geometria (construção que a pessoa arrasta): {"tipo":"geometria","dados":[{"nome":"A","tipo":"point","pais":[0,0],"papel":"vértice"},{"nome":"B","tipo":"point","pais":[4,0],"papel":"vértice"},{"nome":"r","tipo":"segment","pais":["A","B"],"papel":"base"}]} (tipos: point, segment, line, midpoint, perpendicular [reta, ponto], parallel [reta, ponto], bisector [A, vértice, B], intersection, circle [centro, ponto], polygon)`,
  conta: `conta (a resolução passo a passo em LaTeX): {"tipo":"conta","dados":[{"passo":1,"latex":"x^2 = 4","explicacao":"isole o quadrado"}]}`,
  codigo: `codigo (um trecho curto aceso parte por parte; serve também para assembly e pseudocódigo do Ghidra): {"tipo":"codigo","dados":{"lang":"python","codigo":"linha 1\\nlinha 2","passos":[{"linhas":[1,2],"explica":"…"}]}} (até 30 linhas, de 2 a 6 passos)`,
  fluxo: `fluxo (caixas e setas: processo, causa, arquitetura, relações): {"tipo":"fluxo","nos":[{"id":"a","texto":"Receptor"}],"ligacoes":[{"de":"a","para":"b","texto":"sinal"}]} (de 3 a 10 caixas, textos de até 6 palavras)`,
  linha: `linha (linha do tempo): {"tipo":"linha","eventos":[{"quando":"1687","texto":"Principia"}]} (de 3 a 8 eventos, só com datas que estão na lição)`,
};
/** o que a área pede primeiro; os outros tipos continuam valendo */
const PREFERE: Record<Area, TipoVisual[]> = {
  corpo: ["ilustracao", "anatomia", "cena", "fluxo", "molecula"], quimica: ["molecula", "simulacao", "fluxo"], matematica: ["grafico", "geometria", "simulacao", "conta"],
  fisica: ["simulacao", "grafico", "conta"], codigo: ["codigo", "fluxo"], reversa: ["fluxo", "codigo"], maquinas: ["ilustracao", "peca", "cena", "fluxo", "simulacao"],
  geral: ["ilustracao", "cena", "fluxo", "linha", "anatomia", "molecula"],
};
/** o que a lição da área TEM de mostrar, quando a fonte existe: a forma de verdade, ou algo que se mexe */
const MOSTRA: Partial<Record<Area, { tipos: TipoVisual[]; o: string }>> = {
  corpo: { tipos: ["anatomia", "ilustracao"], o: "uma estrutura do corpo em 3D (tipo anatomia)" }, quimica: { tipos: ["molecula"], o: "uma substância citada na lição em 3D (tipo molecula)" },
  maquinas: { tipos: ["peca", "ilustracao"], o: "uma peça em 3D (tipo peca)" }, matematica: { tipos: ["grafico", "geometria", "simulacao"], o: "um grafico, uma geometria ou uma simulacao" },
  fisica: { tipos: ["simulacao", "grafico"], o: "uma simulacao com controles" }, codigo: { tipos: ["codigo"], o: "o código da lição aceso por partes (tipo codigo)" },
};
const ROTULO: Record<TipoVisual, string> = { ilustracao: "Desenho", montagem: "Montagem", anatomia: "Em 3D", molecula: "Molécula em 3D", peca: "Peça em 3D", cena: "Modelo 3D", grafico: "Gráfico", simulacao: "Simulação", geometria: "Construção", conta: "Passo a passo", codigo: "Código", fluxo: "Diagrama", linha: "Linha do tempo" };

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
// ">" e "<" são sintaxe do diagrama e, numa lição, costumam ser a informação ("pressão > aorta"): viram palavras
const rotuloMermaid = (s: string): string => s.replace(/\s*(<?[-=]+>)\s*/g, " → ").replace(/\s*(<=|≤)\s*/g, " menor ou igual a ").replace(/\s*(>=|≥)\s*/g, " maior ou igual a ").replace(/\s*<\s*/g, " menor que ").replace(/\s*>\s*/g, " maior que ").replace(/["`<>]/g, "'").replace(/[\[\]{}|\\;#]/g, " ").replace(/\s+/g, " ").trim();
const cerca = (lang: string, corpo: string): string => `\`\`\`${lang}\n${corpo}\n\`\`\``;

/** PURO: caixas e setas → mermaid (nunca o texto do modelo como sintaxe) */
export function fluxoEmMermaid(d: any): { ok: true; mermaid: string } | { ok: false; motivo: string } {
  const nos = new Map<string, string>();
  for (const n of (Array.isArray(d?.nos) ? d.nos : []).slice(0, 12)) { const id = txt(n?.id, 30), t = rotuloMermaid(txt(n?.texto, 70)); if (id && t && !nos.has(id)) nos.set(id, t); }
  if (nos.size < 3) return { ok: false, motivo: "o fluxo precisa de pelo menos 3 caixas com id e texto" };
  const idx = new Map([...nos.keys()].map((id, i) => [id, `n${i}`]));
  const ls: string[] = [], ligados = new Set<string>();
  for (const l of (Array.isArray(d?.ligacoes) ? d.ligacoes : []).slice(0, 24)) {
    const de = txt(l?.de, 30), para = txt(l?.para, 30);
    if (!idx.has(de) || !idx.has(para)) return { ok: false, motivo: `a seta de "${de}" para "${para}" aponta para uma caixa que não existe` };
    const t = rotuloMermaid(txt(l?.texto, 40));
    ls.push(`  ${idx.get(de)} -->${t ? `|"${t}"|` : ""} ${idx.get(para)}`); ligados.add(de).add(para);
  }
  const solta = [...nos.keys()].find((id) => !ligados.has(id));
  if (solta !== undefined) return { ok: false, motivo: `a caixa "${nos.get(solta)}" ficou sem nenhuma seta` };
  return { ok: true, mermaid: `flowchart TD\n${[...nos].map(([id, t]) => `  ${idx.get(id)}["${t}"]`).join("\n")}\n${ls.join("\n")}` };
}

/** PURO: a linha do tempo, na ordem dada; toda data tem de estar no texto da lição */
export function linhaEmMermaid(d: any, texto: string): { ok: true; mermaid: string } | { ok: false; motivo: string } {
  const ev = (Array.isArray(d?.eventos) ? d.eventos : []).slice(0, 8).map((e: any) => ({ quando: rotuloMermaid(txt(e?.quando, 24)), texto: rotuloMermaid(txt(e?.texto, 70)) })).filter((e: { quando: string; texto: string }) => e.quando && e.texto) as { quando: string; texto: string }[];
  if (ev.length < 3) return { ok: false, motivo: "a linha do tempo precisa de pelo menos 3 eventos" };
  const fora = ev.find((e) => (e.quando.match(/\d{3,4}/g) ?? []).some((ano) => !texto.includes(ano)));
  if (fora) return { ok: false, motivo: `a data "${fora.quando}" não está na lição` };
  return { ok: true, mermaid: `flowchart TD\n${ev.map((e, i) => `  n${i}["${e.quando}: ${e.texto}"]`).join("\n")}\n  ${ev.map((_, i) => `n${i}`).join(" --> ")}` };
}

type Conferido = { ok: true; tipo: TipoVisual; arquivo: VisualPronto; /** tudo que se lê nele, fora o título */ escrito: string; id: string; semNome?: string; /** o que o revisor lê, quando o conteúdo guardado não é para gente (a cena: formas e coordenadas) */ lido?: string };
/** a cena desta lição: quem a escreve (uma vez só) */
type FazCena = (oQue: string, partes: string[]) => Promise<{ ok: true; cena: Cena3D } | { ok: false; motivo: string }>;
const rotulos = (v: any): string => (Array.isArray(v) ? v.map(rotulos).join(" ") : v && typeof v === "object" ? Object.entries(v).map(([k, x]) => (["rotulo", "titulo", "papel", "explica"].includes(k) ? String(x) : typeof x === "object" ? rotulos(x) : "")).join(" ") : "");

/** o visual existe mesmo e abre? devolve o arquivo dele ou o motivo de não servir */
async function conferir(v: any, texto: string, fontes: FontesDeVisual, fazCena?: FazCena): Promise<Conferido | { ok: false; motivo: string }> {
  const tipo = v?.tipo as TipoVisual, titulo = txt(v?.titulo, 60) || ROTULO[tipo], termo = txt(v?.termo, 200);
  const nao = (motivo: string) => ({ ok: false as const, motivo });
  const bloco = (lang: string, corpo: string, escrito: string) => ({ ok: true as const, tipo, escrito, id: `${tipo}:${corpo}`, arquivo: { nome: titulo, tipo: "diagrama" as const, conteudo: cerca(lang, corpo), ref: {} } });
  const tresD = (a: Achado, kind: string) => (!a.ok ? nao(a.motivo)
    : { ok: true as const, tipo, escrito: `${a.naTela ?? ""} ${txt(v?.explica, 240)}`, id: `${tipo}:${a.id ?? liso(termo)}`, semNome: a.semNome, arquivo: { nome: titulo, tipo: (a.studio ? "documento" : "imagem") as TipoArquivo, ...(a.conteudo ? { conteudo: a.conteudo } : {}), ref: { ...(a.studio ? { studio: a.studio } : {}), kind } } });
  const nome = txt(v?.nome, 60), json = JSON.stringify(v?.dados ?? null);
  switch (tipo) {
    case "ilustracao": {
      if (!fontes.ilustracao) return nao("o acervo de desenhos não está disponível agora");
      if (!termo) return nao("falta o termo");
      const r = await fontes.ilustracao(termo, nome);
      if (!r.ok) return nao(r.motivo);
      const ids = new Set(r.dados.pecas.map((p) => p.id));
      // o momento só vale preso a palavras que estão na lição; a peça que não existe sai e o momento fica
      const momentos: Momento[] = (Array.isArray(v?.momentos) ? v.momentos : []).slice(0, 8).flatMap((m: any) => {
        const trecho = acharTrecho(texto, txt(m?.trecho, 200)), peca = txt(m?.peca, 40);
        return trecho ? [{ trecho, estado: { ...(m?.fechado === true ? { fechado: true } : { corte: 1 }), ...(ids.has(peca) ? { foco: peca } : {}) } }] : [];
      });
      const explica = txt(v?.explica, 240);
      const dados: DadosDaIlustracao = { ...r.dados, nome: titulo, ...(explica ? { explica } : {}), ...(momentos.length ? { momentos } : {}) };
      // nas perguntas o desenho aparece sem nomes (lib/ilustracao/estado): o que pode entregar a resposta é só o título e a frase
      return { ok: true as const, tipo, escrito: explica, id: `ilustracao:${r.dados.chave}`, arquivo: { nome: titulo, tipo: "imagem" as const, conteudo: JSON.stringify(dados), ref: { kind: "ilustracao" } } };
    }
    case "montagem": {
      if (!fontes.montagem) return nao("esta lição não monta um circuito com placa (ou a bancada não está disponível): use outro tipo");
      const r = validarMontagem(v);
      if (!r.ok) return nao(r.motivo);
      const ids = new Set(r.dados.pecas.map((p) => p.id));
      // o passo só vale preso a palavras que estão na lição e com peça que existe
      const passos: PassoDaMontagem[] = (Array.isArray(v?.passos) ? v.passos : []).slice(0, 8).flatMap((p: any) => {
        const trecho = acharTrecho(texto, txt(p?.trecho, 200)), pecas = (Array.isArray(p?.pecas) ? p.pecas : []).map((x: unknown) => txt(x, 16).toLowerCase()).filter((x: string) => ids.has(x));
        return trecho && pecas.length ? [{ trecho, pecas }] : [];
      });
      const dados: DadosDaMontagem = { ...r.dados, ...(passos.length ? { passos } : {}) };
      return { ok: true as const, tipo, escrito: r.escrito, id: `montagem:${r.dados.pecas.map((p) => p.tipo).sort().join("+")}`, arquivo: { nome: titulo, tipo: "imagem" as const, conteudo: JSON.stringify(dados), ref: { kind: "montagem" } } };
    }
    case "anatomia": return !fontes.anatomia ? nao("o atlas não está disponível agora") : termo ? tresD(await fontes.anatomia(termo, nome, txt(v?.explica, 240)), "anatomia") : nao("falta o termo");
    case "molecula": return !fontes.molecula ? nao("o banco de moléculas não está disponível agora") : termo ? tresD(await fontes.molecula(termo, nome), "molecule") : nao("falta o termo");
    case "peca": return !fontes.peca ? nao("a peça em 3D não está disponível agora") : termo ? tresD(await fontes.peca(termo), "cad") : nao("falta o termo");
    case "cena": {
      if (!fazCena) return nao("o modelo 3D sob medida não está disponível agora");
      if (!termo) return nao("falta o termo (o que modelar)");
      const r = await fazCena(termo, (Array.isArray(v?.partes) ? v.partes : []).map((p: unknown) => txt(p, 60)).filter(Boolean).slice(0, 12));
      if (!r.ok) return nao(r.motivo);
      // na pergunta o painel esconde os nomes das partes (components/estudo/Cena3D): o que pode entregar a resposta é só o título
      return { ok: true as const, tipo, escrito: "", id: "cena", lido: r.cena.partes.map((p) => `${p.nome}: ${p.texto}`).join("\n"),
        arquivo: { nome: txt(v?.titulo, 60) || r.cena.titulo.slice(0, 60), tipo: "imagem" as const, conteudo: JSON.stringify(r.cena), ref: { kind: "cena3d" } } };
    }
    case "grafico": {
      // barras e linhas de "dados" ficam de fora: o modelo inventaria os números
      if (ehGraficoDeDados(json)) return nao("gráfico de dados não vale aqui: use só funções, pontos e formas");
      const r = parseGrafico(json);
      if (!r.ok) return nao(r.erro);
      if (r.spec.funcoes.length && !amostrar(r.spec).curvas.every((c) => c.trechos.some((t) => t.length > 5))) return nao("uma das funções não existe na faixa do eixo x");
      if (r.spec.funcoes.length && !r.spec.funcoes.some((f) => /x/.test(f.expr.replace(/exp/g, "")))) return nao("nenhuma função depende de x: isso não é um gráfico");
      // setas soltas só explicam alguma coisa quando o assunto é vetor
      const f = r.spec.formas ?? [];
      if (!r.spec.funcoes.length && f.every((x) => x.tipo === "vetor") && !VETOR.test(liso(`${titulo} ${txt(v?.trecho, 200)}`))) return nao("só setas ou pontos soltos não mostram nada: use as funções do assunto, ou outro tipo");
      return bloco("grafico", json, rotulos(v.dados));
    }
    case "simulacao": { const r = parseSimulacao(json); return r.ok ? bloco("simulacao", json, rotulos(v.dados)) : nao(r.erro); }
    case "geometria": { const r = parseGeometria(json); return r.ok ? (r.elementos.length >= 3 ? bloco("geometria", json, rotulos(v.dados)) : nao("a construção precisa de pelo menos 3 elementos")) : nao(r.erro); }
    case "conta": { const r = parsePassos(json); return r.ok ? bloco("passos", json, `${json.replace(/\\\\[a-zA-Z]+/g, " ")} ${rotulos(v.dados)}`) : nao(r.erro); }
    case "codigo": { const r = parseCodigoPassos(json); return r.ok ? bloco("codigo-passos", json, rotulos(v.dados)) : nao(r.erro); }
    case "fluxo": { const r = fluxoEmMermaid(v); return r.ok ? bloco("mermaid", r.mermaid, r.mermaid) : nao(r.motivo); }
    case "linha": { const r = linhaEmMermaid(v, texto); return r.ok ? bloco("mermaid", r.mermaid, r.mermaid) : nao(r.motivo); }
    default: return nao(`o tipo "${txt(v?.tipo, 20)}" não existe`);
  }
}

const VETOR = /\b(vetor|forca|veloc|aceler|desloc|result|campo|momento)/;
/** PURO: o gráfico sem os pontos marcados em cima da resposta: a pessoa lê o valor na curva. Sem mudança = o mesmo texto */
export function semPontoNaResposta(conteudo: string, certas: readonly string[]): string {
  const m = /^```grafico\n([\s\S]*?)\n```\s*$/.exec(conteudo), nums = new Set(certas.map((c) => c.replace(/[^\d.,-]/g, "").replace(",", ".")).filter(Boolean).map(Number));
  if (!m || !nums.size) return conteudo;
  try {
    const d = JSON.parse(m[1]!);
    if (!d.funcoes?.length || !Array.isArray(d.pontos)) return conteudo;
    const pontos = d.pontos.filter((p: { x?: unknown; y?: unknown }) => !nums.has(Number(p?.y)) && !nums.has(Number(p?.x)));
    return pontos.length === d.pontos.length ? conteudo : cerca("grafico", JSON.stringify({ ...d, pontos }));
  } catch { return conteudo; }
}

/** "confundir" e "confunde" são a mesma pista */
const raiz = (p: string): string => (p.length > 6 && !/\d/.test(p) ? p.slice(0, 6) : p);
const VAZIAS = new Set("a o as os um uma de da do das dos e em no na nos nas se que por para com ao pelo pela muito cada seu sua".split(" "));
/** as palavras (e os números) de uma opção; o decimal fica inteiro ("0,94" e "0.94" são o mesmo) */
const pedacos = (s: string): string[] => liso(s.replace(/(\d)[.,](?=\d)/g, "$1d")).split(" ").filter((p) => p && !VAZIAS.has(p)).map(raiz);
/**
 * PURO: o que está escrito no visual entrega a resposta? Entrega quando tem tudo que faz a opção certa ser diferente das
 * outras ("mitral" entre "valva mitral" e "valva aórtica"), e não tem o mesmo de nenhuma errada. O que a pergunta já diz não conta.
 */
export function entregaResposta(escrito: string, q: Quiz[number]): boolean {
  const lido = new Set(pedacos(escrito)), dito = new Set(pedacos(q.pergunta)), ops = q.opcoes.map(pedacos);
  const proprias = ops.map((o, i) => o.filter((p) => !dito.has(p) && !ops.some((x, j) => j !== i && x.includes(p))));
  const tem = (i: number) => proprias[i].length > 0 && proprias[i].every((p) => lido.has(p));
  return tem(q.certa) && !q.opcoes.some((_, i) => i !== q.certa && tem(i));
}

/** PURO: o pedaço do trecho que está mesmo no texto (o modelo erra uma palavra ou outra): a maior sequência de 4 ou mais palavras */
export function acharTrecho(texto: string, trecho: string): string | undefined {
  if (temTrecho(texto, trecho)) return trecho;
  const p = liso(trecho).split(" ");
  for (let n = p.length - 1; n >= 4; n--) for (let i = 0; i + n <= p.length; i++) { const t = p.slice(i, i + n).join(" "); if (temTrecho(texto, t)) return t; }
  return undefined;
}

const REVISAO = `Você é o revisor dos visuais de uma lição. Seja exigente: um visual errado ensina errado. Para cada visual numerado, confira:
1. O que ele diz está CERTO, pela lição e pelo que a área sabe (números, sentido das setas, fórmulas, unidades, comparações)?
2. Ele explica alguma coisa da lição? Eixo, curva, vetor ou caixa sem sentido é problema.
3. Ele resolve alguma das perguntas para a pessoa (mostra a conta pronta com os números da pergunta, ou diz a conclusão)? Isso é problema.
Só aponte problema real. Responda SOMENTE JSON: {"problemas":[{"n":1,"motivo":"<até 25 palavras, em português>"}]} (lista vazia se está tudo bem).`;

export function promptDosVisuais(area: Area, fontes: FontesDeVisual, /** a lição cita algo do acervo de desenhos */ temDesenho = false, /** a lição monta um circuito com placa */ temBancada = false): string {
  const ha = (t: TipoVisual) => (t === "ilustracao" ? !!fontes.ilustracao && temDesenho : t === "montagem" ? !!fontes.montagem && temBancada : t === "cena" ? !!fontes.cena : t === "anatomia" || t === "molecula" || t === "peca" ? !!fontes[t] : true);
  if (area === "reversa") {
    return `Você escolhe o que uma lição de ENGENHARIA REVERSA mostra ao lado do texto. Aqui o visual é um DETALHE de apoio: o foco é o trabalho no Ghidra e nas outras ferramentas. ` +
      `Escolha 1 ou 2 visuais, simples: o fluxo do trabalho ou do programa analisado, ou um trecho curto de assembly/pseudocódigo aceso por partes. Só o que está na lição; nada inventado.\nTipos:\n- ${COMO.fluxo}\n- ${COMO.codigo}\n${FORMATO}`;
  }
  // a montagem não é de uma área (aparece em física, código, máquinas…): quando a lição monta um circuito, ela vem na frente
  const prefere = [...(ha("montagem") ? ["montagem" as const] : []), ...PREFERE[area].filter(ha)], resto = TIPOS.filter((t) => ha(t) && !prefere.includes(t));
  return `Você é o ilustrador de uma lição. Na tela, o texto e as perguntas ficam à esquerda e UM visual por vez fica à direita, trocando conforme a pessoa avança. O visual não enfeita: ele EXPLICA o que está sendo dito ou perguntado naquele ponto.\n` +
    `Escolha de 3 a ${MAX_VISUAIS} visuais que cubram TODAS as perguntas. Uns mostram o contexto geral, outros o detalhe de uma pergunta; um visual pode servir a mais de uma.\n` +
    `Regras:\n- Use só o que está na lição. Os números, nomes e relações têm de estar certos.\n- Nada de entregar a resposta: nada escrito no visual pode dizer qual opção é a certa. Mostre o que a pessoa precisa olhar para concluir sozinha. Uma conta NUNCA resolve a pergunta: ela usa outros números, ou mostra outra situação.\n` +
    `- Prefira o que dá para mexer e o que é 3D quando o assunto tem forma física. Nunca use um 3D só parecido com o assunto.\n- Não repita o mesmo visual.\n` +
    (ha("cena") ? `- "cena" é para a COISA física de que a lição fala e que os outros 3D não têm (bicho ou planta, célula, órgão fora do atlas, aparelho, instrumento, estrutura, construção). No máximo UMA por lição. Nunca para ideia sem corpo, processo, conta ou código.\n` : "") +
    // o método de escolha entra junto com a ilustração ou a montagem (ESTUDO_ILUSTRAR, ESTUDO_MONTAGEM): sem elas o pedido é o de sempre
    (fontes.ilustracao || fontes.montagem ? `${METODO_DE_ESCOLHA}\n` : "") +
    `Tipos que combinam com esta lição (comece por eles):\n${prefere.map((t) => `- ${COMO[t]}`).join("\n")}\nOutros, se couberem melhor:\n${resto.map((t) => `- ${COMO[t]}`).join("\n")}\n${FORMATO}`;
}
const FORMATO = `Todo visual leva também "titulo" (até 6 palavras, em português), "trecho" (de 5 a 12 palavras seguidas COPIADAS da lição, onde ele começa a servir) e "perguntas" (os números das perguntas que ele explica; pode ser []).\n` +
  `Responda SOMENTE JSON: {"visuais":[ … ]}`;

const perguntasNoPedido = (quiz: Quiz): string => quiz.map((q, i) => `${i + 1}. ${q.pergunta}\n${q.opcoes.map((o, j) => `   ${j === q.certa ? "(certa) " : ""}${o}`).join("\n")}`).join("\n");

/** a última saída: o desenho da própria lição, ou o mapa das partes dela */
export function visualDeReserva(titulo: string, texto: string, diagrama?: string): VisualPronto {
  if (diagrama && validarMermaid(diagrama).ok) return { nome: "Diagrama", tipo: "diagrama", conteudo: cerca("mermaid", diagrama), ref: {} };
  const partes = secoesDoMarkdown(texto).map((s) => rotuloMermaid(s.titulo ?? "")).filter((t) => t && !/^(refer|para ir|leituras)/i.test(t)).slice(0, 8);
  const caixas = [rotuloMermaid(titulo) || "Lição", ...(partes.length ? partes : ["O que é", "Como funciona"])];
  return { nome: "Mapa da lição", tipo: "diagrama", conteudo: cerca("mermaid", `flowchart TD\n${caixas.map((t, i) => `  n${i}["${t}"]`).join("\n")}\n  ${caixas.map((_, i) => `n${i}`).join(" --> ")}`), ref: {} };
}

/** os visuais da lição, conferidos e com o lugar de cada um; nunca lança e nunca volta vazio */
export async function escolherVisuais(a: { gen: GenJson; titulo: string; estudo: string; texto: string; quiz: Quiz; area: Area; diagrama?: string; fontes: FontesDeVisual }): Promise<VisualPronto[]> {
  const reversa = a.area === "reversa", max = reversa ? MAX_NA_REVERSA : MAX_VISUAIS;
  // o desenho só entra se a lição fala da coisa: pedir outro do acervo (parecido, mas de outro assunto) não vale
  const doAcervo = reversa || !a.fontes.ilustracao ? [] : a.fontes.noAcervo?.(a.texto, a.titulo) ?? [];
  // a bancada só entra em lição que monta um circuito com placa (uma lição sobre a história do Arduino não tem o que montar)
  const temBancada = !reversa && !!a.fontes.montagem && falaDeMontagem(a.texto, a.titulo);
  const fontes: FontesDeVisual = { ...a.fontes, montagem: temBancada, ...(a.fontes.ilustracao ? { ilustracao: async (termo, nome) => (doAcervo.some((x) => liso(x.termo) === liso(termo))
    ? a.fontes.ilustracao!(termo, nome) : { ok: false as const, motivo: doAcervo.length ? `a lição não fala de "${termo}": do acervo, só ${doAcervo.map((x) => x.termo).join(", ")}` : "a lição não cita nada do acervo de desenhos: use outro tipo" }) } : {}) };
  // a cena sob medida leva minutos: UMA tentativa por lição (a segunda pedida volta na hora, com o motivo)
  let cenaTentada = false;
  const fazCena: FazCena | undefined = reversa || !a.fontes.cena ? undefined : async (oQue, partes) => {
    if (cenaTentada) return { ok: false, motivo: "a cena 3D desta lição já foi pedida uma vez: use outro tipo" };
    cenaTentada = true;
    const cena = await a.fontes.cena!({ oQue, partes, licao: a.titulo, estudo: a.estudo, texto: a.texto }).catch(() => null);
    return cena ? { ok: true, cena } : { ok: false, motivo: "a cena 3D não ficou pronta: use outro tipo" };
  };
  const exige = MOSTRA[a.area], podeExigir = !!exige?.tipos.some((t) => (t === "ilustracao" ? doAcervo.length > 0 : !DA_FONTE.includes(t) || fontes[t as "anatomia" | "molecula" | "peca"]));
  const system = promptDosVisuais(a.area, fontes, doAcervo.length > 0, temBancada);
  const doAtlas = a.area === "corpo" ? a.fontes.noAtlas?.(a.texto, a.titulo) ?? [] : [];
  const pedido = `Lição "${a.titulo}" (estudo: ${a.estudo}):\n\n${a.texto.slice(0, 24_000)}\n\nAS PERGUNTAS:\n${perguntasNoPedido(a.quiz)}${doAtlas.length ? `\n\nO ATLAS TEM, DO QUE A LIÇÃO CITA (use estes termos no tipo anatomia): ${doAtlas.map((x) => `${x.termo} (${x.nome})`).join(", ")}` : ""}` +
    (doAcervo.length ? `\n\nO ACERVO DE DESENHOS TEM, DO QUE A LIÇÃO FALA (tipo ilustracao; comece por ele):\n${doAcervo.map((x) => `- ${x.termo} (${x.nome}); peças: ${x.pecas.map((p) => `${p.id} = ${p.nome}`).join(", ")}`).join("\n")}` : "") +
    (temBancada ? `\n\nO CATÁLOGO DE PEÇAS (tipo montagem; só estas, com os pinos escritos assim):\n${catalogoParaOPedido()}` : "");
  const prontos: { arquivo: VisualPronto; tipo: TipoVisual }[] = [], usados = new Set<string>(), cobertas = new Set<number>();
  let recado = "";
  for (let vez = 0; vez < 2 && prontos.length < max; vez++) {
    let lista: unknown[] = [];
    try {
      const r = await a.gen<{ visuais?: unknown }>(system, recado ? `${pedido}\n\n${recado}` : pedido, { temperature: 0.3, timeoutMs: 90_000 });
      lista = Array.isArray(r?.visuais) ? r.visuais : [];
    } catch (e) { console.warn("[estudo-gerar] a escolha dos visuais falhou:", (e as Error)?.message); }
    const faltas: string[] = lista.length ? [] : ["a resposta não trouxe nenhum visual no formato pedido"];
    // as fontes de fora respondem juntas; a ordem é a do modelo
    const conferidos = await Promise.all(lista.slice(0, max + 2).map((v) => (reversa && !["fluxo", "codigo"].includes((v as any)?.tipo)
      ? Promise.resolve({ ok: false as const, motivo: "aqui só valem fluxo e codigo" })
      : conferir(v, a.texto, fontes, fazCena).catch((e) => ({ ok: false as const, motivo: `não abriu (${(e as Error)?.message?.slice(0, 80)})` })))));
    // o que o modelo escreveu (o 3D vem pronto da fonte) passa pela revisão; se ela cair, valem as regras fixas
    const revisar = conferidos.flatMap((c, i) => (c.ok && !DA_FONTE.includes(c.tipo) && !usados.has(c.id) ? [i] : []));
    if (revisar.length) {
      try {
        const r = await a.gen<{ problemas?: unknown }>(REVISAO, `${pedido}\n\nOS VISUAIS:\n${revisar.map((i, k) => { const c = conferidos[i] as Conferido; return `${k + 1}. ${c.arquivo.nome}\n${(c.lido ?? c.arquivo.conteudo)?.slice(0, 3000)}`; }).join("\n\n")}`, { temperature: 0, timeoutMs: 60_000 });
        for (const p of (Array.isArray(r?.problemas) ? r.problemas : []) as { n?: unknown; motivo?: unknown }[]) {
          const i = revisar[Number(p?.n) - 1];
          if (i !== undefined) conferidos[i] = { ok: false, motivo: txt(p?.motivo, 200) || "a revisão achou erro" };
        }
      } catch (e) { console.warn("[estudo-gerar] a revisão dos visuais falhou:", (e as Error)?.message); }
    }
    conferidos.forEach((c, i) => {
      const v = lista[i] as any, qual = `"${txt(v?.titulo, 60) || txt(v?.tipo, 20) || i + 1}"`;
      if (!c.ok) { faltas.push(`${qual}: ${c.motivo}`); return; }
      if (prontos.length >= max || usados.has(c.id)) return;
      const pedidas = [...new Set((Array.isArray(v.perguntas) ? v.perguntas : []).map(Number))].filter((n): n is number => Number.isInteger(n as number) && !!a.quiz[(n as number) - 1] && !cobertas.has(n as number));
      const entrega = (escrito: string) => pedidas.filter((n) => entregaResposta(escrito, a.quiz[n - 1]));
      const noCorpo = entrega(c.escrito), noNome = entrega(`${c.arquivo.nome} ${c.escrito}`);
      const trecho = acharTrecho(a.texto, txt(v.trecho, 200));
      const por = (x: { nome?: string; conteudo?: string; onde?: string; perguntas: number[] }) => {
        // sem o lugar dele, o da pergunta que ele explica
        const onde = x.onde ?? x.perguntas.map((n) => a.quiz[n - 1].trecho).find((t) => t && temTrecho(a.texto, t));
        x.perguntas.forEach((n) => cobertas.add(n)); usados.add(c.id);
        prontos.push({ tipo: c.tipo, arquivo: { ...c.arquivo, ...(x.nome ? { nome: x.nome } : {}), ...(x.conteudo ? { conteudo: x.conteudo } : {}),
          ref: { ...c.arquivo.ref, ...(onde ? { trecho: onde } : {}), ...(x.perguntas.length ? { perguntas: x.perguntas.map((n) => a.quiz[n - 1].pergunta.slice(0, 300)) } : {}) } } });
      };
      if (c.semNome !== undefined && noNome.length) {
        // o nome da estrutura É a resposta: na pergunta ela aparece sem o nome (é o que a pessoa tem de reconhecer); no texto, com ele
        if (trecho && prontos.length < max - 1) por({ onde: trecho, perguntas: pedidas.filter((n) => !noNome.includes(n)) });
        por({ nome: "Observe em 3D", conteudo: c.semNome, perguntas: noNome });
        return;
      }
      for (const n of noCorpo) faltas.push(`${qual}: o que está escrito nele entrega a resposta da pergunta ${n}`);
      const perguntas = pedidas.filter((n) => !noCorpo.includes(n));
      // sem lugar no texto e sem pergunta ele não acompanha nada
      if (!trecho && !perguntas.length) { if (!noCorpo.length) faltas.push(`${qual}: o trecho não está na lição e ele não explica nenhuma pergunta`); return; }
      const conteudo = c.arquivo.conteudo ? semPontoNaResposta(c.arquivo.conteudo, perguntas.map((n) => a.quiz[n - 1].opcoes[a.quiz[n - 1].certa] ?? "")) : undefined;
      por({ conteudo, nome: perguntas.some((n) => noNome.includes(n)) ? ROTULO[c.tipo] : undefined, onde: trecho, perguntas });
    });
    const semVisual = reversa ? [] : a.quiz.map((_, i) => i + 1).filter((n) => !cobertas.has(n));
    if (semVisual.length) faltas.push(`ainda sem visual: pergunta${semVisual.length > 1 ? "s" : ""} ${semVisual.join(", ")}`);
    if (exige && podeExigir && !prontos.some((p) => exige.tipos.includes(p.tipo) || p.tipo === "cena")) faltas.push(`a lição ainda não mostra ${exige.o}`);
    if (temBancada && !prontos.some((p) => p.tipo === "montagem") && !faltas.some((f) => /montagem|catálogo|pino|peça/.test(f))) faltas.push("a lição monta um circuito e ainda não mostra a bancada (tipo montagem, só com peças do catálogo)");
    if (!faltas.length || (reversa && prontos.length)) break;
    recado = `${prontos.length ? `Estes já estão prontos, não repita: ${prontos.map((p) => `"${p.arquivo.nome}"`).join(", ")}.\n` : ""}Corrija e mande SÓ os que faltam (no máximo ${max - prontos.length}):\n- ${faltas.join("\n- ")}`;
  }
  // a lição de corpo sempre mostra: se o modelo não acertou nenhum 3D, entra a estrutura mais citada nela
  if (a.area === "corpo" && !prontos.some((p) => p.tipo === "anatomia")) {
    for (const x of doAtlas) {
      const c = await conferir({ tipo: "anatomia", titulo: x.nome[0]!.toUpperCase() + x.nome.slice(1), termo: x.termo, nome: x.nome }, a.texto, fontes).catch(() => null);
      if (!c?.ok) continue;
      if (prontos.length >= max) prontos.pop();
      prontos.unshift({ tipo: "anatomia", arquivo: { ...c.arquivo, ref: { ...c.arquivo.ref, trecho: x.trecho } } });
      break;
    }
  }
  // a lição fala de uma coisa que o acervo tem e o modelo não a escolheu: o desenho entra assim mesmo, na frente (abre a
  // lição e acompanha os cards pelas regras de lib/ilustracao/estado)
  if (doAcervo[0] && !prontos.some((p) => p.tipo === "ilustracao")) {
    const x = doAcervo[0], c = await conferir({ tipo: "ilustracao", titulo: `${x.nome[0]!.toUpperCase()}${x.nome.slice(1)} por dentro`, termo: x.termo, nome: x.nome }, a.texto, fontes).catch(() => null);
    if (c?.ok) { if (prontos.length >= max) prontos.pop(); prontos.unshift({ tipo: "ilustracao", arquivo: c.arquivo }); }
  }
  // nada passou e a lição não tem o desenho dela: no lugar do mapa das seções, o modelo 3D do assunto (se ainda não foi
  // tentado), lido pelo mesmo revisor. Sem ele, o mapa continua sendo a última saída
  if (!prontos.length && fazCena && !cenaTentada && !(a.diagrama && validarMermaid(a.diagrama).ok)) {
    const c = await conferir({ tipo: "cena", termo: a.titulo }, a.texto, fontes, fazCena).catch(() => null);
    if (c?.ok) {
      let certo = true;
      try {
        const r = await a.gen<{ problemas?: unknown }>(REVISAO, `${pedido}\n\nOS VISUAIS:\n1. ${c.arquivo.nome}\n${c.lido?.slice(0, 3000)}`, { temperature: 0, timeoutMs: 60_000 });
        certo = !(Array.isArray(r?.problemas) && r.problemas.length);
      } catch (e) { console.warn("[estudo-gerar] a revisão da cena de reserva falhou:", (e as Error)?.message); }
      if (certo) prontos.push({ tipo: "cena", arquivo: c.arquivo });
    }
  }
  const out = prontos.length ? prontos.map((p) => p.arquivo) : [visualDeReserva(a.titulo, a.texto, a.diagrama)];
  // dois com o mesmo título confundem os botões do palco
  const nomes = new Map<string, number>();
  return out.map((v) => { const n = (nomes.get(v.nome) ?? 0) + 1; nomes.set(v.nome, n); return n > 1 ? { ...v, nome: `${v.nome} ${n}` } : v; });
}

/** mais peças que isto pesa demais ao lado de um card (e é um sistema inteiro, não o assunto) */
const MAX_PECAS = 320;
const semelhante = (s: string) => new Set(liso(s).split(" ").filter((p) => p.length > 2 && !["the", "and", "left", "right"].includes(p)));

/** as fontes de verdade: o atlas do disco, o PubChem e, onde houver, o kernel CAD */
export async function fontesDeVisual(ownerId: string): Promise<FontesDeVisual> {
  const [{ carregarAtlas }, { cenaDoConceito }, { resolverMolecula }, cad, { SINONIMOS_PT, ehClasseGenerica }] = await Promise.all([
    import("@/lib/anatomia/carregar"), import("@/lib/anatomia/cena-do-conceito"), import("@/lib/studio/molecule"), import("@/lib/cad/gerar"), import("@/lib/anatomia/busca"),
  ]);
  const atlas = carregarAtlas();
  return {
    ...(atlas ? { noAtlas: (texto, titulo) => {
      const t = liso(texto), tit = ` ${liso(titulo)} `, achados = new Map<string, { termo: string; nome: string; trecho: string; n: number }>();
      for (const [pt, en] of Object.entries(SINONIMOS_PT)) {
        if (ehClasseGenerica(en)) continue;
        for (const m of [...t.matchAll(new RegExp(`(?<![a-z0-9])${pt}( esquerd[oa]| direit[oa])?(?![a-z0-9])`, "g"))]) {
          const chave = m[0], ja = achados.get(chave);
          if (ja) { ja.n++; continue; }
          achados.set(chave, { termo: chave, nome: chave, n: tit.includes(` ${chave} `) ? 6 : 1, trecho: t.slice(m.index).split(" ").slice(0, 7).join(" ") });
        }
      }
      const out = new Map<string, { termo: string; nome: string; trecho: string }>();
      for (const x of [...achados.values()].sort((p, q) => q.n - p.n)) {
        if (out.size >= 8) break;
        const r = cenaDoConceito(atlas, x.termo);
        if (r.ok && r.dados.pecas <= MAX_PECAS && !out.has(r.dados.conceito.nome)) out.set(r.dados.conceito.nome, { termo: r.dados.conceito.nome, nome: nomeDoAtlasEmPortugues(r.dados.conceito.nome) ?? x.nome, trecho: x.trecho });
      }
      return [...out.values()];
    }, anatomia: async (termo, nome, explica) => {
      const r = cenaDoConceito(atlas, termo);
      if (!r.ok) return { ok: false, motivo: `${r.motivo}${r.alternativas?.length ? ` (o atlas tem: ${r.alternativas.map((x) => x.nome).join(", ")})` : ""}` };
      const { alternativas, ...d } = r.dados;
      // a busca é generosa ("knee joint" pode achar outra coisa): numa lição, só vale se é a estrutura pedida
      const achado = semelhante(d.conceito.nome);
      if (!d.viaSinonimo && [...semelhante(termo)].some((p) => !achado.has(p) && !achado.has(p.replace(/s$/, "")))) return { ok: false, motivo: `o atlas não tem "${termo}"; o mais perto é "${d.conceito.nome}"${alternativas.length ? ` (e ${alternativas.map((x) => x.nome).join(", ")})` : ""}` };
      if (d.pecas > MAX_PECAS) return { ok: false, motivo: `"${d.conceito.nome}" tem ${d.pecas} peças: peça uma parte menor` };
      const naTela = nomeDoAtlasEmPortugues(d.conceito.nome) ?? (nome || d.conceito.nome);
      return { ok: true, id: d.conceito.id, naTela, conteudo: JSON.stringify({ ...d, nomeNaTela: naTela, ...(explica ? { explicacao: explica } : {}) }), semNome: JSON.stringify({ ...d, nomeNaTela: "Estrutura em destaque", explicacao: "" }) };
    } } satisfies FontesDeVisual : {}),
    molecula: async (termo, nome) => {
      const r = await resolverMolecula(termo, { traduzir: async () => "" });
      return r.ok ? { ok: true, naTela: nome || r.data.termo, conteudo: JSON.stringify({ ...r.data, termo: nome || r.data.termo }), semNome: JSON.stringify({ ...r.data, termo: "Molécula em destaque" }) } : { ok: false, motivo: `${r.reason}; use o nome em inglês de uma substância só` };
    },
    ...(cad.cadDisponivel() ? { peca: async (descricao) => {
      const r = await cad.gerarPeca(descricao, ownerId);
      if (!r.ok) return { ok: false, motivo: r.motivo };
      const { prisma } = await import("@/src/lib/prisma");
      const art = await prisma.studioArtifact.create({ data: cad.artefatoDaPeca(descricao, ownerId, r.meta) as never });
      return { ok: true, studio: art.id };
    } } satisfies FontesDeVisual : {}),
    ...(await doAcervoDeDesenhos()),
    ...(montagemLigada() ? { montagem: true } : {}),
  };
}

/** o acervo de desenhos em camadas (lib/ilustracao), só com ESTUDO_ILUSTRAR=1 e com algum desenho guardado */
async function doAcervoDeDesenhos(): Promise<Pick<FontesDeVisual, "noAcervo" | "ilustracao">> {
  const { ilustrarLigado, acharFicha, citadasNoTexto } = await import("@/lib/ilustracao/metodo");
  if (!ilustrarLigado()) return {};
  const fichas = (await import("@/lib/ilustracao/acervo")).fichasDoAcervo();
  if (!fichas.length) return {};
  return {
    // uma menção de passagem não faz da lição uma lição sobre a coisa: no título, ou citada 3 vezes
    noAcervo: (texto, titulo) => citadasNoTexto(fichas, texto, titulo).filter((x) => x.vezes >= 3).slice(0, 3).map(({ ficha }) => ({ termo: ficha.termo, nome: ficha.nome, pecas: ficha.pecas })),
    ilustracao: async (termo, nome) => {
      const f = acharFicha(fichas, termo, nome);
      return f ? { ok: true, dados: { chave: f.chave, nome: f.nome, camadas: f.camadas, pecas: f.pecas } } : { ok: false, motivo: `o acervo de desenhos não tem "${termo}"` };
    },
  };
}
