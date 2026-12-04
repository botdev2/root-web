import { useEffect, useRef } from "react";

// Falling snow drawn behind the app chrome. It stops while the tab is hidden
// and does not run at all when the system asks for reduced motion.
export default function SnowLayer() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!canvas || still.matches) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let width = 0;
    let height = 0;
    let flakes = [];
    let frame = 0;
    let last = 0;
    let clock = 0;

    const makeFlake = (anywhere) => {
      // depth 0 is far (small, slow, faint); depth 1 is near.
      const depth = Math.random() ** 1.6;
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -6,
        r: 0.7 + depth * 2.1,
        fall: 16 + depth * 46 + Math.random() * 8,
        sway: 6 + depth * 20,
        pace: 0.35 + Math.random() * 0.75,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.3 + depth * 0.55,
      };
    };

    const resize = () => {
      const box = canvas.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, box.width);
      height = Math.max(1, box.height);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const want = Math.round(Math.min(170, Math.max(45, (width * height) / 13000)));
      if (flakes.length > want) flakes.length = want;
      while (flakes.length < want) flakes.push(makeFlake(true));
    };

    const draw = (now) => {
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      clock += dt;
      const wind = 7 + Math.sin(clock * 0.13) * 9;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#fff";
      for (let i = 0; i < flakes.length; i += 1) {
        const flake = flakes[i];
        flake.y += flake.fall * dt;
        flake.x += wind * (0.4 + flake.r / 4) * dt;
        if (flake.y > height + 6) flakes[i] = makeFlake(false);
        else if (flake.x > width + 30) flake.x = -30;
        else if (flake.x < -30) flake.x = width + 30;
        const x = flake.x + Math.sin(clock * flake.pace + flake.phase) * flake.sway;
        ctx.globalAlpha = flake.alpha;
        ctx.beginPath();
        ctx.arc(x, flake.y, flake.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!document.hidden) frame = requestAnimationFrame(draw);
    };

    resize();
    start();
    const watcher = new ResizeObserver(resize);
    watcher.observe(canvas);
    document.addEventListener("visibilitychange", start);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      document.removeEventListener("visibilitychange", start);
    };
  }, []);

  return <canvas ref={ref} className="snow-layer" aria-hidden="true" />;
}
