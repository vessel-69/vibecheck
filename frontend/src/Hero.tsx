import { useEffect, useRef } from "react";

const LOOP = 20;
const LEVELS = [0, 0.26, 0.52, 0.78, 1];

function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function mixAt(t: number, on: number, off: number, dur: number): number {
  return smooth(on, on + dur, t) * (1 - smooth(off, off + dur, t));
}

type Glyph = "brace-l" | "brace-r" | "angle-l" | "angle-r";

function makeGlyph(kind: Glyph): HTMLCanvasElement {
  const tile = document.createElement("canvas");
  const w = 260;
  const h = 520;
  tile.width = w;
  tile.height = h;
  const g = tile.getContext("2d");
  if (!g) return tile;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "#000000";
  g.lineWidth = 34;
  g.lineCap = "round";
  g.lineJoin = "round";

  const sx = (w - 48) / 100;
  const sy = (h - 60) / 200;
  const ox = 24;
  const oy = 30;
  const X = (x: number) => ox + x * sx;
  const Y = (y: number) => oy + y * sy;

  g.beginPath();
  if (kind === "brace-l" || kind === "brace-r") {
    const mirror = kind === "brace-r";
    const x = (v: number) => (mirror ? X(100 - v) : X(v));
    g.moveTo(x(82), Y(6));
    g.bezierCurveTo(x(62), Y(6), x(60), Y(25), x(60), Y(55));
    g.lineTo(x(60), Y(78));
    g.bezierCurveTo(x(60), Y(94), x(52), Y(100), x(38), Y(100));
    g.bezierCurveTo(x(52), Y(100), x(60), Y(106), x(60), Y(122));
    g.lineTo(x(60), Y(145));
    g.bezierCurveTo(x(60), Y(175), x(62), Y(194), x(82), Y(194));
  } else {
    const pts =
      kind === "angle-l"
        ? [
            [78, 12],
            [22, 100],
            [78, 188],
          ]
        : [
            [22, 12],
            [78, 100],
            [22, 188],
          ];
    g.moveTo(X(pts[0][0]), Y(pts[0][1]));
    g.lineTo(X(pts[1][0]), Y(pts[1][1]));
    g.lineTo(X(pts[2][0]), Y(pts[2][1]));
  }
  g.stroke();
  return tile;
}

