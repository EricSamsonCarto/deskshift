mod engine;
mod stretches;

use engine::{status, Clock, Level, Phase, Settings};
use serde::Serialize;
use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
    thread,
    time::{Duration, Instant, SystemTime},
};
use tauri::{
    image::Image,
    menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Listener, Manager, State, Wry,
};
use rodio::source::{SineWave, Source};

const TRAY: &str = "main";
// a gap this long between one-second ticks means the computer slept
const AWAY: Duration = Duration::from_secs(120);

struct Engine {
    settings: Settings,
    clock: Clock,
    seen: [usize; 3],
    paused_icon: bool,
    last_tick: SystemTime,
    file: PathBuf,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AlarmPayload {
    phase: Phase,
    name: &'static str,
    how: &'static str,
    code_word: String,
    soft: bool,
    popup_seconds: u32,
}

// the top menu row, updated every tick
static STATUS_ROW: Mutex<Option<MenuItem<Wry>>> = Mutex::new(None);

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

// macOS: white desk drawn as a template so it follows the menu bar; paused is the same desk, dimmed
#[cfg(target_os = "macos")]
fn tray_icon(paused: bool) -> Image<'static> {
    let bytes: &[u8] = if paused { include_bytes!("../icons/tray-paused.png") } else { include_bytes!("../icons/tray.png") };
    Image::from_bytes(bytes).expect("tray icons are valid png").to_owned()
}

// windows taskbars can be light or dark, so use the boxed app icon; paused is faded
#[cfg(not(target_os = "macos"))]
fn tray_icon(paused: bool) -> Image<'static> {
    let bytes: &[u8] = if paused { include_bytes!("../icons/tray-windows-paused.png") } else { include_bytes!("../icons/tray-windows.png") };
    Image::from_bytes(bytes).expect("tray icons are valid png").to_owned()
}

fn build_menu(app: &AppHandle, settings: &Settings, clock: &Clock) -> tauri::Result<Menu<Wry>> {
    let build = MENU_BUILD.fetch_add(1, Ordering::Relaxed);
    let id = |action: &str| format!("{build}:{action}");
    let row = MenuItem::with_id(app, id("status"), status(clock, settings.active(), Instant::now()), false, None::<&str>)?;
    *STATUS_ROW.lock().unwrap() = Some(row.clone());
    let pause = match (clock.waiting.is_some(), clock.is_paused()) {
        (true, _) => MenuItem::with_id(app, id("pause"), "Waiting for the alarm", false, None::<&str>)?,
        (false, paused) => MenuItem::with_id(app, id("pause"), if paused { "Resume" } else { "Pause" }, true, None::<&str>)?,
    };
    let reset = MenuItem::with_id(app, id("reset"), "Reset preset timer", true, None::<&str>)?;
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
    let top_separator = PredefinedMenuItem::separator(app)?;
    Menu::with_items(app, &[&row, &top_separator, &pause, &reset, &submenu, &separator, &open, &quit])
}

// tray calls hop to the main thread, so never make them while holding the lock
fn refresh_menu(app: &AppHandle) {
    let (settings, clock) = {
        let engine = app.state::<Mutex<Engine>>();
        let e = engine.lock().unwrap();
        (e.settings.clone(), e.clock.clone())
    };
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY), build_menu(app, &settings, &clock)) {
        let _ = tray.set_menu(Some(menu));
    }
}

fn show_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("settings") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn save_file(e: &Engine) -> Result<(), String> {
    let dir = e.file.parent().ok_or("no settings folder")?;
    fs::create_dir_all(dir).map_err(|err| err.to_string())?;
    let json = serde_json::to_string_pretty(&e.settings).map_err(|err| err.to_string())?;
    fs::write(&e.file, json).map_err(|err| err.to_string())
}

// "<build>:<action>" -> "<action>"
fn menu_action(id: &str) -> Option<&str> {
    id.split_once(':').map(|(_, action)| action)
}

// applied even if the file write fails, so the change holds until quit
fn apply_settings(app: &AppHandle, next: Settings) -> Result<Settings, String> {
    let next = next.sanitize();
    let (cancel_alarm, saved) = {
        let engine = app.state::<Mutex<Engine>>();
        let mut e = engine.lock().unwrap();
        let restart = e.settings.needs_restart(&next);
        e.settings = next.clone();
        let saved = save_file(&e);
        let waiting = e.clock.waiting.is_some();
        if restart {
            e.clock = Clock::start(e.settings.active(), Phase::Sit, Instant::now());
        }
        (restart && waiting, saved)
    };
    if cancel_alarm {
        let _ = app.emit_to("alarm", "alarm-cancel", ());
    }
    refresh_menu(app);
    let _ = app.emit("settings-changed", ());
    saved.map(|_| next)
}

