"use client";
/** A bancada inteira numa página, em quatro grupos: engenharia, ciência, documentos, agentes e código.
 *  Só contas no aparelho da pessoa; nada é enviado nem guardado, por isso não pede login. */
import { ChapaDeCorte, ContaDaViga, InfraEmDiagrama } from "./BancadaDeEngenharia";
import { BracoEmUrdf, LeituraDeTeste } from "./BancadaDeMecanismos";
import PecaPorFormula from "./PecaPorFormula";
import AnimacaoMatematica from "@/components/matematica/AnimacaoMatematica";
import Fabricabilidade from "./Fabricabilidade";
import KubernetesEmDiagrama from "./KubernetesEmDiagrama";
import AnaliseDeResultados from "@/components/ciencia/AnaliseDeResultados";
import ValidacaoDeMetodo from "@/components/ciencia/ValidacaoDeMetodo";
import CadernoDaPesquisa from "@/components/ciencia/CadernoDaPesquisa";
import SelecaoDeRepositorios from "@/components/ciencia/SelecaoDeRepositorios";
import ArvoreDePesquisa from "@/components/ciencia/ArvoreDePesquisa";
import CampoDoExperimento from "@/components/ciencia/CampoDoExperimento";
import Reprodutibilidade from "@/components/ciencia/Reprodutibilidade";
import ConferirNumeros from "@/components/ciencia/ConferirNumeros";
import NotaDasFontes from "@/components/ciencia/NotaDasFontes";
import RigorDosResultados from "@/components/ciencia/RigorDosResultados";
import ConferirExperimento from "@/components/ciencia/ConferirExperimento";
import SinaisDaCorrida from "@/components/ciencia/SinaisDaCorrida";
import ProximoPasso from "@/components/ciencia/ProximoPasso";
import ProvenienciaDeDados from "@/components/ciencia/ProvenienciaDeDados";
import ExperimentoIncremental from "@/components/ciencia/ExperimentoIncremental";
import CartaAosRevisores from "@/components/docs/CartaAosRevisores";
import EstudarVideoPelaTranscricao from "@/components/estudo/EstudarVideoPelaTranscricao";
import CompararVersoes from "@/components/docs/CompararVersoes";
import ConferirLatex from "@/components/docs/ConferirLatex";
import VarreduraDeConfig from "@/components/agente/VarreduraDeConfig";
import ContextoComoArquivos from "@/components/agente/ContextoComoArquivos";
import MemoriaDoProjeto from "@/components/agente/MemoriaDoProjeto";
import MedirMemoria from "@/components/agente/MedirMemoria";
import EditorDeHabilidade from "@/components/agente/EditorDeHabilidade";
import RevisaoDeSeguranca from "@/components/codigo/RevisaoDeSeguranca";
import DiffParaRevisao from "@/components/codigo/DiffParaRevisao";
import LerTrilha from "@/components/agente/LerTrilha";
import ComparacaoCega from "@/components/agente/ComparacaoCega";
import QuadroDeDiagrama from "@/components/diagrama/QuadroDeDiagrama";
import BancoEmDiagrama from "@/components/diagrama/BancoEmDiagrama";
import OficinaDeHipotese from "@/components/ciencia/OficinaDeHipotese";
import PlanoDeProjeto from "@/components/estudo/PlanoDeProjeto";
import MarcarImagem from "@/components/imagem/MarcarImagem";
import VerDentroDoZip from "@/components/arquivo/VerDentroDoZip";
import VerSvg from "@/components/arquivo/VerSvg";
import MapaDoCodigo from "@/components/agente/MapaDoCodigo";
import WorktreesParalelos from "@/components/agente/WorktreesParalelos";
import CadeiaDePassos from "@/components/agente/CadeiaDePassos";
import FluxoComAprovacao from "@/components/agente/FluxoComAprovacao";
import ConferirConfiguracao from "@/components/agente/ConferirConfiguracao";
import ConfigEmCamadas from "@/components/agente/ConfigEmCamadas";
import LimparRegistro from "@/components/agente/LimparRegistro";
import TriagemDeIssues from "@/components/agente/TriagemDeIssues";

const Grupo = ({ nome, children }: { nome: string; children: React.ReactNode }) => (
  <section data-grupo={nome} aria-label={nome} className="flex flex-col gap-10">
    <h2 className="border-b border-slate-200 pb-1 text-sm font-semibold text-slate-500 dark:border-white/10 dark:text-white/50">{nome}</h2>
    {children}
  </section>
);
export default function PaginaDaBancada() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-14 px-5 pb-16 pt-28">
      <header><h1 className="text-3xl font-bold text-slate-900 dark:text-white">Bancada de engenharia</h1><p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-white/60">Ferramentas de conta, desenho e conferência que rodam aqui no seu aparelho. Nada do que você digitar sai dele.</p></header>
      <Grupo nome="Engenharia"><ChapaDeCorte /><PecaPorFormula /><ContaDaViga /><InfraEmDiagrama /><KubernetesEmDiagrama /><BancoEmDiagrama /><QuadroDeDiagrama /><BracoEmUrdf /><Fabricabilidade /></Grupo>
      <Grupo nome="Ciência"><AnaliseDeResultados /><ValidacaoDeMetodo /><CadernoDaPesquisa /><ArvoreDePesquisa /><SelecaoDeRepositorios /><CampoDoExperimento /><Reprodutibilidade /><ConferirExperimento /><ExperimentoIncremental /><SinaisDaCorrida /><ProximoPasso /><ProvenienciaDeDados /><ConferirNumeros /><NotaDasFontes /><RigorDosResultados /><OficinaDeHipotese /><AnimacaoMatematica /></Grupo>
      <Grupo nome="Documentos"><ConferirLatex /><CompararVersoes /><CartaAosRevisores /><EstudarVideoPelaTranscricao /><PlanoDeProjeto /><MarcarImagem /><VerDentroDoZip /><VerSvg /></Grupo>
      <Grupo nome="Agentes e código"><LeituraDeTeste /><VarreduraDeConfig /><ConfigEmCamadas /><ConferirConfiguracao /><LimparRegistro /><MemoriaDoProjeto /><ContextoComoArquivos /><MedirMemoria /><MapaDoCodigo /><TriagemDeIssues /><WorktreesParalelos /><FluxoComAprovacao /><CadeiaDePassos /><EditorDeHabilidade /><RevisaoDeSeguranca /><DiffParaRevisao /><LerTrilha /><ComparacaoCega /></Grupo>
    </main>
  );
}
