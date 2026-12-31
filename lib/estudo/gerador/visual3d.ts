/**
 * lib/estudo/gerador/visual3d — O 3D DO FIM DO MÓDULO (pedido do dono, 30/12/2026: no fim de cada módulo, uma interação
 * 3D mostrando tudo o mais completo possível, numa página viva com link para compartilhar).
 *
 * Quando a última lição de um módulo fica pronta, o modelo forte escreve a DESCRIÇÃO da cena (lib/visual3d/cena: formas
 * simples agrupadas em partes com nome e explicação, em vistas de fora para dentro). Ele não escreve código. A descrição
 * passa pelo parser fechado; o que não passa volta UMA vez para o modelo com os motivos. O que passa é guardado
 * (EstudoVisual3D) e o visor único a desenha em /visual/e/<id>-<chave>.
 *
 * Só com ESTUDO_VISUAL3D=1. Nunca derruba a lição: qualquer falha aqui só deixa o módulo sem o 3D.
 */
import { randomBytes } from "node:crypto";
import type { GenJson } from "@/lib/map/gatekeeper";
import { GUIA_DAS_FORMAS, LIMITES, validarCena3D, type Cena3D } from "@/lib/visual3d/cena";

type Env = Record<string, string | undefined>;
export const visual3dLigado = (env: Env = process.env): boolean => env.ESTUDO_VISUAL3D === "1";

export type PedidoDeCena = { estudo: string; modulo: string; licoes: { titulo: string; objetivo?: string; comeco?: string }[] };

/** a descrição tem perto de 10 mil tokens de saída: o modelo forte leva de 2 a 3 minutos para escrevê-la */
export const TEMPO_DA_CENA = 240_000;

export const SYSTEM_DA_CENA = `Você modela em 3D o que um módulo de estudo ensinou, para a pessoa girar, abrir em camadas e tocar em cada parte.
Você NÃO escreve código: devolve UM objeto JSON que descreve a cena em formas simples. Um visor desenha a descrição.

O QUE MODELAR
- O objeto, organismo, peça, aparelho ou estrutura mais central do módulo, inteiro e o mais completo possível.
- Assunto abstrato (algoritmo, criptografia, economia, gramática)? Modele uma maquete física do conceito: blocos, camadas, trilhos, cofres, engrenagens, canos. Cada parte da maquete é uma ideia do módulo.
- De 8 a 18 partes. Cada parte é algo que a pessoa aponta e pergunta "o que é isto?".

O FORMATO (só isto, sem texto antes ou depois)
{"titulo": "nome do que está modelado (até ${LIMITES.titulo} letras)",
 "resumo": "uma frase dizendo o que dá para ver e fazer (até ${LIMITES.resumo} letras)",
 "vistas": [{"id": "fora", "nome": "Por fora"}, {"id": "dentro", "nome": "Por dentro"}],
 "partes": [{"id": "minusculas-com-hifen", "nome": "Nome da parte", "texto": "Uma ou duas frases: o que é e o que faz.", "vista": "fora",
   "formas": [{"tipo": "esfera", "em": [0, 0, 0], "gira": [0, 0, 0], "tam": [1, 0.6, 0.6], "cor": "#c0392b", "brilho": 0, "espelha": false}]}]}

AS VISTAS
- De 1 a ${LIMITES.vistas}, na ordem de fora para dentro. Ao abrir uma vista de dentro, as partes das vistas de fora viram casca transparente.
- Objeto sem interior que valha mostrar: uma vista só ({"id": "inteiro", "nome": "Inteiro"}).
- O que é de dentro tem de caber DENTRO do volume das partes de fora.

O ESPAÇO
- x = direita, y = cima, z = para quem olha. A câmera começa de frente e um pouco de lado; o visor centraliza e ajusta o tamanho sozinho.
- Use a unidade que quiser, mas o objeto inteiro com uns 4 de tamanho no maior lado. Corpo comprido vai ao longo do x.
- "em" é o centro da forma. "gira" é em graus, em torno de x, y e z, nessa ordem.
- "espelha": true repete a forma do outro lado do plano z = 0 (pares: olhos, pulmões, rins, rodas, asas, pinos). Monte o objeto com esse plano de simetria no meio.

AS FORMAS ("tam" e "pontos" mudam conforme o tipo)
${GUIA_DAS_FORMAS}
- cilindro, capsula e torno nascem em pé (eixo y); para deitar ao longo do x use "gira": [0, 0, 90].
- anel nasce no plano xy (o furo olha para z); para deitar no chão use "gira": [90, 0, 0].
- "cor" é sempre #rrggbb, a cor real da coisa. "brilho" de 0 (fosco) a 1 (metal).
- Até ${LIMITES.formasPorParte} formas por parte, ${LIMITES.formas} no total, ${LIMITES.pontos} pontos por forma.

COMO FAZER BEM
- Proporções reais. Antes de escrever, decida o tamanho e a posição de cada parte em relação às vizinhas.
- Nada solto no ar: toda parte encosta ou entra na vizinha. Confira as coordenadas uma a uma.
- Prefira torno para corpos redondos com perfil (vasos, frascos, troncos, cápsulas), tubo para tudo que é caminho (vasos, fios, canos, nervos), placa para o que é chato (folhas, asas, lâminas, placas de circuito com contorno).
- Várias formas pequenas bem colocadas valem mais que uma grande genérica.
- Os textos só dizem o que é certo e conhecido; sem número que você não tenha certeza.
- Português do Brasil.`;

