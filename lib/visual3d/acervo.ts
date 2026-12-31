/**
 * lib/visual3d/acervo — os visuais 3D completos da Zaeon: a página viva de /visual/<slug>.
 *
 * Cada visual é uma cena 3D interativa (girar, trocar de vista, tocar numa parte) para o FIM de um módulo, quando a
 * explicação pede ver tudo junto. É aberta e compartilhável: o endereço leva só o nome do visual e, no máximo, a parte
 * escolhida. Nada do estudo nem da pessoa vai nele.
 *
 * A cena é um arquivo revisado por nós (tools/visual3d/cenas/<cena>.tsx), montado pelo raea e instalado em
 * public/visual3d/ (tools/visual3d/instalar.mjs). Ela só desenha o 3D; os nomes, os textos e os botões são daqui e de
 * components/visual3d/PaginaVisual.tsx. Uma cena nova só aparece no site depois de ganhar uma ficha neste arquivo.
 */
import type { NoEstudo } from "@/lib/estudo/tipos";

export type VistaDoVisual = { id: string; nome: string };
export type ParteDoVisual = { id: string; nome: string; texto: string; vista: string };
export type Visual3D = {
  slug: string;
  titulo: string;
  /** uma frase: o que dá para ver e fazer (vai no link compartilhado) */
  resumo: string;
  /** termos que ligam um módulo a este visual: minúsculos, sem acento, casados por palavra inteira */
  assuntos: string[];
  vistas: VistaDoVisual[];
  partes: ParteDoVisual[];
  /** visual GERADO para um módulo de estudo: o endereço público dele (/visual/e/<id>-<chave>). No acervo, fica vazio */
  endereco?: string;
};

const PEIXE: Visual3D = {
  slug: "peixe-osseo",
  titulo: "Peixe ósseo",
  resumo: "Gire o peixe, veja por fora e por dentro e toque em cada parte para saber o que ela faz.",
  assuntos: ["peixe", "peixes", "peixe osseo", "peixes osseos", "ictiologia", "teleosteo", "teleosteos", "osteictes", "bexiga natatoria"],
  vistas: [{ id: "fora", nome: "Por fora" }, { id: "dentro", nome: "Por dentro" }],
  partes: [
    { id: "corpo", vista: "fora", nome: "Pele e escamas", texto: "As escamas se sobrepõem como telhas e o muco por cima reduz o atrito com a água e protege contra parasitas." },
    { id: "dorsal", vista: "fora", nome: "Nadadeira dorsal", texto: "Fica no dorso e funciona como quilha: impede o peixe de rolar para os lados." },
    { id: "caudal", vista: "fora", nome: "Nadadeira caudal", texto: "É o motor. O bater da cauda empurra a água para trás e leva o peixe para a frente." },
    { id: "anal", vista: "fora", nome: "Nadadeira anal", texto: "Fica atrás do ânus e ajuda a manter o corpo estável durante o nado." },
    { id: "peitoral", vista: "fora", nome: "Nadadeiras peitorais", texto: "Um par logo atrás das brânquias. Servem para frear, virar, subir e descer." },
    { id: "pelvica", vista: "fora", nome: "Nadadeiras pélvicas", texto: "Um par no ventre. Ajudam no equilíbrio e nas paradas." },
    { id: "operculo", vista: "fora", nome: "Opérculo", texto: "Tampa óssea que cobre as brânquias. Abre e fecha para a água que entrou pela boca sair." },
    { id: "lateral", vista: "fora", nome: "Linha lateral", texto: "Fileira de sensores na pele que percebe vibrações e correntes: o peixe sente o que se move por perto." },
    { id: "olho", vista: "fora", nome: "Olho", texto: "Não tem pálpebra. O cristalino é quase uma esfera, o que ajuda a focar dentro da água." },
    { id: "branquias", vista: "dentro", nome: "Brânquias", texto: "Tiram o oxigênio dissolvido na água e devolvem gás carbônico. O sangue passa por lâminas muito finas." },
    { id: "coracao", vista: "dentro", nome: "Coração", texto: "Tem duas câmaras e manda o sangue direto para as brânquias, de onde ele segue para o corpo." },
    { id: "figado", vista: "dentro", nome: "Fígado", texto: "Produz a bile, guarda energia e limpa o sangue." },
    { id: "estomago", vista: "dentro", nome: "Estômago", texto: "Recebe o alimento e começa a digestão." },
    { id: "intestino", vista: "dentro", nome: "Intestino", texto: "Termina a digestão e absorve os nutrientes; o que sobra sai pelo ânus." },
    { id: "bexiga", vista: "dentro", nome: "Bexiga natatória", texto: "Bolsa de gás que regula a flutuação: o peixe fica parado em qualquer profundidade sem esforço." },
    { id: "rim", vista: "dentro", nome: "Rim", texto: "Filtra o sangue e controla a água e os sais do corpo." },
    { id: "coluna", vista: "dentro", nome: "Coluna vertebral", texto: "Sustenta o corpo e protege a medula. Os músculos do nado se prendem nela." },
    { id: "cerebro", vista: "dentro", nome: "Cérebro", texto: "Recebe os sentidos (visão, olfato, linha lateral) e comanda o nado." },
  ],
};