fn on_menu(app: &AppHandle, id: &str) {
    let Some(action) = menu_action(id) else { return };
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
        "reset" => {
            let was_waiting = {
                let engine = app.state::<Mutex<Engine>>();
                let mut e = engine.lock().unwrap();
                let was_waiting = e.clock.waiting.is_some();
                e.clock = Clock::start(e.settings.active(), Phase::Sit, Instant::now());
                was_waiting
            };
            if was_waiting {
                let _ = app.emit_to("alarm", "alarm-cancel", ());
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
                if let Err(err) = apply_settings(app, settings) {
                    eprintln!("could not save settings: {err}");
                }
            }
        }
    }
}

fn tick(app: &AppHandle) {
    let now = Instant::now();
    let (alarm, paused, tooltip, woke, cancel_alarm, chime_on) = {
        let engine = app.state::<Mutex<Engine>>();
        let mut e = engine.lock().unwrap();
        let mut alarm = None;
        let preset = e.settings.active().clone();
        let wall = SystemTime::now();
        let woke = wall.duration_since(e.last_tick).is_ok_and(|gap| gap >= AWAY);
        e.last_tick = wall;
        let cancel_alarm = woke && e.clock.wake(&preset, now);
        if let Some(phase) = e.clock.due(&preset, now) {
            let stretch = next_stretch(&mut e.seen, phase);
            let code_word = e.settings.code_word.clone();
            let popup_seconds = e.settings.popup_seconds;
            let payload = |soft| AlarmPayload { phase, name: stretch.name, how: stretch.how, code_word: code_word.clone(), soft, popup_seconds };
            match preset.level(phase) {
                Level::Hard => {
                    alarm = Some(payload(false));
                    e.clock.waiting = Some(phase);
                }
                level => {
                    // notification level shows our own short popup: OS notifications are unreliable for unsigned apps
                    if level == Level::Notification {
                        alarm = Some(payload(true));
                    }
                    e.clock = Clock::start(&preset, phase, now);
                }
            }
        }
        let tooltip = status(&e.clock, e.settings.active(), now);
        let paused = e.clock.is_paused();
        let changed = (paused != e.paused_icon).then_some(paused);
        e.paused_icon = paused;
        (alarm, changed, tooltip, woke, cancel_alarm, e.settings.notification_sound)
    };
    if cancel_alarm {
        let _ = app.emit_to("alarm", "alarm-cancel", ());
    }
    let hard_alarm = alarm.as_ref().is_some_and(|a| !a.soft);
    let alarm_soft = alarm.as_ref().is_some_and(|a| a.soft);
    if let Some(payload) = alarm {
        let _ = app.emit_to("alarm", "alarm-show", payload);
    }
    if hard_alarm || woke {
        refresh_menu(app);
    }
    if alarm_soft && chime_on {
        chime();
    }
    if hard_alarm {
        beep_while_waiting(app.clone());
    }
    let row = STATUS_ROW.lock().unwrap().clone();
    if let Some(row) = row {
        let _ = row.set_text(&tooltip);
    }
    if let Some(tray) = app.tray_by_id(TRAY) {
        let _ = tray.set_tooltip(Some(tooltip));
        if let Some(paused) = paused {
            let _ = tray.set_icon_templated(Some(tray_icon(paused)));
        }
    }
}

#[tauri::command]
fn get_settings(engine: State<'_, Mutex<Engine>>) -> Settings {
    engine.lock().unwrap().settings.clone()
}

#[tauri::command]
fn save_settings(app: AppHandle, settings: Settings) -> Result<Settings, String> {
    apply_settings(&app, settings)
}

// SMAppService puts the app in System Settings > Login Items on macOS 13+
fn launcher() -> Result<auto_launch::AutoLaunch, String> {
    let exe = std::env::current_exe().map_err(|err| err.to_string())?;
    let mut builder = auto_launch::AutoLaunchBuilder::new();
    builder.set_app_name("Deskshift").set_app_path(&exe.to_string_lossy());
    #[cfg(target_os = "macos")]
    builder.set_macos_launch_mode(auto_launch::MacOSLaunchMode::SMAppService);
    builder.build().map_err(|err| err.to_string())
}

