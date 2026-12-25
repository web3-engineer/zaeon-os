/**
 * Onde está o instalador de cada app da Zaeon. É daqui que a seção "App" da página inicial e a rota /baixar/<plataforma> leem.
 *
 * Os arquivos ficam nos LANÇAMENTOS do GitHub (o repositório é público): quem publica é a etiqueta `app-windows-v*` ou
 * `app-android-v*` (.github/workflows/app-windows.yml e app-android.yml). O servidor da Zaeon não guarda nem entrega
 * instalador (a banda dele é curta).
 *
 * Para trocar de versão: publique a etiqueta nova, espere o lançamento aparecer e mude a linha aqui.
 * `null` = ainda não existe instalador público daquela plataforma; a seção mostra só o caminho pelo navegador.
 *  - Android: o APK é assinado com a chave do dono (segredos do repositório). A impressão digital dela tem de estar em
 *    public/.well-known/assetlinks.json, senão o app abre com a barra de endereço do Chrome.
 */
export const REPOSITORIO = "web3-engineer/zaeon-os";

export const PLATAFORMAS = ["windows", "android"] as const;
export type Plataforma = (typeof PLATAFORMAS)[number];

export type Lancamento = {
  /** a versão que a pessoa lê na página */
  versao: string;
  /** a etiqueta do lançamento no GitHub */
  etiqueta: string;
  /** o nome exato do arquivo dentro do lançamento */
  arquivo: string;
};

export const LANCAMENTOS: Record<Plataforma, Lancamento | null> = {
  windows: { versao: "0.2.0", etiqueta: "app-windows-v0.2.0", arquivo: "Zaeon_0.2.0_x64-setup.exe" },
  android: { versao: "0.1.1", etiqueta: "app-android-v0.1.1", arquivo: "zaeon-android.apk" },
};

export const ehPlataforma = (s: string): s is Plataforma => (PLATAFORMAS as readonly string[]).includes(s);

/** o endereço do arquivo no GitHub, ou `null` se a plataforma ainda não tem instalador */
export function enderecoDoArquivo(p: Plataforma): string | null {
  const l = LANCAMENTOS[p];
  return l ? `https://github.com/${REPOSITORIO}/releases/download/${l.etiqueta}/${encodeURIComponent(l.arquivo)}` : null;
}

/** o endereço que a página usa: fica no nosso domínio e não muda de uma versão para outra */
export const rotaDoDownload = (p: Plataforma): string => `/baixar/${p}`;

/** de volta à seção, quando não há o que baixar */
export const ROTA_DA_SECAO = "/#app";
