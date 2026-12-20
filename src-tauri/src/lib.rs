mod engine;
mod stretches;

use engine::{format_clock, Clock, Level, Phase, Settings, PAUSED_COLOR};
use serde::Serialize;
use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{
    image::Image,
    menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Listener, Manager, State, Wry,
};
use tauri_plugin_notification::NotificationExt;

const TRAY: &str = "main";

struct Engine {
    settings: Settings,
    clock: Clock,
    seen: [usize; 3],
    color: [u8; 3],
    file: PathBuf,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AlarmPayload {
    phase: Phase,
    name: &'static str,
    how: &'static str,
    code_word: String,
}

// menu item ids get a fresh prefix per build so old and new menus never share one
static MENU_BUILD: AtomicU32 = AtomicU32::new(0);

fn next_stretch(seen: &mut [usize; 3], phase: Phase) -> &'static stretches::Stretch {
    let (list, i) = match phase {
        Phase::Sit => (stretches::SIT, 0),
        Phase::Stand => (stretches::STAND, 1),
        Phase::Walk => (stretches::WALK, 2),
    };
    let pick = &list[seen[i] % list.len()];
    seen[i] += 1;
    pick
}

fn dot(color: [u8; 3]) -> Image<'static> {
    const SIZE: u32 = 32;
    let center = SIZE as f32 / 2.0;
    let radius = center - 2.0;
    let mut rgba = Vec::with_capacity((SIZE * SIZE * 4) as usize);
    for y in 0..SIZE {
        for x in 0..SIZE {
            let d = ((x as f32 + 0.5 - center).powi(2) + (y as f32 + 0.5 - center).powi(2)).sqrt();
            let alpha = ((radius - d + 0.5).clamp(0.0, 1.0) * 255.0) as u8;
            rgba.extend_from_slice(&[color[0], color[1], color[2], alpha]);
        }
    }
    Image::new_owned(rgba, SIZE, SIZE)
}

fn build_menu(app: &AppHandle, settings: &Settings, paused: bool) -> tauri::Result<Menu<Wry>> {
    let build = MENU_BUILD.fetch_add(1, Ordering::Relaxed);
    let id = |action: &str| format!("{build}:{action}");
    let pause = MenuItem::with_id(app, id("pause"), if paused { "Resume" } else { "Pause" }, true, None::<&str>)?;
    let presets = settings
        .presets
        .iter()
        .map(|p| CheckMenuItem::with_id(app, id(&format!("preset:{}", p.id)), &p.name, true, p.id == settings.preset_id, None::<&str>))
        .collect::<tauri::Result<Vec<_>>>()?;
    let preset_refs: Vec<&dyn IsMenuItem<Wry>> = presets.iter().map(|p| p as &dyn IsMenuItem<Wry>).collect();
    let submenu = Submenu::with_items(app, "Presets", true, &preset_refs)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let open = MenuItem::with_id(app, id("settings"), "Settings…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, id("quit"), "Quit", true, None::<&str>)?;
    Menu::with_items(app, &[&pause, &submenu, &separator, &open, &quit])
}

// tray calls hop to the main thread, so never make them while holding the lock
fn refresh_menu(app: &AppHandle) {
    let (settings, paused) = {
        let engine = app.state::<Mutex<Engine>>();
        let e = engine.lock().unwrap();
        (e.settings.clone(), e.clock.is_paused())
    };
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY), build_menu(app, &settings, paused)) {
        let _ = tray.set_menu(Some(menu));
    }
}

fn show_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("settings") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn save_file(e: &Engine) {
    if let Some(dir) = e.file.parent() {
        let _ = fs::create_dir_all(dir);
    }
    if let Ok(json) = serde_json::to_string_pretty(&e.settings) {
        let _ = fs::write(&e.file, json);
    }
}

fn apply_settings(app: &AppHandle, next: Settings) -> Settings {
    let next = next.sanitize();
    let cancel_alarm = {
        let engine = app.state::<Mutex<Engine>>();
        let mut e = engine.lock().unwrap();
        let restart = e.settings.active().timing() != next.active().timing();
        e.settings = next.clone();
        save_file(&e);
        let waiting = e.clock.waiting.is_some();
        if restart {
            e.clock = Clock::start(e.settings.active(), Phase::Sit, Instant::now());
        }
        restart && waiting
    };
    if cancel_alarm {
        let _ = app.emit_to("alarm", "alarm-cancel", ());
    }
    refresh_menu(app);
    let _ = app.emit("settings-changed", ());
    next
}

