import { Image } from "@tauri-apps/api/image";
import { Menu } from "@tauri-apps/api/menu";
import { TrayIcon } from "@tauri-apps/api/tray";

const SIZE = 32;

async function dotIcon(color: string): Promise<Image> {
  const ctx = new OffscreenCanvas(SIZE, SIZE).getContext("2d")!;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 2, 0, Math.PI * 2);
  ctx.fill();
  return Image.new(new Uint8Array(ctx.getImageData(0, 0, SIZE, SIZE).data.buffer), SIZE, SIZE);
}

export interface TrayActions {
  togglePause(): void;
  selectPreset(id: string): void;
  openSettings(): void;
  quit(): void;
}

export interface MenuState {
  paused: boolean;
  presetId: string;
  presets: { id: string; name: string }[];
}

export async function createTray(actions: TrayActions, color: string) {
  const icons = new Map<string, Image>();
  const iconFor = async (c: string) => {
    if (!icons.has(c)) icons.set(c, await dotIcon(c));
    return icons.get(c)!;
  };
  const tray = await TrayIcon.new({
    icon: await iconFor(color),
    tooltip: "Stand and Sit Timer",
    showMenuOnLeftClick: true,
  });
  let menu: Menu | null = null;
  let shownColor = color;

  return {
    async setMenu(state: MenuState) {
      const next = await Menu.new({
        items: [
          { id: "pause", text: state.paused ? "Resume" : "Pause", action: actions.togglePause },
          {
            text: "Presets",
            items: state.presets.map((p) => ({
              id: `preset-${p.id}`,
              text: p.name,
              checked: p.id === state.presetId,
              action: () => actions.selectPreset(p.id),
            })),
          },
          { item: "Separator" },
          { id: "settings", text: "Settings…", action: actions.openSettings },
          { id: "quit", text: "Quit", action: actions.quit },
        ],
      });
      await tray.setMenu(next);
      await menu?.close();
      menu = next;
    },
    async setLook(nextColor: string, tooltip: string) {
      await tray.setTooltip(tooltip);
      if (nextColor === shownColor) return;
      shownColor = nextColor;
      await tray.setIcon(await iconFor(nextColor));
    },
  };
}
