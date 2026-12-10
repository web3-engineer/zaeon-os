import { adaptador } from "./comum";
export default adaptador({
  dominio: "pesquisa", rotulo: "Pesquisa",
  fases: ["a pergunta, o que já se sabe e como ler a literatura", "as hipóteses e um piloto do método", "a coleta e a análise dos dados", "o relatório com fontes verificadas"],
  partes: "a pergunta, as hipóteses, as evidências, o método e os resultados.",
  licao: "Ensine o método com um exemplo do tema; cite só tipos de fonte reais (não invente referência). O diagrama (mermaid) mostra o desenho do estudo ou o fluxo da análise.",
  tiposDeProva: ["fonte", "texto", "link"], provaFinal: "texto", tiposDeParte: ["pergunta", "hipotese", "evidencia", "metodo", "resultado"],
});