fn on_menu(app: &AppHandle, id: &str) {
    let Some((_, action)) = id.split_once(':') else { return };
    match action {
        "pause" => {
            {
                let engine = app.state::<Mutex<Engine>>();
                let mut e = engine.lock().unwrap();
                if e.clock.waiting.is_none() {
                    let now = Instant::now();
                    if e.clock.is_paused() { e.clock.resume(now) } else { e.clock.pause(now) }
                }
            }
            refresh_menu(app);
            tick(app);
        }
        "settings" => show_settings(app),
        "quit" => app.exit(0),
        other => {
            if let Some(preset_id) = other.strip_prefix("preset:") {
                let mut settings = app.state::<Mutex<Engine>>().lock().unwrap().settings.clone();
                settings.preset_id = preset_id.to_string();
                apply_settings(app, settings);
            }
        }
    }
}

fn tick(app: &AppHandle) {
    let now = Instant::now();
    let (alarm, notice, color, tooltip) = {
        let engine = app.state::<Mutex<Engine>>();
        let mut e = engine.lock().unwrap();
        let mut alarm = None;
        let mut notice = None;
        let preset = e.settings.active().clone();
        if let Some(phase) = e.clock.due(&preset, now) {
            let stretch = next_stretch(&mut e.seen, phase);
            match preset.level(phase) {
                Level::Hard => {
                    e.clock.waiting = Some(phase);
                    alarm = Some(AlarmPayload { phase, name: stretch.name, how: stretch.how, code_word: e.settings.code_word.clone() });
                }
                level => {
                    e.clock = Clock::start(&preset, phase, now);
                    if level == Level::Notification {
                        notice = Some((phase.title(), format!("{}. {}", stretch.name, stretch.how)));
                    }
                }
            }
        }
        let (color, tooltip) = match e.clock.waiting {
            Some(phase) => (phase.color(), "Waiting for you".to_string()),
            None => {
                let text = format!("{} {}", e.clock.phase.name(), format_clock(e.clock.remaining(now)));
                if e.clock.is_paused() { (PAUSED_COLOR, format!("Paused · {text}")) } else { (e.clock.phase.color(), text) }
            }
        };
        let changed = (color != e.color).then_some(color);
        e.color = color;
        (alarm, notice, changed, tooltip)
    };
    if let Some(payload) = alarm {
        let _ = app.emit_to("alarm", "alarm-show", payload);
    }
    if let Some((title, body)) = notice {
        let _ = app.notification().builder().title(title).body(body).show();
    }
    if let Some(tray) = app.tray_by_id(TRAY) {
        let _ = tray.set_tooltip(Some(tooltip));
        if let Some(color) = color {
            let _ = tray.set_icon(Some(dot(color)));
        }
    }
}

#[tauri::command]
fn get_settings(engine: State<'_, Mutex<Engine>>) -> Settings {
    engine.lock().unwrap().settings.clone()
}

#[tauri::command]
fn save_settings(app: AppHandle, settings: Settings) -> Settings {
    apply_settings(&app, settings)
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_settings(app)))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .invoke_handler(tauri::generate_handler![get_settings, save_settings])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let file = app.path().app_config_dir()?.join("settings.json");
            let first_run = !file.exists();
            let settings = fs::read_to_string(&file).map(|raw| Settings::parse(&raw)).unwrap_or_else(|_| Settings::defaults());
            let clock = Clock::start(settings.active(), Phase::Sit, Instant::now());
            let menu = build_menu(app.handle(), &settings, false)?;
            app.manage(Mutex::new(Engine { settings, clock, seen: [0; 3], color: Phase::Sit.color(), file }));

            TrayIconBuilder::with_id(TRAY)
                .icon(dot(Phase::Sit.color()))
                .tooltip("Deskshift")
                .menu(&menu)
                .on_menu_event(|app, event| on_menu(app, event.id().0.as_str()))
                .build(app)?;

            let handle = app.handle().clone();
            app.listen("alarm-ack", move |_| {
                let engine = handle.state::<Mutex<Engine>>();
                let mut e = engine.lock().unwrap();
                if let Some(phase) = e.clock.waiting {
                    e.clock = Clock::start(&e.settings.active().clone(), phase, Instant::now());
                }
            });

            let handle = app.handle().clone();
            thread::spawn(move || loop {
                thread::sleep(Duration::from_secs(1));
                tick(&handle);
            });

            if first_run {
                show_settings(app.handle());
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the app");
}
