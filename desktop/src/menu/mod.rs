pub mod accelerator;
pub mod events;

use serde::Deserialize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use tauri::menu::{
    CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder, MenuItemKind, Submenu, SubmenuBuilder,
};

#[cfg(any(target_os = "macos", target_os = "windows"))]
use tauri::menu::PredefinedMenuItem;

#[derive(Deserialize)]
struct MenuGroup {
    label: String,
    items: Vec<MenuEntry>,
}

#[derive(Deserialize)]
struct MenuEntry {
    #[serde(default)]
    r#type: Option<String>,
    id: Option<String>,
    label: Option<String>,
    accelerator: Option<String>,
    #[serde(default)]
    checkbox: bool,
    /// A feature the frontend turns on before the item shows (`set_native_menu_features`).
    feature: Option<String>,
    #[serde(default)]
    sub: Vec<MenuEntry>,
}

/// One command an installed plugin's manifest offers; `path` holds its submenus' names.
#[derive(Clone, Deserialize)]
pub struct NativePluginCommand {
    pub name: String,
    pub command: String,
    #[serde(default)]
    pub path: Vec<String>,
}

/// An installed plugin as the Plugins menu lists it.
#[derive(Clone, Deserialize)]
pub struct NativePlugin {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub commands: Vec<NativePluginCommand>,
}

/// What the schema menu is built from besides the schema: recent files, enabled features,
/// installed plugins, and the labels in the app's language (`set_native_menu_labels`).
#[derive(Default)]
pub struct NativeMenuInputs {
    pub recent_files: Vec<String>,
    pub features: Vec<String>,
    pub plugins: Vec<NativePlugin>,
    /// Translated labels by item id, and by `group:<English label>` for the top menus; the
    /// schema's English label shows for anything missing.
    pub labels: HashMap<String, String>,
}

/// The event a plugin command sends, matching the browser menu's `plugin:<id>:<command>`; a
/// plugin without commands runs from `plugin:<id>`.
fn plugin_event_id(plugin: &NativePlugin, command: Option<&str>) -> String {
    match command {
        Some(command) => format!("plugin:{}:{}", plugin.id, command),
        None => format!("plugin:{}", plugin.id),
    }
}

/// The event that removes a plugin.
fn plugin_remove_event_id(plugin: &NativePlugin) -> String {
    format!("plugin-remove:{}", plugin.id)
}

pub struct NativeMenuState(pub Mutex<NativeMenuInputs>);

/// What one build reads: the inputs, and the check states the menu being replaced had.
struct MenuBuild<'a> {
    inputs: &'a NativeMenuInputs,
    checked: HashMap<String, bool>,
}

impl MenuBuild<'_> {
    /// The label in the app's language for `key`, or `fallback` as the schema writes it.
    fn label(&self, key: Option<&str>, fallback: &str) -> String {
        key.and_then(|key| self.inputs.labels.get(key))
            .cloned()
            .unwrap_or_else(|| fallback.to_string())
    }
}

#[cfg(target_os = "macos")]
#[derive(Deserialize)]
struct AppMenuItem {
    label: String,
    accelerator: Option<String>,
}

/// Generated from `APP_MENU_APP_ITEMS`; placement stays here because the
/// OS-predefined items sit between these entries.
#[cfg(target_os = "macos")]
#[derive(Deserialize)]
struct AppMenuFile {
    about: AppMenuItem,
    #[serde(rename = "check-updates")]
    check_updates: AppMenuItem,
    settings: AppMenuItem,
    quit: AppMenuItem,
}

#[cfg(target_os = "macos")]
fn app_menu_file() -> tauri::Result<AppMenuFile> {
    Ok(serde_json::from_str(include_str!(
        "../../generated/app-menu.json"
    ))?)
}

