import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/src/lib/auth";

/** O laboratório exige uma sessão também quando aberto diretamente por URL. */
export default async function ResearchLabLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login?callbackUrl=%2Fresearch-lab");
  return children;
}
