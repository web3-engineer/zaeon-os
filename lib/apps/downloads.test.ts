// @vitest-environment node
/** A seção App da página inicial: de onde vêm os instaladores, a rota fixa /baixar/<plataforma>, e o que a página promete. */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { LANCAMENTOS, PLATAFORMAS, REPOSITORIO, ROTA_DA_SECAO, ehPlataforma, enderecoDoArquivo, rotaDoDownload } from "./downloads";
import { aparelhoDe } from "./aparelho";
import { GET } from "@/app/baixar/[plataforma]/route";

const ler = (p: string) => readFileSync(p, "utf8");
const pedir = (plataforma: string) => GET(new Request(`http://localhost:3000/baixar/${plataforma}`), { params: { plataforma } });

describe("instaladores · de onde vêm", () => {
  it("cada lançamento aponta para um arquivo do repositório público, com a etiqueta que o fluxo de publicação usa", () => {
    for (const p of PLATAFORMAS) {
      const l = LANCAMENTOS[p];
      if (!l) { expect(enderecoDoArquivo(p)).toBeNull(); continue; }
      expect(l.etiqueta).toBe(`app-${p}-v${l.versao}`);
      expect(l.versao).toMatch(/^\d+\.\d+\.\d+$/);
      expect(enderecoDoArquivo(p)).toBe(`https://github.com/${REPOSITORIO}/releases/download/${l.etiqueta}/${l.arquivo}`);
    }
  });

  it("o instalador de Windows é o .exe que o Tauri gera para a versão anunciada", () => {
    const w = LANCAMENTOS.windows;
    expect(w).not.toBeNull();
    expect(w!.arquivo).toBe(`Zaeon_${w!.versao}_x64-setup.exe`);
  });

  it("o app de Android é o APK assinado que o fluxo publica no lançamento da etiqueta", () => {
    const a = LANCAMENTOS.android;
    expect(a).not.toBeNull();
    expect(a!.arquivo).toBe("zaeon-android.apk");
    expect(a!.etiqueta).toBe(`app-android-v${a!.versao}`);
    expect(enderecoDoArquivo("android")).toBe(`https://github.com/${REPOSITORIO}/releases/download/${a!.etiqueta}/zaeon-android.apk`);
  });

  // sem esta linha o app instala e abre, mas com a barra de endereço do Chrome em cima
  it("o site reconhece a chave que assina o APK anunciado (assetlinks.json)", () => {
    const lista = JSON.parse(ler("public/.well-known/assetlinks.json")) as Array<{
      relation: string[]; target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] };
    }>;
    expect(lista.length).toBeGreaterThan(0);
    for (const e of lista) {
      expect(e.relation).toContain("delegate_permission/common.handle_all_urls");
      expect(e.target).toMatchObject({ namespace: "android_app", package_name: "br.com.zaeon.app" });
      expect(e.target.sha256_cert_fingerprints.length).toBeGreaterThan(0);
      for (const d of e.target.sha256_cert_fingerprints) expect(d).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    }
  });

  // a casca e os fluxos chegam por outros PRs; quando estiverem na árvore, a página não pode anunciar outra coisa
  it("bate com a casca e com os fluxos de publicação, quando eles estão na árvore", () => {
    const w = LANCAMENTOS.windows!;
    if (existsSync("apps/desktop/src-tauri/tauri.conf.json")) {
      const conf = JSON.parse(ler("apps/desktop/src-tauri/tauri.conf.json"));
      expect(w.arquivo.startsWith(`${conf.productName}_`)).toBe(true);
    }
    if (existsSync(".github/workflows/app-windows.yml")) expect(ler(".github/workflows/app-windows.yml")).toContain('tags: ["app-windows-v*"]');
    if (existsSync(".github/workflows/app-android.yml")) {
      const fluxo = ler(".github/workflows/app-android.yml");
      expect(fluxo).toContain('tags: ["app-android-v*"]');
      expect(fluxo).toContain("zaeon-android.apk");
    }
  });
});

