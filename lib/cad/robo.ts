/** MECANISMOS E DESCRIÇÃO DE ROBÔ (PURO): peças ligadas por juntas, exportadas em URDF (o formato dos simuladores de robótica),
 *  com a cinemática direta para animar a montagem. Medidas em metros e radianos, como o URDF pede. */
export type TipoDeJunta = "fixa" | "giratoria" | "continua" | "prismatica";
export type Peca = { nome: string; /** caixa: comprimento, largura, altura */ caixa?: [number, number, number]; massa?: number; cor?: [number, number, number] };
export type Junta = { nome: string; tipo: TipoDeJunta; pai: string; filho: string; origem?: [number, number, number]; eixo?: [number, number, number]; limite?: { min: number; max: number } };
export type Robo = { nome: string; pecas: Peca[]; juntas: Junta[] };

const TIPO: Record<TipoDeJunta, string> = { fixa: "fixed", giratoria: "revolute", continua: "continuous", prismatica: "prismatic" };
const x = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c] as string));
const v = (a: readonly number[]) => a.map((n) => String(Number(n.toFixed(6)))).join(" ");

/** o que torna a descrição inválida: nome repetido, junta apontando para peça que não existe, mais de uma raiz, ciclo, limite faltando */
export function conferirRobo(r: Robo): string[] {
  const erros: string[] = [], nomes = new Set<string>();
  for (const p of r.pecas) { if (nomes.has(p.nome)) erros.push(`Peça repetida: ${p.nome}.`); nomes.add(p.nome); }
  const filhos = new Map<string, string>();
  for (const j of r.juntas) {
    if (!nomes.has(j.pai)) erros.push(`A junta ${j.nome} liga a peça ${j.pai}, que não existe.`);
    if (!nomes.has(j.filho)) erros.push(`A junta ${j.nome} liga a peça ${j.filho}, que não existe.`);
    if (filhos.has(j.filho)) erros.push(`A peça ${j.filho} está presa a duas juntas.`);
    filhos.set(j.filho, j.pai);
    if ((j.tipo === "giratoria" || j.tipo === "prismatica") && !j.limite) erros.push(`A junta ${j.nome} precisa de limite.`);
    if (j.limite && j.limite.min > j.limite.max) erros.push(`O limite da junta ${j.nome} está invertido.`);
  }
  const raizes = [...nomes].filter((nome) => !filhos.has(nome));
  if (r.pecas.length && raizes.length !== 1) erros.push(raizes.length ? `Há ${raizes.length} peças soltas; só uma pode ser a base.` : "As juntas formam um ciclo: nenhuma peça é a base.");
  for (const p of r.pecas) { const vistos = new Set<string>(); for (let a: string | undefined = p.nome; a; a = filhos.get(a)) { if (vistos.has(a)) { if (!erros.some((e) => e.includes("ciclo"))) erros.push("As juntas formam um ciclo."); break; } vistos.add(a); } }
  return erros;
}
export function roboEmUrdf(r: Robo): string {
  const peca = (p: Peca) => { const cx = p.caixa, m = p.massa ?? 0; const geo = cx ? `<geometry><box size="${v(cx)}"/></geometry>` : "";
    const i = cx && m ? `<inertial><mass value="${v([m])}"/><inertia ixx="${v([m * (cx[1] ** 2 + cx[2] ** 2) / 12])}" ixy="0" ixz="0" iyy="${v([m * (cx[0] ** 2 + cx[2] ** 2) / 12])}" iyz="0" izz="${v([m * (cx[0] ** 2 + cx[1] ** 2) / 12])}"/></inertial>` : "";
    return cx ? `  <link name="${x(p.nome)}">\n    <visual>${geo}${p.cor ? `<material name="${x(p.nome)}_cor"><color rgba="${v([...p.cor, 1])}"/></material>` : ""}</visual>\n    <collision>${geo}</collision>${i ? `\n    ${i}` : ""}\n  </link>` : `  <link name="${x(p.nome)}"/>`; };
  const junta = (j: Junta) => `  <joint name="${x(j.nome)}" type="${TIPO[j.tipo]}">\n    <parent link="${x(j.pai)}"/><child link="${x(j.filho)}"/>\n    <origin xyz="${v(j.origem ?? [0, 0, 0])}" rpy="0 0 0"/>${j.tipo === "fixa" ? "" : `\n    <axis xyz="${v(j.eixo ?? [0, 0, 1])}"/>`}${j.limite && j.tipo !== "continua" && j.tipo !== "fixa" ? `\n    <limit lower="${v([j.limite.min])}" upper="${v([j.limite.max])}" effort="10" velocity="1"/>` : ""}\n  </joint>`;
  return `<?xml version="1.0"?>\n<robot name="${x(r.nome)}">\n${r.pecas.map(peca).join("\n")}\n${r.juntas.map(junta).join("\n")}\n</robot>\n`;
}
/** A MESMA DESCRIÇÃO EM MJCF, o formato do simulador MuJoCo: ali as peças vão aninhadas (o filho dentro do pai), a caixa é dada
 *  pela metade de cada lado, a junta fixa é a ausência de junta e cada junta que se move ganha um motor de posição.
 *  Devolve null quando a descrição é inválida (sem uma base única o aninhamento não existe).
 *  Peça que se move sem caixa ou sem massa recebe uma inércia mínima, porque o MuJoCo recusa corpo móvel sem massa. */
