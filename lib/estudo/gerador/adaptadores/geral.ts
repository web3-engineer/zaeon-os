import { adaptador } from "./comum";
export default adaptador({
  dominio: "geral", rotulo: "Geral",
  fases: ["os conceitos de base do tema", "um primeiro resultado pequeno que prova o entendimento", "o trabalho completo", "a entrega final, mostrada ao grupo"],
  partes: "os objetivos e as entregas de cada um.",
  licao: "Explique com exemplos concretos do tema e um exercício no fim. O diagrama (mermaid) resume a ideia central quando ajudar.",
  tiposDeProva: ["link", "foto_video", "texto"], provaFinal: "texto", tiposDeParte: ["objetivo", "entrega"],
});
