import { adaptador } from "./comum";
export default adaptador({
  dominio: "projeto", rotulo: "Projeto",
  fases: ["o problema, quem é afetado e o que já existe", "uma ação pequena que prova que dá certo", "a obra de verdade, dividida em entregas", "a entrega final mostrada no fórum do estudo"],
  partes: "os objetivos e as entregas de cada um.",
  licao: "Seja prático: passos, papéis, recursos e riscos. O diagrama (mermaid) mostra o cronograma ou quem faz o quê.",
  tiposDeProva: ["post_forum", "foto_video", "texto"], provaFinal: "post_forum", tiposDeParte: ["objetivo", "entrega"],
});
