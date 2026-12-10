import { adaptador } from "./comum";
export default adaptador({
  dominio: "codigo", rotulo: "Código",
  fases: ["os conceitos e as ferramentas do tema (linguagem, bibliotecas, como rodar)", "um protótipo mínimo rodando que prova a ideia central", "o app de verdade: estrutura, testes e casos reais", "no ar, com link público e CI verde no ramo principal"],
  partes: "pastas e arquivos planejados do repositório do grupo (ex.: app/, lib/, tests/, deploy).",
  licao: "Explique com exemplos de código curtos e corretos; mostre o erro comum e como evitar. O diagrama (mermaid) mostra o fluxo ou a arquitetura quando ajudar.",
  tiposDeProva: ["commit", "link", "texto"], provaFinal: "link", tiposDeParte: ["pasta", "arquivo"], codigoRoda: true,
});
