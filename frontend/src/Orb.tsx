import { useEffect, useRef } from "react";

export default function Orb({
  visual,
  state,
  lip,
}: {
  visual: string;
  state: string;
  lip: { current: number };
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!,
      ctx = el.getContext("2d")!;
    const hue: Record<string, number> = {
      Pulse: 191,
      Orbit: 258,
      Aurora: 164,
      Halo: 33,
      Spectrum: 317,
    };
    const h = hue[visual] ?? 191,
      tau = Math.PI * 2;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0,
      amp = 0;
    function draw(time: number) {
      const w = el.clientWidth,
        d = el.clientHeight;
      const scale = Math.min(2, devicePixelRatio);
      if (
        el.width !== Math.round(w * scale) ||
        el.height !== Math.round(d * scale)
      ) {
        el.width = Math.round(w * scale);
        el.height = Math.round(d * scale);
      }
      const u = (Math.min(w, d) * scale) / 300;
      if (!u) {
        frame = requestAnimationFrame(draw);
        return;
      }
      ctx.setTransform(u, 0, 0, u, el.width / 2, el.height / 2);
      ctx.clearRect((-w * scale) / u, -300, (w * scale * 2) / u, 600);
      const t = reduced ? 0 : time * 0.001 * (state === "Thinking" ? 2 : 1);
      amp +=
        ((state === "Speaking" || state === "Listening"
          ? Math.min(1, lip.current * 1.8)
          : 0) -
          amp) *
        0.22;
      const r = 66 + amp * 20 + 3 * Math.sin(2 * t);
      const color = (a: number, shift = 0) =>
        "hsla(" + (h + shift) + ",95%,68%," + a + ")";
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2);
      glow.addColorStop(0, color(0.58));
      glow.addColorStop(0.55, color(0.16));
      glow.addColorStop(1, color(0));
      ctx.fillStyle = glow;
      ctx.fillRect(-180, -180, 360, 360);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 100; i++) {
        const angle = i * 2.4 + t * 0.07,
          dist = 96 + ((i * 17) % 45);
        ctx.fillStyle = color(0.25 + 0.18 * Math.sin(i + t));
        ctx.fillRect(Math.cos(angle) * dist, Math.sin(angle) * dist, 1.3, 1.3);
      }
      for (let i = 0; i < 24; i++) {
        const f = i / 24;
        ctx.beginPath();
        ctx.lineWidth = i % 6 === 0 ? 1.4 : 0.65;
        ctx.strokeStyle = color(0.25 + amp * 0.24, 45 * f);
        if (visual === "Orbit") {
          ctx.ellipse(
            0,
            0,
            r + 17 * f,
            r * (0.24 + 0.5 * f),
            i * 0.52 + t * 0.45,
            0,
            tau,
          );
        } else if (visual === "Halo") {
          const a = (i * tau) / 24 + t * (i % 2 ? 1 : -1) * 0.35;
          for (const rad of [r * 0.53, r * 0.94, r * 1.23]) {
            ctx.moveTo(rad * Math.cos(a), rad * Math.sin(a));
            ctx.arc(0, 0, rad, a, a + 0.2);
          }
          ctx.lineWidth = i % 2 ? 2 : 4;
        } else if (visual === "Spectrum") {
          for (let j = 0; j < 65; j++) {
            const a = (j * tau) / 65,
              rad =
                r * 0.66 + f * (18 + Math.sin(7 * a + 3 * t) * 10 + amp * 30);
            ctx.moveTo(rad * Math.cos(a), rad * Math.sin(a));
            ctx.lineTo((rad + 1.2) * Math.cos(a), (rad + 1.2) * Math.sin(a));
          }
        } else {
          for (let j = 0; j <= 144; j++) {
            const a = (j * tau) / 144,
              rad =
                r +
                Math.sin(3 * a + 2 * t + f * 4) * (6 + amp * 13) +
                Math.cos(5 * a - t + f * 2) * 5;
            const x = rad * Math.cos(a),
              y = rad * Math.sin(a);
            ctx.lineTo(
              x,
              visual === "Aurora"
                ? y * (f - 0.5) * 1.7 + Math.sin(x * 0.045 + t + f * 4) * 24
                : y,
            );
          }
          ctx.closePath();
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [visual, state, lip]);
  return (
    <canvas
      ref={ref}
      aria-label={visual + " audio visualizer"}
      style={{
        width: "100%",
        height: "100%",
        background: "radial-gradient(ellipse at center,#142545,#050b1c 76%)",
      }}
    />
  );
}
