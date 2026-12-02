import { useEffect, useRef } from "react";
import { useReducedMotionFlag } from "./motion";
import { crest, RISE, useWaveHeight, useWaveMode, waveSpeed } from "./waves";

const LAYERS = 4;
const FRAME_MS = 33; // ~30 frames a second is smooth for something this slow, and half the work of 60.

/** VoidManager's waves: soft violet layers rolling along the bottom of the window, behind
 * everything. They move only while the window has focus (Boost: nothing animates in the
 * background), hold still with Animations Light or Off, and are gone with a background picture. */
export function WaveField() {
  const ref = useRef<HTMLCanvasElement>(null);
  const mode = useWaveMode();
  const height = useWaveHeight();
  const reduced = useReducedMotionFlag();
  const moving = mode === "moving" && !reduced;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || mode === "off") return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    const rise = RISE[height];
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    let colors = ["#7e4dff", "#c86bff"];
    let light = false;
    let t = 40 + Math.random() * 200;
    let raf = 0;
    let last = 0;

    const readColors = () => {
      const css = getComputedStyle(document.documentElement);
      colors = [css.getPropertyValue("--accent").trim() || colors[0], css.getPropertyValue("--accent-2").trim() || colors[1]];
      light = document.documentElement.dataset.theme === "light";
    };
    const draw = () => {
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (let layer = 0; layer < LAYERS; layer++) {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        const a = (light ? 0.05 : 0.07) + layer * (light ? 0.012 : 0.02);
        g.addColorStop(0, withAlpha(colors[0], a));
        g.addColorStop(1, withAlpha(colors[1], a * 0.8));
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 12; x += 12) ctx.lineTo(x, crest(x, t, layer, w, h, rise));
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
        // The front layer's crest catches the light.
        if (layer === 0) {
          ctx.beginPath();
          for (let x = 0; x <= w + 12; x += 12) ctx.lineTo(x, crest(x, t, layer, w, h, rise));
          ctx.strokeStyle = withAlpha(colors[1], light ? 0.22 : 0.3);
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }
      }
    };
    const resize = () => {
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      readColors();
      draw();
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < FRAME_MS) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (document.hidden || !document.hasFocus()) return;
      t += dt * waveSpeed();
      draw();
    };
    // Theme and accent changes repaint the colours.
    const watch = new MutationObserver(() => {
      readColors();
      draw();
    });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-theme", "class"] });
    const sized = new ResizeObserver(resize);
    sized.observe(canvas);
    resize();
    if (moving) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
      sized.disconnect();
    };
  }, [mode, height, moving]);

  if (mode === "off") return null;
  return <canvas ref={ref} className="wave-field" aria-hidden="true" />;
}

/** `#rrggbb` (or any CSS colour the browser resolves to rgb()) at `a` opacity. */
function withAlpha(color: string, a: number): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  const rgb = /rgba?\(([^)]+)\)/.exec(color);
  if (rgb) {
    const [r, g, b] = rgb[1].split(/[ ,/]+/).map(Number);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(126, 77, 255, ${a})`;
}
