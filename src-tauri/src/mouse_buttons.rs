//! Boutons latéraux de la souris (XBUTTON1 = étape précédente, XBUTTON2 = étape suivante).
//!
//! Sous Windows, un hook bas niveau `WH_MOUSE_LL` tourne sur un thread dédié avec sa boucle de
//! messages. Son callback ne fait que pousser la direction dans un canal et rend toujours la main
//! à `CallNextHookEx` : le clic n'est jamais bloqué ni retardé. Un thread de travail lit le canal,
//! vérifie que l'option est active et que la fenêtre au premier plan est Kompas ou Dofus, puis
//! appelle `on_step`. Ailleurs que sous Windows, `start` ne fait rien.
//!
//! Ce module ne dépend pas de Tauri : `lib.rs` branche `on_step` sur l'émission des événements.

use std::sync::atomic::{AtomicBool, Ordering};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Direction {
    Previous,
    Next,
}

impl Direction {
    /// Nom de l'événement Tauri écouté par le front (`onStepEvent`).
    pub fn event_name(self) -> &'static str {
        match self {
            Direction::Previous => "step:previous",
            Direction::Next => "step:next",
        }
    }
}

static ENABLED: AtomicBool = AtomicBool::new(true);

/// Réglage « Boutons latéraux de la souris ».
pub fn set_enabled(enabled: bool) {
    ENABLED.store(enabled, Ordering::Relaxed);
}

/// Direction portée par le `mouseData` d'un `WM_XBUTTONDOWN` : son mot haut vaut
/// `XBUTTON1` (1) ou `XBUTTON2` (2).
pub fn side_button_direction(mouse_data: u32) -> Option<Direction> {
    match (mouse_data >> 16) & 0xFFFF {
        1 => Some(Direction::Previous),
        2 => Some(Direction::Next),
        _ => None,
    }
}

/// Le jeu au premier plan : un exécutable dont le nom commence par `dofus`, sans tenir compte de
/// la casse (`Dofus.exe`, `Dofus Retro.exe`).
pub fn is_allowed_foreground_exe(file_name: &str) -> bool {
    file_name.to_lowercase().starts_with("dofus")
}

/// Démarre l'écoute des boutons latéraux. À appeler une seule fois.
#[cfg(windows)]
pub fn start(on_step: impl Fn(Direction) + Send + 'static) {
    win::start(Box::new(on_step));
}

/// Démarre l'écoute des boutons latéraux. Sans effet hors Windows.
#[cfg(not(windows))]
pub fn start(on_step: impl Fn(Direction) + Send + 'static) {
    let _ = on_step;
}

#[cfg(windows)]
mod win {
    use super::{is_allowed_foreground_exe, side_button_direction, Direction, ENABLED};
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;
    use std::path::Path;
    use std::ptr;
    use std::sync::atomic::Ordering;
    use std::sync::mpsc::{self, Sender};
    use std::sync::OnceLock;
    use std::thread;

    use windows_sys::Win32::Foundation::{CloseHandle, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetForegroundWindow, GetMessageW,
        GetWindowThreadProcessId, SetWindowsHookExW, TranslateMessage, UnhookWindowsHookEx, MSG,
        MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_XBUTTONDOWN,
    };

    /// Canal vers le thread de travail, lu par le callback du hook (qui ne reçoit pas de contexte).
    static SENDER: OnceLock<Sender<Direction>> = OnceLock::new();

    pub(super) fn start(on_step: Box<dyn Fn(Direction) + Send>) {
        let (tx, rx) = mpsc::channel::<Direction>();
        if SENDER.set(tx).is_err() {
            return; // déjà démarré
        }

        let worker = thread::Builder::new()
            .name("kompas-side-buttons".into())
            .spawn(move || {
                for direction in rx {
                    if ENABLED.load(Ordering::Relaxed) && foreground_is_allowed() {
                        on_step(direction);
                    }
                }
            });
        if worker.is_err() {
            return;
        }

        let _ = thread::Builder::new()
            .name("kompas-mouse-hook".into())
            .spawn(|| unsafe { run_hook_loop() });
    }

    /// Installe le hook sur ce thread puis pompe ses messages : sans boucle de messages, Windows
    /// n'appellerait jamais le callback.
    unsafe fn run_hook_loop() {
        let module = GetModuleHandleW(ptr::null());
        let hook = SetWindowsHookExW(WH_MOUSE_LL, Some(hook_proc), module, 0);
        if hook.is_null() {
            return;
        }
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, ptr::null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        UnhookWindowsHookEx(hook);
    }

    unsafe extern "system" fn hook_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        // Seulement l'appui : traiter aussi le relâchement ferait avancer de deux étapes.
        if code >= 0 && wparam as u32 == WM_XBUTTONDOWN && lparam != 0 {
            let info = &*(lparam as *const MSLLHOOKSTRUCT);
            if let (Some(direction), Some(tx)) =
                (side_button_direction(info.mouseData), SENDER.get())
            {
                let _ = tx.send(direction);
            }
        }
        CallNextHookEx(ptr::null_mut(), code, wparam, lparam)
    }

    /// Kompas lui-même (fenêtre principale, guides détachés, chasse) ou le jeu.
    fn foreground_is_allowed() -> bool {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return false;
            }
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == 0 {
                return false;
            }
            if pid == std::process::id() {
                return true;
            }
            process_file_name(pid).is_some_and(|name| is_allowed_foreground_exe(&name))
        }
    }

    unsafe fn process_file_name(pid: u32) -> Option<String> {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return None;
        }
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let ok =
            QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, buf.as_mut_ptr(), &mut len);
        CloseHandle(process);
        if ok == 0 {
            return None;
        }
        let path = OsString::from_wide(&buf[..len as usize]);
        Path::new(&path)
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn side_button_direction_reads_the_high_word() {
        assert_eq!(
            side_button_direction(0x0001_0000),
            Some(Direction::Previous)
        );
        assert_eq!(side_button_direction(0x0002_0000), Some(Direction::Next));
        // Le mot bas n'est pas significatif pour les boutons latéraux.
        assert_eq!(side_button_direction(0x0002_0001), Some(Direction::Next));
        assert_eq!(side_button_direction(0x0000_0001), None);
        assert_eq!(side_button_direction(0x0003_0000), None);
    }

    #[test]
    fn only_dofus_executables_are_allowed_in_the_foreground() {
        for allowed in ["Dofus.exe", "Dofus Retro.exe", "DOFUS.EXE", "dofus"] {
            assert!(is_allowed_foreground_exe(allowed), "{allowed}");
        }
        for denied in ["chrome.exe", "NotDofus.exe", "Discord.exe", ""] {
            assert!(!is_allowed_foreground_exe(denied), "{denied}");
        }
    }
}
