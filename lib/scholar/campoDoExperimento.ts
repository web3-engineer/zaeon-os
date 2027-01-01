/**
 * CAMPO DE UM EXPERIMENTO (PURO): lê a descrição de um experimento e diz a que área ele pertence, pelas palavras
 * que aparecem, com a lista do que um especialista daquela área confere antes de aceitar o resultado. Quando duas
 * áreas ficam perto, mostra as duas; quando quase nada casa, diz que não sabe em vez de chutar.
 * É o encaminhamento por regra. Não há um agente especialista por área executando o experimento.
 */
export const MAX_ENTRADA = 50_000;
export type Campo = "ml" | "estatistica" | "fisica" | "quimica" | "biologia";
export const NOME_CAMPO: Record<Campo, string> = { ml: "Aprendizado de máquina", estatistica: "Estatística", fisica: "Física", quimica: "Química", biologia: "Biologia" };
const TERMOS: Record<Campo, string[]> = {
  ml: ["treino", "treinar", "treinamento", "modelo", "rede neural", "redes neurais", "loss", "perda", "dataset", "epoca", "epoch", "gradiente", "acuracia", "accuracy", "transformer", "embedding", "classificador", "validacao cruzada", "overfitting", "hiperparametro", "fine-tuning", "batch"],
  estatistica: ["amostra", "amostragem", "p-valor", "p-value", "hipotese", "regressao", "intervalo de confianca", "anova", "teste t", "variancia", "desvio padrao", "correlacao", "significancia", "bootstrap", "qui-quadrado", "mediana", "poder do teste", "tamanho de efeito"],
  fisica: ["forca", "energia", "massa", "velocidade", "aceleracao", "campo magnetico", "campo eletrico", "onda", "particula", "newton", "quantico", "quantica", "pendulo", "atrito", "momento", "frequencia", "temperatura", "pressao", "optica", "laser"],
  quimica: ["reacao", "molecula", "mol", "solucao", "ph", "titulacao", "composto", "catalisador", "espectro", "reagente", "concentracao", "sintese", "solvente", "oxidacao", "polimero", "cromatografia", "estequiometria"],
  biologia: ["celula", "gene", "proteina", "dna", "rna", "especie", "cultura", "enzima", "organismo", "sequenciamento", "bacteria", "tecido", "mutacao", "pcr", "expressao genica", "camundongo", "anticorpo", "genoma"],
};
export const CONFERE: Record<Campo, string[]> = {
  ml: ["Os dados de teste ficaram fora do treino e da escolha de hiperparâmetros.", "Há mais de uma semente, com média e desvio.", "Existe uma linha de base simples para comparar.", "A métrica combina com o problema (classes desbalanceadas, por exemplo)."],
  estatistica: ["A hipótese e o teste foram definidos antes de olhar os dados.", "O tamanho da amostra sustenta o efeito que se quer ver.", "Os pressupostos do teste valem (normalidade, independência).", "Comparações múltiplas foram corrigidas; o tamanho de efeito vem junto do p-valor."],
  fisica: ["As unidades fecham em todas as equações.", "A incerteza de cada medida foi estimada e propagada.", "O resultado respeita as conservações (energia, momento) e os casos-limite conhecidos.", "O instrumento foi calibrado e o erro sistemático discutido."],
  quimica: ["A reação está balanceada e o reagente limitante identificado.", "Pureza e identidade do produto foram confirmadas por um método independente.", "Há branco e padrão; as condições (temperatura, pH, solvente) estão registradas.", "Os riscos e o descarte de cada reagente estão previstos."],
  biologia: ["Há controles positivo e negativo.", "As réplicas são biológicas, não só técnicas.", "A distribuição entre grupos foi aleatória e a leitura, quando possível, às cegas.", "A aprovação ética e a origem do material estão registradas."],
};
export type Pontuacao = { campo: Campo; pontos: number; termos: string[] };
export type Encaminhamento = { ranking: Pontuacao[]; escolhidos: Campo[]; motivo: "claro" | "dividido" | "incerto" };

const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function campoDoExperimento(texto: string): Encaminhamento {
  const t = " " + plano(String(texto ?? "").slice(0, MAX_ENTRADA)).replace(/[^a-z0-9-]+/g, " ") + " ";
  const ranking = (Object.keys(TERMOS) as Campo[]).map((campo) => { const termos = TERMOS[campo].filter((k) => new RegExp(` ${k.replace(/[-]/g, "\\-")}(s|es)? `).test(t)); return { campo, pontos: termos.length, termos }; }).sort((a, b) => b.pontos - a.pontos);
  const [a, b] = ranking; if (a.pontos < 2) return { ranking, escolhidos: [], motivo: "incerto" };
  return b.pontos >= 2 && a.pontos - b.pontos <= 1 ? { ranking, escolhidos: [a.campo, b.campo], motivo: "dividido" } : { ranking, escolhidos: [a.campo], motivo: "claro" };
}
export function encaminhamentoEmTexto(e: Encaminhamento): string {
  if (!e.escolhidos.length) return "Não deu para dizer a área só pela descrição. Descreva o que será medido e com que método.\n";
  const l = [e.motivo === "dividido" ? `O experimento fica entre ${e.escolhidos.map((c) => NOME_CAMPO[c]).join(" e ")}.` : `Área: ${NOME_CAMPO[e.escolhidos[0]]}.`];
  for (const c of e.escolhidos) { const p = e.ranking.find((r) => r.campo === c)!; l.push("", `${NOME_CAMPO[c]} (pelas palavras: ${p.termos.join(", ")})`, ...CONFERE[c].map((x) => `- [ ] ${x}`)); }
  return l.join("\n") + "\n";
}
