/**
 * lib/estudo/mapa/exemplos — quatro mapas de MENTIRA (código, hardware, saúde, pesquisa) para a prévia /zz-mapa e
 * para os testes dos estilos. São os do protótipo aprovado pelo dono (brainstorm de 09/12).
 */
import type { EstadoNo, MapaEstudo, NoMapa } from "./tipos";

export type DominioExemplo = "codigo" | "hardware" | "saude" | "pesquisa";

export const AUTORES_EXEMPLO: Record<string, { nome: string; cor: string }> = {
  g: { nome: "Giulia", cor: "#c07ad8" },
  m: { nome: "Martinez", cor: "#5fbf8f" },
  a: { nome: "Ana", cor: "#3a9ee5" },
};

type Galho = [nome: string, estado: EstadoNo, autor: string, filhos?: Galho[], peso?: number];

/** ids estáveis a partir da posição (n0, n0-1, n0-1-2…), não do nome: nomes podem repetir */
function montar(titulo: string, tipoRaiz: string, raiz: Galho, tipos: [string, string], rel: [string, string][]): MapaEstudo {
  const nos: NoMapa[] = [];
  const porNome = new Map<string, string>();
  const ir = (g: Galho, pai: string | null, id: string, nivel: number) => {
    const [nome, estado, autor, filhos = [], peso = 1] = g;
    nos.push({ id, pai, nome, tipo: nivel === 0 ? tipoRaiz : nivel === 1 ? tipos[0] : tipos[1], estado, autorId: autor, peso });
    if (!porNome.has(nome)) porNome.set(nome, id);
    filhos.forEach((f, i) => ir(f, id, `${id}-${i}`, nivel + 1));
  };
  ir(raiz, null, "n0", 0);
  const relacoes = rel.flatMap(([a, b]) => (porNome.has(a) && porNome.has(b) ? [{ de: porNome.get(a)!, para: porNome.get(b)! }] : []));
  return { titulo, nos, relacoes };
}

export const EXEMPLOS_MAPA: { dominio: DominioExemplo; rotulo: string; obs: string; mapa: MapaEstudo }[] = [
  {
    dominio: "codigo", rotulo: "Código", obs: "repo do grupo no GitHub",
    mapa: montar("API de pagamentos com Next.js", "repo", ["pagamentos-api", "agora", "m", [
      ["app/", "agora", "m", [["route.ts", "feito", "m", [], 3], ["pix.ts", "feito", "g", [], 2], ["webhook.ts", "agora", "g", [], 2], ["page.tsx", "falta", "a"]]],
      ["lib/", "feito", "m", [["stripe.ts", "feito", "m", [], 2], ["db.ts", "feito", "a"]]],
      ["tests/", "falhou", "g", [["pix.test", "falhou", "g"], ["auth.test", "feito", "g"]]],
      ["deploy", "falta", "a", [["CI", "falta", "a"], ["no ar", "falta", "a"]]],
    ]], ["pasta", "arquivo"], [["pix.ts", "stripe.ts"], ["webhook.ts", "db.ts"], ["pix.test", "pix.ts"]]),
  },
  {
    dominio: "hardware", rotulo: "Hardware", obs: "lista de peças + testes de bancada",
    mapa: montar("Estação de umidade com ESP32", "projeto", ["estação", "agora", "a", [
      ["Alimentação", "feito", "a", [["bateria 18650", "feito", "a", [], 2], ["regulador 3V3", "feito", "m"]]],
      ["Sensores", "agora", "g", [["DHT22", "feito", "g"], ["solo capacitivo", "agora", "g", [], 2]]],
      ["Controle", "agora", "m", [["ESP32", "feito", "m", [], 2], ["firmware", "agora", "m", [], 3]]],
      ["Comunicação", "falta", "a", [["Wi-Fi/MQTT", "falta", "a", [], 2]]],
      ["Testes", "falhou", "g", [["bancada 24h", "feito", "g"], ["campo 72h", "falhou", "g", [], 2]]],
    ]], ["subsistema", "peca"], [["DHT22", "ESP32"], ["solo capacitivo", "ESP32"], ["regulador 3V3", "ESP32"], ["firmware", "Wi-Fi/MQTT"]]),
  },
  {
    dominio: "saude", rotulo: "Saúde", obs: "atlas + casos clínicos",
    mapa: montar("Sistema cardiovascular", "estudo", ["coração e vasos", "agora", "g", [
      ["Coração", "feito", "g", [["átrios", "feito", "g"], ["ventrículos", "feito", "g", [], 2], ["valvas", "feito", "a", [], 2]]],
      ["Vasos", "agora", "a", [["aorta", "feito", "a"], ["coronárias", "agora", "a", [], 2], ["veias cavas", "falta", "m"]]],
      ["Circulação", "agora", "m", [["pulmonar", "feito", "m"], ["sistêmica", "agora", "m", [], 2]]],
      ["Clínica", "falta", "g", [["infarto", "falta", "g", [], 2], ["insuficiência", "falta", "g"]]],
      ["Prova", "falhou", "a", [["caso clínico 1", "falhou", "a"], ["quiz", "feito", "a"]]],
    ]], ["sistema", "estrutura"], [["coronárias", "ventrículos"], ["infarto", "coronárias"], ["pulmonar", "átrios"]]),
  },
  {
    dominio: "pesquisa", rotulo: "Pesquisa", obs: "artigos + coleta do grupo",
    mapa: montar("Sono e memória em universitários", "pesquisa", ["pesquisa", "agora", "m", [
      ["Pergunta", "feito", "m", [["recorte", "feito", "m"]]],
      ["Hipóteses", "feito", "g", [["H1 sono<6h", "feito", "g"], ["H2 cochilo", "feito", "g"]]],
      ["Evidências", "agora", "a", [["Walker 2017", "feito", "a", [], 2], ["Diekelmann", "feito", "a"], ["meta-análise", "agora", "a", [], 2]]],
      ["Método", "agora", "m", [["amostra 40", "agora", "m", [], 2], ["questionário", "feito", "g"]]],
      ["Resultados", "falta", "g", [["análise", "falta", "g", [], 2], ["artigo", "falta", "m", [], 2]]],
    ]], ["etapa", "item"], [["Walker 2017", "H1 sono<6h"], ["Diekelmann", "H2 cochilo"], ["questionário", "amostra 40"]]),
  },
];