#[tauri::command]
fn autostart_enabled() -> bool {
    launcher().and_then(|l| l.is_enabled().map_err(|err| err.to_string())).unwrap_or(false)
}

#[tauri::command]
fn set_autostart(on: bool) -> Result<bool, String> {
    let l = launcher()?;
    if on { l.enable() } else { l.disable() }.map_err(|err| err.to_string())?;
    l.is_enabled().map_err(|err| err.to_string())
}

// the quiet popup's chime, once
fn chime() {
    thread::spawn(|| {
        let Ok((_stream, handle)) = rodio::OutputStream::try_default() else { return };
        let Ok(sink) = rodio::Sink::try_new(&handle) else { return };
        sink.append(rodio::buffer::SamplesBuffer::new(1, engine::CHIME_RATE, engine::chime_samples()));
        sink.sleep_until_end();
    });
}

#[tauri::command]
fn open_website(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener().open_url("https://ericsamson.com", None::<&str>).map_err(|err| err.to_string())
}

// native audio: the alarm webview can't start sound without a click on macOS
fn beep_while_waiting(app: AppHandle) {
    thread::spawn(move || {
        let Ok((_stream, handle)) = rodio::OutputStream::try_default() else { return };
        let Ok(sink) = rodio::Sink::try_new(&handle) else { return };
        let ringing = || {
            let engine = app.state::<Mutex<Engine>>();
            let e = engine.lock().unwrap();
            e.clock.waiting.is_some() && e.settings.alarm_sound
        };
        while ringing() {
            for freq in [990.0, 1320.0, 990.0, 1320.0] {
                sink.append(SineWave::new(freq).take_duration(Duration::from_millis(150)).amplify(0.35));
                sink.sleep_until_end();
                thread::sleep(Duration::from_millis(30));
            }
            thread::sleep(Duration::from_millis(900));
        }
    });
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_settings(app)))
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![get_settings, save_settings, autostart_enabled, set_autostart, open_website])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let file = app.path().app_config_dir()?.join("settings.json");
            let first_run = !file.exists();
            let settings = fs::read_to_string(&file).map(|raw| Settings::parse(&raw)).unwrap_or_else(|_| Settings::defaults());
            let clock = Clock::start(settings.active(), Phase::Sit, Instant::now());
            let menu = build_menu(app.handle(), &settings, &clock)?;
            let engine = Engine { settings, clock, seen: [0; 3], paused_icon: false, last_tick: SystemTime::now(), file };
            if first_run {
                if let Err(err) = save_file(&engine) {
                    eprintln!("could not save settings: {err}");
                }
            }
            app.manage(Mutex::new(engine));

            TrayIconBuilder::with_id(TRAY)
                .icon_templated(tray_icon(false))
                .tooltip("Deskshift")
                .menu(&menu)
                .on_menu_event(|app, event| on_menu(app, event.id().0.as_str()))
                .build(app)?;

            let handle = app.handle().clone();
            app.listen("alarm-ack", move |_| {
                {
                    let engine = handle.state::<Mutex<Engine>>();
                    let mut e = engine.lock().unwrap();
                    if let Some(phase) = e.clock.waiting {
                        e.clock = Clock::start(&e.settings.active().clone(), phase, Instant::now());
                    }
                }
                refresh_menu(&handle);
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn menu_ids_drop_the_build_prefix() {
        assert_eq!(menu_action("7:pause"), Some("pause"));
        assert_eq!(menu_action("7:preset:a:b"), Some("preset:a:b"));
        assert_eq!(menu_action("pause"), None);
    }

    #[test]
    fn save_reports_a_failed_write() {
        let blocker = std::env::temp_dir().join(format!("deskshift-test-{}", std::process::id()));
        fs::write(&blocker, "not a folder").unwrap();
        let settings = Settings::defaults();
        let clock = Clock::start(settings.active(), Phase::Sit, Instant::now());
        let engine = Engine { settings, clock, seen: [0; 3], paused_icon: false, last_tick: SystemTime::now(), file: blocker.join("settings.json") };
        assert!(save_file(&engine).is_err());
        fs::remove_file(blocker).unwrap();
    }
}
