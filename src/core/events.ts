import type { Phase } from "./timer";

export const EVT = {
  tick: "tick",
  settingsChanged: "settings-changed",
  alarmShow: "alarm-show",
  alarmCancel: "alarm-cancel",
  alarmAck: "alarm-ack",
} as const;

export interface AlarmPayload {
  phase: Phase;
  name: string;
  how: string;
  codeWord: string;
}
