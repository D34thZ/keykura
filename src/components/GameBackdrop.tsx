"use client";

import { useEffect, useRef } from "react";

/**
 * Hero background: floating console icons with depth + a "key glint" that
 * flies across every few seconds and unlocks the icons it touches.
 * Tap/click an icon to unlock it yourself.
 *
 * Performance rules (see AGENTS.md):
 *  - one <canvas>, icons pre-rendered once to sprites, drawn with drawImage
 *  - stops when off-screen, when the tab is hidden, and never runs with reduced motion
 *  - device-pixel budget capped so 4K TVs don't render 8M pixels a frame
 *  - 30 fps on low-power devices, 60 fps otherwise
 */

type IconKind = "pad" | "handheld" | "cart" | "disc" | "stick" | "dpad" | "key" | "abxy";
const KINDS: IconKind[] = ["pad", "handheld", "cart", "disc", "stick", "dpad", "key", "abxy"];

const RED = "#E3262F";
const GREY = "#C9C9D0";
const SPRITE = 96; // sprite edge in CSS px (drawn smaller as needed)

/* ---------- icon drawings, 64x64 unit box, stroked ---------- */
function drawIcon(ctx: CanvasRenderingContext2D, k: IconKind) {
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.stroke();
  };
  const circ = (x: number, y: number, r: number, fill = false) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) ctx.fill();
    else ctx.stroke();
  };
  const line = (pts: number[]) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  };
  switch (k) {
    case "pad":
      ctx.beginPath();
      ctx.moveTo(18, 20);
      ctx.lineTo(46, 20);
      ctx.bezierCurveTo(56, 20, 60, 30, 60, 40);
      ctx.bezierCurveTo(60, 50, 52, 52, 48, 46);
      ctx.lineTo(44, 40);
      ctx.lineTo(20, 40);
      ctx.lineTo(16, 46);
      ctx.bezierCurveTo(12, 52, 4, 50, 4, 40);
      ctx.bezierCurveTo(4, 30, 8, 20, 18, 20);
      ctx.closePath();
      ctx.stroke();
      line([16, 26, 16, 34]);
      line([12, 30, 20, 30]);
      circ(44, 27, 2, true);
      circ(49, 32, 2, true);
      break;
    case "handheld":
      rr(14, 18, 36, 28, 3);
      rr(4, 16, 11, 32, 5);
      rr(49, 16, 11, 32, 5);
      circ(9.5, 25, 2.2, true);
      circ(54.5, 38, 2.2, true);
      break;
    case "cart":
      ctx.beginPath();
      ctx.moveTo(16, 8);
      ctx.lineTo(48, 8);
      ctx.lineTo(48, 56);
      ctx.lineTo(16, 56);
      ctx.lineTo(16, 16);
      ctx.closePath();
      ctx.stroke();
      rr(22, 16, 20, 18, 3);
      line([22, 48, 26, 48]);
      line([30, 48, 34, 48]);
      line([38, 48, 42, 48]);
      break;
    case "disc":
      circ(32, 32, 24);
      circ(32, 32, 6);
      ctx.beginPath();
      ctx.arc(32, 32, 16, -2.4, -1.2);
      ctx.stroke();
      break;
    case "stick":
      rr(10, 40, 44, 14, 4);
      line([32, 40, 32, 22]);
      circ(32, 16, 7);
      circ(46, 47, 2, true);
      break;
    case "dpad":
      ctx.beginPath();
      ctx.moveTo(24, 8); ctx.lineTo(40, 8); ctx.lineTo(40, 24); ctx.lineTo(56, 24);
      ctx.lineTo(56, 40); ctx.lineTo(40, 40); ctx.lineTo(40, 56); ctx.lineTo(24, 56);
      ctx.lineTo(24, 40); ctx.lineTo(8, 40); ctx.lineTo(8, 24); ctx.lineTo(24, 24);
      ctx.closePath();
      ctx.stroke();
      break;
    case "key":
      circ(20, 32, 11);
      circ(20, 32, 3.5);
      line([31, 32, 58, 32]);
      line([50, 32, 50, 40]);
      line([56, 32, 56, 38]);
      break;
    case "abxy":
      circ(32, 14, 7);
      circ(32, 50, 7);
      circ(14, 32, 7);
      circ(50, 32, 7);
      break;
  }
}

function makeSprite(k: IconKind, color: string, dpr: number) {
  const c = document.createElement("canvas");
  c.width = c.height = Math.ceil(SPRITE * dpr);
  const ctx = c.getContext("2d")!;
  ctx.scale((SPRITE * dpr) / 64, (SPRITE * dpr) / 64);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  drawIcon(ctx, k);
  return c;
}

