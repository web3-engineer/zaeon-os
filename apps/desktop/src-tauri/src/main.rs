//! A casca de computador da Zaeon: uma janela própria que abre o site. As telas são as do site; aqui só mora o que é do
//! sistema: a janela (tamanho e posição lembrados), o que fica dentro dela e o que abre no navegador, e a tela local de
//! abertura / "sem conexão" (../src/index.html).
//! Desenho: docs/superpowers/specs/2026-12-25-apps-windows-mobile-design.md

// no Windows, sem janela de terminal atrás do app
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod casa;

use tauri::webview::NewWindowResponse;
use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_opener::OpenerExt;

const JANELA: &str = "main";

/// manda para o navegador do sistema (só endereço de web ou de e-mail)
fn abrir_fora(app: &tauri::AppHandle, url: &Url) {
    if casa::pode_abrir_fora(url) {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}

/// traz a janela para a frente (o navegador estava por cima)
fn mostrar_janela(app: &tauri::AppHandle) -> Option<tauri::WebviewWindow> {
    let j = app.get_webview_window(JANELA)?;
    let _ = j.unminimize();
    let _ = j.show();
    let _ = j.set_focus();
    Some(j)
}

/// chegou um endereço zaeon://: se for a volta do login, a janela vai para a página que troca o código pela sessão
fn receber_link(app: &tauri::AppHandle, url: &Url) {
    #[cfg(debug_assertions)]
    eprintln!("[casca] link do sistema: {}://{}", url.scheme(), url.host_str().unwrap_or(""));
    let Some(codigo) = casa::codigo_do_link(url) else { return };
    let Some(volta) = casa::endereco_da_volta(casa::APP_URL, &codigo) else { return };
    if let Some(j) = mostrar_janela(app) {
        let _ = j.navigate(volta);
    }
}

fn main() {
    tauri::Builder::default()
        // uma janela só: abrir o app de novo (ou chegar um zaeon:// no Windows, que abre um 2º processo) traz a que já existe.
        // Tem que ser o 1º plugin.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _pasta| {
            mostrar_janela(app);
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        // lembra o tamanho e a posição da janela entre uma abertura e outra
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            // o instalador registra o zaeon:// no sistema; rodando sem instalar (desenvolvimento), a casca registra sozinha
            #[cfg(all(debug_assertions, any(windows, target_os = "linux")))]
            app.deep_link().register_all()?;
            let no_link = app.handle().clone();
            app.deep_link().on_open_url(move |evento| {
                for url in evento.urls() {
                    receber_link(&no_link, &url);
                }
            });

            let na_navegacao = app.handle().clone();
            let na_janela_nova = app.handle().clone();
            // o que a tela de abertura (e o site) sabem da casca: para onde ir e que estão dentro do app
            let apresentacao = format!(
                "window.__ZAEON_CASCA__ = Object.freeze({{ url: {:?}, versao: {:?}, plataforma: {:?}, ponte: true }});",
                casa::APP_URL,
                env!("CARGO_PKG_VERSION"),
                std::env::consts::OS
            );
            WebviewWindowBuilder::new(app, JANELA, WebviewUrl::App("index.html".into()))
                .title("Zaeon")
                .inner_size(1280.0, 800.0)
                .min_inner_size(420.0, 640.0)
                .zoom_hotkeys_enabled(true)
                .initialization_script(apresentacao)
                // endereço da Zaeon fica na janela; qualquer outro abre no navegador do sistema
                .on_navigation(move |url| {
                    #[cfg(debug_assertions)]
                    eprintln!("[casca] navegação: {url}");
                    // a parada de login da ponte é da Zaeon, mas acontece no navegador do sistema
                    if casa::vai_para_o_navegador(url, casa::APP_URL) {
                        abrir_fora(&na_navegacao, url);
                        return false;
                    }
                    if casa::de_casa(url, casa::APP_URL) {
                        return true;
                    }
                    #[cfg(target_os = "macos")]
                    if casa::embutido_conhecido(url) {
                        return true;
                    }
                    abrir_fora(&na_navegacao, url);
                    false
                })
                // "abrir em nova aba": o que é da Zaeon troca a página desta janela; o resto vai para o navegador.
                // Nunca nasce uma segunda janela (ela ficaria sem estas regras).
                .on_new_window(move |url, _| {
                    #[cfg(debug_assertions)]
                    eprintln!("[casca] janela nova pedida: {url}");
                    if casa::vai_para_o_navegador(&url, casa::APP_URL) {
                        abrir_fora(&na_janela_nova, &url);
                    } else if casa::de_casa(&url, casa::APP_URL) {
                        if let Some(j) = na_janela_nova.get_webview_window(JANELA) {
                            let _ = j.navigate(url);
                        }
                    } else {
                        abrir_fora(&na_janela_nova, &url);
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("a Zaeon não conseguiu abrir a janela");
}
