"use client";
/** A bancada de engenharia inteira numa página: chapa para corte, peça por fórmula em STL, viga, Terraform em diagrama, braço em URDF e leitura de teste.
 *  Só contas no aparelho da pessoa; nada é enviado nem guardado, por isso não pede login. */
import { ChapaDeCorte, ContaDaViga, InfraEmDiagrama } from "./BancadaDeEngenharia";
import { BracoEmUrdf, LeituraDeTeste } from "./BancadaDeMecanismos";
import PecaPorFormula from "./PecaPorFormula";
import AnaliseDeResultados from "@/components/ciencia/AnaliseDeResultados";
import ValidacaoDeMetodo from "@/components/ciencia/ValidacaoDeMetodo";
import CadernoDaPesquisa from "@/components/ciencia/CadernoDaPesquisa";
import ConferirLatex from "@/components/docs/ConferirLatex";
import VarreduraDeConfig from "@/components/agente/VarreduraDeConfig";
import MemoriaDoProjeto from "@/components/agente/MemoriaDoProjeto";
import EditorDeHabilidade from "@/components/agente/EditorDeHabilidade";

export default function PaginaDaBancada() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-12 px-5 pb-16 pt-28">
      <header><h1 className="text-3xl font-bold text-slate-900 dark:text-white">Bancada de engenharia</h1><p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-white/60">Ferramentas de conta e desenho que rodam aqui no seu aparelho. Nada do que você digitar sai dele.</p></header>
      <ChapaDeCorte /><PecaPorFormula /><ContaDaViga /><InfraEmDiagrama /><BracoEmUrdf /><AnaliseDeResultados /><ValidacaoDeMetodo /><CadernoDaPesquisa /><LeituraDeTeste /><ConferirLatex /><VarreduraDeConfig /><MemoriaDoProjeto /><EditorDeHabilidade />
    </main>
  );
}
