//! Which schema accelerators the native menu registers on each platform.

/// Whether `accelerator` is a key typed on its own or with Shift alone, such as `]`, `N`,
/// `Backspace`, or `Shift+R`, rather than a chord with Ctrl, Cmd, Alt, or Super.
pub fn is_unmodified(accelerator: &str) -> bool {
    let mut parts: Vec<&str> = accelerator.split('+').collect();
    // The key itself; `+` alone would split into two empty parts.
    parts.pop();
    parts
        .iter()
        .all(|modifier| modifier.eq_ignore_ascii_case("shift"))
}

/// The accelerator the native menu registers for a schema shortcut on `os` (`std::env::consts::OS`).
///
/// GTK runs a window's menu accelerators before the focused widget sees a key, so on Linux an
/// accelerator without Ctrl or Alt would take `]`, `N`, or Backspace from every text field in the
/// web view. There the page's own shortcuts handle those keys instead. macOS hands keys to the web
/// view first and the menu only gets what the page leaves, and on Windows WebView2 keeps its keys
/// from the window's accelerator table, so both keep every accelerator for the menu to show.
pub fn native_accelerator<'a>(accelerator: &'a str, os: &str) -> Option<&'a str> {
    if os == "linux" && is_unmodified(accelerator) {
        None
    } else {
        Some(accelerator)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_and_shifted_keys_are_unmodified() {
        for accelerator in ["]", "[", "N", "Backspace", "PageUp", "Shift+1", "Shift+'"] {
            assert!(is_unmodified(accelerator), "{accelerator}");
        }
        for accelerator in [
            "CmdOrCtrl+]",
            "Alt+A",
            "Ctrl+Alt+H",
            "Alt+Shift+U",
            "CmdOrCtrl+Shift+Z",
        ] {
            assert!(!is_unmodified(accelerator), "{accelerator}");
        }
    }

    #[test]
    fn linux_leaves_typing_keys_to_the_web_view() {
        assert_eq!(native_accelerator("]", "linux"), None);
        assert_eq!(native_accelerator("Backspace", "linux"), None);
        assert_eq!(native_accelerator("Shift+R", "linux"), None);
        assert_eq!(
            native_accelerator("CmdOrCtrl+]", "linux"),
            Some("CmdOrCtrl+]")
        );
        assert_eq!(native_accelerator("Alt+A", "linux"), Some("Alt+A"));
    }

    #[test]
    fn macos_and_windows_keep_every_accelerator() {
        for os in ["macos", "windows"] {
            assert_eq!(native_accelerator("]", os), Some("]"));
            assert_eq!(native_accelerator("CmdOrCtrl+[", os), Some("CmdOrCtrl+["));
        }
    }
}
