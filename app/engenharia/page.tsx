/** /engenharia: a bancada de engenharia (chapa para corte em DXF, esforço em viga, Terraform em diagrama, braço em URDF, leitura
 *  de teste). Sem login de propósito: são só contas no aparelho, nada é lido do banco nem enviado. */
import type { Metadata } from "next";
import PaginaDaBancada from "@/components/cad/PaginaDaBancada";

export const metadata: Metadata = { title: "Bancada de engenharia · Zaeon", description: "Chapa para corte, esforço em viga, Terraform em diagrama e braço de robô, calculados no seu aparelho." };
export default function Pagina() { return <PaginaDaBancada />; }
