/**
 * lib/estudo/gerador/palavras — o domínio do tema pelas PALAVRAS (puro, sem modelo). Mora sozinho porque o Cartão de
 * missão o usa no NAVEGADOR: se viesse de ./dominio, o import dinâmico do modelo (lib/llm/papeis → Vertex) entraria no
 * pacote do cliente e a página não compila.
 */
import type { Dominio } from "./tipos";

const semAcento = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const PALAVRAS: Record<Exclude<Dominio, "geral">, string[]> = {
  codigo: ["api", "app", "site", "react", "next", "python", "javascript", "typescript", "backend", "frontend", "banco de dados", "programa", "software", "codigo", "solana", "smart contract"],
  hardware: ["arduino", "esp32", "raspberry", "circuito", "sensor", "sensores", "robo", "drone", "impressora 3d", "solda", "placa"],
  saude: ["anatomia", "medicina", "fisiologia", "clinica", "enfermagem", "farmacologia", "doenca", "cranio", "coracao", "paciente"],
  pesquisa: ["pesquisa", "artigo", "tcc", "revisao sistematica", "hipotese", "experimento", "estatistica", "dissertacao"],
  projeto: ["comunidade", "comunitaria", "comunitario", "evento", "ong", "campanha", "horta", "mutirao", "coletivo"],
};
const REGEX = Object.fromEntries(Object.entries(PALAVRAS).map(([d, ps]) => [d, ps.map((p) => new RegExp(`(^|[^a-z0-9])${p.replace(/ /g, "\\s+")}($|[^a-z0-9])`))])) as Record<keyof typeof PALAVRAS, RegExp[]>;

/** o domínio com mais palavras no tema; empate ou nenhuma → "geral" */
export function dominioPorPalavras(tema: string): Dominio {
  const t = semAcento(tema);
  let melhor: Dominio = "geral", max = 0, empate = false;
  for (const d of Object.keys(REGEX) as (keyof typeof REGEX)[]) {
    const n = REGEX[d].filter((r) => r.test(t)).length;
    if (n > max) { melhor = d; max = n; empate = false; } else if (n > 0 && n === max) empate = true;
  }
  return max === 0 || empate ? "geral" : melhor;
}
