import { getCurrentWindow } from "@tauri-apps/api/window";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { Alarm } from "./views/Alarm";
import { SettingsView } from "./views/SettingsView";

const label = getCurrentWindow().label;

createRoot(document.getElementById("root")!).render(
  <StrictMode>{label === "alarm" ? <Alarm /> : <SettingsView />}</StrictMode>,
);
