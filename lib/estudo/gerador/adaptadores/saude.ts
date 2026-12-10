import { adaptador } from "./comum";
export default adaptador({
  dominio: "saude", rotulo: "Saúde",
  fases: ["a base: estruturas, funções e vocabulário", "casos simples que aplicam a base", "casos clínicos completos, com raciocínio e diagnóstico diferencial", "um caso clínico final do grupo, aprovado pelo Examiner, e o quiz do grupo"],
  partes: "sistemas, as estruturas de cada um e os casos clínicos.",
  licao: "Use a terminologia correta com explicação simples; ligue estrutura → função → clínica. Nada de conduta médica individual: é estudo. O diagrama (mermaid) mostra relações ou o raciocínio do caso.",
  tiposDeProva: ["quiz", "caso", "texto"], provaFinal: "caso", tiposDeParte: ["sistema", "estrutura", "caso"],
});
