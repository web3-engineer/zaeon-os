/**
 * lib/mensagens/dmPessoa.ts — ACHAR ou CRIAR a conversa privada 1 a 1 entre duas pessoas (o `Canal` com `dmCom`, igual
 * ao que o convite aceito cria). Quem pode abrir assim (sem convite) a rota decide: duas pessoas que dividem um estudo.
 * Depois de aberta, a conversa segue as regras de sempre do canal (decisão do dono, 08/12: não fecha se o estudo acabar).
 * Corrida entre abas pode criar duas: vale a mais ANTIGA (como `semDuplicadas` faz com os agentes), e quem criou a que
 * perdeu a apaga (acabou de nascer, vazia), para a lista não mostrar a mesma pessoa duas vezes.
 */
export type CanalDm = { id: string; ownerId: string; dmCom: string | null; dmAgente?: string | null; acesso?: string | null; membros: string[]; createdAt: Date };
export type DmDb = {
  canal: {
    findMany(a: { where: { OR: { ownerId: string; dmCom: string }[] }; orderBy: { createdAt: "asc" } }): Promise<CanalDm[]>;
    create(a: { data: { ownerId: string; dmCom: string; acesso: "privado"; membros: string[]; agentes: string[]; titulo: string } }): Promise<CanalDm>;
    deleteMany(a: { where: { id: string } }): Promise<unknown>;
  };
};

/** só a conversa PRIVADA de DOIS: a que virou grupo (alguém entrou), abriu o acesso ou é com agente não conta */
const deDois = (c: CanalDm) => !!c.dmCom && !c.dmAgente && (c.membros ?? []).length === 0 && (c.acesso ?? "privado") === "privado";

async function existente(db: DmDb, eu: string, outro: string): Promise<CanalDm | null> {
  const cs = await db.canal.findMany({ where: { OR: [{ ownerId: eu, dmCom: outro }, { ownerId: outro, dmCom: eu }] }, orderBy: { createdAt: "asc" } });
  return cs.filter(deDois).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0] ?? null;
}

/** o id da conversa privada entre `eu` e `outro` (cria com `titulo` se ainda não existe) */
export async function abrirDmComPessoa(db: DmDb, eu: string, outro: string, titulo: string): Promise<string> {
  const ja = await existente(db, eu, outro);
  if (ja) return ja.id;
  const novo = await db.canal.create({ data: { ownerId: eu, dmCom: outro, acesso: "privado", membros: [], agentes: [], titulo } });
  // a outra aba pode ter criado no mesmo instante: as duas devolvem a mais antiga, e a mais nova (a nossa) sai
  const vencedora = (await existente(db, eu, outro))?.id ?? novo.id;
  if (vencedora !== novo.id) await db.canal.deleteMany({ where: { id: novo.id } }).catch(() => undefined);
  return vencedora;
}
