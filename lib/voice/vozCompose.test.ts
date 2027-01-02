/**
 * "A voz da Zaeon sobe em todo deploy, rápida e sem nada de fora", provado lendo o compose, o deploy e a imagem.
 * Em 01/2027 o motor (PyTorch, 8 linhas soltas, fora da lista enxuta do deploy) levava 22–36 s por frase e o vídeo
 * do documento não fechava. Estas linhas são o que segura a correção: se alguém tirar um teto, o teste é o que muda.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const raiz = path.resolve(__dirname, "../..");
const ler = (p: string) => readFileSync(path.join(raiz, p), "utf8");
const compose = ler("docker-compose.beta.yml"), wf = ler(".github/workflows/deploy.yml");
const dockerfile = ler("voice-engine/Dockerfile"), requisitos = ler("voice-engine/requirements.txt"), motor = ler("voice-engine/engine.py"), modelos = ler("voice-engine/modelos.txt");
function servico(nome: string): string {
  const linhas = compose.split("\n"), i = linhas.findIndex((l) => l === `  ${nome}:`);
  if (i < 0) return "";
  const out: string[] = [];
  for (const l of linhas.slice(i + 1)) { if (/^ {2}\S/.test(l) || /^\S/.test(l)) break; out.push(l); }
  return out.filter((l) => !/^\s*#/.test(l)).join("\n");
}
const voz = servico("voice-engine");

describe("docker-compose — voice-engine", () => {
  it("sobe na lista enxuta do deploy (senão a correção nunca chega à produção)", () => {
    // a lista do deploy PADRÃO (o ramo `else` do WITH_VOICE), não qualquer atribuição de SERVICES
    const enxuta = /\n\s+else\n\s+SERVICES="([^"]+)"[^\n]*\n\s+NODEPS="--no-deps"/.exec(wf)?.[1] ?? "";
    expect(enxuta.split(/\s+/)).toEqual(expect.arrayContaining(["web", "voice-engine"]));
  });
  it("tem teto de linhas por fala, de falas ao mesmo tempo, de processador e de memória", () => {
    expect(voz).toMatch(/ZAEON_TTS_THREADS: \$\{ZAEON_TTS_THREADS:-2\}/); expect(voz).toMatch(/ZAEON_TTS_VAGAS: \$\{ZAEON_TTS_VAGAS:-2\}/);
    expect(voz).toMatch(/limits:\s*\{ memory: 3g, cpus: "4" \}/);
  });
  it("só fala: sem credencial, sem volume, sem porta pública, raiz só de leitura, sem capacidades", () => {
    for (const proibido of [/^\s*ports:/m, /env_file/, /^\s*volumes:/m, /privileged/, /network_mode/, /docker\.sock/, /cap_add/]) expect(voz).not.toMatch(proibido);
    for (const exigido of [/expose:\s*\["8004"\]/, /read_only:\s*true/, /cap_drop:\s*\[ALL\]/, /no-new-privileges:true/, /init:\s*true/, /tmpfs:\s*\["\/tmp:exec,size=128m"\]/]) expect(voz).toMatch(exigido);
    expect(compose).not.toMatch(/hf_cache/);
  });
  it("o site E o worker chamam o motor pelo nome do serviço (com CHAT_BG o vídeo pedido no chat narra no worker)", () => {
    for (const quem of ["web", "worker"]) expect(servico(quem), quem).toMatch(/VOICE_ENGINE_URL: http:\/\/voice-engine:8004/);
  });
});

describe("voice-engine — a imagem", () => {
  it("sem PyTorch: Kokoro no onnxruntime, com todas as versões travadas", () => {
    expect(requisitos).not.toMatch(/^\s*(torch|kokoro)\b(?!-onnx)/m); expect(dockerfile).not.toMatch(/pip install[^\n]*torch|pytorch\.org/i);
    const linhas = requisitos.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#"));
    for (const l of linhas) expect(l, l).toMatch(/^[a-z0-9_.\-\[\]]+==[0-9][0-9a-z.]*$/i);
    expect(requisitos).toMatch(/^kokoro-onnx==/m); expect(requisitos).toMatch(/^onnxruntime==/m);
  });
  it("os modelos vão dentro da imagem, conferidos por sha256, e a imagem prova que fala sem rede", () => {
    const linhas = modelos.split("\n").filter((l) => l.trim());
    expect(linhas.map((l) => l.split(/\s+/)[1])).toEqual(["kokoro.onnx", "kokoro-voices.bin"]);
    for (const l of linhas) expect(l, l).toMatch(/^[0-9a-f]{64} \S+ https:\/\/github\.com\/thewh1teagle\/kokoro-onnx\/releases\/download\/\S+$/);
    expect(dockerfile).toMatch(/RUN python baixar\.py \/modelos/); expect(ler("voice-engine/baixar.py")).toMatch(/sha256/);
    expect(dockerfile).toMatch(/HF_HUB_OFFLINE=1 python -c "import engine; w = engine\._synthesize_kokoro/);
    expect(dockerfile).toMatch(/HEALTHCHECK/); expect(dockerfile).toMatch(/^USER nobody$/m); expect(motor).toMatch(/disable_telemetry_events\(\)/);
  });
  it("o motor fixa as linhas de processamento e faz fila nas falas", () => {
    expect(motor).toMatch(/intra_op_num_threads = THREADS/); expect(motor).toMatch(/BoundedSemaphore\(VAGAS\)/); expect(motor).toMatch(/with _VEZ:\n\s+return _falar\(text, voice_id\)/);
    expect(motor).toMatch(/with _CARGA:/);   // a carga do modelo é uma só
    expect(motor).toMatch(/_inteiro\("ZAEON_TTS_THREADS", 2, 1, 16\)/); expect(motor).toMatch(/_inteiro\("ZAEON_TTS_VAGAS", 2, 1, 8\)/);
  });
});

describe("vídeo do documento — ligado por padrão", () => {
  it("no navegador e no servidor (0 desliga numa emergência)", () => {
    expect(servico("web")).toMatch(/NEXT_PUBLIC_VIDEO_DOC: \$\{NEXT_PUBLIC_VIDEO_DOC:-1\}/);
    for (const quem of ["web", "worker"]) expect(servico(quem), quem).toMatch(/VIDEO_DOC: \$\{VIDEO_DOC:-1\}/);
    expect(wf).toMatch(/NEXT_PUBLIC_VIDEO_DOC: \$\{\{ vars\.NEXT_PUBLIC_VIDEO_DOC \|\| '1' \}\}/); expect(wf).toMatch(/\n\s+VIDEO_DOC: \$\{\{ vars\.VIDEO_DOC \|\| '1' \}\}/);
  });
  it("narra tantas frases ao mesmo tempo quantas vagas o motor tem", () => {
    expect(ler("lib/videodoc/gerar-server.ts")).toMatch(/const TTS_PARALELO = 2;/);
  });
});
