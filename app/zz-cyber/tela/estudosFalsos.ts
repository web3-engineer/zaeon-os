/**
 * estudosFalsos — os estudos DE MENTIRA da prévia (/zz-cyber/tela não tem login, e as rotas de verdade respondem 401).
 * Tudo na memória da página: nada vai ao servidor nem ao banco. Só pra conferir a tela de estudos da nave no navegador.
 */
import { LIMITE, temaValido, tituloValido, type EstudoNave, type ServicoEstudos } from "@/lib/cyber/coworking/estudosNave";

const hex = (n: number) => n.toString(16).padStart(24, "0");
export function criarEstudosFalsos(): ServicoEstudos {
  let seq = 3;
  const agora = Date.now(), dia = 86_400_000;
  const lista: EstudoNave[] = [
    { id: hex(1), titulo: "Redes neurais do zero", licoes: 12, feitas: 5, pct: 42, onde: "Retropropagação", papel: "dono", dono: null, atualizadoEm: new Date(agora).toISOString() },
    { id: hex(2), titulo: "Anatomia do coração", licoes: 8, feitas: 8, pct: 100, onde: null, papel: "dono", dono: null, atualizadoEm: new Date(agora - dia).toISOString() },
    { id: hex(3), titulo: "Cálculo: limites e derivadas", licoes: 10, feitas: 1, pct: 10, onde: "O que é um limite", papel: "leitor", dono: "Marina", atualizadoEm: new Date(agora - 6 * dia).toISOString() },
  ];
  const novo = (titulo: string): EstudoNave => { const e: EstudoNave = { id: hex(++seq), titulo, licoes: 0, feitas: 0, pct: 0, onde: null, papel: "dono", dono: null, atualizadoEm: new Date().toISOString() }; lista.unshift(e); return e; };
  const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return {
    async listar() { await espera(120); return { ok: true, valor: lista.map((e) => ({ ...e })) }; },
    async criar(titulo) { const t = tituloValido(titulo); if (!t) return { ok: false, erro: `Dê um título de até ${LIMITE.titulo} letras.` }; return { ok: true, valor: { id: novo(t).id } }; },
    async gerar(tema) { const t = temaValido(tema); if (!t) return { ok: false, erro: "Escreva o tema com 3 a 200 letras." }; await espera(600); const e = novo(t); return { ok: true, valor: { id: e.id, titulo: e.titulo } }; },
    async renomear(id, titulo) { const t = tituloValido(titulo), e = lista.find((x) => x.id === id); if (!t || !e) return { ok: false, erro: "Não deu pra mudar o título." }; e.titulo = t; return { ok: true, valor: { titulo: t } }; },
    async podeGerar() { return true; },
  };
}
