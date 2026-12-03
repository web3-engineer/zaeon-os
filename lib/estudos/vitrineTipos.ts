/**
 * Tipos e rótulos leves da vitrine (sem importar catálogos nem apostilas).
 * Componentes usados na home (como CartaVitrine e ConhecimentoShowcase) importam daqui
 * para não puxar lib/estudos/vitrine.ts → vitrineExemplos.ts → cadernosEstudo.ts (~1,8 MB).
 */
import type { SkinVitrine } from "./skinVitrine";
import type { Raridade } from "./blueprint";
import type { PluginChat } from "@/lib/plugins/chatPlugins";
import type { ParteResumo, Apoio } from "./pesquisas";

/** o desenho 3D do tema (components/estudos/modelos3d) */
export type Modelo3D = "console" | "chip" | "planta" | "predio" | "drone" | "foguete" | "molecula" | "engrenagem" | "livro" | "graos" | "ondas" | "robo" | "pasta";
/** o tipo de conhecimento à venda. `skill` = procedimento da casa (.claude/skills), plugável no chat.
 *  `pesquisa` = uma PASTA de pesquisa (lib/estudos/pesquisas): os papéis dentro dela são as partes. */
export type TipoProduto = "curso" | "codigo" | "artigo" | "negocio" | "rwa" | "agente" | "skill" | "pesquisa";
export const NOME_TIPO: Record<TipoProduto, string> = { curso: "Curso", codigo: "Código", artigo: "Trabalho acadêmico", negocio: "Negócio", rwa: "Ativo real (RWA)", agente: "Feito por agente de IA", skill: "Skill", pesquisa: "Pesquisa" };
/** quem executa: você mesmo (DYOM) ou um agente de IA que faz por você */
export type Execucao = "dyom" | "agente";

export type ItemVitrine = {
  id: string; titulo: string; subtitulo: string;
  skin?: SkinVitrine;
  exemploEstudo?: true;
  cadernoEstudoId?: string;
  tipo: TipoProduto; execucao: Execucao; modelo: Modelo3D;
  autor: string; raridade: Raridade; profundidade: number;
  /** preço de UMA fração, em SOL (Solana) (0 = grátis: open source / comunidade) */
  preco: number;
  /** as frações: quantas existem e quantas já foram vendidas (o vetor fracionado do conhecimento) */
  fracoes: { total: number; vendidas: number };
  selos: { supervisionado: boolean; linksOk: boolean; codigoPrivado: boolean; /** P4: o título da trilha que verificou o autor (selo "✓ Autor verificado") */ autorVerificado?: string; /** curso de estudo revisado: as lições passaram pelos agentes (Selo "agentes") */ revisadoPorAgentes?: true };
  /** o que vem no blueprint (as entregas) */
  entrega: string[];
  /** um toque de ironia (o dono: "outras tipificações profundas — ou não — contêm ironia") */
  ironia?: boolean;
  /**
   * preço FIXO em reais, quando o item é pago. `undefined` = o preço vem de `preco` (SOL, catálogo
   * simulado). Itens de skill (pago/curso) usam ESTE campo: o dono quis o preço fixo em reais, com
   * a conversão para SOL feita ao vivo na exibição (lib/solana/cotacao).
   */
  precoBRL?: number;
  /** marketplace na devnet: o preço do curso de autor em US$ (5–20); o SOL sai da cotação na hora do checkout */
  precoUsd?: number;
  /** marketplace na devnet: o card é um curso de AUTOR (compra na devnet, abre o curso comprado) */
  cursoAutor?: { slug: string };
  /** o card é o curso de um ESTUDO revisado pelos agentes (compra na devnet com `estudo`, abre o leitor do curso)
   *  `retirado`: o dono tirou da vitrine (ou apagou o estudo); só quem comprou recebe este card (/api/mercado/compras) */
  cursoEstudo?: { slug: string; retirado?: true };
  /**
   * a conta DONA do item. Todo item pago e todo curso pertencem ao fundador (DONO_VITRINE) — regra
   * do dono, verificada no portão das skills. `undefined` nos itens grátis e no catálogo simulado.
   */
  dono?: string;
  /**
   * DEVICE: o que o aluno baixa e roda na máquina dele. Presente só nos itens de família "device".
   * É o que a UI usa para mostrar o botão de download (o espelho) e as instruções APÓS o plug.
   */
  device?: { plataforma: string; mirror: string; sha256: string | null };
  /**
   * MÓDULO da Sala de Estudos que este item abre (só nas skills da casa; `undefined` no catálogo
   * simulado e nos agentes). A sala é modular: cada item cai no seu módulo em vez de tudo no chat.
   *   · "board"  — curso de CÓDIGO: board da Forja (graphify + cards + repo), usa `repo`.
   *   · "device" — app de dispositivo: painel de download + instruções, usa `device`.
   *   · "agente" — skill de saída única: o agente roda e mostra o artefato.
   */
  modulo?: "board" | "device" | "agente";
  /** repositório "owner/name" do curso de código — presente quando `modulo === "board"`. */
  repo?: string;
  tags: string[];
  /** blueprint que vira AGENTE no seletor da sidebar (não espera a moeda: adicionar é grátis e instantâneo) */
  plugavel?: PluginChat;
  // ── os DETALHES (painel "detalhes" do card — components/estudos/DetalhesBuild). Vêm da API, ligados à conta. ──
  /** a CONTA que publicou (quando o card está ligado a um usuário) */
  conta?: { id: string; nome: string; handle?: string | null; avatarUrl?: string | null; verificada?: boolean };
  /** o nicho da build (ex.: "Aeroespacial"); sem ele, o painel mostra o tipo */
  nicho?: string;
  /** a descrição longa, escrita por quem publicou (sem limite de tamanho; parágrafos separados por linha em branco) */
  descricao?: string;
  /** quantas pessoas validaram a build */
  validadores?: number;
  /** a FOTO do card, posta pelo dono na curadoria (lib/estudos/curadoria) — no lugar do emoji do tema */
  imagem?: string;
  /** PESQUISA: o card é uma PASTA e estes são os papéis dentro dela (o texto de cada um vem sob demanda, pelo slug) */
  pasta?: { slug: string; partes: ParteResumo[] };
  /** PESQUISA aberta a APOIO (financiamento em SOL) — lib/estudos/pesquisas */
  apoio?: Apoio;
};
