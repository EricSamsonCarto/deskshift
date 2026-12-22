import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { submitAttempt, typedMatches } from "../core/code";
import { EVT, type AlarmPayload } from "../core/events";
import { PHASE_COLOR, PHASE_TITLE } from "../core/phases";
import { slideUp } from "./slide";

const win = getCurrentWindow();
// the window is transparent; the card sits inside a margin so its shadow shows
const SHADOW_ROOM = 16;
const CARD_WIDTH = 340;

export function Alarm() {
  const [alarm, setAlarm] = useState<AlarmPayload | null>(null);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const misses = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const frame = useRef<HTMLDivElement>(null);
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

  // size the window to the card, rounded up so no edge of it is cut off
  useLayoutEffect(() => {
    if (!alarm || !frame.current) return;
    const height = Math.ceil(frame.current.getBoundingClientRect().height);
    void win.setSize(new LogicalSize(CARD_WIDTH + 2 * SHADOW_ROOM, height)).then(() => slideUp(win));
  }, [alarm]);

  useEffect(() => {
    if (!alarm?.soft) return;
    const id = setTimeout(() => void finish(false), alarm.popupSeconds * 1000);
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

  const exercise = (
    <div className="flex flex-col gap-1 rounded-lg bg-black/20 p-3">
      <p className="text-sm font-medium">{alarm.name}</p>
      <p className="text-xs leading-snug">{alarm.how}</p>
    </div>
  );

  return (
    <div ref={frame} style={{ padding: SHADOW_ROOM, width: CARD_WIDTH + 2 * SHADOW_ROOM }}>
      {alarm.soft ? (
        <button
          type="button"
          className="flex w-full cursor-pointer flex-col gap-3 rounded-xl p-4 text-left text-white shadow-lg shadow-black/40"
          style={{ background: PHASE_COLOR[alarm.phase] }}
          onClick={() => void finish(false)}
        >
          <span className="text-2xl font-medium leading-tight">{PHASE_TITLE[alarm.phase]}</span>
          {exercise}
          <span className="text-xs italic">Click to close.</span>
        </button>
      ) : (
        <div
          className="alarm-flash flex flex-col gap-3 rounded-xl p-4 text-white shadow-lg shadow-black/40"
          style={{ "--phase": PHASE_COLOR[alarm.phase] } as CSSProperties}
          onPointerDown={() => void takeFocus()}
        >
          <h1 className="text-2xl font-medium leading-tight">{PHASE_TITLE[alarm.phase]}</h1>
          {exercise}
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
      )}
    </div>
  );
}
