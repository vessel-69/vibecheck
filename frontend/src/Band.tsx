import { useEffect, useRef } from "react";
import { ArrowUpRight } from "./Icons";
import { getRuntimeConfig, llmDisclosure } from "./lib";

function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function drawBandArt(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#f1f1ee";
  ctx.fillRect(0, 0, w, h);

  const cell = Math.max(12, w / 100);
  for (let gy = cell / 2; gy < h; gy += cell) {
    for (let gx = cell / 2; gx < w; gx += cell) {
      const u = gx / w;
      const v = gy / h;
      const wave =
        0.5 +
        0.5 *
          Math.sin(u * 11 + v * 5 + Math.sin(v * 7) * 1.2);
      const noise = hash(
        Math.floor(gx / cell) * 0.73 + 3.1,
        Math.floor(gy / cell) * 1.17 + 6.4
      );
      const leftFade = Math.min(1, Math.max(0, (u - 0.26) / 0.36));
      const bottomBoost = 0.55 + 0.45 * v;
      const intensity =
        Math.max(0, wave * 0.55 + noise * 0.45 - 0.38) *
        1.8 *
        leftFade *
        bottomBoost;
      if (intensity <= 0.02) continue;
      const r = cell * 0.34 * Math.min(1, intensity * 1.15);
      if (r < 0.5) continue;
      ctx.fillStyle = `rgba(17,17,17,${(0.08 + Math.min(1, intensity) * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, 6.2832);
      ctx.fill();
    }
  }
}

export function Band({ reduced }: { reduced: boolean }) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawBandArt(canvas);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => drawBandArt(canvas));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (reduced) return;
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    let raf = 0;
    const loop = () => {
      const rect = section.getBoundingClientRect();
      if (rect.bottom > -120 && rect.top < window.innerHeight + 120) {
        canvas.style.transform = `translate3d(0, ${(rect.top * 0.05).toFixed(1)}px, 0)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  return (
    <section
      id="band"
      ref={sectionRef}
      className="band scroll-mt-24"
      aria-labelledby="band-title"
    >
      <canvas ref={canvasRef} className="band-bg" aria-hidden="true" />
      <div className="band-shade" aria-hidden="true" />
      <div className="shell relative flex h-full flex-col justify-end gap-10 pb-[clamp(40px,7vh,72px)] pt-28 md:flex-row md:items-end md:justify-between">
        <div className="rv max-w-[760px]" data-reveal>
          <p className="m-0 text-[12px] font-medium uppercase tracking-[0.16em] text-ink-muted">
            Static scan · JS / TS repos
          </p>
          <h2
            id="band-title"
            className="mt-4 mb-7 text-[clamp(3rem,8.4vw,7rem)] font-medium uppercase leading-[0.92] tracking-[-0.045em]"
          >
            <span className="mask-line">
              <span className="text-[#8b8b8b]">Before you</span>
            </span>
            <span className="mask-line">
              <span className="text-ink">share it.</span>
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <div className="glow-cta">
              <a href="#scan">Run a scan</a>
            </div>
            <a
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-soft no-underline transition-colors hover:text-ink"
              href="https://github.com/vessel-69/vibecheck"
              target="_blank"
              rel="noreferrer noopener"
            >
              View the code
              <ArrowUpRight width={14} height={14} />
            </a>
          </div>
        </div>

        <div
          className="rv shrink-0 text-left md:text-right"
          data-reveal
          style={{ transitionDelay: "120ms" }}
        >
          <p className="m-0 text-[clamp(2.8rem,5vw,4.2rem)] font-medium leading-none tracking-[-0.05em] text-ink">
            3
          </p>
          <p className="mt-2 mb-0 text-[12px] font-medium uppercase leading-[1.6] tracking-[0.16em] text-ink-muted">
            Scanners
            <br />
            One report
          </p>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter() {
  const config = getRuntimeConfig();
  return (
    <footer id="privacy" className="scroll-mt-24 border-t border-edge bg-canvas-deep">
      <div className="shell grid gap-8 py-10 md:grid-cols-[1.05fr_1.05fr_auto] md:gap-12">
        <div>
          <p className="m-0 font-mono text-xs uppercase tracking-[0.16em] text-ink-faint">
            Disclaimer
          </p>
          <p className="mt-2.5 mb-0 max-w-[48ch] text-sm leading-[1.65] text-ink-muted">
            No findings does not mean the app is secure. VibeCheck is a static
            scanner, not a penetration test.
          </p>
        </div>
        <div>
          <p className="m-0 font-mono text-xs uppercase tracking-[0.16em] text-ink-faint">
            Privacy
          </p>
          <p className="mt-2.5 mb-0 max-w-[52ch] text-sm leading-[1.65] text-ink-muted">
            {llmDisclosure(config)}
          </p>
        </div>
        <div className="md:text-right">
          <a
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-soft no-underline transition-colors hover:text-ink"
            href="https://github.com/vessel-69/vibecheck"
            target="_blank"
            rel="noreferrer noopener"
          >
            GitHub
            <ArrowUpRight width={14} height={14} />
          </a>
          <p className="m-0 font-mono text-xs text-ink-faint">MIT licensed</p>
        </div>
      </div>
    </footer>
  );
}