/* deterministic random so every visit gets the same calm layout */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Icon = {
  kind: IconKind; red: boolean;
  x0: number; y0: number; z: number; // z: 0 far .. 1 near
  size: number; speed: number; sway: number; phase: number; spin: number;
  unlock: number; // 1 -> 0 glow after being unlocked
  x: number; y: number; // last drawn position (for hit tests)
};

export function GameBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4 || !!nav.connection?.saveData;
    const frameGap = lowPower ? 1000 / 30 : 0;

    let w = 0, h = 0, dpr = 1;
    let icons: Icon[] = [];
    let sprites: Record<string, HTMLCanvasElement> = {};
    let raf = 0, running = false, visible = true, last = 0;
    const t0 = performance.now();
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

    // key glint
    const glint = { active: false, start: 0, dur: 2600, p0: [0, 0], p1: [0, 0], p2: [0, 0], next: 2200, trail: [] as number[][] };
    const sparks: { x: number; y: number; life: number }[] = [];

    function layout() {
      const rect = canvas!.getBoundingClientRect();
      w = rect.width; h = rect.height;
      // pixel budget: never more than ~3.2M device pixels per frame
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      while (w * h * dpr * dpr > 3_200_000 && dpr > 0.5) dpr -= 0.25;
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      sprites = {};
      for (const k of KINDS) {
        sprites[k + "r"] = makeSprite(k, RED, dpr);
        sprites[k + "g"] = makeSprite(k, GREY, dpr);
      }
      const rand = rng(1932);
      const count = Math.max(10, Math.min(34, Math.round((w * h) / 38000)));
      icons = Array.from({ length: count }, (_, i) => {
        const z = rand();
        return {
          kind: KINDS[i % KINDS.length],
          red: rand() < 0.28,
          x0: rand() * w,
          y0: rand() * (h + 160),
          z,
          size: 26 + z * 46,
          speed: 6 + z * 16, // px per second, upward
          sway: 6 + rand() * 14,
          phase: rand() * Math.PI * 2,
          spin: 0.15 + rand() * 0.35,
          unlock: 0, x: 0, y: 0,
        };
      });
      icons.sort((a, b) => a.z - b.z); // far ones first
    }

    function startGlint(now: number) {
      const fromLeft = Math.random() < 0.5;
      const y1 = h * (0.15 + Math.random() * 0.5);
      const y2 = h * (0.3 + Math.random() * 0.55);
      glint.p0 = [fromLeft ? -60 : w + 60, y1];
      glint.p2 = [fromLeft ? w + 60 : -60, y2];
      glint.p1 = [w * (0.35 + Math.random() * 0.3), Math.min(y1, y2) - h * 0.25];
      glint.start = now;
      glint.active = true;
      glint.trail = [];
    }

    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    function draw(now: number) {
      const t = (now - t0) / 1000;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, w, h);

      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;

      const span = h + 160;
      for (const ic of icons) {
        // seamless loop: position is a pure function of time, wrapped off-screen
        let y = (ic.y0 - ic.speed * t) % span;
        if (y < 0) y += span;
        y -= 80;
        const x = ic.x0 + Math.sin(t * 0.35 + ic.phase) * ic.sway + pointer.x * ic.z * 18;
        const py = y + pointer.y * ic.z * 12;
        ic.x = x; ic.y = py;

        const flip = Math.cos(t * ic.spin + ic.phase); // pseudo-3D turn
        const tilt = Math.sin(t * 0.4 + ic.phase) * 0.18;
        const s = ic.size;
        const alpha = ic.red ? 0.10 + ic.z * 0.16 : 0.30 + ic.z * 0.35;

        ctx!.save();
        ctx!.translate(x, py);
        ctx!.rotate(tilt);
        ctx!.scale(Math.max(0.12, Math.abs(flip)), 1);
        ctx!.globalAlpha = alpha;
        ctx!.drawImage(sprites[ic.kind + (ic.red ? "r" : "g")], -s / 2, -s / 2, s, s);
        if (ic.unlock > 0) {
          ctx!.globalAlpha = ic.unlock;
          ctx!.drawImage(sprites[ic.kind + "r"], -s / 2, -s / 2, s, s);
        }
        ctx!.restore();

        if (ic.unlock > 0) {
          // ring pulse + tiny check pop
          const u = 1 - ic.unlock;
          ctx!.globalAlpha = ic.unlock * 0.32;
          ctx!.strokeStyle = RED;
          ctx!.lineWidth = 2;
          ctx!.beginPath();
          ctx!.arc(x, py, s * (0.5 + u * 0.35), 0, Math.PI * 2);
          ctx!.stroke();
          ctx!.globalAlpha = Math.min(1, ic.unlock * 1.6);
          const cy = py - s * 0.75 - u * 10;
          ctx!.fillStyle = RED;
          ctx!.beginPath();
          ctx!.arc(x, cy, 9, 0, Math.PI * 2);
          ctx!.fill();
          ctx!.strokeStyle = "#fff";
          ctx!.lineWidth = 2.2;
          ctx!.lineCap = "round";
          ctx!.beginPath();
          ctx!.moveTo(x - 4, cy);
          ctx!.lineTo(x - 1, cy + 3);
          ctx!.lineTo(x + 4.5, cy - 3);
          ctx!.stroke();
          ic.unlock = Math.max(0, ic.unlock - 0.012);
        }
      }

      /* ---- key glint ---- */
      if (!glint.active && now - glint.start > glint.next) startGlint(now);
      if (glint.active) {
        const raw = (now - glint.start) / glint.dur;
        if (raw >= 1) {
          glint.active = false;
          glint.next = 6000 + Math.random() * 5000;
          glint.start = now;
        } else {
          const p = ease(raw);
          const q = 1 - p;
          const gx = q * q * glint.p0[0] + 2 * q * p * glint.p1[0] + p * p * glint.p2[0];
          const gy = q * q * glint.p0[1] + 2 * q * p * glint.p1[1] + p * p * glint.p2[1];
          glint.trail.push([gx, gy]);
          if (glint.trail.length > 22) glint.trail.shift();
          if (Math.random() < 0.35) sparks.push({ x: gx, y: gy, life: 1 });

          // trail: one tapered, fading ribbon
          ctx!.lineCap = "round";
          ctx!.strokeStyle = RED;
          for (let i = 1; i < glint.trail.length; i++) {
            const a = i / glint.trail.length;
            ctx!.globalAlpha = a * a * 0.45;
            ctx!.lineWidth = 0.5 + a * 3.5;
            ctx!.beginPath();
            ctx!.moveTo(glint.trail[i - 1][0], glint.trail[i - 1][1]);
            ctx!.lineTo(glint.trail[i][0], glint.trail[i][1]);
            ctx!.stroke();
          }
          // the key itself, pointing along its path
          const prev = glint.trail[Math.max(0, glint.trail.length - 3)];
          const ang = Math.atan2(gy - prev[1], gx - prev[0]);
          ctx!.save();
          ctx!.translate(gx, gy);
          ctx!.rotate(ang + Math.PI);
          ctx!.globalAlpha = 0.95;
          ctx!.drawImage(sprites["keyr"], -22, -22, 44, 44);
          ctx!.restore();

          for (const ic of icons) {
            if (ic.unlock === 0 && Math.hypot(ic.x - gx, ic.y - gy) < ic.size * 0.8) ic.unlock = 1;
          }
        }
      }
      // sparkles: tiny 4-point stars
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= 0.03;
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        const r = 2 + (1 - sp.life) * 3;
        ctx!.globalAlpha = sp.life * 0.7;
        ctx!.fillStyle = RED;
        ctx!.beginPath();
        ctx!.moveTo(sp.x, sp.y - r);
        ctx!.lineTo(sp.x + r * 0.3, sp.y);
        ctx!.lineTo(sp.x, sp.y + r);
        ctx!.lineTo(sp.x - r * 0.3, sp.y);
        ctx!.closePath();
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;
    }

    function loop(now: number) {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      if (frameGap && now - last < frameGap) return;
      last = now;
      draw(now);
    }
    function start() {
      if (running || reduce || !visible || document.hidden) return;
      running = true;
      raf = requestAnimationFrame(loop);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    layout();
    draw(performance.now());
    start();

    const ro = new ResizeObserver(() => {
      layout();
      draw(performance.now());
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
      else stop();
    });
    io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);

    const host = canvas.parentElement!;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = canvas.getBoundingClientRect();
      pointer.tx = (e.clientX - r.left) / r.width - 0.5;
      pointer.ty = (e.clientY - r.top) / r.height - 0.5;
    };
    const onDown = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      for (const ic of icons) {
        if (Math.hypot(ic.x - px, ic.y - py) < ic.size * 0.6) {
          ic.unlock = 1;
          if (!running) draw(performance.now());
          break;
        }
      }
    };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerdown", onDown, { passive: true });

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onDown);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;
}