function HeroDots({ reduced }: { reduced: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const tileA = { left: makeGlyph("brace-l"), right: makeGlyph("brace-r") };
    const tileB = { left: makeGlyph("angle-l"), right: makeGlyph("angle-r") };
    const fA = document.createElement("canvas");
    const fB = document.createElement("canvas");
    const cA = fA.getContext("2d", { willReadFrequently: true });
    const cB = fB.getContext("2d", { willReadFrequently: true });
    if (!cA || !cB) return;
    const mainCtx = ctx;
    const aCtx = cA;
    const bCtx = cB;

    let W = 0;
    let H = 0;
    let DPR = 1;
    let step = 6;
    let rowStep = 12;
    let cols = 0;
    let rows = 0;
    let seeds = new Float32Array(0);
    let L = { th: 540, tw: 270, cx: 245, cy: 520 };

    function resize() {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, cv!.clientWidth);
      H = Math.max(1, cv!.clientHeight);
      cv!.width = Math.round(W * DPR);
      cv!.height = Math.round(H * DPR);
      const small = W < 760;
      step = Math.max(5, W / (small ? 78 : 175));
      rowStep = step * (small ? 1.75 : 1.95);
      cols = Math.max(1, Math.ceil(W / step));
      rows = Math.max(1, Math.ceil(H / rowStep));
      fA.width = fA.height = 0;
      fA.width = fB.width = cols;
      fA.height = fB.height = rows;
      seeds = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          seeds[j * cols + i] =
            0.55 * hash(i, j) + 0.45 * hash(j * 3.1, 7.7);
        }
      }
      const ratio = 260 / 520;
      if (small) {
        const th = Math.min(H * 0.3, 250);
        L = { th, tw: th * ratio, cx: W * 0.2, cy: H * 0.72 };
      } else {
        const th = Math.min(H * 0.6, 580);
        L = { th, tw: th * ratio, cx: W * 0.17, cy: H * 0.58 };
      }
    }

    function drawTile(
      c: CanvasRenderingContext2D,
      tile: HTMLCanvasElement,
      side: 0 | 1,
      t: number
    ) {
      const a = (2 * Math.PI * t) / LOOP;
      const ph = side ? Math.PI : 0;
      const reach =
        (0.016 * Math.sin(a + ph) + 0.006 * Math.sin(2 * a + 1.3 + ph)) * W;
      const lift = 0.012 * Math.sin(a * 2 + 0.7 + ph) * H;
      const sc = 1 + 0.035 * Math.sin(a + 0.9 + ph);
      const rot = (side ? -1 : 1) * 0.035 * Math.sin(a + 2.1 + ph);
      const cx = side ? W - L.cx + reach : L.cx - reach;
      c.save();
      c.scale(cols / W, rows / H);
      c.translate(cx, L.cy + lift);
      c.rotate(rot);
      c.scale(sc, sc);
      c.drawImage(tile, -L.tw / 2, -L.th / 2, L.tw, L.th);
      c.restore();
    }

    function render(t: number, animate: boolean) {
      t = ((t % LOOP) + LOOP) % LOOP;
      for (const [c, l, r] of [
        [aCtx, tileA.left, tileA.right],
        [bCtx, tileB.left, tileB.right],
      ] as const) {
        if (!c) continue;
        c.fillStyle = "#ffffff";
        c.fillRect(0, 0, cols, rows);
        c.imageSmoothingQuality = "high";
        drawTile(c, l, 0, t);
        drawTile(c, r, 1, t);
      }
      const dA = aCtx.getImageData(0, 0, cols, rows).data;
      const dB = bCtx.getImageData(0, 0, cols, rows).data;
      const mL = animate ? mixAt(t, 6.2, 14.6, 1.6) : 0;
      const mR = animate ? mixAt(t, 2.4, 10.4, 1.6) : 0;
      const tick = Math.floor(t * 7);
      const R = step * 0.47;
      const portrait = W < 760;
      const quietX = W / 2;
      const quietY = H * (portrait ? 0.4 : 0.39);
      const quietRx = W * (portrait ? 0.4 : 0.24);
      const quietRy = H * 0.12;

      mainCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
      mainCtx.clearRect(0, 0, W, H);
      mainCtx.fillStyle = "#111111";

      for (let j = 0; j < rows; j++) {
        const g = hash(j, tick);
        const shift =
          animate && g > 0.965
            ? Math.round((hash(tick, j) - 0.5) * 8)
            : 0;
        const y = (j + 0.5) * rowStep;
        for (let i = 0; i < cols; i++) {
          const si = Math.min(cols - 1, Math.max(0, i - shift));
          const k = j * cols + si;
          const p = k * 4;
          const left = i < cols / 2;
          const m = left ? mL : mR;
          const s = seeds[k];
          const useB = s < m;
          const lum = (useB ? dB[p] : dA[p]) / 255;
          let v = Math.min(1, Math.max(0, (1 - lum - 0.16) / 0.42));
          const edge = Math.abs(s - m);
          if (animate && m > 0.001 && m < 0.999 && edge < 0.12) {
            v *= (edge / 0.12) * (hash(i + tick, j) > 0.4 ? 1 : 0.3);
          }
          if (animate) v *= 0.86 + 0.14 * Math.sin(t * 3.2 + s * 40);
          const qx = ((i + 0.5) * step - quietX) / quietRx;
          const qy = (y - quietY) / quietRy;
          v *= Math.min(1, Math.max(0, (Math.hypot(qx, qy) - 0.9) / 0.4));
          let q = 0;
          for (let n = LEVELS.length - 1; n >= 0; n--) {
            if (v >= LEVELS[n] - 0.13) {
              q = LEVELS[n];
              break;
            }
          }
          if (q <= 0) continue;
          const r = R * (q < 0.3 ? 0.42 : q);
          mainCtx.beginPath();
          mainCtx.arc((i + 0.5) * step, y, r, 0, 6.2832);
          mainCtx.fill();
        }
      }
    }

    resize();
    const onResize = () => {
      resize();
      if (reduced) render(0, false);
    };
    window.addEventListener("resize", onResize);

    let raf = 0;
    let running = false;
    let observer: IntersectionObserver | undefined;

    if (reduced) {
      render(0, false);
    } else {
      const start = () => {
        if (running) return;
        running = true;
        const t0 = performance.now();
        const loop = (now: number) => {
          if (!running) return;
          render((now - t0) / 1000, true);
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      };
      const stop = () => {
        running = false;
        cancelAnimationFrame(raf);
      };
      if (typeof IntersectionObserver !== "undefined") {
        observer = new IntersectionObserver(
          (entries) => {
            if (entries[0]?.isIntersecting) start();
            else stop();
          },
          { threshold: 0 }
        );
        observer.observe(cv);
      } else {
        start();
      }
    }

    return () => {
      window.removeEventListener("resize", onResize);
      observer?.disconnect();
      running = false;
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  return <canvas ref={canvasRef} className="k-dots" aria-hidden="true" />;
}

const TOOLS: Array<{ name: string; path: string }> = [
  {
    name: "Gitleaks",
    path: "M12.4 2a5.5 5.5 0 0 0-5.1 7.5L2 14.8V18h3.5l1.1-1.2v-2l1.1-1.1h2l1.4-1.4A5.5 5.5 0 1 0 12.4 2Zm1.7 4.5a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Z",
  },
  {
    name: "Semgrep",
    path: "M7 4.5 1.5 10 7 15.5v-3L4.8 10 7 7.5zM13 4.5l5.5 5.5-5.5 5.5v-3l2.2-2.5L13 7.5z",
  },
  {
    name: "OSV-Scanner",
    path: "M10 2 3 4.8v4.6c0 4 2.9 7.2 7 8.6 4.1-1.4 7-4.6 7-8.6V4.8L10 2Zm0 2.2 5 2v3.2c0 2.9-2 5.4-5 6.6-3-1.2-5-3.7-5-6.6V6.2l5-2Z",
  },
  {
    name: "Docker",
    path: "M2 9h3v3H2zM6 9h3v3H6zM10 9h3v3h-3zM6 5h3v3H6zM10 5h3v3h-3zM14 9h3v3h-3zM3 13h14v2H3z",
  },
  {
    name: "GitHub",
    path: "M5 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm10 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM5 6v4c0 2 2 3 4 3h3v-2H9c-1 0-2-.5-2-2V6H5Zm4 6v3H7v2h4v-5Z",
  },
  {
    name: "Optional AI",
    path: "M10 1.5c.6 4.2 2.3 5.9 6.5 6.5-4.2.6-5.9 2.3-6.5 6.5-.6-4.2-2.3-5.9-6.5-6.5 4.2-.6 5.9-2.3 6.5-6.5Zm5 11c.3 1.8 1 2.5 2.8 2.8-1.8.3-2.5 1-2.8 2.8-.3-1.8-1-2.5-2.8-2.8 1.8-.3 2.5-1 2.8-2.8Z",
  },
];

export default function Hero({ reduced }: { reduced: boolean }) {
  return (
    <section id="hero" className="k-hero" aria-labelledby="hero-title">
      <HeroDots reduced={reduced} />
      <div className="k-copy">
        <h1 id="hero-title" className="k-h1">
          <span className="k-mute">Check your app</span>
          before you share it.
        </h1>
        <p className="k-sub">
          Find hardcoded secrets, vulnerable packages, and risky code before you
          push or share.
        </p>
        <div className="k-cta glow-cta">
          <a href="#scan">Install &amp; Scan</a>
        </div>
      </div>
      <div className="k-logos" aria-label="Runs with">
        {TOOLS.map((tool) => (
          <span key={tool.name}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d={tool.path} />
            </svg>
            {tool.name}
          </span>
        ))}
      </div>
    </section>
  );
}
