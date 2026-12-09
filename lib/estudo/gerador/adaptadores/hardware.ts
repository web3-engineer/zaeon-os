import { adaptador } from "./comum";
export default adaptador({
  dominio: "hardware", rotulo: "Hardware",
  fases: ["a teoria e os componentes (eletrônica, sensores, segurança)", "uma montagem mínima na bancada que prova o princípio", "o protótipo completo, com lista de peças e testes", "o teste de bancada documentado, com vídeo ou log de cada teste do plano"],
  partes: "subsistemas, as peças de cada um (lista de peças) e os testes de bancada.",
  licao: "Explique o princípio físico, os valores típicos e o esquema de ligação; diga o cuidado de segurança. O diagrama (mermaid) mostra o circuito em blocos ou a sequência do teste.",
  tiposDeProva: ["foto_video", "log", "texto"], provaFinal: "log", tiposDeParte: ["subsistema", "peca", "teste"],
});
