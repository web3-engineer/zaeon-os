// @vitest-environment node
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import manifest from "@/app/manifest";

/**
 * O app de Android (apps/android) é uma TWA: abre o site no Chrome do aparelho. Ele não tem código,
 * mas tem QUATRO lugares que precisam dizer a mesma coisa, e nenhum compilador confere isso:
 *
 *   1. apps/android/app/build.gradle      → a identidade do app (applicationId)
 *   2. apps/android/…/res/                → endereço de abertura, atalhos, cor de fundo
 *   3. app/manifest.ts                    → o manifesto do site (a referência)
 *   4. public/.well-known/assetlinks.json → o site dizendo "este app é meu"
 *
 * Se um deles sai do passo, o app continua instalando e abrindo, só que com a barra de endereço do
 * Chrome em cima, ou com atalho caindo em página errada. Este teste é a trava.
 */
const RAIZ = process.cwd();
const APP = join(RAIZ, "apps/android");
const RES = join(APP, "app/src/main/res");
const ler = (...p: string[]) => readFileSync(join(...p), "utf8");
const semXml = (s: string) => s.replace(/&amp;/g, "&");

const gradle = ler(APP, "app/build.gradle");
const textos = ler(RES, "values/strings.xml");
const atalhos = ler(RES, "xml/shortcuts.xml");
const manifestoDoApp = ler(APP, "app/src/main/AndroidManifest.xml");
const pacote = /applicationId '([^']+)'/.exec(gradle)?.[1] ?? "";
const texto = (nome: string) => semXml(new RegExp(`<string name="${nome}"[^>]*>([^<]*)</string>`).exec(textos)?.[1] ?? "");
const site = manifest();
const ORIGEM = "https://zaeon.com.br";

describe("app de Android · identidade", () => {
    it("o pacote é o mesmo no build, no espaço de nomes, nos atalhos e na autoridade de arquivos", () => {
        expect(pacote).toBe("br.com.zaeon.app");
        expect(/namespace '([^']+)'/.exec(gradle)?.[1]).toBe(pacote);
        const alvos = [...atalhos.matchAll(/android:targetPackage="([^"]+)"/g)].map((m) => m[1]);
        expect(alvos.length).toBeGreaterThan(0);
        expect(new Set(alvos)).toEqual(new Set([pacote]));
        expect(texto("autoridade_dos_arquivos")).toBe(`${pacote}.fileprovider`);
    });

    it("mira o Android que a loja exige e não pede permissão nenhuma", () => {
        expect(Number(/targetSdk (\d+)/.exec(gradle)?.[1])).toBeGreaterThanOrEqual(36);
        expect(manifestoDoApp).not.toMatch(/<uses-permission/);
        expect(manifestoDoApp).toMatch(/android:allowBackup="false"/);
    });
});

describe("app de Android · bate com o manifesto do site", () => {
    it("abre no mesmo endereço do app instalado pelo navegador, só mudando a marca de origem", () => {
        const doSite = new URL(site.start_url ?? "/", ORIGEM);
        const doApp = new URL(texto("endereco_de_abertura"));
        expect(doApp.origin).toBe(ORIGEM);
        expect(doApp.pathname).toBe(doSite.pathname);
        expect(doApp.searchParams.get("origem")).toBe("android");
        doSite.searchParams.delete("origem");
        doApp.searchParams.delete("origem");
        expect(doApp.search).toBe(doSite.search);
    });

    it("o domínio dos links, o manifesto e o vínculo apontam para o mesmo site", () => {
        expect(`https://${texto("dominio")}`).toBe(ORIGEM);
        expect(texto("manifesto_do_site")).toBe(`${ORIGEM}/manifest.webmanifest`);
        const vinculo = JSON.parse(texto("vinculo_com_o_site").replace(/\\"/g, '"'));
        expect(vinculo).toEqual([
            { relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "web", site: ORIGEM } },
        ]);
    });

    it("os atalhos do ícone são os do site, na mesma ordem e com o mesmo nome curto", () => {
        const doApp = [...atalhos.matchAll(/android:data="([^"]+)"/g)].map((m) => semXml(m[1]));
        const doSite = (site.shortcuts ?? []).map((a) => ORIGEM + a.url);
        expect(doApp).toEqual(doSite);
        const nomes = [...atalhos.matchAll(/android:shortcutShortLabel="@string\/([^"]+)"/g)].map((m) => texto(m[1]));
        expect(nomes).toEqual((site.shortcuts ?? []).map((a) => a.short_name));
        // o Android só mostra quatro; e o atalho só abre endereço https do próprio site
        expect(doApp.length).toBeLessThanOrEqual(4);
        for (const u of doApp) expect(new URL(u).origin).toBe(ORIGEM);
    });

    it("a tela de abertura e as barras usam o fundo escuro do site (senão pisca branco)", () => {
        const fundo = /<color name="fundo">([^<]+)<\/color>/.exec(ler(RES, "values/colors.xml"))?.[1];
        expect(fundo?.toLowerCase()).toBe(site.background_color?.toLowerCase());
        expect(fundo?.toLowerCase()).toBe(site.theme_color?.toLowerCase());
    });
});

describe("app de Android · o site reconhece o app (assetlinks.json)", () => {
    const bruto = ler(RAIZ, "public/.well-known/assetlinks.json");
    const lista = JSON.parse(bruto) as Array<{
        relation: string[];
        target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] };
    }>;

    it("é uma lista com a chave que assina o app (sem ela o app abre com a barra de endereço)", () => {
        expect(Array.isArray(lista)).toBe(true);
        expect(lista.length).toBeGreaterThan(0);
    });

    it("cada entrada é deste app, com impressão digital no formato que o Google aceita", () => {
        for (const e of lista) {
            expect(e.relation).toContain("delegate_permission/common.handle_all_urls");
            expect(e.target.namespace).toBe("android_app");
            expect(e.target.package_name).toBe(pacote);
            expect(e.target.sha256_cert_fingerprints.length).toBeGreaterThan(0);
            for (const d of e.target.sha256_cert_fingerprints) expect(d).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
        }
    });
});

describe("app de Android · a chave de assinatura nunca entra no repositório", () => {
    const todos = (pasta: string): string[] =>
        readdirSync(pasta).flatMap((n) => {
            if (n === "build" || n === ".gradle" || n === "node_modules") return [];
            const c = join(pasta, n);
            return statSync(c).isDirectory() ? todos(c) : [c];
        });

    it("não há arquivo de chave em apps/android, e o .gitignore de lá os barra", () => {
        expect(existsSync(APP)).toBe(true);
        expect(todos(APP).filter((c) => /\.(jks|keystore|p12|pfx|pem|key)$/i.test(c))).toEqual([]);
        const ignora = ler(APP, ".gitignore");
        for (const p of ["*.jks", "*.keystore", "*.p12"]) expect(ignora).toContain(p);
    });

    it("o build lê a chave e a senha só do ambiente, nunca de valor escrito no arquivo", () => {
        expect(gradle).toMatch(/storePassword System\.getenv\(/);
        expect(gradle).toMatch(/keyPassword System\.getenv\(/);
        expect(gradle).not.toMatch(/(storePassword|keyPassword)\s+['"]/);
    });
});