/// The macOS application menu holds Settings…, so the schema's copy is left out there, along
/// with a separator it would leave at the end of its menu.
fn platform_entries<'a>(items: &'a [MenuEntry], features: &[String]) -> Vec<&'a MenuEntry> {
    let mut entries: Vec<&MenuEntry> = items
        .iter()
        .filter(|entry| !(cfg!(target_os = "macos") && entry.id.as_deref() == Some("settings")))
        .filter(|entry| {
            entry
                .feature
                .as_ref()
                .is_none_or(|feature| features.contains(feature))
        })
        .collect();
    while entries
        .last()
        .is_some_and(|entry| entry.r#type.as_deref() == Some("separator"))
    {
        entries.pop();
    }
    entries
}

/// The accelerator the native menu registers for `entry` on this platform.
fn native_entry_accelerator(entry: &MenuEntry) -> Option<&str> {
    entry
        .accelerator
        .as_deref()
        .and_then(|accelerator| accelerator::native_accelerator(accelerator, std::env::consts::OS))
}

fn build_submenu<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    label: &str,
    items: &[MenuEntry],
    build: &MenuBuild,
) -> tauri::Result<Submenu<R>> {
    let mut builder = SubmenuBuilder::new(app, label);

    for entry in platform_entries(items, &build.inputs.features) {
        if entry.r#type.as_deref() == Some("separator") {
            builder = builder.separator();
            continue;
        }

        let label = build.label(
            entry.id.as_deref(),
            entry.label.as_deref().unwrap_or_default(),
        );
        let label = label.as_str();
        if entry.id.as_deref() == Some("open-recent") {
            let submenu = build_recent_files_submenu(app, label, &build.inputs.recent_files)?;
            builder = builder.item(&submenu);
            continue;
        }
        if entry.id.as_deref() == Some("plugins-installed") {
            for plugin in &build.inputs.plugins {
                builder = add_plugin_entry(app, builder, plugin)?;
            }
            continue;
        }
        if entry.id.as_deref() == Some("plugins-remove") {
            let submenu = build_remove_plugins_submenu(app, label, &build.inputs.plugins)?;
            builder = builder.item(&submenu);
            continue;
        }
        if !entry.sub.is_empty() {
            let submenu = build_submenu(app, label, &entry.sub, build)?;
            builder = builder.item(&submenu);
            continue;
        }

        // Ordinary menu accelerators emit a frontend command without preserving the
        // WebView's focused editing control. Native edit items let WebKit/WebView2
        // route copy, cut, and paste to inputs or dispatch canvas clipboard events.
        // Keep Linux on the frontend path: muda's native edit items require optional
        // X11 automation and are explicitly unsupported on Wayland.
        #[cfg(any(target_os = "macos", target_os = "windows"))]
        if let Some(id) = entry.id.as_deref() {
            let native_edit_item = match id {
                "copy" => Some(PredefinedMenuItem::copy(app, Some(label))?),
                "cut" => Some(PredefinedMenuItem::cut(app, Some(label))?),
                "paste" => Some(PredefinedMenuItem::paste(app, Some(label))?),
                _ => None,
            };
            if let Some(item) = native_edit_item {
                builder = builder.item(&item);
                continue;
            }
        }

        if entry.checkbox {
            // A rebuild keeps what the menu it replaces had checked.
            let checked = entry
                .id
                .as_ref()
                .and_then(|id| build.checked.get(id).copied())
                .unwrap_or(true);
            let mut item = CheckMenuItemBuilder::new(label).checked(checked);
            if let Some(id) = &entry.id {
                item = item.id(id);
            }
            if let Some(accelerator) = native_entry_accelerator(entry) {
                item = item.accelerator(accelerator);
            }
            builder = builder.item(&item.build(app)?);
            continue;
        }

        let mut item = MenuItemBuilder::new(label);
        if let Some(id) = &entry.id {
            item = item.id(id);
        }
        // On Linux, muda's predefined edit commands depend on optional X11
        // automation and do not work on Wayland. Leave these accelerators to the
        // WebView instead, which preserves native input and canvas paste events.
        let webview_handles_accelerator = cfg!(target_os = "linux")
            && matches!(entry.id.as_deref(), Some("copy" | "cut" | "paste"));
        if !webview_handles_accelerator {
            if let Some(accelerator) = native_entry_accelerator(entry) {
                item = item.accelerator(accelerator);
            }
        }
        builder = builder.item(&item.build(app)?);
    }

    builder.build()
}

