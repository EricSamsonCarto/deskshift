import type { Phase } from "./settings";

export const EVT = {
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
  soft: boolean;
  popupSeconds: number;
}
