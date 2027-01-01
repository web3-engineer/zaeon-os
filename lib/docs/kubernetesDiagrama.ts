/**
 * KUBERNETES → DIAGRAMA (PURO): lê manifestos YAML colados (vários documentos separados por ---) e devolve um
 * diagrama Mermaid com os objetos e as ligações: Ingress encaminha para Service, Service seleciona a carga pelos
 * rótulos, a carga lê ConfigMap e Secret, monta volume e usa conta de serviço, o autoescalador aponta a carga.
 * Avisa o que aponta para algo que não está no texto. Só lê texto: não fala com cluster nenhum, não resolve Helm nem
 * Kustomize. O leitor de YAML é o mínimo para manifestos (mapas, listas, valores simples e coleções em linha).
 */
type No = string | No[] | { [k: string]: No };
type Linha = { rec: number; t: string };

const semComentario = (l: string): string => { let asp = ""; for (let i = 0; i < l.length; i++) { const c = l[i]; if (asp) { if (c === asp) asp = ""; } else if (c === '"' || c === "'") asp = c; else if (c === "#" && (i === 0 || /\s/.test(l[i - 1]))) return l.slice(0, i); } return l; };
const escalar = (s: string): string => { const t = s.trim(); return /^(["']).*\1$/.test(t) ? t.slice(1, -1) : t; };
function partes(s: string): string[] { const out: string[] = []; let fundo = 0, asp = "", ini = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (asp) { if (c === asp) asp = ""; } else if (c === '"' || c === "'") asp = c; else if (c === "{" || c === "[") fundo++; else if (c === "}" || c === "]") fundo--; else if (c === "," && fundo === 0) { out.push(s.slice(ini, i)); ini = i + 1; } } out.push(s.slice(ini)); return out.map((p) => p.trim()).filter(Boolean); }
function valor(s: string): No {
  const t = s.trim();
  if (t.startsWith("{") && t.endsWith("}")) { const o: { [k: string]: No } = {}; for (const p of partes(t.slice(1, -1))) { const i = p.indexOf(":"); if (i > 0) o[escalar(p.slice(0, i))] = valor(p.slice(i + 1)); } return o; }
  if (t.startsWith("[") && t.endsWith("]")) return partes(t.slice(1, -1)).map(valor);
  return escalar(t);
}
const CHAVE = /^((?:"[^"]*"|'[^']*'|[^\s:#][^:]*?))\s*:(?:\s+(.*))?$/;
function bloco(ls: Linha[], i: number, rec: number): [No, number] {
  if (i >= ls.length || ls[i].rec < rec) return ["", i];
  const base = ls[i].rec;
  if (/^-(\s|$)/.test(ls[i].t)) {
    const lista: No[] = [];
    while (i < ls.length && ls[i].rec === base && /^-(\s|$)/.test(ls[i].t)) {
      const resto = ls[i].t.replace(/^-\s*/, ""), dentro = base + (ls[i].t.length - resto.length);
      if (!resto) { const [v, j] = bloco(ls, i + 1, base + 1); lista.push(v); i = j; }
      else if (CHAVE.test(resto) && !/^[{[]/.test(resto)) { const copia = ls.slice(); copia[i] = { rec: dentro, t: resto }; const [v, j] = bloco(copia, i, dentro); lista.push(v); i = j; }
      else { lista.push(valor(resto)); i++; }
    }
    return [lista, i];
  }
  const mapa: { [k: string]: No } = {};
  while (i < ls.length && ls[i].rec === base && !/^-(\s|$)/.test(ls[i].t)) {
    const m = ls[i].t.match(CHAVE); if (!m) { i++; continue; }
    const k = escalar(m[1]), v = (m[2] ?? "").trim();
    if (/^[|>][+-]?\d*$/.test(v)) { i++; while (i < ls.length && ls[i].rec > base) i++; mapa[k] = ""; }
    else if (v) { mapa[k] = valor(v); i++; }
    else if (i + 1 < ls.length && (ls[i + 1].rec > base || (ls[i + 1].rec === base && /^-(\s|$)/.test(ls[i + 1].t)))) { const [f, j] = bloco(ls, i + 1, ls[i + 1].rec); mapa[k] = f; i = j; }
    else { mapa[k] = ""; i++; }
  }
  return [mapa, i];
}
export function lerYaml(texto: string): No[] {
  return String(texto ?? "").slice(0, 400_000).replace(/\r\n?/g, "\n").split(/^---[ \t]*$/m).map((doc) => {
    const ls: Linha[] = doc.split("\n").map(semComentario).filter((l) => l.trim() && !/^(%|\.\.\.)/.test(l)).map((l) => ({ rec: l.length - l.trimStart().length, t: l.trim() }));
    return ls.length ? bloco(ls, 0, 0)[0] : "";
  }).filter((d) => d !== "");
}

const mapa = (n: No | undefined): { [k: string]: No } => (n && typeof n === "object" && !Array.isArray(n) ? n : {});
const lista = (n: No | undefined): No[] => (Array.isArray(n) ? n : []);
const str = (n: No | undefined): string => (typeof n === "string" ? n : "");
const ir = (n: No, ...caminho: string[]): No | undefined => { let a: No | undefined = n; for (const k of caminho) a = mapa(a)[k]; return a; };
/** todos os valores guardados sob a chave `chave`, em qualquer profundidade */
function fundo(n: No | undefined, chave: string, out: No[] = []): No[] { if (Array.isArray(n)) n.forEach((x) => fundo(x, chave, out)); else if (n && typeof n === "object") for (const [k, v] of Object.entries(n)) { if (k === chave) out.push(v); fundo(v, chave, out); } return out; }

export type Objeto = { id: string; tipo: string; nome: string; espaco: string };
export type Ligacao = { de: string; para: string; rotulo: string };
export type Leitura = { objetos: Objeto[]; ligacoes: Ligacao[]; avisos: string[] };
const CARGAS = new Set(["Deployment", "StatefulSet", "DaemonSet", "ReplicaSet", "Job", "CronJob", "Pod"]);
const GRUPO: [string, string[]][] = [["Entrada", ["Ingress", "Service", "Gateway", "HTTPRoute"]], ["Cargas", [...CARGAS]], ["Configuração e segredos", ["ConfigMap", "Secret", "ServiceAccount"]], ["Armazenamento", ["PersistentVolumeClaim", "PersistentVolume", "StorageClass"]], ["Escala e limites", ["HorizontalPodAutoscaler", "PodDisruptionBudget", "NetworkPolicy"]]];
export const grupoDoTipo = (tipo: string): string => GRUPO.find(([, ts]) => ts.includes(tipo))?.[0] ?? "Outros";

export function lerManifestos(texto: string): Leitura {
  const docs = lerYaml(texto).flatMap((d) => (str(ir(d, "kind")) === "List" ? lista(ir(d, "items")) : [d])).filter((d) => str(ir(d, "kind")) && str(ir(d, "metadata", "name"))).slice(0, 300);
  const objetos: (Objeto & { doc: No })[] = [], vistos = new Set<string>();
  for (const d of docs) { const tipo = str(ir(d, "kind")), nome = str(ir(d, "metadata", "name")), espaco = str(ir(d, "metadata", "namespace")) || "default", id = `${espaco}/${tipo}/${nome}`; if (!vistos.has(id)) { vistos.add(id); objetos.push({ id, tipo, nome, espaco, doc: d }); } }
  const achar = (espaco: string, tipo: string, nome: string) => objetos.find((o) => o.espaco === espaco && o.tipo === tipo && o.nome === nome);
  const ligacoes: Ligacao[] = [], avisos: string[] = [], feitas = new Set<string>();
  const ligar = (de: Objeto, para: Objeto, rotulo: string) => { const k = `${de.id}>${para.id}>${rotulo}`; if (de.id !== para.id && !feitas.has(k)) { feitas.add(k); ligacoes.push({ de: de.id, para: para.id, rotulo }); } };
  const falta = (de: Objeto, tipo: string, nome: string) => { const a = `${de.tipo} ${de.nome} aponta para ${tipo} ${nome}, que não está neste texto.`; if (!avisos.includes(a)) avisos.push(a); };
  const modelo = (o: Objeto & { doc: No }): No | undefined => (o.tipo === "Pod" ? o.doc : o.tipo === "CronJob" ? ir(o.doc, "spec", "jobTemplate", "spec", "template") : ir(o.doc, "spec", "template"));
  for (const o of objetos) {
    if (o.tipo === "Service") {
      const sel = Object.entries(mapa(ir(o.doc, "spec", "selector"))).filter(([, v]) => typeof v === "string") as [string, string][];
      if (!sel.length) continue;
      const alvos = objetos.filter((c) => CARGAS.has(c.tipo) && c.espaco === o.espaco && sel.every(([k, v]) => str(mapa(ir(modelo(c) ?? "", "metadata", "labels"))[k]) === v));
      if (alvos.length) alvos.forEach((a) => ligar(o, a, "seleciona")); else avisos.push(`Service ${o.nome} não seleciona nenhuma carga deste texto (${sel.map(([k, v]) => `${k}=${v}`).join(", ")}).`);
    } else if (o.tipo === "Ingress") {
      const nomes = [...fundo(ir(o.doc, "spec"), "service").map((s) => str(mapa(s).name)), ...fundo(ir(o.doc, "spec"), "serviceName").map(str)].filter(Boolean);
      for (const n of new Set(nomes)) { const s = achar(o.espaco, "Service", n); if (s) ligar(o, s, "encaminha"); else falta(o, "Service", n); }
    } else if (o.tipo === "HorizontalPodAutoscaler") {
      const ref = mapa(ir(o.doc, "spec", "scaleTargetRef")), a = achar(o.espaco, str(ref.kind), str(ref.name));
      if (a) ligar(o, a, "escala"); else if (str(ref.name)) falta(o, str(ref.kind) || "carga", str(ref.name));
    } else if (CARGAS.has(o.tipo)) {
      const esp = ir(modelo(o) ?? "", "spec");
      const refs: [string, string, string][] = [
        ...[...fundo(esp, "configMapRef"), ...fundo(esp, "configMapKeyRef"), ...fundo(esp, "configMap")].map((r) => ["ConfigMap", str(mapa(r).name), "lê"] as [string, string, string]),
        ...[...fundo(esp, "secretRef"), ...fundo(esp, "secretKeyRef")].map((r) => ["Secret", str(mapa(r).name), "lê"] as [string, string, string]),
        ...fundo(esp, "secret").map((r) => ["Secret", str(mapa(r).secretName), "lê"] as [string, string, string]),
        ...fundo(esp, "imagePullSecrets").flatMap((l) => lista(l).map((r) => ["Secret", str(mapa(r).name), "lê"] as [string, string, string])),
        ...fundo(esp, "persistentVolumeClaim").map((r) => ["PersistentVolumeClaim", str(mapa(r).claimName), "monta"] as [string, string, string]),
        ["ServiceAccount", str(mapa(esp).serviceAccountName), "usa"],
      ];
      for (const [tipo, nome, rot] of refs) { if (!nome) continue; const a = achar(o.espaco, tipo, nome); if (a) ligar(o, a, rot); else falta(o, tipo, nome); }
    }
  }
  return { objetos: objetos.map(({ id, tipo, nome, espaco }) => ({ id, tipo, nome, espaco })), ligacoes, avisos };
}
const idM = (id: string) => `k_${id.replace(/[^A-Za-z0-9]/g, "_")}`;
const rot = (t: string) => t.replace(/["\[\]{}<>|]/g, " ");
export function kubernetesEmMermaid(texto: string): { mermaid: string; objetos: number; ligacoes: number; avisos: string[] } | { erro: string } {
  const { objetos, ligacoes, avisos } = lerManifestos(texto);
  if (!objetos.length) return { erro: "Não achei nenhum objeto com kind e metadata.name neste texto." };
  const varios = new Set(objetos.map((o) => o.espaco)).size > 1, linhas = ["flowchart LR"], grupos = new Map<string, Objeto[]>();
  for (const o of objetos) { const g = grupoDoTipo(o.tipo); grupos.set(g, [...(grupos.get(g) ?? []), o]); }
  for (const g of [...GRUPO.map(([n]) => n), "Outros"]) { const os = grupos.get(g); if (!os) continue; linhas.push(`  subgraph ${idM(g)}["${g}"]`); for (const o of os) linhas.push(`    ${idM(o.id)}["${rot(o.nome)}<br/>${rot(o.tipo)}${varios ? `<br/>${rot(o.espaco)}` : ""}"]`); linhas.push("  end"); }
  for (const l of ligacoes) linhas.push(`  ${idM(l.de)} -->|${l.rotulo}| ${idM(l.para)}`);
  return { mermaid: linhas.join("\n"), objetos: objetos.length, ligacoes: ligacoes.length, avisos };
}
