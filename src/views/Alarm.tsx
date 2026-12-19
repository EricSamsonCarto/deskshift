import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { submitAttempt, typedMatches } from "../core/code";
import { EVT, type AlarmPayload } from "../core/events";
import { PHASE_COLOR, PHASE_TITLE } from "../core/phases";
import { beep } from "./beep";
import { slideUp } from "./slide";

const BEEP_EVERY_MS = 1500;
const win = getCurrentWindow();

export function Alarm() {
  const [alarm, setAlarm] = useState<AlarmPayload | null>(null);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const misses = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const alarmRef = useRef<AlarmPayload | null>(null);
  alarmRef.current = alarm;

  const finish = useCallback(async (acknowledged: boolean) => {
    setAlarm(null);
    await win.hide();
    await win.setFocusable(false);
    if (acknowledged) await emit(EVT.alarmAck);
  }, []);

  useEffect(() => {
    const unlisten = Promise.all([
      listen<AlarmPayload>(EVT.alarmShow, async (event) => {
        misses.current = 0;
        setTyped("");
        setNote("");
        setAlarm(event.payload);
        await slideUp(win);
      }),
      listen(EVT.alarmCancel, () => void finish(false)),
      win.onCloseRequested((event) => {
        event.preventDefault();
        if (alarmRef.current) void finish(true);
        else void win.hide();
      }),
    ]);
    return () => void unlisten.then((fns) => fns.forEach((fn) => fn()));
  }, [finish]);

  useEffect(() => {
    if (!alarm) return;
    beep();
    const id = setInterval(beep, BEEP_EVERY_MS);
    return () => clearInterval(id);
  }, [alarm]);

  const takeFocus = async () => {
    await win.setFocusable(true);
    await win.setFocus();
    input.current?.focus();
  };

  const onChange = (value: string) => {
    setTyped(value);
    if (alarm && typedMatches(value, alarm.codeWord)) void finish(true);
  };

  const onEnter = () => {
    if (!alarm) return;
    const { result, misses: count } = submitAttempt(typed, alarm.codeWord, misses.current);
    misses.current = count;
    if (result === "ok") void finish(true);
    else if (result === "good-enough") {
      setNote("Good enough");
      setTimeout(() => void finish(true), 800);
    } else {
      setNote("Not quite. One more try.");
      setTyped("");
    }
  };

  if (!alarm) return null;

  return (
    <div
      className="alarm-flash flex h-full flex-col justify-center gap-2 p-4 text-white"
      style={{ "--phase": PHASE_COLOR[alarm.phase] } as CSSProperties}
      onPointerDown={() => void takeFocus()}
    >
      <h1 className="text-2xl font-medium leading-tight">{PHASE_TITLE[alarm.phase]}</h1>
      <p className="text-sm font-medium">{alarm.name}</p>
      <p className="text-xs leading-snug">{alarm.how}</p>
      <input
        ref={input}
        value={typed}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onEnter()}
        autoComplete="off"
        spellCheck={false}
        aria-label={`Type ${alarm.codeWord} to stop the alarm`}
        className="h-10 rounded-lg bg-white px-3 text-center text-base text-ink"
      />
      <p className="text-xs" aria-live="polite">
        {note || `Click, type “${alarm.codeWord}”, press Enter.`}
      </p>
    </div>
  );
}
