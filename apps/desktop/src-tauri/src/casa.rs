//! O que é "de casa": os endereços que ficam DENTRO da janela. Todo o resto abre no navegador do sistema.
use url::Url;

/// o endereço da Zaeon que a casca abre. Trocar na compilação: `ZAEON_APP_URL=https://… tauri build`
pub const APP_URL: &str = match option_env!("ZAEON_APP_URL") {
    Some(u) => u,
    None => "https://zaeon.com.br",
};

/// a tela local de abertura (e de "sem conexão"): `tauri://localhost` no Mac e no Linux, `http(s)://tauri.localhost` no Windows
fn tela_local(u: &Url) -> bool {
    u.scheme() == "tauri" || (matches!(u.scheme(), "http" | "https") && u.host_str() == Some("tauri.localhost"))
}

/// `url` fica na janela? Só a tela local e a ORIGEM exata da Zaeon (mesmo esquema, mesmo nome, mesma porta).
/// Um subdomínio, um nome parecido ("zaeon.com.br.evil.io") ou `http` no lugar de `https` NÃO são de casa.
pub fn de_casa(url: &Url, app: &str) -> bool {
    if tela_local(url) || url.as_str() == "about:blank" {
        return true;
    }
    let Ok(casa) = Url::parse(app) else { return false };
    url.scheme() == casa.scheme() && url.host_str() == casa.host_str() && url.port_or_known_default() == casa.port_or_known_default()
}

/// só `http(s)` e `mailto` saem para o navegador do sistema: `file:`, `javascript:` e esquemas de outros programas não
pub fn pode_abrir_fora(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https" | "mailto")
}

/// SÓ NO MAC: lá o motor consulta a regra também para os quadros embutidos numa página (o vídeo de uma lição, a prévia de
/// um código); no Windows a regra só vale para a janela inteira. Estes são os embutidos que a Zaeon usa.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn embutido_conhecido(url: &Url) -> bool {
    if matches!(url.scheme(), "about" | "blob" | "data") {
        return true;
    }
    if url.scheme() != "https" {
        return false;
    }
    let caminho = url.path();
    match url.host_str() {
        Some("www.youtube.com" | "www.youtube-nocookie.com") => caminho.starts_with("/embed/"),
        Some("player.vimeo.com") => caminho.starts_with("/video/"),
        _ => false,
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    const APP: &str = "https://zaeon.com.br";
    fn u(s: &str) -> Url { Url::parse(s).unwrap() }

    #[test]
    fn a_zaeon_e_a_tela_local_ficam_na_janela() {
        assert!(de_casa(&u("https://zaeon.com.br/research-lab?tab=sala-de-estudos"), APP));
        assert!(de_casa(&u("https://zaeon.com.br:443/login"), APP));
        assert!(de_casa(&u("tauri://localhost/index.html"), APP));
        assert!(de_casa(&u("http://tauri.localhost/index.html"), APP));
        assert!(de_casa(&u("about:blank"), APP));
    }

    #[test]
    fn o_resto_sai_da_janela() {
        assert!(!de_casa(&u("https://accounts.google.com/o/oauth2/v2/auth"), APP));
        assert!(!de_casa(&u("https://zaeon.com.br.evil.io/login"), APP));
        assert!(!de_casa(&u("https://evil.io/?x=https://zaeon.com.br"), APP));
        assert!(!de_casa(&u("https://app.zaeon.com.br/"), APP));
        assert!(!de_casa(&u("http://zaeon.com.br/"), APP));
        assert!(!de_casa(&u("https://zaeon.com.br:8443/"), APP));
        assert!(!de_casa(&u("https://zaeon.com.br@evil.io/"), APP));
    }

    #[test]
    fn o_endereco_de_desenvolvimento_vale_por_inteiro() {
        assert!(de_casa(&u("http://localhost:3101/zz-estudo"), "http://localhost:3101"));
        assert!(!de_casa(&u("http://localhost:3000/"), "http://localhost:3101"));
    }

    #[test]
    fn so_enderecos_de_web_e_de_email_abrem_no_navegador() {
        assert!(pode_abrir_fora(&u("https://youtube.com/watch?v=1")));
        assert!(pode_abrir_fora(&u("mailto:oi@exemplo.com")));
        assert!(!pode_abrir_fora(&u("file:///etc/passwd")));
        assert!(!pode_abrir_fora(&u("javascript:alert(1)")));
        assert!(!pode_abrir_fora(&u("ms-settings:privacy")));
    }

    #[test]
    fn embutidos_do_mac_so_os_players_e_os_quadros_sem_endereco() {
        assert!(embutido_conhecido(&u("https://www.youtube-nocookie.com/embed/abc")));
        assert!(embutido_conhecido(&u("https://www.youtube.com/embed/abc")));
        assert!(embutido_conhecido(&u("https://player.vimeo.com/video/1")));
        assert!(embutido_conhecido(&u("about:srcdoc")));
        assert!(!embutido_conhecido(&u("https://www.youtube.com/watch?v=abc")));
        assert!(!embutido_conhecido(&u("https://evil.io/embed/abc")));
        assert!(!embutido_conhecido(&u("http://www.youtube.com/embed/abc")));
    }
}
