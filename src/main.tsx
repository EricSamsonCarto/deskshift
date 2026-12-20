import { getCurrentWindow } from "@tauri-apps/api/window";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { startEngine } from "./engine/engine";
import "./index.css";
import { Alarm } from "./views/Alarm";
import { SettingsView } from "./views/SettingsView";

const label = getCurrentWindow().label;

if (label === "engine") {
  void startEngine();
} else {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>{label === "alarm" ? <Alarm /> : <SettingsView />}</StrictMode>,
  );
}