fn recent_file_label(path: &str) -> String {
    let path = Path::new(path);
    let name = path
        .file_name()
        .and_then(|name| name.to_str())
        .map(str::to_owned)
        .unwrap_or_else(|| path.as_os_str().to_string_lossy().into_owned());
    let parent = path
        .parent()
        .and_then(Path::file_name)
        .and_then(|name| name.to_str());
    parent.map_or(name.clone(), |parent| format!("{name} — {parent}"))
}

fn build_recent_files_submenu<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    label: &str,
    recent_files: &[String],
) -> tauri::Result<Submenu<R>> {
    let mut builder =
        SubmenuBuilder::with_id(app, "open-recent", label).enabled(!recent_files.is_empty());
    for (index, path) in recent_files.iter().enumerate() {
        let item = MenuItemBuilder::new(recent_file_label(path))
            .id(format!("open-recent:{index}"))
            .build(app)?;
        builder = builder.item(&item);
    }
    if !recent_files.is_empty() {
        builder = builder.separator().item(
            &MenuItemBuilder::new("Clear Menu")
                .id("clear-recent-files")
                .build(app)?,
        );
    }
    builder.build()
}

/// The commands at one depth of a plugin's menu, nested as its manifest nests them.
fn plugin_commands_submenu<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    label: &str,
    plugin: &NativePlugin,
    commands: &[&NativePluginCommand],
    depth: usize,
) -> tauri::Result<Submenu<R>> {
    let mut builder = SubmenuBuilder::new(app, label);
    let mut folders: Vec<(&str, Vec<&NativePluginCommand>)> = Vec::new();
    for command in commands {
        match command.path.get(depth) {
            None => {
                let item = MenuItemBuilder::new(&command.name)
                    .id(plugin_event_id(plugin, Some(&command.command)))
                    .build(app)?;
                builder = builder.item(&item);
            }
            Some(folder) => match folders.iter_mut().find(|(name, _)| name == folder) {
                Some((_, nested)) => nested.push(command),
                None => folders.push((folder.as_str(), vec![command])),
            },
        }
    }
    for (folder, nested) in folders {
        let submenu = plugin_commands_submenu(app, folder, plugin, &nested, depth + 1)?;
        builder = builder.item(&submenu);
    }
    builder.build()
}

/// An installed plugin in the Plugins menu: its commands, or one item when it has none.
fn add_plugin_entry<'m, R: tauri::Runtime>(
    app: &'m tauri::AppHandle<R>,
    builder: SubmenuBuilder<'m, R, tauri::AppHandle<R>>,
    plugin: &NativePlugin,
) -> tauri::Result<SubmenuBuilder<'m, R, tauri::AppHandle<R>>> {
    if plugin.commands.is_empty() {
        let item = MenuItemBuilder::new(&plugin.name)
            .id(plugin_event_id(plugin, None))
            .build(app)?;
        return Ok(builder.item(&item));
    }
    let commands: Vec<&NativePluginCommand> = plugin.commands.iter().collect();
    let submenu = plugin_commands_submenu(app, &plugin.name, plugin, &commands, 0)?;
    Ok(builder.item(&submenu))
}

/// Remove Plugin, listing each installed plugin; disabled while none is installed.
fn build_remove_plugins_submenu<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    label: &str,
    plugins: &[NativePlugin],
) -> tauri::Result<Submenu<R>> {
    let mut builder =
        SubmenuBuilder::with_id(app, "plugins-remove", label).enabled(!plugins.is_empty());
    for plugin in plugins {
        let item = MenuItemBuilder::new(&plugin.name)
            .id(plugin_remove_event_id(plugin))
            .build(app)?;
        builder = builder.item(&item);
    }
    builder.build()
}

