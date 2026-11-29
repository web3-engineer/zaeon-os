/**
 * lib/estudo/intencao — o pedido, em português, de CRIAR um estudo ("cria um estudo de anatomia") ou de MOVER o que
 * está sendo salvo pra outra lição ("põe isso em Sistema Nervoso"). PURO, conservador: na dúvida, null.
 */
const limpa = (s: string) => s.trim().replace(/^["“'«]+/, "").replace(/["”'»]+$/, "").replace(/[\s.!?,;:…]+$/, "").trim().slice(0, 120);

const CRIAR = /(?:^|[^\p{L}])(?:cria|crie|criar|monta|monte|montar|faz|faça|faca|abre|abra|começa|comece|comeca)\s+(?:(?:pra|para)\s+(?:mim|gente|nós|nos)\s+)?um\s+estudo\s+(?:de|sobre|do|da|dos|das)\s+([^\n]+)/iu;
const MOVER = /(?:^|[^\p{L}])(?:põe|poe|coloca|coloque|salva|salve|move|mova|guarda|guarde)\s+(?:(?:isso|isto|aqui)\s+)?(?:em|na|no|para\s+a|para\s+o|pra)\s+(?:(?:a\s+)?li[çc][ãa]o\s+)?([^\n]+)/iu;

export function pedeCriarEstudo(texto: string): string | null {
  const m = CRIAR.exec(texto ?? "");
  const t = m ? limpa(m[1]) : "";
  // "estudo de caso / de mercado / de viabilidade / de impacto" é um gênero de trabalho, não um estudo no app
  if (/^(caso|mercado|viabilidade|impacto)/.test(t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase())) return null;
  return t || null;
}

export function pedeMoverPara(texto: string): string | null {
  const m = MOVER.exec(texto ?? "");
  const t = m ? limpa(m[1]) : "";
  return t || null;
}
