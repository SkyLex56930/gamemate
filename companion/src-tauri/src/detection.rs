// No paths, process IDs, window text or unknown applications cross the IPC boundary.
#[cfg(target_os = "windows")]
mod windows {
    use std::{collections::BTreeMap, mem::size_of, sync::OnceLock};
    use windows_sys::Win32::{
        Foundation::{CloseHandle, HWND, INVALID_HANDLE_VALUE, LPARAM},
        System::Diagnostics::ToolHelp::{
            CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
        },
        UI::WindowsAndMessaging::{
            EnumWindows, GetClassNameW, GetForegroundWindow, GetWindowTextW,
            GetWindowThreadProcessId, IsWindowVisible,
        },
    };

    type Games = BTreeMap<u32, Vec<String>>;
    fn catalog() -> &'static Games {
        static LIST: OnceLock<Games> = OnceLock::new();
        LIST.get_or_init(|| serde_json::from_str(include_str!("../../src/lib/detectedGames.json")).expect("game catalog"))
    }

    fn identify(name: &str, minecraft_java: bool) -> Option<u32> {
        if minecraft_java && name.eq_ignore_ascii_case("javaw.exe") { return Some(5); }
        catalog().iter().find_map(|(&id, names)| {
            names.iter().any(|entry| name.eq_ignore_ascii_case(entry)).then_some(id)
        })
    }

    // Only check the game prefix for a Java GLFW window. Never treat generic Java as a game.
    fn minecraft_window(hwnd: HWND) -> bool {
        let mut class = [0u16; 20];
        let n = unsafe { GetClassNameW(hwnd, class.as_mut_ptr(), class.len() as i32) };
        if n <= 0 || !class[..n as usize].iter().copied().eq("GLFW30".encode_utf16()) { return false; }
        let mut prefix = [0u16; 12];
        let n = unsafe { GetWindowTextW(hwnd, prefix.as_mut_ptr(), prefix.len() as i32) };
        n == 11 && prefix[..10].iter().copied().eq("Minecraft ".encode_utf16())
            && prefix[10] == b'1' as u16
    }

    #[derive(Default)]
    struct Scan {
        candidates: BTreeMap<u32, Option<u32>>,
        found: Vec<u32>,
        foreground: Option<u32>,
    }

    // EnumWindows calls back synchronously, with the pointer supplied below.
    unsafe extern "system" fn inspect(hwnd: HWND, param: LPARAM) -> i32 {
        if IsWindowVisible(hwnd) == 0 { return 1; }
        let state = &mut *(param as *mut Scan);
        let mut pid = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        let game = match state.candidates.get(&pid) {
            Some(Some(id)) => *id,
            Some(None) if minecraft_window(hwnd) => 5,
            _ => return 1,
        };
        state.found.push(game);
        if hwnd == GetForegroundWindow() { state.foreground = Some(game); }
        1
    }

    impl Scan {
        fn choose(&self, previous: Option<u32>) -> Option<u32> {
            self.foreground.or_else(|| previous.filter(|id| self.found.contains(id)))
                .or_else(|| self.found.first().copied())
        }
    }

    pub fn detect(previous: Option<u32>) -> Result<Option<u32>, &'static str> {
        let mut scan = Scan::default();
        unsafe {
            let handle = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if handle == INVALID_HANDLE_VALUE { return Err("snapshot_failed"); }
            let mut item: PROCESSENTRY32W = std::mem::zeroed();
            item.dwSize = size_of::<PROCESSENTRY32W>() as u32;
            let mut ok = Process32FirstW(handle, &mut item);
            if ok == 0 { CloseHandle(handle); return Err("snapshot_empty"); }
            while ok != 0 {
                let end = item.szExeFile.iter().position(|&n| n == 0).unwrap_or(item.szExeFile.len());
                let name = String::from_utf16_lossy(&item.szExeFile[..end]);
                let id = identify(&name, false);
                if id.is_some() || name.eq_ignore_ascii_case("javaw.exe") {
                    scan.candidates.insert(item.th32ProcessID, id);
                }
                ok = Process32NextW(handle, &mut item);
            }
            CloseHandle(handle);
            if !scan.candidates.is_empty() && EnumWindows(Some(inspect), &mut scan as *mut Scan as LPARAM) == 0 {
                return Err("enumeration_failed");
            }
        }
        Ok(scan.choose(previous))
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        #[test]
        fn catalog_and_privacy() {
            assert_eq!(identify("CS2.EXE", false), Some(12));
            assert_eq!(identify("Minecraft.Windows.exe", false), Some(5));
            assert_eq!(identify("javaw.exe", false), None);
            assert_eq!(identify("javaw.exe", true), Some(5));
            assert_eq!(identify("MinecraftLauncher.exe", false), None);
            assert_eq!(identify("steam.exe", false), None);
            assert_eq!(identify("not-cs2.exe", false), None);
            for (id, entries) in catalog() {
                for name in entries { assert_eq!(identify(name,false), Some(*id)); }
            }
        }
        #[test]
        fn foreground_then_previous_and_exit() {
            let mut scan = Scan {found:vec![2,12], ..Default::default()};
            assert_eq!(scan.choose(Some(12)),Some(12));
            scan.foreground=Some(2);
            assert_eq!(scan.choose(Some(12)),Some(2));
            assert_eq!(Scan::default().choose(Some(12)),None);
        }
        #[test]
        fn windows_snapshot() { assert!(detect(None).is_ok()); }
    }
}

#[cfg(target_os = "windows")]
pub use windows::detect;
#[cfg(not(target_os = "windows"))]
pub fn detect(_: Option<u32>) -> Result<Option<u32>, &'static str> { Err("windows_only") }