fn build_schema_menus<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    build: &MenuBuild,
) -> tauri::Result<Vec<Submenu<R>>> {
    let groups: Vec<MenuGroup> = serde_json::from_str(include_str!("../../generated/menu.json"))?;
    groups
        .iter()
        .map(|group| {
            let label = build.label(Some(&format!("group:{}", group.label)), &group.label);
            build_submenu(app, &label, &group.items, build)
        })
        .collect()
}

fn collect_checked<R: tauri::Runtime>(
    items: Vec<MenuItemKind<R>>,
    checked: &mut HashMap<String, bool>,
) {
    for item in items {
        match &item {
            MenuItemKind::Check(check) => {
                if let Ok(state) = check.is_checked() {
                    checked.insert(item.id().0.clone(), state);
                }
            }
            MenuItemKind::Submenu(submenu) => {
                if let Ok(children) = submenu.items() {
                    collect_checked(children, checked);
                }
            }
            _ => {}
        }
    }
}

fn current_checked<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> HashMap<String, bool> {
    let mut checked = HashMap::new();
    if let Some(items) = app.menu().and_then(|menu| menu.items().ok()) {
        collect_checked(items, &mut checked);
    }
    checked
}

fn find_menu_item<R: tauri::Runtime>(
    items: Vec<MenuItemKind<R>>,
    id: &str,
) -> Option<MenuItemKind<R>> {
    for item in items {
        if item.id().0 == id {
            return Some(item);
        }
        if let MenuItemKind::Submenu(submenu) = &item {
            if let Ok(children) = submenu.items() {
                if let Some(found) = find_menu_item(children, id) {
                    return Some(found);
                }
            }
        }
    }
    None
}

#[tauri::command]
pub fn native_menu_checked<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    id: String,
) -> Result<bool, String> {
    let menu = app
        .menu()
        .ok_or_else(|| "Application menu is unavailable".to_string())?;
    let item = find_menu_item(menu.items().map_err(|error| error.to_string())?, &id)
        .ok_or_else(|| format!("Menu item not found: {id}"))?;
    match item {
        MenuItemKind::Check(item) => item.is_checked().map_err(|error| error.to_string()),
        _ => Err(format!("Menu item is not checkable: {id}")),
    }
}

#[tauri::command]
pub fn set_native_menu_checked<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    id: String,
    checked: bool,
) -> Result<(), String> {
    let menu = app
        .menu()
        .ok_or_else(|| "Application menu is unavailable".to_string())?;
    let item = find_menu_item(menu.items().map_err(|error| error.to_string())?, &id)
        .ok_or_else(|| format!("Menu item not found: {id}"))?;
    match item {
        MenuItemKind::Check(item) => item.set_checked(checked).map_err(|error| error.to_string()),
        _ => Err(format!("Menu item is not checkable: {id}")),
    }
}