export const VISUAIS: readonly Visual3D[] = [PEIXE];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const visualDoSlug = (slug: string): Visual3D | null => (SLUG.test(slug) ? VISUAIS.find((v) => v.slug === slug) ?? null : null);
export const parteDoVisual = (v: Visual3D, id: string | null | undefined): ParteDoVisual | null => (id ? v.partes.find((p) => p.id === id) ?? null : null);

/** o endereço da página viva; `parte` abre já com ela escolhida. É tudo o que o link compartilhado leva. */
export const enderecoDoVisual = (v: Visual3D, parte?: string | null): string => {
  const p = parteDoVisual(v, parte);
  return `${v.endereco ?? `/visual/${v.slug}`}${p ? `?parte=${p.id}` : ""}`;
};
/** o visor único desenha os visuais gerados; os do acervo têm cada um a sua cena */
export const SLUG_DO_VISOR = "visor";
/** o palco (só o 3D), que a página viva mostra numa moldura */
export const palcoDoVisual = (v: Visual3D): string => `/visual3d/cenas/${v.slug}/index.html`;
/** a imagem parada: para quem não consegue abrir o 3D e para a prévia do link */
export const capaDoVisual = (v: Visual3D): string | null => (v.endereco ? null : `/visual3d/cenas/${v.slug}/capa.png`);

/** um visual gerado (lib/visual3d/cena) no formato da página viva: as formas ficam de fora, só o que a página escreve */
export const visualDaCena = (c: { titulo: string; resumo: string; vistas: VistaDoVisual[]; partes: ParteDoVisual[] }, endereco: string): Visual3D => ({
  slug: SLUG_DO_VISOR, titulo: c.titulo, resumo: c.resumo, assuntos: [], endereco,
  vistas: c.vistas.map((v) => ({ id: v.id, nome: v.nome })),
  partes: c.partes.map((p) => ({ id: p.id, nome: p.nome, texto: p.texto, vista: p.vista })),
});

/** minúsculas, sem acento, só letras e números separados por um espaço (com um espaço em cada ponta) */
const limpo = (t: string): string => ` ${t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/** o visual que mais tem a ver com estes textos; null = nenhum (a regra é não mostrar botão sem visual de verdade) */
export function visualPara(textos: string[]): Visual3D | null {
  const onde = limpo(textos.join(" "));
  let melhor: Visual3D | null = null, pontos = 0;
  for (const v of VISUAIS) {
    const n = v.assuntos.filter((a) => onde.includes(limpo(a))).length;
    if (n > pontos) { melhor = v; pontos = n; }
  }
  return melhor;
}

/** o visual do fim de um módulo: olha o título do estudo, o do módulo e os das lições dele */
export const visualDoModulo = (tituloDoEstudo: string, modulo: NoEstudo): Visual3D | null =>
  visualPara([tituloDoEstudo, modulo.titulo, ...modulo.filhos.map((l) => l.titulo)]);
