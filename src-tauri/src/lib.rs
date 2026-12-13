mod mouse_buttons;

use tauri::Emitter;
#[cfg(desktop)]
use tauri::Manager;

/// Réglage « Boutons latéraux de la souris ».
#[tauri::command]
fn set_side_buttons_enabled(enabled: bool) {
    mouse_buttons::set_enabled(enabled);
}

/// Fenêtre fantôme d'un onglet glissé : éphémère, jamais restaurée ni enregistrée
/// (même label que `DRAG_GHOST_LABEL` dans src/lib/platform/window.ts).
#[cfg(desktop)]
const DRAG_GHOST_LABEL: &str = "drag-ghost";

/// La fenêtre principale est l'application : une seconde instance ne fait que la remettre au premier plan.
#[cfg(desktop)]
fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    // Plugins desktop. Le plugin single-instance doit être enregistré en premier.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main_window(app);
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_denylist(&[DRAG_GHOST_LABEL])
                .build(),
        );

    builder
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![set_side_buttons_enabled])
        .setup(|app| {
            // Activé par défaut ; le réglage enregistré est appliqué ensuite par le front.
            let handle = app.handle().clone();
            mouse_buttons::start(move |direction| {
                let _ = handle.emit(direction.event_name(), ());
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erreur au lancement de Kompas");
}