const curto = (s: string | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function pedidoDaCena(a: PedidoDeCena): string {
  const licoes = a.licoes.slice(0, 12).map((l) => `- ${curto(l.titulo, 120)}${l.objetivo ? `: ${curto(l.objetivo, 200)}` : ""}${l.comeco ? `\n  começo: ${curto(l.comeco, 260)}` : ""}`).join("\n");
  return `Estudo: ${curto(a.estudo, 140)}\nMódulo que acabou: ${curto(a.modulo, 140)}\n\nO que o módulo ensinou:\n${licoes}\n\nDevolva o JSON da cena 3D deste módulo.`;
}

/** a cena de UMA lição (fica no painel ao lado do texto): o que modelar e as partes que a lição cita */
export type PedidoDeCenaDaLicao = { estudo: string; licao: string; oQue: string; partes?: string[]; texto: string };
/** menor que a do módulo (metade das formas): a lição só fica pronta depois dela */
export const TEMPO_DA_CENA_DA_LICAO = 150_000;

export function pedidoDaCenaDaLicao(a: PedidoDeCenaDaLicao): string {
  const partes = (a.partes ?? []).map((p) => curto(p, 60)).filter(Boolean).slice(0, 12);
  return `Estudo: ${curto(a.estudo, 140)}\nLição: ${curto(a.licao, 140)}\nO que modelar: ${curto(a.oQue, 200) || curto(a.licao, 140)}\n` +
    (partes.length ? `Partes que a lição cita (use as que fizerem sentido, com o nome que a lição usa): ${partes.join(", ")}\n` : "") +
    `\nEsta cena fica AO LADO do texto da lição, num painel pequeno. Por isso, só aqui: de 5 a 10 partes e no máximo 70 formas no total. Modele só o que a lição ensina.\n` +
    `Os textos das partes só dizem o que a LIÇÃO diz (ela já foi conferida); nada além dela. Não escreva neles a resposta de exercício nenhum.\n\n` +
    `A lição:\n${a.texto.replace(/\n{3,}/g, "\n\n").trim().slice(0, 12_000)}\n\nDevolva o JSON da cena 3D desta lição.`;
}

/** o modelo escreve a descrição; o parser confere; o que não passa volta uma vez com os motivos. null = ficou sem 3D */
export const gerarCena3D = (gen: GenJson, a: PedidoDeCena): Promise<Cena3D | null> => escreverCena(gen, pedidoDaCena(a), TEMPO_DA_CENA);
/** o mesmo, para a cena de uma lição */
export const gerarCenaDaLicao = (gen: GenJson, a: PedidoDeCenaDaLicao): Promise<Cena3D | null> => escreverCena(gen, pedidoDaCenaDaLicao(a), TEMPO_DA_CENA_DA_LICAO);

async function escreverCena(gen: GenJson, user: string, timeoutMs: number): Promise<Cena3D | null> {
  let motivos: string[] = [];
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const conserto = motivos.length ? `\n\nA descrição anterior foi recusada. Corrija e devolva o JSON inteiro de novo:\n${motivos.map((m) => `- ${m}`).join("\n")}` : "";
    let bruto: unknown;
    try { bruto = await gen<unknown>(SYSTEM_DA_CENA, user + conserto, { temperature: 0.4, timeoutMs }); } catch (e) {
      console.warn("[estudo-visual3d] modelo falhou:", (e as Error)?.message);
      return null;
    }
    const r = validarCena3D(bruto);
    if (r.ok) return r.cena;
    motivos = r.motivos;
    console.warn("[estudo-visual3d] descrição recusada:", motivos.slice(0, 4).join(" | "));
  }
  return null;
}

