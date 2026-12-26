// The hotkey opens a regular, independent WebView2 window. Never hook a game.
// The original HWND is local and short lived. It never crosses the IPC boundary.
use tauri::{AppHandle, WebviewWindow};

#[cfg(windows)]
mod desktop {
    use super::*;
    use std::{sync::Mutex, thread, time::Duration};
    use tauri::{Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};
    use windows_sys::Win32::{
        Foundation::{HWND, RECT},
        UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId, SetForegroundWindow},
    };

    const LABEL: &str = "game-overlay";
    #[derive(Clone, Copy, PartialEq, Eq, Default)]
    struct Target { handle: isize, pid: u32 }
    impl Target {
        fn from(hwnd: HWND) -> Self {
            let mut pid = 0;
            if !hwnd.is_null() { unsafe { GetWindowThreadProcessId(hwnd, &mut pid); } }
            Self { handle: hwnd as isize, pid }
        }
        fn foreground() -> Self { Self::from(unsafe { GetForegroundWindow() }) }
        fn valid(self) -> bool { self.pid != 0 && self == Self::from(self.handle as HWND) }
    }
    #[derive(Default)]
    struct State { target: Target, generation: u64 }
    static SESSION: Mutex<State> = Mutex::new(State { target: Target { handle: 0, pid: 0 }, generation: 0 });

    fn bounds((left, top, right, bottom): (i32,i32,i32,i32), screens: &[(i32,i32,u32,u32)]) -> Option<(i32,i32,u32,u32)> {
        screens.iter().copied().max_by_key(|&(x,y,w,h)| {
            let width = right.min(x.saturating_add(w as i32)).saturating_sub(left.max(x)).max(0);
            let height = bottom.min(y.saturating_add(h as i32)).saturating_sub(top.max(y)).max(0);
            i64::from(width) * i64::from(height)
        })
    }

    fn prepare(app: &AppHandle, state: &mut State) -> Result<(), String> {
        let target = Target::foreground();
        let mut rect = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        if !target.valid() || unsafe { GetWindowRect(target.handle as HWND, &mut rect) } == 0 {
            return Err("Aucune fenêtre au premier plan.".into());
        }
        let win = match app.get_webview_window(LABEL) {
            Some(w) => w,
            None => WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("overlay.html".into()))
                .title("HUSHBACK · Overlay").decorations(false).transparent(true).shadow(false)
                .always_on_top(true).skip_taskbar(true).resizable(false).focused(false)
                .visible(false).build().map_err(|e| e.to_string())?,
        };
        win.hide().map_err(|e| e.to_string())?;
        let monitors = win.available_monitors().map_err(|e| e.to_string())?;
        let screens: Vec<_> = monitors.iter().map(|m| (m.position().x, m.position().y, m.size().width, m.size().height)).collect();
        let (x,y,w,h) = bounds((rect.left,rect.top,rect.right,rect.bottom), &screens).ok_or("Écran introuvable.")?;
        win.set_position(PhysicalPosition::new(x, y)).map_err(|e| e.to_string())?;
        win.set_size(PhysicalSize::new(w, h)).map_err(|e| e.to_string())?;
        state.target = target;
        Ok(())
    }

    fn present(win: &WebviewWindow, state: &State, pin: bool) -> Result<(), String> {
        let own = Target::from(win.hwnd().map_err(|e| e.to_string())?.0 as HWND);
        let target = state.target;
        let current = Target::foreground();
        if !target.valid() || (current != target && current != own) { return Err("Fenêtre changée.".into()); }
        if pin {
            if current == own { unsafe { SetForegroundWindow(target.handle as HWND); } }
            win.hide().map_err(|e| e.to_string())?;
        }
        win.set_ignore_cursor_events(pin).map_err(|e| e.to_string())?;
        win.set_focusable(!pin).map_err(|e| e.to_string())?;
        win.show().map_err(|e| e.to_string())?;
        if !pin { win.set_focus().map_err(|e| e.to_string())?; }

        // Do not leave a transparent hit surface or private panels over another application.
        let expected = if pin { target } else { own };
        let generation = state.generation;
        let view = win.clone();
        thread::spawn(move || {
            loop {
                thread::sleep(Duration::from_millis(250));
                let Ok(mut session) = SESSION.lock() else { break };
                if session.generation != generation { break; }
                if Target::foreground() != expected {
                    session.generation += 1;
                    session.target = Target::default();
                    let _ = view.hide();
                    let _ = view.emit_to("main", "hb-overlay-dismiss", ());
                    break;
                }
            }
        });
        Ok(())
    }

    pub fn change(app: AppHandle, mode: String) -> Result<(), String> {
        let mut state = SESSION.lock().map_err(|e| e.to_string())?;
        state.generation += 1;
        if mode == "prepare" { return prepare(&app, &mut state); }
        if let Some(win) = app.get_webview_window(LABEL) {
            if mode == "open" || mode == "pin" {
                let result = present(&win, &state, mode == "pin");
                if result.is_err() { let _ = win.hide(); }
                return result;
            }
            if mode == "return" && state.target.valid() {
                let hwnd = win.hwnd().map_err(|e| e.to_string())?.0 as HWND;
                if unsafe { GetForegroundWindow() } == hwnd {
                    unsafe { SetForegroundWindow(state.target.handle as HWND); }
                }
            }
            win.hide().map_err(|e| e.to_string())?;
        }
        state.target = Target::default();
        if mode == "main" {
            if let Some(w) = app.get_webview_window("main") {
                w.show().map_err(|e| e.to_string())?;
                w.unminimize().map_err(|e| e.to_string())?;
                w.set_focus().map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    }

    #[cfg(test)]
    mod tests {
        use super::bounds;
        #[test]
        fn chooses_monitor_with_most_of_game() {
            let s = [(-1920,0,1920,1080),(0,0,2560,1440)];
            assert_eq!(bounds((-1920,0,10,1080), &s), Some(s[0]));
            assert_eq!(bounds((-20,0,2000,1100), &s), Some(s[1]));
            assert_eq!(bounds((0,0,500,500), &[]), None);
        }
    }
}

#[tauri::command]
pub async fn game_overlay_mode(app: AppHandle, window: WebviewWindow, mode: String) -> Result<(), String> {
    if window.label() != "main" { return Err("Accès refusé.".into()); }
    #[cfg(windows)]
    { tauri::async_runtime::spawn_blocking(move || desktop::change(app, mode)).await.map_err(|e| e.to_string())? }
    #[cfg(not(windows))]
    { let _ = (app,mode); Err("Windows uniquement".into()) }
}