export function roboEmMjcf(r: Robo): string | null {
  if (!r.pecas.length || conferirRobo(r).length) return null;
  const pecaDe = new Map(r.pecas.map((p) => [p.nome, p])), filhosDe = new Map<string, Junta[]>();
  for (const j of r.juntas) filhosDe.set(j.pai, [...(filhosDe.get(j.pai) ?? []), j]);
  const base = r.pecas.find((p) => !r.juntas.some((j) => j.filho === p.nome)); if (!base) return null;
  const move = (j: Junta | null) => !!j && j.tipo !== "fixa";
  const corpo = (p: Peca, j: Junta | null, nivel: number): string => {
    const e = "  ".repeat(nivel), cx = p.caixa, m = p.massa ?? 0, linhas: string[] = [];
    if (j && move(j)) linhas.push(`${e}  <joint name="${x(j.nome)}" type="${j.tipo === "prismatica" ? "slide" : "hinge"}" axis="${v(j.eixo ?? [0, 0, 1])}"${j.limite && j.tipo !== "continua" ? ` limited="true" range="${v([j.limite.min, j.limite.max])}"` : ""}/>`);
    if (cx) linhas.push(`${e}  <geom name="${x(p.nome)}_caixa" type="box" size="${v(cx.map((n) => n / 2))}"${m ? ` mass="${v([m])}"` : ""}${p.cor ? ` rgba="${v([...p.cor, 1])}"` : ""}/>`);
    if (move(j) && !(cx && m)) linhas.push(`${e}  <inertial pos="0 0 0" mass="0.001" diaginertia="0.000001 0.000001 0.000001"/>`);
    for (const f of filhosDe.get(p.nome) ?? []) { const filho = pecaDe.get(f.filho); if (filho) linhas.push(corpo(filho, f, nivel + 1)); }
    return `${e}<body name="${x(p.nome)}" pos="${v(j?.origem ?? [0, 0, 0])}">\n${linhas.join("\n")}${linhas.length ? "\n" : ""}${e}</body>`;
  };
  const motores = r.juntas.filter((j) => move(j)).map((j) => `    <position name="${x(j.nome)}_motor" joint="${x(j.nome)}" kp="20"${j.limite && j.tipo !== "continua" ? ` ctrllimited="true" ctrlrange="${v([j.limite.min, j.limite.max])}"` : ""}/>`);
  return `<mujoco model="${x(r.nome)}">\n  <compiler angle="radian"/>\n  <worldbody>\n${corpo(base, null, 2)}\n  </worldbody>${motores.length ? `\n  <actuator>\n${motores.join("\n")}\n  </actuator>` : ""}\n</mujoco>\n`;
}
/** valor da junta dentro do limite */
export const prender = (j: Junta, valor: number): number => j.tipo === "fixa" ? 0 : j.limite && j.tipo !== "continua" ? Math.min(j.limite.max, Math.max(j.limite.min, valor)) : valor;
/** CINEMÁTICA DIRETA NO PLANO (juntas girando em torno de Z, prismáticas ao longo do próprio X): a posição e o ângulo de cada peça.
 *  Serve para animar braços planos; junta com outro eixo é tratada como fixa. */
export function posicoesNoPlano(r: Robo, valores: Readonly<Record<string, number>>): Record<string, { x: number; y: number; angulo: number }> {
  const out: Record<string, { x: number; y: number; angulo: number }> = {}, filhosDe = new Map<string, Junta[]>();
  for (const j of r.juntas) filhosDe.set(j.pai, [...(filhosDe.get(j.pai) ?? []), j]);
  const base = r.pecas.find((p) => !r.juntas.some((j) => j.filho === p.nome)); if (!base) return out;
  const anda = (nome: string, px: number, py: number, ang: number, fundo: number) => {
    out[nome] = { x: px, y: py, angulo: ang }; if (fundo > r.pecas.length) return;
    for (const j of filhosDe.get(nome) ?? []) {
      const o = j.origem ?? [0, 0, 0], q = prender(j, valores[j.nome] ?? 0), emZ = !j.eixo || (j.eixo[2] !== 0 && j.eixo[0] === 0 && j.eixo[1] === 0);
      const desl = j.tipo === "prismatica" ? q : 0, giro = (j.tipo === "giratoria" || j.tipo === "continua") && emZ ? q * Math.sign(j.eixo?.[2] ?? 1) : 0;
      anda(j.filho, px + Math.cos(ang) * (o[0] + desl) - Math.sin(ang) * o[1], py + Math.sin(ang) * (o[0] + desl) + Math.cos(ang) * o[1], ang + giro, fundo + 1);
    }
  };
  anda(base.nome, 0, 0, 0, 0);
  return out;
}
