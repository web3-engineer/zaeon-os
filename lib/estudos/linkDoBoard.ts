/**
 * #947: o link de leitura/edição de um board traz `&convite=<código>`. Depois de lido, o código sai do endereço — se a
 * pessoa copiar o endereço da barra para mandar a alguém, o código não vai junto. O `board=` fica (um F5 reabre o
 * board: quem entrou pelo convite já é membro).
 */
export function enderecoSemConvite(href: string): string | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (!u.searchParams.has("convite")) return null;
  u.searchParams.delete("convite");
  return `${u.pathname}${u.search}${u.hash}`;
}

/** apaga o `convite` do endereço sem recarregar nem criar entrada nova no histórico */
export function tirarConviteDoEndereco(): void {
  try {
    const novo = enderecoSemConvite(window.location.href);
    if (novo !== null) window.history.replaceState(window.history.state, "", novo);
  } catch { /* sem history (ou bloqueado): o board abre igual */ }
}