describe("instaladores · a rota fixa /baixar/<plataforma>", () => {
  it("manda para o arquivo do lançamento atual e não deixa o navegador guardar a resposta", () => {
    for (const p of ["windows", "android"] as const) {
      const r = pedir(p);
      expect(r.status, p).toBe(302);
      expect(r.headers.get("Location"), p).toBe(enderecoDoArquivo(p));
      expect(r.headers.get("Location"), p).toMatch(/^https:\/\/github\.com\//);
      expect(r.headers.get("Cache-Control"), p).toBe("no-store");
    }
  });

  it("plataforma sem instalador ou nome desconhecido voltam para a seção, nunca para fora do site", () => {
    for (const nome of ["android", "iphone", "linux", "..", "https://evil.io", "windows/x", "WINDOWS", ""]) {
      if (ehPlataforma(nome) && enderecoDoArquivo(nome)) continue;
      const r = pedir(nome);
      expect(r.status, nome).toBe(302);
      expect(r.headers.get("Location"), nome).toBe(ROTA_DA_SECAO);
    }
  });

  it("o destino é relativo ou do GitHub: nada do endereço pedido entra nele", () => {
    for (const p of PLATAFORMAS) {
      const destino = pedir(p).headers.get("Location")!;
      expect(destino === ROTA_DA_SECAO || destino.startsWith(`https://github.com/${REPOSITORIO}/releases/download/`)).toBe(true);
    }
    expect(rotaDoDownload("windows")).toBe("/baixar/windows");
  });
});

describe("instaladores · o aparelho de quem está lendo", () => {
  it("reconhece Windows, Android, iPhone e o iPad que se apresenta como Mac", () => {
    expect(aparelhoDe("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36")).toBe("windows");
    expect(aparelhoDe("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36", 5)).toBe("android");
    expect(aparelhoDe("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", 5)).toBe("iphone");
    expect(aparelhoDe("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", 5)).toBe("iphone");
  });
  it("Mac, Linux e o que não se sabe ficam sem destaque", () => {
    expect(aparelhoDe("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", 0)).toBeNull();
    expect(aparelhoDe("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36")).toBeNull();
    expect(aparelhoDe("")).toBeNull();
  });
});

describe("seção App · na página", () => {
  const CHAVES = ["titulo", "subtitulo", "este", "em_breve", "windows_texto", "windows_baixar", "windows_nota", "android_texto",
    "android_passos", "android_baixar", "android_nota", "iphone_nome", "iphone_texto", "iphone_passos", "rodape"];

  it("os textos existem nos 7 idiomas, e as notas de versão mostram a versão", () => {
    for (const l of ["pt", "en", "es", "fr", "de", "ko", "zh"]) {
      const j = JSON.parse(ler(`public/locales/${l}/common.json`));
      expect(j.siteNav.app, l).toBeTruthy();
      for (const c of CHAVES) expect(j.landing.interface[`app_${c}`], `${l}.${c}`).toBeTruthy();
      expect(j.landing.interface.app_windows_nota, l).toContain("{{versao}}");
      expect(j.landing.interface.app_android_nota, l).toContain("{{versao}}");
      // quem instala pelo navegador precisa do endereço escrito
      expect(j.landing.interface.app_android_passos, l).toContain("zaeon.com.br");
      expect(j.landing.interface.app_iphone_passos, l).toContain("zaeon.com.br");
    }
  });

  it("a seção fica antes das dúvidas, e o menu e o rodapé levam até ela", () => {
    const pagina = ler("app/HomeLanding.tsx");
    expect(pagina.indexOf("<BaixarApp />")).toBeGreaterThan(-1);
    expect(pagina.indexOf("<BaixarApp />")).toBeLessThan(pagina.indexOf("<Faq />"));
    expect(ler("components/main/BaixarApp.tsx")).toContain('<section id="app"');
    expect(ler("components/main/navbar.tsx")).toContain('{ id: "app", href: HREF_DO_ITEM.app, rotulo: t("siteNav.app") }');
    expect(ler("lib/ui/marketplaceRota.ts")).toContain('app: "/#app"');
    expect(ler("components/main/footer.tsx")).toContain('{ label: "app_rodape", href: "/#app" }');
  });

  it("clicar de novo no link da seção em que a página já está também rola até ela", () => {
    const pagina = ler("app/HomeLanding.tsx");
    expect(pagina).toMatch(/destino\.pathname === window\.location\.pathname && destino\.hash === window\.location\.hash\) irPraAncora\(\)/);
    expect(pagina).toContain('document.addEventListener("click", noClique)');
    expect(pagina).toContain('document.removeEventListener("click", noClique)');
  });
});
