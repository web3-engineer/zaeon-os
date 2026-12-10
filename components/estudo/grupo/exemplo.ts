/**
 * Um projeto de grupo de mentira (robô seguidor de linha, hardware) pra prévia /zz-grupo e os testes do painel:
 * uma tarefa de cada estado, uma recusa do Fiscal, uma esperando o dono e o placar.
 */
import type { LinhaPlacar, TarefaPublica } from "@/lib/estudo/tarefas/server";

export const EU_EXEMPLO = "a".repeat(24);
export const BIA_EXEMPLO = "b".repeat(24);
export const CAIO_EXEMPLO = "c".repeat(24);

const t = (o: Partial<TarefaPublica> & Pick<TarefaPublica, "id" | "indice" | "titulo">): TarefaPublica => ({
  descricao: "", criterio: "", tipoProva: "foto_video", peso: 1, final: false, estado: "aberta", recusada: false, ...o,
});

export const TAREFAS_EXEMPLO: TarefaPublica[] = [
  t({ id: "1".repeat(24), indice: 0, titulo: "Montar o chassi e os motores", peso: 2, parte: "Chassi", criterio: "Foto do chassi montado com os dois motores presos e as rodas girando." }),
  t({ id: "2".repeat(24), indice: 1, titulo: "Calibrar os sensores de linha", peso: 1, tipoProva: "log", parte: "Sensores", criterio: "Log com a leitura dos 5 sensores sobre branco e sobre preto.",
    estado: "pega", donoId: EU_EXEMPLO, recusada: true,
    veredito: { decisao: "recusada", motivo: "O log mostra só 3 sensores; o critério pede os 5 sobre branco e sobre preto.", por: "fiscal", em: 1 } }),
  t({ id: "3".repeat(24), indice: 2, titulo: "Escrever o controle PID", peso: 3, tipoProva: "commit", parte: "Firmware", criterio: "Commit com o PID e um teste de bancada no README.",
    estado: "entregue", donoId: BIA_EXEMPLO, prova: { links: ["https://github.com/exemplo/robo/commit/abc1234"], texto: "PID com Kp, Ki e Kd ajustáveis.", em: 2 } }),
  t({ id: "4".repeat(24), indice: 3, titulo: "Vídeo do robô fazendo a curva em S", peso: 2, criterio: "Vídeo do robô completando a curva em S sem sair da linha.",
    estado: "aguardando", donoId: CAIO_EXEMPLO, prova: { links: ["https://youtu.be/exemplo"], texto: "Duas voltas seguidas.", em: 3 },
    veredito: { decisao: "aguardando", motivo: "O Fiscal não conseguiu decidir sozinho; o dono do estudo confere a entrega.", por: "fiscal", em: 4 } }),
  t({ id: "5".repeat(24), indice: 4, titulo: "Lista de peças com custo", peso: 1, tipoProva: "link", parte: "Chassi", criterio: "Planilha pública com peça, quantidade e preço.",
    estado: "provada", donoId: BIA_EXEMPLO, prova: { links: ["https://docs.google.com/spreadsheets/d/exemplo"], texto: "Total R$ 212.", em: 5 },
    veredito: { decisao: "provada", motivo: "A planilha tem as 14 peças com quantidade e preço.", por: "fiscal", em: 6 } }),
  t({ id: "6".repeat(24), indice: 5, titulo: "Entrega final", peso: 3, final: true, criterio: "Vídeo do robô completando a pista inteira + link do repositório." }),
];

export const PLACAR_EXEMPLO: LinhaPlacar[] = [
  { userId: BIA_EXEMPLO, nome: "Bia", pontos: 10, provadas: 1, emAndamento: 1 },
  { userId: EU_EXEMPLO, nome: "Você", pontos: 0, provadas: 0, emAndamento: 1 },
  { userId: CAIO_EXEMPLO, nome: "Caio", pontos: 0, provadas: 0, emAndamento: 1 },
];