/* ---------- guardar e achar ---------- */

export type Visual3DRow = { id: string; estudoId: string; noId: string; chave: string; titulo: string; resumo: string; cena: unknown; createdAt?: Date };
export type Visual3DDb = {
  estudoVisual3D: {
    findFirst(a: { where: { estudoId: string; noId: string } }): Promise<Visual3DRow | null>;
    findUnique(a: { where: { id: string } }): Promise<Visual3DRow | null>;
    findMany(a: { where: { estudoId: string } }): Promise<Visual3DRow[]>;
    create(a: { data: Omit<Visual3DRow, "id" | "createdAt"> }): Promise<Visual3DRow>;
  };
};

const ID_MONGO = /^[0-9a-f]{24}$/;
const CHAVE = /^[A-Za-z0-9_-]{16}$/;
/** o endereço público: o id do registro e uma chave ao acaso (quem não tem o link não acha a página). Nada da pessoa nem do estudo */
export const enderecoDoVisualGerado = (v: { id: string; chave: string }): string => `/visual/e/${v.id}-${v.chave}`;
export function lerEnderecoDoVisualGerado(pedaco: unknown): { id: string; chave: string } | null {
  if (typeof pedaco !== "string" || pedaco.length !== 41 || pedaco[24] !== "-") return null;
  const id = pedaco.slice(0, 24), chave = pedaco.slice(25);
  return ID_MONGO.test(id) && CHAVE.test(chave) ? { id, chave } : null;
}

/** a página pública: só com o id E a chave certos; a descrição guardada passa de novo pelo parser antes de ir para a tela */
export async function visualGeradoDoEndereco(db: Visual3DDb, pedaco: unknown): Promise<{ cena: Cena3D; endereco: string } | null> {
  const x = lerEnderecoDoVisualGerado(pedaco);
  if (!x) return null;
  const v = await db.estudoVisual3D.findUnique({ where: { id: x.id } }).catch(() => null);
  if (!v || v.chave !== x.chave) return null;
  const r = validarCena3D(v.cena);
  return r.ok ? { cena: r.cena, endereco: enderecoDoVisualGerado(v) } : null;
}

export type ResumoDoVisualGerado = { noId: string; titulo: string; resumo: string; endereco: string };
export async function visuaisDoEstudo(db: Visual3DDb, estudoId: string): Promise<ResumoDoVisualGerado[]> {
  const vs = await db.estudoVisual3D.findMany({ where: { estudoId } });
  return vs.map((v) => ({ noId: v.noId, titulo: v.titulo, resumo: v.resumo, endereco: enderecoDoVisualGerado(v) }));
}

/**
 * o módulo fechou (todas as lições prontas): gera e guarda o 3D dele, uma vez. Devolve o que ficou guardado, ou null.
 * Dois workers ao mesmo tempo: o índice único (estudoId, noId) deixa só um gravar; o outro lê o que ficou.
 */
export async function criarVisualDoModulo(deps: { db: Visual3DDb; gen: GenJson; chave?: () => string }, a: PedidoDeCena & { estudoId: string; noId: string }): Promise<Visual3DRow | null> {
  const ja = await deps.db.estudoVisual3D.findFirst({ where: { estudoId: a.estudoId, noId: a.noId } });
  if (ja) return ja;
  const cena = await gerarCena3D(deps.gen, a);
  if (!cena) return null;
  const chave = (deps.chave ?? (() => randomBytes(12).toString("base64url")))();
  try {
    return await deps.db.estudoVisual3D.create({ data: { estudoId: a.estudoId, noId: a.noId, chave, titulo: cena.titulo, resumo: cena.resumo, cena } });
  } catch {
    return deps.db.estudoVisual3D.findFirst({ where: { estudoId: a.estudoId, noId: a.noId } });
  }
}
