import { useEffect, useRef } from "react";
import { useReducedMotionFlag } from "./motion";
import { crest, RISE, useWaveHeight, useWaveMode, useWaveStyle, waveSpeed } from "./waves";

const LAYERS = 4;
const FRAME_MS = 33; // ~30 frames a second is smooth for something this slow, and half the work of 60.
const STARS = 110;

/** A star: where (fractions of the window), how big, how bright, how fast it twinkles. */
type Star = { x: number; y: number; r: number; a: number; speed: number; phase: number };

/** The same sky every time (a small seeded generator), so a resize doesn't reshuffle it. */
function sky(): Star[] {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: STARS }, () => {
    const big = rand() < 0.12;
    return { x: rand(), y: rand() * 0.8, r: big ? 0.9 + rand() * 0.7 : 0.35 + rand() * 0.5, a: big ? 0.55 + rand() * 0.35 : 0.2 + rand() * 0.35, speed: 0.4 + rand() * 1.4, phase: rand() * Math.PI * 2 };
  });
}

/** VoidManager's background: violet nebula clouds drifting slowly, a field of twinkling stars and
 * soft wave layers rolling along the bottom, behind everything. It moves only while the window has
 * focus (nothing animates in the background), holds still with Animations Light or Off, and is gone
 * with a background picture. */
export function WaveField() {
  const ref = useRef<HTMLCanvasElement>(null);
  const mode = useWaveMode();
  const height = useWaveHeight();
  const style = useWaveStyle();
  const reduced = useReducedMotionFlag();
  const moving = mode === "moving" && !reduced;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || mode === "off") return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    const rise = RISE[height];
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const stars = sky();
    const nebula = style === "nebula";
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

    /** A soft cloud of `color` around (x, y), `r` wide. */
    const cloud = (x: number, y: number, r: number, color: string, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, withAlpha(color, a));
      g.addColorStop(0.45, withAlpha(color, a * 0.45));
      g.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };

    const draw = () => {
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const big = Math.max(w, h);

      if (nebula) {
        // Three clouds on slow, different orbits: they never line up the same way twice.
        const k = light ? 0.45 : 1;
        cloud(w * (0.18 + 0.06 * Math.sin(t * 0.031)), h * (0.22 + 0.05 * Math.cos(t * 0.027)), big * 0.55, colors[0], 0.16 * k);
        cloud(w * (0.82 + 0.05 * Math.cos(t * 0.023)), h * (0.35 + 0.07 * Math.sin(t * 0.019)), big * 0.5, colors[1], 0.11 * k);
        cloud(w * (0.5 + 0.12 * Math.sin(t * 0.013)), h * (0.75 + 0.04 * Math.sin(t * 0.029)), big * 0.6, "#3b5bff", 0.07 * k);

        if (!light) {
          for (const s of stars) {
            const twinkle = 0.55 + 0.45 * Math.sin(t * s.speed + s.phase);
            ctx.globalAlpha = s.a * twinkle;
            ctx.fillStyle = "#e9e2ff";
            ctx.beginPath();
            ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
            ctx.fill();
            // The brightest few get a soft halo.
            if (s.r > 0.9) {
              ctx.globalAlpha = s.a * twinkle * 0.25;
              ctx.beginPath();
              ctx.arc(s.x * w, s.y * h, s.r * 3.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;
        }
      }

      for (let layer = LAYERS - 1; layer >= 0; layer--) {
        // Back layers paler; each one darkens towards the bottom, the colour sitting on its crest.
        const top = h - rise * h - 40;
        const g = ctx.createLinearGradient(0, top, 0, h);
        const a = (light ? 0.06 : 0.1) + (layer === 0 ? 0.05 : layer * 0.015);
        g.addColorStop(0, withAlpha(layer % 2 ? colors[1] : colors[0], a));
        g.addColorStop(1, withAlpha(colors[0], a * 0.35));
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 12; x += 12) ctx.lineTo(x, crest(x, t, layer, w, h, rise));
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
        // The two front crests catch the light, the first with a glow.
        if (layer <= 1) {
          ctx.beginPath();
          for (let x = 0; x <= w + 12; x += 12) ctx.lineTo(x, crest(x, t, layer, w, h, rise));
          const line = ctx.createLinearGradient(0, 0, w, 0);
          const la = (light ? 0.25 : 0.55) * (layer === 0 ? 1 : 0.45);
          line.addColorStop(0, withAlpha(colors[0], la * 0.4));
          line.addColorStop(0.5, withAlpha(colors[1], la));
          line.addColorStop(1, withAlpha(colors[0], la * 0.4));
          ctx.strokeStyle = line;
          ctx.lineWidth = layer === 0 ? 1.6 : 1;
          if (layer === 0 && !light) {
            ctx.shadowColor = withAlpha(colors[1], 0.7);
            ctx.shadowBlur = 14;
          }
          ctx.stroke();
          ctx.shadowBlur = 0;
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
  }, [mode, height, moving, style]);

  if (mode === "off") return null;
  return <canvas ref={ref} className="wave-field" aria-hidden="true" />;
}

/** `#rrggbb` (or any CSS colour the browser resolves to rgb()) at `a` opacity. */
function withAlpha(color: string, a: number): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  const rgb = /rgba?\(([^)]+)\)/.exec(color);
  if (rgb) {
    const [r, g, b] = rgb[1]!.split(/[ ,/]+/).map(Number);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgba(126, 77, 255, ${a})`;
}
