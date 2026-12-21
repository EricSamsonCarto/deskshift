import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { submitAttempt, typedMatches } from "../core/code";
import { EVT, type AlarmPayload } from "../core/events";
import { PHASE_COLOR, PHASE_TITLE } from "../core/phases";
import { slideUp } from "./slide";

const win = getCurrentWindow();
const SOFT_POPUP_MS = 30_000;
const WIDTH = 340;
const HARD_HEIGHT = 210;

export function Alarm() {
  const [alarm, setAlarm] = useState<AlarmPayload | null>(null);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const misses = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const softBox = useRef<HTMLButtonElement>(null);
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

  // the quiet popup is sized to its text, the hard alarm keeps its fixed size
  useLayoutEffect(() => {
    if (!alarm) return;
    const height = alarm.soft ? (softBox.current?.offsetHeight ?? HARD_HEIGHT) : HARD_HEIGHT;
    void win.setSize(new LogicalSize(WIDTH, height)).then(() => slideUp(win));
  }, [alarm]);

  useEffect(() => {
    if (!alarm?.soft) return;
    const id = setTimeout(() => void finish(false), SOFT_POPUP_MS);
    return () => clearTimeout(id);
  }, [alarm, finish]);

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

  if (alarm.soft) {
    return (
      <button
        ref={softBox}
        type="button"
        className="flex w-full cursor-pointer flex-col gap-2 p-4 text-left text-white"
        style={{ background: PHASE_COLOR[alarm.phase] }}
        onClick={() => void finish(false)}
      >
        <span className="text-2xl font-medium leading-tight">{PHASE_TITLE[alarm.phase]}</span>
        <span className="text-sm font-medium">{alarm.name}</span>
        <span className="text-xs leading-snug">{alarm.how}</span>
        <span className="text-xs">Click to close.</span>
      </button>
    );
  }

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
