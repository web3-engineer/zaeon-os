"use client";
// PRÉVIA LOCAL (sem login nem banco): o painel de dados de uma planilha e o gráfico com hastes de erro.
import PainelDeDados, { PainelDeArquivo } from "@/components/docs/PainelDeDados";
import GraficoDados from "@/components/chat/GraficoDados";

const CSV = "cidade;curso;turno;alunos;nota\nFortaleza;Medicina;manhã;120;8,4\nFortaleza;Direito;noite;90;7,1\nFortaleza;Computação;noite;75;7,9\nRecife;Medicina;manhã;110;8,1\nRecife;Direito;noite;60;6,8\nRecife;Computação;manhã;;7,5\nNatal;Medicina;manhã;70;7,7\nNatal;Computação;noite;55;7,2\n";
const ERRO = JSON.stringify({ titulo: "Horas de sono por grupo", unidade: "h", fonte: "exemplo desta prévia", barras: [{ rotulo: "Controle", valores: [7.1, 7.4, 6.8, 7.6, 7.2] }, { rotulo: "Café à noite", valores: [5.9, 6.4, 5.2, 6.1, 5.6] }, { rotulo: "Chá", valor: 6.9, erro: 0.3 }] });

export default function Pagina() {
  return (
    <main className="mx-auto max-w-4xl px-5 pb-10 pt-28">
      <PainelDeDados nome="turmas.csv" csv={CSV} />
      <h2 className="mt-10 text-xl font-bold text-slate-900 dark:text-white">Gráfico com hastes de erro</h2>
      <GraficoDados json={ERRO} />
      <div className="mt-10"><PainelDeArquivo /></div>
    </main>
  );
}
