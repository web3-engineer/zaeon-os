/** o bloco do Studio que uma mensagem do transcript carrega (sem imports de cliente: serve ao servidor também) */
export function blocoDaMensagem(w: { meta?: unknown; [k: string]: unknown }): { studioKind: string; artifactId: string; title?: string } | null {
  const b = (w.meta as { bloco?: { studioKind?: unknown; artifactId?: unknown; title?: unknown } } | undefined)?.bloco;
  if (!b || typeof b.studioKind !== "string" || typeof b.artifactId !== "string") return null;
  return { studioKind: b.studioKind, artifactId: b.artifactId, title: typeof b.title === "string" ? b.title : undefined };
}
