import { describe, expect, it } from "vitest";
import { kubernetesEmMermaid, lerManifestos, lerYaml } from "./kubernetesDiagrama";

const K8S = `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: site   # entrada
spec:
  rules:
    - host: exemplo.com
      http:
        paths:
          - path: /
            backend:
              service:
                name: web
                port: { number: 80 }
---
apiVersion: v1
kind: Service
metadata: { name: web }
spec:
  selector:
    app: web
  ports:
  - port: 80
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  template:
    metadata:
      labels: {app: web, camada: "frente"}
    spec:
      serviceAccountName: leitor
      containers:
        - name: app
          image: "nginx:1.27"
          command: ["sh", "-c", "echo oi # não é comentário"]
          envFrom:
            - configMapRef:
                name: web-config
            - secretRef: { name: web-segredo }
          env:
            - name: TEXTO
              value: |
                linha: solta
                outra
      volumes:
        - name: dados
          persistentVolumeClaim:
            claimName: web-dados
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: web-config
data:
  chave: valor
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: web-dados
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: web
spec:
  scaleTargetRef:
    kind: Deployment
    name: web
---
apiVersion: v1
kind: Service
metadata:
  name: orfao
spec:
  selector:
    app: ninguem
`;
describe("kubernetes em diagrama", () => {
  it("lê o YAML mínimo de manifesto: mapas, listas no mesmo recuo, coleções em linha, aspas, comentário e bloco de texto", () => {
    const d = lerYaml("a: 1\nb:\n- x: 1\n  y: [p, 'q, r']\n- z\nc: {k: v, n: {m: 2}}\nd: |\n  solto: aqui\n  # fica\ne: \"tem # dentro\" # fora\n---\n# só comentário\n---\nf: fim\n");
    expect(d).toEqual([{ a: "1", b: [{ x: "1", y: ["p", "q, r"] }, "z"], c: { k: "v", n: { m: "2" } }, d: "", e: "tem # dentro" }, { f: "fim" }]);
  });
  it("liga Ingress, Service, carga, ConfigMap, Secret, volume, conta e autoescalador, e avisa o que falta", () => {
    const r = lerManifestos(K8S);
    expect(r.objetos.map((o) => `${o.tipo}/${o.nome}`)).toEqual(["Ingress/site", "Service/web", "Deployment/web", "ConfigMap/web-config", "PersistentVolumeClaim/web-dados", "HorizontalPodAutoscaler/web", "Service/orfao"]);
    expect(r.ligacoes.map((l) => `${l.de.split("/").slice(1).join("/")} -${l.rotulo}-> ${l.para.split("/").slice(1).join("/")}`)).toEqual(["Ingress/site -encaminha-> Service/web", "Service/web -seleciona-> Deployment/web", "Deployment/web -lê-> ConfigMap/web-config", "Deployment/web -monta-> PersistentVolumeClaim/web-dados", "HorizontalPodAutoscaler/web -escala-> Deployment/web"]);
    expect(r.avisos).toEqual(["Deployment web aponta para Secret web-segredo, que não está neste texto.", "Deployment web aponta para ServiceAccount leitor, que não está neste texto.", "Service orfao não seleciona nenhuma carga deste texto (app=ninguem)."]);
  });
  it("monta o Mermaid por grupo, com o rótulo na seta; namespace separa e aparece quando há mais de um", () => {
    const r = kubernetesEmMermaid(K8S); if ("erro" in r) throw new Error(r.erro);
    expect(r).toMatchObject({ objetos: 7, ligacoes: 5 }); expect(r.mermaid.split("\n").slice(0, 3)).toEqual(["flowchart LR", '  subgraph k_Entrada["Entrada"]', '    k_default_Ingress_site["site<br/>Ingress"]']);
    expect(r.mermaid).toContain("  k_default_Service_web -->|seleciona| k_default_Deployment_web"); expect(r.mermaid).toContain('subgraph k_Escala_e_limites["Escala e limites"]');
    const dois = lerManifestos("kind: Service\nmetadata: {name: a, namespace: x}\nspec: {selector: {app: a}}\n---\nkind: Pod\nmetadata: {name: a, namespace: y, labels: {app: a}}\n");
    expect(dois.ligacoes).toEqual([]); expect(dois.avisos).toHaveLength(1);
    const m = kubernetesEmMermaid("kind: Pod\nmetadata: {name: a, namespace: y}\n---\nkind: Pod\nmetadata: {name: b}\n"); expect("mermaid" in m && m.mermaid).toContain('["a<br/>Pod<br/>y"]');
  });
  it("CronJob, Pod solto, kind List e texto sem objeto", () => {
    const r = lerManifestos("kind: List\nitems:\n- kind: CronJob\n  metadata: {name: noturno}\n  spec:\n    jobTemplate:\n      spec:\n        template:\n          metadata: {labels: {app: n}}\n          spec:\n            containers:\n            - env:\n              - valueFrom:\n                  secretKeyRef: {name: s, key: k}\n- kind: Secret\n  metadata: {name: s}\n- kind: Service\n  metadata: {name: n}\n  spec: {selector: {app: n}}\n");
    expect(r.ligacoes.map((l) => l.rotulo)).toEqual(["lê", "seleciona"]); expect(r.avisos).toEqual([]);
    expect(kubernetesEmMermaid("só prosa, nada de manifesto")).toEqual({ erro: "Não achei nenhum objeto com kind e metadata.name neste texto." }); expect(kubernetesEmMermaid("")).toHaveProperty("erro");
  });
});
