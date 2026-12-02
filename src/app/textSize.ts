// This PC's text size (Settings › Appearance): the whole window zoomed, through the webview's own
// zoom so menus and tooltips still land where they should. Kept in localStorage.
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { readStored, useStored, writeStored } from "../ui/stored";

const KEY = "voidmanager.textSize";
export const SIZES = [90, 100, 110, 125, 150] as const;
export type TextSize = (typeof SIZES)[number];

export const parseSize = (text: string | null): TextSize => {
  const n = Number(text);
  return (SIZES as readonly number[]).includes(n) ? (n as TextSize) : 100;
};

/** Zooms the window to `size` percent (nothing outside the app, as in the browser preview). */
export async function applyTextSize(size: TextSize) {
  try {
    await getCurrentWebview().setZoom(size / 100);
  } catch {
    // Not in VoidManager's window (the preview): CSS stands in.
    document.documentElement.style.zoom = size === 100 ? "" : String(size / 100);
  }
}

/** At start: the size this PC keeps. */
export const applyStoredTextSize = () => applyTextSize(parseSize(readStored(KEY)));

export function useTextSize(): [TextSize, (s: TextSize) => void] {
  const [size, setSize] = useStored(KEY, parseSize, String);
  return [
    size,
    (s) => {
      setSize(s);
      writeStored(KEY, String(s));
      void applyTextSize(s);
    },
  ];
}
