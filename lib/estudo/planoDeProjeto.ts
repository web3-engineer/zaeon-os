/**
 * PLANO DE PROJETO POR MARCOS (PURO): a pessoa diz o projeto, o tipo, o papel dela, quando começa, quantas semanas tem
 * e quantas horas por semana; sai o plano em cinco marcos com data, a entrega de cada um, o que conta como pronto e o
 * que cabe ao papel escolhido. As semanas são repartidas pelo peso de cada marco. Sem modelo: os marcos vêm de um
 * molde por tipo de projeto, então servem de esqueleto, não de plano sob medida.
 */
export type Tipo = "software" | "pesquisa" | "hardware" | "escrita";
export type Papel = "coordenacao" | "construcao" | "pesquisa" | "revisao" | "apresentacao";
export type Pedido = { titulo: string; tipo: Tipo; papel: Papel; inicio: string; semanas: number; horasPorSemana: number };
export type Marco = { n: number; nome: string; semanas: number; de: string; ate: string; horas: number; entrega: string; pronto: string; papel: string };
export type Plano = { titulo: string; marcos: Marco[]; fim: string; horas: number; avisos: string[] };

export const NOME_DO_TIPO: Record<Tipo, string> = { software: "Programa ou aplicativo", pesquisa: "Pesquisa", hardware: "Montagem ou protótipo", escrita: "Texto ou relatório" };
export const NOME_DO_PAPEL: Record<Papel, string> = { coordenacao: "Coordenação", construcao: "Construção", pesquisa: "Pesquisa", revisao: "Revisão e teste", apresentacao: "Apresentação" };
const NOMES = ["Recorte", "Plano", "Primeira versão", "Teste e ajuste", "Entrega"] as const, PESO = [0.12, 0.16, 0.36, 0.22, 0.14] as const;
const MOLDE: Record<Tipo, [entrega: string, pronto: string][]> = {
  software: [["Uma página dizendo para quem é, o problema e o que fica de fora.", "Alguém de fora lê e explica o projeto com as próprias palavras."], ["Lista das telas ou funções, na ordem de construção, e os dados que cada uma usa.", "Cada item cabe em uma semana e tem um jeito de ser testado."], ["O caminho principal funcionando do começo ao fim, mesmo feio.", "Uma pessoa completa a tarefa principal sem ajuda."], ["Lista do que quebrou nos testes com outras pessoas, e o conserto de cada item.", "Os erros que impediam o uso foram fechados e o resto está anotado."], ["O programa no ar ou instalável, com as instruções de uso e o que ficou para depois.", "Quem recebe consegue rodar seguindo só as instruções."]],
  pesquisa: [["A pergunta, a hipótese e por que importa, em uma página.", "A hipótese diz o que mede, em quem, comparado com o quê."], ["O método: de onde vêm os dados, como serão medidos e como serão analisados.", "Outra pessoa conseguiria repetir a coleta só com esse texto."], ["Os dados coletados e a primeira análise, com as tabelas brutas guardadas.", "Há um resultado para cada parte da pergunta, mesmo que negativo."], ["A análise conferida por outra pessoa e a lista de limitações.", "Os números batem quando refeitos e cada conclusão aponta o dado que a sustenta."], ["O relatório com pergunta, método, resultados, limitações e referências.", "Cada afirmação tem fonte ou dado, e as limitações estão escritas."]],
  hardware: [["O que a montagem faz, para quem, e as medidas e limites (tamanho, energia, custo).", "Os limites estão em números."], ["O esquema, a lista de peças com custo e a ordem de montagem.", "Todas as peças estão em mãos ou encomendadas, com alternativa para as críticas."], ["A montagem na bancada fazendo a função principal.", "Funciona três vezes seguidas sem mexer nos fios."], ["Os testes de uso real (tempo ligado, esforço, calor) e os ajustes feitos.", "Aguenta o uso previsto pelo tempo previsto, com a medição anotada."], ["A montagem fechada, com fotos, esquema final, código e instruções.", "Outra pessoa monta de novo seguindo o material."]],
  escrita: [["O tema, a tese em uma frase e o leitor a quem o texto se dirige.", "A tese é uma afirmação que alguém poderia contestar."], ["O sumário com a ideia de cada parte e as fontes que sustentam cada uma.", "Cada parte tem pelo menos uma fonte lida, não só listada."], ["O texto inteiro escrito, sem polir.", "Todas as partes do sumário existem, do começo ao fim."], ["O texto revisado por outra pessoa, com as citações conferidas na fonte.", "Cada citação foi aberta e confere com o que o texto diz."], ["A versão final nas normas pedidas, com as referências completas.", "Passa na conferência de formato e não tem citação sem referência."]],
};
const DO_PAPEL: Record<Papel, string[]> = {
  coordenacao: ["Marcar a conversa de recorte e fechar o que fica de fora.", "Repartir as tarefas com nome e data.", "Tirar o que trava quem está construindo e cortar o que não cabe.", "Juntar os retornos dos testes e decidir o que entra.", "Conferir que a entrega está completa e avisar quem recebe."],
  construcao: ["Dizer o que é viável no tempo que existe.", "Escolher as ferramentas e quebrar o trabalho em partes de uma semana.", "Fazer o caminho principal funcionar antes de qualquer acabamento.", "Consertar primeiro o que impede o uso.", "Deixar as instruções para outra pessoa continuar."],
  pesquisa: ["Levantar o que já existe sobre o problema, com as fontes.", "Trazer as fontes de cada decisão do plano.", "Responder as dúvidas que surgem na construção, com fonte.", "Comparar o resultado com o que as fontes diziam.", "Fechar a lista de referências."],
  revisao: ["Ler o recorte como quem não conhece o projeto e apontar o que não se entende.", "Escrever como cada parte será testada.", "Testar cada parte assim que fica pronta.", "Rodar os testes com outras pessoas e anotar o que quebrou.", "Fazer a conferência final contra o que conta como pronto."],
  apresentacao: ["Escrever a frase que explica o projeto para alguém de fora.", "Rascunhar o roteiro da apresentação a partir do plano.", "Registrar o avanço (fotos, telas, números) enquanto ele acontece.", "Ensaiar com outra pessoa e cortar o que sobra.", "Apresentar e guardar o material para quem não viu."],
};
const dia = (iso: string, mais: number): string => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + mais); return d.toISOString().slice(0, 10); };
export const dataBr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** reparte as semanas pelo peso, cada marco com pelo menos uma (maior resto) */
export function repartir(semanas: number): number[] {
  const base = PESO.map(() => 1), sobra = semanas - PESO.length;
  const ideal = PESO.map((p) => p * sobra), chao = ideal.map(Math.floor); let falta = sobra - chao.reduce((a, b) => a + b, 0);
  const ordem = ideal.map((v, i) => [v - chao[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of ordem) { if (falta <= 0) break; chao[i]++; falta--; }
  return base.map((b, i) => b + chao[i]);
}
export function planoDeProjeto(p: Pedido): Plano | { erro: string } {
  const titulo = String(p.titulo ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  if (!titulo) return { erro: "Dê um nome ao projeto." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.inicio) || Number.isNaN(Date.parse(`${p.inicio}T12:00:00Z`))) return { erro: "Escolha a data de início." };
  if (!(p.tipo in MOLDE) || !(p.papel in DO_PAPEL)) return { erro: "Escolha o tipo de projeto e o seu papel." };
  const semanas = Math.floor(Number(p.semanas)), hs = Number(p.horasPorSemana);
  if (!Number.isFinite(semanas) || semanas < 5 || semanas > 52) return { erro: "O plano tem cinco marcos: use de 5 a 52 semanas." };
  if (!Number.isFinite(hs) || hs <= 0 || hs > 80) return { erro: "Diga quantas horas por semana você tem (até 80)." };
  const fatias = repartir(semanas), marcos: Marco[] = []; let passou = 0;
  fatias.forEach((s, i) => {
    const [entrega, pronto] = MOLDE[p.tipo][i];
    marcos.push({ n: i + 1, nome: NOMES[i], semanas: s, de: dia(p.inicio, passou * 7), ate: dia(p.inicio, (passou + s) * 7 - 1), horas: Math.round(s * hs * 10) / 10, entrega, pronto, papel: DO_PAPEL[p.papel][i] });
    passou += s;
  });
  const horas = Math.round(semanas * hs * 10) / 10, avisos: string[] = [];
  if (horas < 20) avisos.push(`São ${String(horas).replace(".", ",")} horas ao todo: pouco para cinco marcos. Encolha o recorte no primeiro marco.`);
  if (semanas === 5) avisos.push("Com cinco semanas cada marco tem só uma: não há folga para atraso.");
  if (hs > 30) avisos.push("Mais de 30 horas por semana raramente se sustenta até o fim; planeje com menos e trate o resto como folga.");
  if (fatias[2] >= 6) avisos.push(`A primeira versão ocupa ${fatias[2]} semanas: marque uma demonstração no meio dela para não descobrir o atraso só no fim.`);
  return { titulo, marcos, fim: marcos[marcos.length - 1].ate, horas, avisos };
}
export function resumoDoPlano(pl: Plano): string { return `Cinco marcos em ${pl.marcos.reduce((a, m) => a + m.semanas, 0)} semanas, ${String(pl.horas).replace(".", ",")} horas ao todo, com entrega em ${dataBr(pl.fim)}.`; }
export function planoEmMarkdown(pl: Plano, papel: Papel): string {
  const L = [`# Plano do projeto: ${pl.titulo}`, "", resumoDoPlano(pl), `Papel: ${NOME_DO_PAPEL[papel]}.`, ""];
  for (const m of pl.marcos) L.push(`## ${m.n}. ${m.nome} (${dataBr(m.de)} a ${dataBr(m.ate)}, ${m.semanas} ${m.semanas === 1 ? "semana" : "semanas"})`, "", `- [ ] Entrega: ${m.entrega}`, `- [ ] Pronto quando: ${m.pronto}`, `- [ ] Seu papel: ${m.papel}`, "");
  if (pl.avisos.length) L.push("## Atenção", "", ...pl.avisos.map((a) => `- ${a}`), "");
  return `${L.join("\n").trim()}\n`;
}
