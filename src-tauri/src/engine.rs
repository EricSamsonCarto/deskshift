use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Sit,
    Stand,
    Walk,
}

impl Phase {
    pub fn name(self) -> &'static str {
        match self {
            Phase::Sit => "Sit",
            Phase::Stand => "Stand",
            Phase::Walk => "Walk",
        }
    }

    pub fn title(self) -> &'static str {
        match self {
            Phase::Sit => "Time to sit",
            Phase::Stand => "Time to stand",
            Phase::Walk => "Time to walk",
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    Hard,
    Notification,
    Off,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Alerts {
    pub sit: Level,
    pub stand: Level,
    pub walk: Level,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Preset {
    pub id: String,
    pub name: String,
    pub sit_min: u32,
    pub stand_min: u32,
    pub walk_min: u32,
    pub alerts: Alerts,
}

impl Preset {
    pub fn minutes(&self, phase: Phase) -> u32 {
        match phase {
            Phase::Sit => self.sit_min,
            Phase::Stand => self.stand_min,
            Phase::Walk => self.walk_min,
        }
    }

    pub fn level(&self, phase: Phase) -> Level {
        match phase {
            Phase::Sit => self.alerts.sit,
            Phase::Stand => self.alerts.stand,
            Phase::Walk => self.alerts.walk,
        }
    }

    pub fn next(&self, phase: Phase) -> Phase {
        match phase {
            Phase::Sit => Phase::Stand,
            Phase::Stand if self.walk_min > 0 => Phase::Walk,
            _ => Phase::Sit,
        }
    }

    fn timing(&self) -> (&str, u32, u32, u32) {
        (&self.id, self.sit_min, self.stand_min, self.walk_min)
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub preset_id: String,
    pub presets: Vec<Preset>,
    pub code_word: String,
    #[serde(default = "sound_on")]
    pub alarm_sound: bool,
    #[serde(default)]
    pub notification_sound: bool,
    #[serde(default = "default_popup_seconds")]
    pub popup_seconds: u32,
}

fn sound_on() -> bool {
    true
}

fn default_popup_seconds() -> u32 {
    30
}

fn clip(text: &str, fallback: &str) -> String {
    let t: String = text.trim().chars().take(40).collect();
    if t.is_empty() { fallback.to_string() } else { t }
}

impl Settings {
    pub fn defaults() -> Settings {
        serde_json::from_str(include_str!("../defaults.json")).expect("defaults.json is valid")
    }

    pub fn parse(raw: &str) -> Settings {
        serde_json::from_str::<Settings>(raw).map(Settings::sanitize).unwrap_or_else(|_| Settings::defaults())
    }

    // settings come from a file and the settings window, clamp everything
    pub fn sanitize(mut self) -> Settings {
        self.presets.retain(|p| !p.id.is_empty());
        if self.presets.is_empty() {
            return Settings::defaults();
        }
        for p in &mut self.presets {
            p.name = clip(&p.name, "Preset");
            p.sit_min = p.sit_min.clamp(1, 120);
            p.stand_min = p.stand_min.clamp(1, 120);
            p.walk_min = p.walk_min.min(30);
        }
        self.code_word = clip(&self.code_word, "stretch");
        self.popup_seconds = self.popup_seconds.clamp(5, 300);
        if !self.presets.iter().any(|p| p.id == self.preset_id) {
            self.preset_id = self.presets[0].id.clone();
        }
        self
    }

    // switching presets or changing minutes starts over at sit, renames don't
    pub fn needs_restart(&self, next: &Settings) -> bool {
        self.active().timing() != next.active().timing()
    }

    pub fn active(&self) -> &Preset {
        self.presets.iter().find(|p| p.id == self.preset_id).unwrap_or(&self.presets[0])
    }
}

#[derive(Clone, Debug)]
pub struct Clock {
    pub phase: Phase,
    end_at: Instant,
    paused_left: Option<Duration>,
    pub waiting: Option<Phase>,
}

impl Clock {
    pub fn start(preset: &Preset, phase: Phase, now: Instant) -> Clock {
        Clock {
            phase,
            end_at: now + Duration::from_secs(u64::from(preset.minutes(phase)) * 60),
            paused_left: None,
            waiting: None,
        }
    }

    pub fn remaining(&self, now: Instant) -> Duration {
        self.paused_left.unwrap_or_else(|| self.end_at.saturating_duration_since(now))
    }

    pub fn is_paused(&self) -> bool {
        self.paused_left.is_some()
    }

    pub fn pause(&mut self, now: Instant) {
        if self.paused_left.is_none() {
            self.paused_left = Some(self.remaining(now));
        }
    }

    pub fn resume(&mut self, now: Instant) {
        if let Some(left) = self.paused_left.take() {
            self.end_at = now + left;
        }
    }

    // after sleep: start over at sit unless paused; true if an alarm was waiting
    pub fn wake(&mut self, preset: &Preset, now: Instant) -> bool {
        if self.is_paused() {
            return false;
        }
        let had_alarm = self.waiting.is_some();
        *self = Clock::start(preset, Phase::Sit, now);
        had_alarm
    }

    // the phase to enter if this one ran out
    pub fn due(&self, preset: &Preset, now: Instant) -> Option<Phase> {
        if self.is_paused() || self.waiting.is_some() || now < self.end_at {
            return None;
        }
        Some(preset.next(self.phase))
    }
}

// top menu row and tooltip: what comes next and when
pub fn status(clock: &Clock, preset: &Preset, now: Instant) -> String {
    if let Some(phase) = clock.waiting {
        return phase.title().to_string();
    }
    let text = format!("{} in {}", preset.next(clock.phase).name(), format_clock(clock.remaining(now)));
    if clock.is_paused() { format!("Paused · {text}") } else { text }
}

pub const CHIME_RATE: u32 = 44_100;

// two soft notes, E5 then A5, each fading out; peak kept low so it stays gentle
pub fn chime_samples() -> Vec<f32> {
    let rate = CHIME_RATE as f32;
    let note = |freq: f32, secs: f32, decay: f32| -> Vec<f32> {
        (0..(rate * secs) as usize)
            .map(|i| {
                let t = i as f32 / rate;
                (t / 0.008).min(1.0) * (-t / decay).exp() * (std::f32::consts::TAU * freq * t).sin()
            })
            .collect()
    };
    let first = note(659.0, 0.45, 0.14);
    let second = note(880.0, 0.5, 0.16);
    let offset = (rate * 0.14) as usize;
    let mut out = vec![0.0; first.len().max(offset + second.len())];
    for (i, v) in first.iter().enumerate() {
        out[i] += v;
    }
    for (i, v) in second.iter().enumerate() {
        out[offset + i] += v;
    }
    let peak = out.iter().fold(0.0f32, |m, v| m.max(v.abs()));
    out.iter().map(|v| v / peak * 0.2).collect()
}

pub fn format_clock(left: Duration) -> String {
    let s = left.as_millis().div_ceil(1000);
    format!("{:02}:{:02}", s / 60, s % 60)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cornell() -> Preset {
        Settings::defaults().presets[1].clone()
    }

    #[test]
    fn cycles_and_skips_empty_walk() {
        let p = cornell();
        assert_eq!(p.next(Phase::Sit), Phase::Stand);
        assert_eq!(p.next(Phase::Stand), Phase::Walk);
        assert_eq!(p.next(Phase::Walk), Phase::Sit);
        let no_walk = Settings::defaults().presets[2].clone();
        assert_eq!(no_walk.next(Phase::Stand), Phase::Sit);
    }

    #[test]
    fn due_only_after_the_end() {
        let p = cornell();
        let t0 = Instant::now();
        let c = Clock::start(&p, Phase::Sit, t0);
        assert_eq!(c.due(&p, t0 + Duration::from_secs(19 * 60)), None);
        assert_eq!(c.due(&p, t0 + Duration::from_secs(20 * 60)), Some(Phase::Stand));
    }

    #[test]
    fn pause_freezes_and_resume_continues() {
        let p = cornell();
        let t0 = Instant::now();
        let mut c = Clock::start(&p, Phase::Sit, t0);
        c.pause(t0 + Duration::from_secs(60));
        assert_eq!(c.remaining(t0 + Duration::from_secs(3600)), Duration::from_secs(19 * 60));
        assert_eq!(c.due(&p, t0 + Duration::from_secs(3600)), None);
        c.resume(t0 + Duration::from_secs(3600));
        assert_eq!(c.remaining(t0 + Duration::from_secs(3600)), Duration::from_secs(19 * 60));
    }

    #[test]
    fn waiting_blocks_the_next_switch() {
        let p = cornell();
        let t0 = Instant::now();
        let mut c = Clock::start(&p, Phase::Sit, t0);
        c.waiting = Some(Phase::Stand);
        assert_eq!(c.due(&p, t0 + Duration::from_secs(3600)), None);
    }

    #[test]
    fn wake_restarts_at_sit_and_drops_a_waiting_alarm() {
        let p = cornell();
        let t0 = Instant::now();
        let mut c = Clock::start(&p, Phase::Stand, t0);
        c.waiting = Some(Phase::Walk);
        assert!(c.wake(&p, t0));
        assert_eq!((c.phase, c.waiting), (Phase::Sit, None));
        assert_eq!(c.remaining(t0), Duration::from_secs(20 * 60));
    }

    #[test]
    fn wake_keeps_a_pause() {
        let p = cornell();
        let t0 = Instant::now();
        let mut c = Clock::start(&p, Phase::Stand, t0);
        c.pause(t0);
        assert!(!c.wake(&p, t0));
        assert!(c.is_paused());
        assert_eq!(c.phase, Phase::Stand);
    }

    #[test]
    fn status_names_the_next_block() {
        let p = cornell();
        let t0 = Instant::now();
        let mut c = Clock::start(&p, Phase::Sit, t0);
        assert_eq!(status(&c, &p, t0), "Stand in 20:00");
        c.pause(t0);
        assert_eq!(status(&c, &p, t0), "Paused · Stand in 20:00");
        c.resume(t0);
        c.waiting = Some(Phase::Stand);
        assert_eq!(status(&c, &p, t0), "Time to stand");
    }

    #[test]
    fn older_files_get_the_alarm_sound_on() {
        let raw = r#"{"presetId":"suggested","codeWord":"go","presets":[{"id":"suggested","name":"A","sitMin":30,"standMin":13,"walkMin":2,"alerts":{"sit":"off","stand":"hard","walk":"notification"}}]}"#;
        let s = Settings::parse(raw);
        assert!(s.alarm_sound);
        assert!(!s.notification_sound);
        assert_eq!(s.popup_seconds, 30);
    }

    #[test]
    fn chime_is_short_and_quiet() {
        let s = chime_samples();
        let secs = s.len() as f32 / CHIME_RATE as f32;
        assert!((0.6..0.7).contains(&secs));
        let peak = s.iter().fold(0.0f32, |m, v| m.max(v.abs()));
        assert!((peak - 0.2).abs() < 1e-4);
    }

    #[test]
    fn formats_rounding_up() {
        assert_eq!(format_clock(Duration::from_millis(61_001)), "01:02");
        assert_eq!(format_clock(Duration::ZERO), "00:00");
    }

    #[test]
    fn bad_or_partial_files_fall_back() {
        assert_eq!(Settings::parse("{nope"), Settings::defaults());
        assert_eq!(Settings::parse(r#"{"presetId":"x"}"#), Settings::defaults());
    }

    #[test]
    fn sanitize_clamps_and_fixes_the_active_id() {
        let mut s = Settings::defaults();
        s.presets[0].sit_min = 999;
        s.presets[0].walk_min = 99;
        s.presets[0].name = "   ".into();
        s.code_word = "".into();
        s.preset_id = "gone".into();
        s.popup_seconds = 1;
        let s = s.sanitize();
        assert_eq!(s.popup_seconds, 5);
        assert_eq!(s.presets[0].sit_min, 120);
        assert_eq!(s.presets[0].walk_min, 30);
        assert_eq!(s.presets[0].name, "Preset");
        assert_eq!(s.code_word, "stretch");
        assert_eq!(s.preset_id, "suggested");
    }

    #[test]
    fn restarts_only_when_the_timing_changes() {
        let old = Settings::defaults();
        let mut renamed = old.clone();
        renamed.presets[0].name = "Mine".into();
        assert!(!old.needs_restart(&renamed));
        let mut longer = old.clone();
        longer.presets[0].sit_min = 45;
        assert!(old.needs_restart(&longer));
        let mut switched = old.clone();
        switched.preset_id = "cornell".into();
        assert!(old.needs_restart(&switched));
        let mut other = old.clone();
        other.presets[1].sit_min = 45;
        assert!(!old.needs_restart(&other));
    }

    #[test]
    fn reads_what_the_settings_window_writes() {
        let raw = r#"{"presetId":"a","codeWord":"go","presets":[{"id":"a","name":"Mine","sitMin":25,"standMin":10,"walkMin":0,"alerts":{"sit":"off","stand":"hard","walk":"notification"}}]}"#;
        let s = Settings::parse(raw);
        assert_eq!(s.active().name, "Mine");
        assert_eq!(s.active().level(Phase::Sit), Level::Off);
    }
}
