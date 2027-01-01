/**
 * GET /api/admin/componentes (só o console do dono: Bearer ORQUESTRA_CONSOLE_TOKEN ou super-admin).
 * O inventário do que a agente pode chamar NESTE servidor: cada ferramenta e skill com o estado e o motivo
 * (lib/inventario). Só leitura; não toca banco nem rede.
 */
import { json, negado } from "../orquestra/_comum";
import { inventarioDoServidor } from "@/lib/inventario/doServidor";
import { resumoDosAvisos } from "@/lib/agent/avisosDeFora-boot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const n = await negado(req);
  if (n) return n;
  return json({ ...inventarioDoServidor(), avisos: resumoDosAvisos() });
}