pub fn install_app_menu<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    inputs: &NativeMenuInputs,
) -> tauri::Result<()> {
    let build = MenuBuild {
        inputs,
        checked: current_checked(app),
    };
    #[cfg(target_os = "macos")]
    let app_menu = {
        let items = app_menu_file()?;
        let mut check_updates =
            MenuItemBuilder::new(build.label(Some("check-updates"), &items.check_updates.label))
                .id("check-updates");
        if let Some(accelerator) = &items.check_updates.accelerator {
            check_updates = check_updates.accelerator(accelerator);
        }
        let mut settings =
            MenuItemBuilder::new(build.label(Some("settings"), &items.settings.label))
                .id("settings");
        if let Some(accelerator) = &items.settings.accelerator {
            settings = settings.accelerator(accelerator);
        }
        let mut quit =
            MenuItemBuilder::new(build.label(Some("quit"), &items.quit.label)).id("quit");
        if let Some(accelerator) = &items.quit.accelerator {
            quit = quit.accelerator(accelerator);
        }
        SubmenuBuilder::new(app, tauri::Manager::package_info(app).name.clone())
            .item(&PredefinedMenuItem::about(
                app,
                Some(&build.label(Some("about"), &items.about.label)),
                None,
            )?)
            .item(&check_updates.build(app)?)
            .separator()
            .item(&settings.build(app)?)
            .separator()
            .item(&PredefinedMenuItem::services(
                app,
                build.inputs.labels.get("app.services").map(String::as_str),
            )?)
            .separator()
            .item(&PredefinedMenuItem::hide(
                app,
                build.inputs.labels.get("app.hide").map(String::as_str),
            )?)
            .item(&PredefinedMenuItem::hide_others(
                app,
                build
                    .inputs
                    .labels
                    .get("app.hide-others")
                    .map(String::as_str),
            )?)
            .item(&PredefinedMenuItem::show_all(
                app,
                build.inputs.labels.get("app.show-all").map(String::as_str),
            )?)
            .separator()
            .item(&quit.build(app)?)
            .build()?
    };

    let schema_menus = build_schema_menus(app, &build)?;
    let mut builder = MenuBuilder::new(app);

    #[cfg(target_os = "macos")]
    {
        builder = builder.item(&app_menu);
    }

    for menu in &schema_menus {
        builder = builder.item(menu);
    }

    app.set_menu(builder.build()?)?;
    Ok(())
}

/// Rebuilds the menu after one of its inputs changed.
pub fn update_app_menu<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    change: impl FnOnce(&mut NativeMenuInputs),
) -> Result<(), String> {
    let state = tauri::Manager::state::<NativeMenuState>(app);
    let mut inputs = state
        .0
        .lock()
        .map_err(|_| "Menu state is unavailable".to_string())?;
    change(&mut inputs);
    install_app_menu(app, &inputs).map_err(|error| error.to_string())
}

/// Names the menu's items in the app's language; the menu is rebuilt with them, its check
/// states kept, and anything missing keeps the schema's English label.
#[tauri::command]
pub fn set_native_menu_labels<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    labels: HashMap<String, String>,
) -> Result<(), String> {
    update_app_menu(&app, |inputs| inputs.labels = labels)
}

#[tauri::command]
pub fn set_native_menu_features<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    features: Vec<String>,
) -> Result<(), String> {
    update_app_menu(&app, |inputs| inputs.features = features)
}

/// Lists the installed plugins in the Plugins menu and its Remove Plugin submenu.
#[tauri::command]
pub fn set_native_menu_plugins<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    plugins: Vec<NativePlugin>,
) -> Result<(), String> {
    update_app_menu(&app, |inputs| inputs.plugins = plugins)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plugin(id: &str) -> NativePlugin {
        NativePlugin {
            id: id.to_string(),
            name: "Sample".to_string(),
            commands: Vec::new(),
        }
    }

    #[test]
    fn plugin_events_match_the_browser_menu() {
        let sample = plugin("lawha-sample");
        assert_eq!(plugin_event_id(&sample, None), "plugin:lawha-sample");
        assert_eq!(
            plugin_event_id(&sample, Some("open")),
            "plugin:lawha-sample:open"
        );
        assert_eq!(
            plugin_remove_event_id(&sample),
            "plugin-remove:lawha-sample"
        );
    }

    #[test]
    fn plugins_deserialize_from_the_frontend() {
        let plugins: Vec<NativePlugin> = serde_json::from_str(
            r#"[{"id":"a","name":"A","commands":[{"name":"Go","command":"go","path":["Quick"]}]},{"id":"b","name":"B"}]"#,
        )
        .expect("plugins parse");
        assert_eq!(plugins.len(), 2);
        assert_eq!(plugins[0].commands[0].path, vec!["Quick".to_string()]);
        assert!(plugins[1].commands.is_empty());
    }
}
