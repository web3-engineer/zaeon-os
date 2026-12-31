/** RESPOSTA INTERROMPIDA: quando a pessoa aperta "Parar", o que já tinha chegado não se perde. Vira texto com uma marca no fim,
 *  para a tela e para a conversa guardada. Pedaço curto demais (nem uma frase) não vale guardar. */
export const MARCA_INTERROMPIDA = "_Resposta interrompida por você._";
export const MIN_PARA_GUARDAR = 40;
/** fecha um bloco de código que ficou aberto, para a marca não cair dentro dele */
const fecharCerca = (t: string) => ((t.match(/^```/gm) ?? []).length % 2 ? `${t}\n\`\`\`` : t);
export function textoInterrompido(parcial: string): { texto: string; guardar: boolean } {
  const t = parcial.trimEnd();
  if (!t.trim()) return { texto: "Resposta interrompida.", guardar: false };
  return { texto: `${fecharCerca(t)}\n\n${MARCA_INTERROMPIDA}`, guardar: t.trim().length >= MIN_PARA_GUARDAR };
}
